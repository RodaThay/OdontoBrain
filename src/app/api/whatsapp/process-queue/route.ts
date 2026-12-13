import "server-only";

import { z } from "zod";
import { failure, readJson, whatsappAccess } from "@/lib/security/api";
import { createEvolution, deliverySchema, EvolutionError } from "@/lib/security/evolution";
import { workerScope } from "@/lib/security/whatsapp-worker";

export const runtime = "nodejs";
const schema = z.object({}).strict();

export async function POST(request: Request) {
  const access = await whatsappAccess(request, "whatsapp-process");
  if ("error" in access) return access.error;
  const input = await readJson(request, schema, true);
  if ("error" in input) return input.error;
  const scope = await workerScope(access.kind === "session" ? access.tenant : undefined);
  const evolution = createEvolution();
  if (!scope || !evolution) return failure("O serviço de envio está sem configuração.", 503);
  const { supabase, clinics: configured } = scope;
  if (!configured.length) return failure("A clínica está sem instância autorizada.", 403);
  const results = await Promise.all(configured.map(async ([tenant, instance]) => {
    const { data, error } = await supabase.rpc("whatsapp_claim", { tenant, instance });
    if (error) return "database-error";
    const job = data?.[0];
    if (!job) return "idle";

    const delivery = deliverySchema.safeParse({ number: job.number, text: job.message });
    if (!delivery.success) {
      const { error } = await supabase.rpc("whatsapp_finish", { job: job.id, delivered: false, reason: "Destino ou mensagem inválidos" });
      return error ? "database-error" : "failed";
    }

    let delivered = false;
    let reason = "";
    try {
      await evolution.send(instance, delivery.data);
      delivered = true;
    } catch (error) {
      reason = error instanceof EvolutionError ? error.message : "Resposta da Evolution API não confirmada";
    }
    const { error: finishError } = await supabase.rpc("whatsapp_finish", { job: job.id, delivered, reason });
    if (finishError) return "database-error";
    return delivered ? "sent" : "failed";
  }));
  const count = (status: string) => results.filter((result) => result === status).length;
  return Response.json({ sent: count("sent"), failed: count("failed"), errors: count("database-error") },
    { status: count("database-error") ? 500 : 200, headers: { "Cache-Control": "private, no-store" } });
}
