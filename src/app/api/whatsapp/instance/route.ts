import "server-only";

import { z } from "zod";
import { failure, readJson, throttle, whatsappAccess } from "@/lib/security/api";
import { createEvolution, EvolutionError, evolutionName, qrCode, testDelivery } from "@/lib/security/evolution";
import { plainText } from "@/lib/security/plain-text";
import { canUseInstance, evolutionScope, instanceForConnect } from "@/lib/security/whatsapp-worker";
import { personalize, samplePatient } from "@/lib/whatsapp";

export const runtime = "nodejs";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect"), name: evolutionName.optional() }).strict(),
  z.object({ action: z.literal("status") }).strict(),
  z.object({ action: z.literal("disconnect") }).strict(),
  z.object({ action: z.literal("test"), phone: z.string().trim().min(8).max(32), template: z.string().trim().min(1).max(2000) }).strict(),
]);

function reply(result: object) {
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await whatsappAccess(request, "whatsapp-instance", { sessionOnly: true, user: 40, clinic: 90, total: 300 });
  if ("error" in access) return access.error;
  if (access.kind !== "session") return failure("Entre para gerenciar a instância.", 401);
  const tenant = access.tenant;
  const parsed = await readJson(request, schema);
  if ("error" in parsed) return parsed.error;
  const input = parsed.data;
  const { data: settings, error } = await access.supabase.from("whatsapp_automations").select("instance_name,connection_status")
    .eq("clinic_id", tenant).single();
  if (error) return failure("Não foi possível consultar a instância da clínica.", 503);

  const scope = evolutionScope();
  const evolution = createEvolution();
  if (!scope || !evolution) return failure("Configure a Evolution API no servidor para conectar o WhatsApp.", 503);

  let saved = settings.instance_name;
  const candidate = input.action === "connect" ? instanceForConnect(scope.mapping, tenant, saved, input.name) : saved;
  if (!candidate) return input.action === "status" ? reply({ state: "close", instance: "" }) : failure("Conecte uma instância primeiro.", 409);
  const instance: string = candidate;
  if (!canUseInstance(scope.mapping, tenant, instance)) {
    if (input.action === "status") return reply({ state: "close", instance });
    return failure("A instância não está autorizada para esta clínica. Conecte uma nova instância ou revise o vínculo no servidor.", 403);
  }

  async function persist(connected: boolean) {
    const { data, error } = await scope!.supabase.rpc("whatsapp_update_instance", {
      tenant, previous_name: saved, new_name: instance, connected,
    });
    if (error || !data) return false;
    saved = instance;
    return true;
  }

  try {
    if (input.action === "disconnect") {
      const rate = throttle("whatsapp-disconnect:" + tenant, 4);
      if (rate) return rate;
      // Stop new queue claims before logging out of the provider.
      if (!await persist(false)) return failure("A instância mudou. Atualize o status e tente novamente.", 409);
      await evolution.logout(instance);
      return reply({ state: "close", instance });
    }
    if (input.action === "connect") {
      const rate = throttle("whatsapp-connect:" + tenant, 6);
      if (rate) return rate;
      if (saved !== instance && !await persist(false)) {
        return failure("Desconecte a instância atual e finalize os envios pendentes antes de trocar o nome.", 409);
      }
      const status = await evolution.state(instance);
      if (status === "open") {
        if (!await persist(true)) return failure("A instância mudou. Atualize o status e tente novamente.", 409);
        return reply({ state: "open", instance });
      }
      let created: unknown;
      if (status === "missing") {
        try { created = await evolution.create(instance); }
        catch (problem) {
          if (!(problem instanceof EvolutionError && [400, 403, 409].includes(problem.status ?? 0)) ||
            await evolution.state(instance) === "missing") throw problem;
        }
      }
      const connection = await evolution.connect(instance);
      const qr = qrCode(connection) ?? qrCode(created);
      const latest = qr ? "connecting" : await evolution.state(instance);
      if (!await persist(latest === "open")) return failure("A instância mudou. Atualize o status e tente novamente.", 409);
      return reply({ state: latest === "missing" ? "close" : latest, instance, qr });
    }

    const status = await evolution.state(instance);
    const connected = status === "open";
    if (settings.connection_status !== (connected ? "connected" : "disconnected") && !await persist(connected)) {
      return failure("A instância mudou. Atualize o status e tente novamente.", 409);
    }
    if (input.action === "status") return reply({ state: status === "missing" ? "close" : status, instance });
    if (!connected) return failure("Conecte o WhatsApp antes de enviar uma mensagem.", 409);

    const rate = throttle("whatsapp-test:" + tenant, 3);
    if (rate) return rate;
    const { data: clinic, error: clinicError } = await access.supabase.from("clinics").select("name").eq("id", tenant).single();
    if (clinicError) return failure("Não foi possível carregar os dados da clínica.", 503);
    const delivery = testDelivery(input.phone, personalize(input.template, { ...samplePatient, clinica: plainText(clinic.name) }));
    if (!delivery.success) return failure("Confira o telefone com DDD e o conteúdo da mensagem de teste.", 422);
    const reservation = await scope.supabase.rpc("whatsapp_reserve_test", { tenant, instance });
    if (reservation.error) return failure("Não foi possível reservar o envio de teste.", 503);
    if (!reservation.data) return failure("Aguarde o intervalo de envio antes de tentar novamente.", 429);
    await evolution.send(instance, delivery.data);
    return reply({ state: "open", instance, sent: true });
  } catch (problem) {
    return failure(problem instanceof EvolutionError && problem.status
      ? problem.message + "." : "A Evolution API não confirmou a operação. Atualize o status antes de tentar novamente.", 502);
  }
}
