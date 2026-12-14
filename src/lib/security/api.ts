import "server-only";

import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

type Quota = { count: number; until: number };
const runtime = globalThis as typeof globalThis & { odontobrainQuotas?: Map<string, Quota> };
const quotas = runtime.odontobrainQuotas ??= new Map();
const windowMs = 60_000;
const maxEntries = 10_000;
let pruneAt = 0;

export function failure(error: string, status: number, headers?: HeadersInit) {
  const response = new Headers(headers);
  response.set("Cache-Control", "private, no-store");
  return Response.json({ error }, { status, headers: response });
}

export function throttle(key: string, limit: number) {
  const now = Date.now();
  if (now >= pruneAt) {
    for (const [entry, quota] of quotas) if (quota.until <= now) quotas.delete(entry);
    pruneAt = now + windowMs;
  }
  let quota = quotas.get(key);
  if (!quota || quota.until <= now) {
    if (!quota && quotas.size >= maxEntries) return failure("Muitas requisições. Tente novamente em instantes.", 429, { "Retry-After": "60" });
    quota = { count: 0, until: now + windowMs };
    quotas.set(key, quota);
  }
  if (quota.count >= limit) {
    return failure("Muitas requisições. Tente novamente em instantes.", 429, {
      "Retry-After": String(Math.ceil((quota.until - now) / 1000)),
    });
  }
  quota.count++;
  return null;
}

export function validOrigin(origin: string | null, defaultOrigin?: string) {
  try {
    const expected = new URL(process.env.APP_ORIGIN || defaultOrigin || "");
    return origin === expected.origin;
  } catch { return false; }
}

function hasCronSecret(header: string | null) {
  const secret = process.env.CRON_SECRET || process.env.WHATSAPP_WORKER_SECRET;
  if (!secret || !header || header.length > 4096) return false;
  const provided = Buffer.from(header);
  const expected = Buffer.from("Bearer " + secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function whatsappAccess(request: Request, route: string, limits?: { sessionOnly?: boolean; cronOnly?: boolean; user?: number; clinic?: number; total?: number }) {
  const exceeded = throttle("api:" + route, limits?.total ?? 120);
  if (exceeded) return { error: exceeded } as const;
  const authorization = request.headers.get("authorization");
  if (authorization !== null) {
    if (limits?.sessionOnly || !hasCronSecret(authorization)) return { error: failure("Acesso restrito.", 401) } as const;
    const rate = throttle(route + ":cron", 30);
    return rate ? { error: rate } as const : { kind: "cron" } as const;
  }
  if (limits?.cronOnly) return { error: failure("Acesso restrito.", 401) } as const;
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  if (!validOrigin(request.headers.get("origin"), requestUrl.protocol + "//" + host)) {
    return { error: failure("Origem da requisição inválida.", 403) } as const;
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) return { error: failure("Entre para acessar a fila.", 401) } as const;
  const userRate = throttle(route + ":user:" + user.id, limits?.user ?? 10);
  if (userRate) return { error: userRate } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("clinic_id")
    .eq("id", user.id).eq("active", true).maybeSingle();
  if (profileError) return { error: failure("Não foi possível confirmar a clínica.", 503) } as const;
  const tenant = z.uuid().safeParse(profile?.clinic_id);
  if (!tenant.success) return { error: failure("Acesso restrito.", 403) } as const;

  // Row Level Security checks the actual membership, plan and WhatsApp permission.
  const { data: settings, error } = await supabase.from("whatsapp_automations").select("id")
    .eq("clinic_id", tenant.data).maybeSingle();
  if (error) return { error: failure("Não foi possível confirmar as permissões.", 503) } as const;
  if (!settings) return { error: failure("Seu perfil ou plano não permite acessar a fila.", 403) } as const;
  const rate = throttle(route + ":clinic:" + tenant.data, limits?.clinic ?? 20);
  return rate ? { error: rate } as const : { kind: "session", tenant: tenant.data, supabase } as const;
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>, optional = false) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if ((!optional || contentType) && contentType !== "application/json") {
    return { error: failure("Envie um corpo JSON.", 415) } as const;
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let raw = "";
  let bytes = 0;
  try {
    if (reader) {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 4096) {
          await reader.cancel().catch(() => undefined);
          return { error: failure("Corpo da requisição acima do limite.", 413) } as const;
        }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    }
    if (bytes && contentType !== "application/json") return { error: failure("Envie um corpo JSON.", 415) } as const;
    const result = schema.safeParse(optional && !bytes ? {} : JSON.parse(raw));
    if (result.success) return { data: result.data } as const;
  } catch {} finally { reader?.releaseLock(); }
  return { error: failure("Dados da requisição inválidos.", 400) } as const;
}
