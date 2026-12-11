import { redirect } from "next/navigation";

export default async function Invitation({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  redirect(typeof token === "string" && token ? `/cadastro?convite=${encodeURIComponent(token)}` : "/cadastro");
}
