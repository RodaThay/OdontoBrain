import { AuthForm } from "@/components/marketing/AuthForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const error = erro === "perfil" ? "Esta conta ainda não tem um perfil ativo na clínica."
    : erro === "confirmacao" ? "O link não pôde ser confirmado. Confira o e-mail ou tente entrar."
      : erro === "estrutura" ? "O banco da clínica ainda precisa ser configurado." : undefined;
  return <AuthForm mode="login" error={error} />;
}
