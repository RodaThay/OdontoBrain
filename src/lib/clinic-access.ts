export type ClinicRole = "doctor" | "secretary" | "assistant";
export type ClinicProfile = { role: ClinicRole; doctorId?: string };

export const roleNames: Record<ClinicRole, string> = {
  doctor: "Doutor(a) / Administrador",
  secretary: "Secretária",
  assistant: "Assistente",
};

export const invitePath = "/acesso/convite-assistente";

const secretaryRoutes = ["/dashboard", "/agenda", "/pacientes", "/orcamentos", "/laboratorio", "/documentos"];

export function clinicHome(role: ClinicRole) {
  return role === "assistant" ? "/estoque" : "/dashboard";
}

export function canAccessClinicRoute(role: ClinicRole, pathname: string) {
  if (role === "doctor") return true;
  if (role === "assistant") return pathname === "/estoque";
  return secretaryRoutes.some((route) =>
    pathname === route || pathname.startsWith(`${route}/`),
  );
}
