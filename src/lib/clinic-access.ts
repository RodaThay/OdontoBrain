export type ClinicRole = "doctor" | "assistant";

export const roleNames: Record<ClinicRole, string> = {
  doctor: "Doutor(a)",
  assistant: "Assistente",
};

export const invitePath = "/acesso/convite-assistente";

const assistantRoutes = ["/dashboard", "/agenda", "/pacientes", "/orcamentos", "/laboratorio", "/estetica", "/estoque", "/documentos"];

export function canAccessClinicRoute(role: ClinicRole, pathname: string) {
  return role === "doctor" || pathname === invitePath || assistantRoutes.some((route) =>
    pathname === route || pathname.startsWith(`${route}/`),
  );
}
