import { CustomSelect, SelectOption } from "@/components/ui/CustomSelect";
import { appointmentStatuses, type Appointment, type AppointmentStatus } from "@/store/demo-data";

export const statusColors: Record<AppointmentStatus, string> = {
  scheduled: "bg-slate-100 text-slate-700",
  confirmed: "bg-teal-50 text-teal-800",
  waiting: "bg-amber-50 text-amber-800",
  inProgress: "bg-sky-50 text-sky-800",
  completed: "bg-emerald-50 text-emerald-800",
  noShow: "bg-red-50 text-red-700",
  canceled: "bg-slate-200 text-slate-700",
};

export function AppointmentStatusSelect({ appointment, patient, onChange }: {
  appointment: Appointment;
  patient: string;
  onChange: (status: AppointmentStatus) => void;
}) {
  return (
    <div className="relative w-fit">
      <CustomSelect aria-label={`Status da consulta de ${patient}`}
        className="[&>button]:min-h-7 [&>button]:rounded-full [&>button]:px-2.5 [&>button]:py-0.5 [&>button]:text-xs"
        value={appointment.status} onValueChange={(value) => onChange(value as AppointmentStatus)}>
        {Object.entries(appointmentStatuses).map(([value, label]) => (
          <SelectOption key={value} value={value}>{label}</SelectOption>
        ))}
      </CustomSelect>
    </div>
  );
}
