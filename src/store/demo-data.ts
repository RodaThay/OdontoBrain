import { clinicDate, shiftDate } from "@/lib/demo-format";
import { newPanoramicPlan, type PanoramicPlan, type Specialty } from "@/lib/quotes";
import type { DocumentDraft, Signatures } from "@/lib/signatures";
import type { AssistantInvite, StaffMember, ClinicMessage, ReceiptMovement, ReceptionAlert } from "./clinic-collaboration";
import type { InventoryItem, InventoryMovement } from "./inventory";
import { clinicDetails, demoCashEntries, demoDentistCros, demoDentistRooms, demoPatientContacts, demoStockCosts, demoReceivableDetails } from "./operations-seed";

export const appointmentStatuses = {
  scheduled: "Agendado",
  confirmed: "Confirmado",
  waiting: "Na recepção",
  inProgress: "Em atendimento",
  completed: "Concluído",
  noShow: "Faltou",
  canceled: "Cancelado",
} as const;

export type AppointmentStatus = keyof typeof appointmentStatuses;

export type Appointment = {
  id: string;
  patientId: string;
  dentistId: string;
  procedureId: string;
  procedureName?: string;
  date: string;
  time: string;
  duration: number;
  chair: number;
  status: AppointmentStatus;
};

export type Clinic = {
  name: string;
  cro: string;
  phone: string;
  address: string;
  chairs: number;
  hoursPerMonth: number;
  monthlyGoal: number;
  fixedCosts: { id: string; name: string; amount: number }[];
};

export type Procedure = {
  id: string;
  name: string;
  duration: number;
  material: number;
  laboratory: number;
  taxes: number;
  cardFee: number;
  commission: number;
  margin: number;
};

export type QuoteStatus = "presentation" | "negotiation" | "approved" | "lost";

export const quoteStatuses: Record<QuoteStatus, string> = {
  presentation: "Apresentação",
  negotiation: "Em Negociação",
  approved: "Aprovado",
  lost: "Perdido",
};

export type TreatmentItem = {
  id: string;
  phase: number;
  specialty: Specialty;
  procedure: string;
  region: string;
  amount: number;
  notes: string;
  done?: boolean;
};

export type Quote = {
  id: string;
  patientId: string;
  dentistId: string;
  followUp: string;
  status: QuoteStatus;
  items: TreatmentItem[];
  panoramic: PanoramicPlan;
  signatures?: Signatures;
};

export type FinancialEntry = {
  id: string;
  patientId: string;
  description: string;
  amount: number;
  billedOn: string;
  dueOn: string;
  status: "received" | "open" | "denied";
  payer?: string;
  quoteId?: string;
  installmentNumber?: number;
  installmentCount?: number;
  dentistId?: string;
  receivedOn?: string;
  cardFee?: number;
  laboratoryCost?: number;
  commissionRate?: number;
  guide?: string;
  denialReason?: string;
  deniedOn?: string;
  appeal?: { on: string; notes: string };
  recovered?: { on: string; notes: string };
};

export type CashCategory = "otherIncome" | "tax" | "card" | "supplies" | "lab" | "fixed" | "otherExpense";
export type CashEntry = { id: string; date: string; description: string; category: CashCategory; amount: number };
export type Dentist = { id: string; name: string; commission: number; cro: string; email?: string; specialty?: string; room?: string; inactive?: boolean };
export type Patient = { id: string; name: string; phone: string; code: string };
export const labStatusLabels = { inProgress: "Em andamento", late: "Atrasado", received: "Recebido", delivered: "Entregue" };
export type LabStatus = keyof typeof labStatusLabels;

export type DemoData = {
  clinic: Clinic;
  dentists: Dentist[];
  assistants?: StaffMember[];
  secretaries?: StaffMember[];
  assistantInvite?: AssistantInvite;
  receptionAlerts?: ReceptionAlert[];
  clinicMessages?: ClinicMessage[];
  patients: Patient[];
  procedures: Procedure[];
  appointments: Appointment[];
  quotes: Quote[];
  financialEntries: FinancialEntry[];
  cashEntries: CashEntry[];
  cashExclusions?: Record<string, ReceiptMovement[]>;
  documentDrafts?: Record<string, DocumentDraft>;
  inventory: InventoryItem[];
  inventoryMovements?: InventoryMovement[];
  labJobs: {
    id: string;
    patientId: string;
    laboratory: string;
    description: string;
    dueOn: string;
    status: LabStatus;
  }[];
};

export function createDemoData(): DemoData {
  const today = clinicDate();
  const tomorrow = shiftDate(today, 1);
  const monthStart = `${today.slice(0, 7)}-01`;

  return {
    clinic: {
      ...clinicDetails,
      name: "Instituto Odontológico Prime",
      chairs: 2,
      hoursPerMonth: 160,
      monthlyGoal: 45000,
      fixedCosts: [
        { id: "rent", name: "Aluguel", amount: 4200 },
        { id: "team", name: "Equipe", amount: 7100 },
        { id: "draw", name: "Pró-labore", amount: 5000 },
        { id: "software", name: "Softwares", amount: 570 },
        { id: "accounting", name: "Contabilidade", amount: 730 },
      ],
    },
    dentists: [
      { id: "laura", name: "Dra. Laura Mendes", commission: 25 },
      { id: "camila", name: "Dra. Camila Nogueira", commission: 23 },
      { id: "rafael", name: "Dr. Rafael Duarte", commission: 28 },
    ].map((dentist, index) => ({
      ...dentist, ...demoDentistRooms[dentist.id], cro: demoDentistCros[index], email: `${dentist.id}@odontobrain.example`,
    })),
    secretaries: [{ id: "recepcao", name: "Lívia Santos", email: "recepcao@odontobrain.example" }],
    assistants: [{ id: "estoque", name: "Bruno Oliveira", email: "estoque@odontobrain.example" }],
    patients: [
      { id: "mariana", name: "Mariana Alves" },
      { id: "ricardo", name: "Ricardo Torres" },
      { id: "beatriz", name: "Beatriz Lima" },
      { id: "felipe", name: "Felipe Martins" },
      { id: "patricia", name: "Patrícia Souza" },
      { id: "ana", name: "Ana Ribeiro" },
    ].map((patient, index) => ({ ...patient, ...demoPatientContacts[index] })),
    procedures: [
      { id: "avaliacao", name: "Avaliação clínica", duration: 30, material: 14, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 25, margin: 20 },
      { id: "profilaxia", name: "Profilaxia", duration: 45, material: 32, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 23, margin: 24 },
      { id: "resina", name: "Restauração em resina", duration: 60, material: 74, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 25, margin: 22 },
      { id: "endodontia", name: "Endodontia", duration: 90, material: 180, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 28, margin: 24 },
      { id: "coroa", name: "Coroa em zircônia", duration: 120, material: 185, laboratory: 670, taxes: 6, cardFee: 3.2, commission: 25, margin: 25 },
      { id: "implante", name: "Implante", duration: 120, material: 620, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 28, margin: 25 },
      { id: "clareamento", name: "Clareamento em consultório", duration: 60, material: 178, laboratory: 0, taxes: 6, cardFee: 3.2, commission: 23, margin: 24 },
    ],
    appointments: [
      { id: "a1", patientId: "mariana", dentistId: "laura", procedureId: "avaliacao", date: today, time: "08:00", duration: 30, chair: 1, status: "completed" },
      { id: "a2", patientId: "ricardo", dentistId: "rafael", procedureId: "implante", date: today, time: "09:00", duration: 120, chair: 1, status: "inProgress" },
      { id: "a3", patientId: "beatriz", dentistId: "camila", procedureId: "profilaxia", date: today, time: "09:30", duration: 45, chair: 2, status: "waiting" },
      { id: "a4", patientId: "felipe", dentistId: "laura", procedureId: "resina", date: today, time: "11:00", duration: 60, chair: 2, status: "waiting" },
      { id: "a5", patientId: "patricia", dentistId: "camila", procedureId: "clareamento", date: today, time: "14:00", duration: 60, chair: 1, status: "confirmed" },
      { id: "a6", patientId: "ana", dentistId: "rafael", procedureId: "endodontia", date: today, time: "15:30", duration: 90, chair: 2, status: "scheduled" },
      { id: "a7", patientId: "ana", dentistId: "camila", procedureId: "profilaxia", date: tomorrow, time: "08:30", duration: 45, chair: 1, status: "scheduled" },
      { id: "a8", patientId: "mariana", dentistId: "laura", procedureId: "coroa", date: tomorrow, time: "10:00", duration: 120, chair: 2, status: "confirmed" },
      { id: "a9", patientId: "ricardo", dentistId: "rafael", procedureId: "avaliacao", date: tomorrow, time: "14:00", duration: 30, chair: 1, status: "scheduled" },
      { id: "a10", patientId: "felipe", dentistId: "laura", procedureId: "placa", procedureName: "Placa miorrelaxante", date: shiftDate(today, 2), time: "10:30", duration: 60, chair: 1, status: "confirmed" },
      { id: "a11", patientId: "beatriz", dentistId: "camila", procedureId: "clareamento", date: shiftDate(today, 4), time: "15:00", duration: 60, chair: 2, status: "scheduled" },
    ],
    quotes: [
      { id: "OB-1024", patientId: "mariana", dentistId: "laura", status: "presentation", followUp: tomorrow, panoramic: newPanoramicPlan(), items: [
        { id: "tp1", phase: 1, specialty: "Prótese", procedure: "Coroa em zircônia × 2", region: "14, 15", amount: 3600, notes: "Prova das coroas antes da instalação." },
      ] },
      { id: "OB-1025", patientId: "ricardo", dentistId: "rafael", status: "negotiation", followUp: shiftDate(today, 3), panoramic: newPanoramicPlan({ kind: "model" }), items: [
        { id: "tp2", phase: 1, specialty: "Cirurgia", procedure: "Implante unitário × 2", region: "35, 36", amount: 4700, notes: "Agendar avaliação pré-operatória." },
        { id: "tp3", phase: 2, specialty: "Prótese", procedure: "Coroa em zircônia", region: "36", amount: 2150, notes: "Após liberação da etapa cirúrgica." },
      ] },
      { id: "OB-1026", patientId: "patricia", dentistId: "camila", status: "approved", followUp: "", panoramic: newPanoramicPlan(), items: [
        { id: "tp4", phase: 1, specialty: "Dentística", procedure: "Clareamento em consultório", region: "Boca inteira", amount: 1450, notes: "" },
      ] },
    ],
    financialEntries: [
      { id: "f1", patientId: "mariana", description: "Reabilitação protética", amount: 6800, billedOn: monthStart, dueOn: monthStart, status: "received" },
      { id: "f2", patientId: "ricardo", description: "Entrada de plano de implantes", amount: 8350, billedOn: monthStart, dueOn: monthStart, status: "received" },
      { id: "f3", patientId: "patricia", description: "Plano estético", amount: 4700, billedOn: today, dueOn: today, status: "received" },
      { id: "f4", patientId: "ana", description: "Coroas em zircônia", amount: 4200, billedOn: shiftDate(today, -10), dueOn: shiftDate(today, -5), status: "open" },
      { id: "f5", patientId: "felipe", description: "Restaurações e placa", amount: 1280, billedOn: shiftDate(today, -4), dueOn: shiftDate(today, -2), status: "open" },
      { id: "f6", patientId: "beatriz", description: "Tratamento restaurador", amount: 3360, billedOn: today, dueOn: shiftDate(today, 3), status: "open" },
      { id: "f7", patientId: "ricardo", description: "Parcela de implantodontia", amount: 4840, billedOn: today, dueOn: shiftDate(today, 7), status: "open" },
      { id: "f8", patientId: "ana", description: "Glosa de guia de profilaxia", amount: 185, billedOn: today, dueOn: today, status: "denied", payer: "OdontoPrev" },
      { id: "OB-1026-1", quoteId: "OB-1026", patientId: "patricia", description: "Orçamento OB-1026 · Parcela 1/1", amount: 1450, billedOn: today, dueOn: tomorrow, status: "open", installmentNumber: 1, installmentCount: 1 },
      { id: "f9", patientId: "beatriz", description: "Guia de avaliação e profilaxia", amount: 245, billedOn: today, dueOn: today, status: "open", payer: "Uniodonto" },
      { id: "f10", patientId: "felipe", description: "Parcela da placa miorrelaxante", amount: 680, billedOn: today, dueOn: shiftDate(today, 35), status: "open" },
    ].map((entry): FinancialEntry => ({ ...entry, status: entry.status as FinancialEntry["status"], ...demoReceivableDetails(entry.id, entry.dueOn) })),
    cashEntries: demoCashEntries(today),
    inventory: [
      { id: "resina-a2", name: "Resina composta A2", quantity: 3, minimum: 5, expiresOn: shiftDate(today, 180) },
      { id: "anestesico", name: "Lidocaína 2% com epinefrina", quantity: 18, minimum: 10, expiresOn: shiftDate(today, 12) },
      { id: "luvas", name: "Luvas nitrílicas M", quantity: 12, minimum: 4, expiresOn: shiftDate(today, 270) },
      { id: "adesivo", name: "Adesivo universal", quantity: 2, minimum: 3, expiresOn: shiftDate(today, -2) },
    ].map((item, index) => ({ ...item, unitCost: demoStockCosts[index] })),
    labJobs: [
      { id: "lab1", patientId: "mariana", laboratory: "Studio Prótese Digital", description: "Duas coroas em zircônia", dueOn: shiftDate(today, -2), status: "inProgress" },
      { id: "lab2", patientId: "felipe", laboratory: "Prime Lab Dental", description: "Placa miorrelaxante", dueOn: tomorrow, status: "received" },
    ],
  };
}
