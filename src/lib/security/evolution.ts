import "server-only";

import { z } from "zod";
import { plainText } from "@/lib/security/plain-text";

export const evolutionName = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const deliverySchema = z.object({
  number: z.string().regex(/^[1-9][0-9]{7,14}$/),
  text: z.string().trim().min(1).max(4096),
}).strict();

export function whatsappNumber(raw: string, alreadyInternational = false) {
  const digits = raw.replace(/\D/g, "");
  if (/^[1-9]\d{9,10}$/.test(digits)) return "55" + digits;
  if (digits.length === 10 || digits.length === 11) return null;
  if (/^55[1-9]\d{9,10}$/.test(digits)) return digits;
  if (!digits.startsWith("55") && (alreadyInternational || raw.trim().startsWith("+"))) {
    return deliverySchema.shape.number.safeParse(digits).success ? digits : null;
  }
  return null;
}

export class EvolutionError extends Error {
  constructor(readonly status?: number) {
    super(status ? "Evolution API retornou HTTP " + status : "Resposta da Evolution API não confirmada");
  }
}

export function createEvolution() {
  const { EVOLUTION_API_URL, EVOLUTION_API_KEY } = process.env;
  let endpoint: URL;
  try {
    endpoint = new URL(EVOLUTION_API_URL ?? "");
    if (!["https:", "http:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.hash || endpoint.search || !EVOLUTION_API_KEY) return null;
  } catch { return null; }
  const headers = { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY };

  async function call(path: string, method: string, body?: object) {
    const url = new URL(endpoint);
    url.pathname = endpoint.pathname.replace(/\/+$/, "") + path;
    let response: Response;
    try {
      response = await fetch(url, {
        headers, method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000), redirect: "error",
        cache: "no-store",
      });
    } catch { throw new EvolutionError(); }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new EvolutionError(response.status);
    }
    return response;
  }

  async function details(path: string, method: string, body?: object): Promise<unknown> {
    const response = await call(path, method, body);
    return response.json().catch(() => null);
  }

  const stateSchema = z.object({ instance: z.object({ state: z.string() }) });

  return {
    async state(instance: string) {
      try {
        const result = stateSchema.safeParse(await details("/instance/connectionState/" + encodeURIComponent(instance), "GET"));
        if (!result.success) throw new EvolutionError();
        return result.data.instance.state === "open" ? "open" : result.data.instance.state === "connecting" ? "connecting" : "close";
      } catch (error) {
        if (error instanceof EvolutionError && error.status === 404) return "missing" as const;
        throw error;
      }
    },
    create: (instance: string) => details("/instance/create", "POST", { instanceName: instance, integration: "WHATSAPP-BAILEYS", qrcode: true }),
    connect: (instance: string) => details("/instance/connect/" + encodeURIComponent(instance), "GET"),
    async logout(instance: string) {
      try { await (await call("/instance/logout/" + encodeURIComponent(instance), "DELETE")).body?.cancel(); }
      catch (error) { if (!(error instanceof EvolutionError && error.status === 404)) throw error; }
    },
    async send(instance: string, delivery: z.infer<typeof deliverySchema>) {
      const response = await call("/message/sendText/" + encodeURIComponent(instance), "POST", delivery);
      const result: unknown = await response.json().catch(() => null);
      const receipt = z.object({ key: z.object({ id: z.string().min(1) }) }).safeParse(result);
      if (!receipt.success) throw new EvolutionError();
    },
  };
}

export function qrCode(payload: unknown) {
  const shape = z.object({ base64: z.string().optional(), qrcode: z.object({ base64: z.string().optional() }).optional() });
  const result = shape.safeParse(payload);
  const raw = result.data?.base64 ?? result.data?.qrcode?.base64;
  if (!raw || raw.length > 300_000) return null;
  const content = raw.replace(/^data:image\/png;base64,/, "");
  return /^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(content) ? "data:image/png;base64," + content : null;
}

export function testDelivery(phone: string, message: string) {
  return deliverySchema.safeParse({ number: whatsappNumber(phone), text: plainText(message) });
}
