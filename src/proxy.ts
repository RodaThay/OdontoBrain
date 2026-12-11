import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/types/database";

export async function proxy(request: NextRequest) {
  const { url, key } = supabaseConfig();
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return data.user ? response : redirectToLogin(request, response);
}

function redirectToLogin(request: NextRequest, original: NextResponse) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  for (const cookie of original.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*", "/agenda/:path*", "/pacientes/:path*", "/orcamentos/:path*", "/odontograma/:path*",
    "/precificacao/:path*", "/estoque/:path*", "/laboratorio/:path*", "/financeiro/:path*", "/documentos/:path*",
    "/configuracoes/:path*", "/whatsapp/:path*",
  ],
};
