import { AuthForm } from "@/components/marketing/AuthForm";
import { parsePlan } from "@/lib/plans";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plano?: string; convite?: string }> }) {
  const { plano, convite } = await searchParams;
  return <AuthForm mode="signup" plan={parsePlan(plano)} invite={typeof convite === "string" ? convite : undefined} />;
}
