import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { supabaseConfig } from "./config";

export async function createClient() {
  const { url, key } = supabaseConfig();

  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch (error) {
          // Server Components can read cookies, but only Server Actions and Route Handlers can write them.
          if (
            !(error instanceof Error) ||
            !error.message.startsWith("Cookies can only be modified")
          ) {
            throw error;
          }
        }
      },
    },
  });
}
