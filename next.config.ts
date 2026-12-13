import type { NextConfig } from "next";

const allowedPublicVariables = new Set(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);

function isPublicSupabaseKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  const token = key.split(".");
  if (token.length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(token[1], "base64url").toString("utf8")).role === "anon";
  } catch {
    return false;
  }
}

const unexpectedVariables = Object.keys(process.env).filter((name) =>
  name.startsWith("NEXT_PUBLIC_") && !name.startsWith("NEXT_PUBLIC_VERCEL_") && !allowedPublicVariables.has(name),
);
if (unexpectedVariables.length) {
  throw new Error("Variáveis públicas fora da lista permitida: " + unexpectedVariables.join(", "));
}

const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (key && !isPublicSupabaseKey(key)) {
  throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY deve conter uma chave publicável ou anon do Supabase.");
}

const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (publicUrl) {
  let valid = false;
  try {
    const url = new URL(publicUrl);
    valid = ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
      && url.pathname === "/";
  } catch {}
  if (!valid) throw new Error("NEXT_PUBLIC_SUPABASE_URL deve conter apenas a origem da API do Supabase.");
}

const config: NextConfig = {
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
      ],
    }];
  },
};
export default config;
