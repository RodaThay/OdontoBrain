import { z } from "zod";
import { failure, readJson, whatsappAccess } from "@/lib/security/api";
import { workerScope } from "@/lib/security/whatsapp-worker";

const schema = z.object({ simulate: z.boolean() }).strict();

export async function POST(request: Request) {
  const access = await whatsappAccess(request, "whatsapp-enqueue");
  if ("error" in access) return access.error;
  const input = await readJson(request, schema);
  if ("error" in input) return input.error;
  const { simulate } = input.data;
  if (access.kind === "cron") {
    const scope = await workerScope();
    if (!scope) return failure("O serviço está sem configuração.", 503);
    const results = await Promise.all(scope.clinics.map(async ([tenant, instance]) =>
      scope.supabase.rpc("whatsapp_enqueue_worker", { tenant, instance, simulate }),
    ));
    const errors = results.filter((result) => result.error).length;
    const count = results.reduce((total, result) => total + (result.data ?? 0), 0);
    return Response.json({ count, errors }, { status: errors ? 500 : 200, headers: { "Cache-Control": "private, no-store" } });
  }

  const { data, error } = await access.supabase.rpc("whatsapp_enqueue", { simulate });
  if (error?.code === "42501") return failure("Seu perfil ou plano não permite acessar a fila.", 403);
  if (error?.code === "22023") return failure("Configure a instância antes de agendar.", 422);
  if (error) return failure("Não foi possível preparar a fila.", 500);
  return Response.json({ rows: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}
