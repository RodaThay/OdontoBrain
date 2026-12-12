import type { ClinicSession } from "./clinic-session";
import { hasFeature, routeFeature, type PlanFeature } from "./plans";

export type ClinicRole = "doctor" | "secretary" | "assistant";
export type ClinicProfile = { role: ClinicRole; userId: string };
export const roleNames: Record<ClinicRole, string> = {
  doctor: "Doutor(a)", secretary: "Secretária", assistant: "Assistente",
};

export const staffModules = {
  agenda: "Agenda", patients: "Pacientes", studio: "Orçamentos & Raio-X",
  receivables: "Recebíveis", cash: "Fluxo de Caixa", whatsapp: "Agente WhatsApp",
  stock: "Estoque", laboratory: "Laboratório", communication: "Comunicação Interna", documents: "Documentos",
} as const;
export type StaffModule = keyof typeof staffModules;
export type StaffPermissions = Partial<Record<StaffModule, boolean>>;
type StaffRole = Exclude<ClinicRole, "doctor">;

const defaults: Record<StaffRole, StaffModule[]> = {
  secretary: ["agenda", "patients", "studio", "receivables", "cash", "whatsapp", "communication"],
  assistant: ["agenda", "stock", "laboratory", "communication"],
};

export function staffHasModule(role: StaffRole, permissions: StaffPermissions, feature: StaffModule) {
  return permissions[feature] ?? defaults[role].includes(feature);
}

function canAccessFeature(session: ClinicSession, feature: PlanFeature) {
  const role = session.memberRole;
  if (role === "owner" || role === "dentist") return feature !== "team" || role === "owner";
  if (feature === "dashboard") return role === "secretary";
  return Object.hasOwn(staffModules, feature) && staffHasModule(role, session.permissions, feature as StaffModule);
}

export function canUseFeature(session: ClinicSession, feature: PlanFeature) {
  return hasFeature(session.plan, feature) && canAccessFeature(session, feature);
}

export function canEditAgenda(session: ClinicSession) {
  return session.memberRole !== "assistant" && canUseFeature(session, "agenda");
}

export function canAccessClinicRoute(session: ClinicSession, pathname: string) {
  const feature = routeFeature(pathname);
  return !!feature && canAccessFeature(session, feature);
}
