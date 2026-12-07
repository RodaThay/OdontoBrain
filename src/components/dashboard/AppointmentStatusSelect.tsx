import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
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
      <select aria-label={`Status da consulta de ${patient}`}
        className={cn("h-7 cursor-pointer appearance-none rounded-full py-0.5 pr-6 pl-2.5 text-xs font-medium", statusColors[appointment.status])}
        value={appointment.status} onChange={(event) => onChange(event.target.value as AppointmentStatus)}>
        {Object.entries(appointmentStatuses).map(([value, label]) => (
          <option key={value} value={value} className="bg-white text-slate-800">{label}</option>
        ))}
      </select>
      <ChevronDown size={12} strokeWidth={1.75} aria-hidden="true" className="pointer-events-none absolute top-2 right-2" />
    </div>
  );
}
