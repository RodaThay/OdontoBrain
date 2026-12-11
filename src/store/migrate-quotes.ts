import { clinicDate, shiftDate } from "@/lib/demo-format";
import { newPanoramicPlan, type Specialty } from "@/lib/quotes";
import { defaultPricing } from "@/lib/calculations/pricing";
import type { Clinic, DemoData, LabStatus, Quote, QuoteStatus } from "./demo-data";
import { clinicDetails, demoCashEntries, demoDentistCros, demoDentistRooms, demoPatientContacts, demoReceivableDetails, demoStockCosts } from "./operations-seed";
import { migrateFixedCosts, migrateProcedures } from "./pricing-seed";

type LegacyQuote = Pick<Quote, "id" | "patientId"> & {
  status: Exclude<QuoteStatus, "lost">;
  items: { procedureId: string; quantity: number; unitPrice: number }[];
};

type StoredDemo = Omit<DemoData, "quotes" | "procedures" | "clinic"> & {
  quotes: (Quote | LegacyQuote)[];
  procedures: Parameters<typeof migrateProcedures>[0];
  clinic: Omit<Clinic, "pricing" | "fixedCosts"> & { pricing?: Clinic["pricing"]; fixedCosts: Parameters<typeof migrateFixedCosts>[0] };
};

export function migrateDemoData(data: StoredDemo): DemoData {
  const defaults: Record<string, { dentistId: string; specialty: Specialty; region: string }> = {
    "OB-1024": { dentistId: "laura", specialty: "Prótese", region: "14, 15" },
    "OB-1025": { dentistId: "rafael", specialty: "Cirurgia", region: "35, 36" },
    "OB-1026": { dentistId: "camila", specialty: "Dentística", region: "Boca inteira" },
  };

  const quotes = data.quotes.map((quote): Quote => {
    if ("panoramic" in quote) return quote;

    const preset = defaults[quote.id];
    const date = data.appointments.find((item) => item.patientId === quote.patientId)?.date;
    return {
      ...quote,
      dentistId: preset?.dentistId ?? data.dentists[0].id,
      followUp: date && quote.status !== "approved" ? shiftDate(date, 3) : "",
      panoramic: newPanoramicPlan(),
      items: quote.items.map((item, index) => {
        const name = data.procedures.find(({ id }) => id === item.procedureId)?.name ?? "Procedimento";
        return {
          id: `${quote.id}-${index + 1}`,
          phase: index + 1,
          specialty: item.procedureId === "coroa" ? "Prótese" : preset?.specialty ?? "Dentística",
          procedure: item.quantity === 1 ? name : `${name} × ${item.quantity}`,
          region: preset?.region ?? "",
          amount: item.unitPrice * item.quantity,
          notes: "",
        };
      }),
    };
  });

  const labStatuses: Record<string, LabStatus> = { "Em produção": "inProgress", Pronto: "received", inProgress: "inProgress", late: "late", received: "received", delivered: "delivered" };
  const reception = { id: "recepcao", name: "Lívia Santos", email: "recepcao@odontobrain.example" };
  const legacyStaff = data.assistants ?? [reception];
  return {
    ...data,
    quotes,
    procedures: data.clinic.pricing ? data.procedures as DemoData["procedures"] : migrateProcedures(data.procedures),
    appointments: data.appointments.map((appointment) => appointment.procedureId === "placa" && !appointment.procedureName
      ? { ...appointment, procedureName: "Placa miorrelaxante" } : appointment),
    clinic: {
      ...clinicDetails, ...data.clinic,
      pricing: data.clinic.pricing ?? { ...defaultPricing, totalHours: data.clinic.hoursPerMonth || defaultPricing.totalHours },
      fixedCosts: data.clinic.pricing ? data.clinic.fixedCosts as Clinic["fixedCosts"] : migrateFixedCosts(data.clinic.fixedCosts),
    },
    dentists: data.dentists.map((dentist, index) => ({
      ...dentist,
      cro: dentist.cro ?? demoDentistCros[index] ?? "",
      email: dentist.email ?? `${dentist.id}@odontobrain.example`,
      room: dentist.room ?? demoDentistRooms[dentist.id]?.room,
      specialty: dentist.specialty ?? demoDentistRooms[dentist.id]?.specialty,
    })),
    assistants: data.secretaries ? data.assistants : legacyStaff.filter(({ id }) => id !== reception.id),
    secretaries: data.secretaries ?? legacyStaff.filter(({ id }) => id === reception.id),
    patients: data.patients.map((patient, index) => ({
      ...patient,
      phone: patient.phone ?? demoPatientContacts[index]?.phone ?? "",
      code: patient.code ?? demoPatientContacts[index]?.code ?? patient.id,
    })),
    cashEntries: data.cashEntries ?? demoCashEntries(clinicDate()),
    financialEntries: data.financialEntries.map((entry) => {
      const defaults = demoReceivableDetails(entry.id, entry.dueOn);
      const dentistId = quotes.find(({ id }) => id === entry.quoteId)?.dentistId ?? defaults.dentistId;
      return { ...defaults, dentistId, ...entry };
    }),
    inventory: data.inventory.map((item, index) => ({ ...item, unitCost: item.unitCost ?? demoStockCosts[index] ?? 0 })),
    labJobs: data.labJobs.map((job) => ({ ...job, status: labStatuses[job.status] ?? "inProgress" })),
  };
}
