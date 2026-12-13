import type { PlanTier } from "@/lib/plans";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type MemberRole = "owner" | "dentist" | "assistant" | "secretary";
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type Scoped = { id: string; clinic_id: string };

export type Database = {
  public: {
    Tables: {
      clinics: Table<{
        id: string; name: string; plan_tier: PlanTier; verification_status: "pending" | "verified";
        document_number: string; clinic_hour_cost: number; workspace_version: number; created_at: string;
      }>;
      profiles: Table<Scoped & {
        full_name: string; role: MemberRole; role_label: string; active: boolean; email: string | null; permissions: Json;
        specialty: string | null; room: string | null; commission: number; cro: string | null; created_at: string;
      }>;
      patients: Table<Scoped & {
        full_name: string; phone: string; birth_date: string | null; last_cleaning_date: string | null;
        whatsapp_opt_in: boolean; notes: string; code: string; odontogram: Json; created_at: string;
      }>;
      budgets: Table<Scoped & {
        patient_id: string; dentist_id: string; title: string; panoramic_image_url: string | null;
        overlays_json: Json; total_amount: number; status: "draft" | "sent" | "approved"; is_academic: boolean; created_at: string;
      }>;
      appointments: Table<Scoped & {
        patient_id: string; dentist_id: string; procedure_name: string; procedure_id: string; scheduled_at: string;
        duration: number; chair: number; status: "scheduled" | "confirmed" | "waiting" | "inProgress" | "completed" | "noShow" | "canceled"; reminder_sent: boolean;
      }>;
      transactions: Table<Scoped & {
        type: "income" | "expense"; category: string; description: string; amount: number; due_date: string; paid_at: string | null;
        patient_id: string | null; budget_id: string | null; details: Json;
      }>;
      whatsapp_queue: Table<Scoped & { patient_name: string; category: string; scheduled_for: string; status: "pending" | "processing" | "sent" | "failed"; failure: string | null; error_message: string | null }>;
      whatsapp_automations: Table<Scoped & {
        instance_name: string; connection_status: "disconnected" | "connected"; enable_6m_recall: boolean;
        enable_holidays: boolean; enable_birthday: boolean; recall_template: string; holiday_template: string; birthday_template: string;
        cooldown_minutes: number; message_variations: Json; special_dates: Json; next_send_at: string | null;
      }>;
      clinic_workspace: Table<{ clinic_id: string; area: string; payload: Json }>;
    };
    Views: Record<never, never>;
    Functions: {
      whatsapp_worker_instances: { Args: { requested_clinic: string | null }; Returns: { clinic_id: string; instance_name: string }[] };
      whatsapp_update_instance: { Args: { tenant: string; previous_name: string; new_name: string; connected: boolean }; Returns: boolean };
      whatsapp_reserve_test: { Args: { tenant: string; instance: string }; Returns: boolean };
      whatsapp_enqueue_worker: { Args: { tenant: string; instance: string; simulate: boolean }; Returns: number };
      save_whatsapp_preferences: { Args: { preferences: Json }; Returns: undefined };
      whatsapp_enqueue: { Args: { simulate: boolean }; Returns: { patient_name: string; category: string; scheduled_for: string }[] };
      whatsapp_claim: { Args: { tenant: string; instance: string }; Returns: { id: string; number: string; message: string }[] };
      whatsapp_finish: { Args: { job: string; delivered: boolean; reason: string }; Returns: undefined };
      odontobrain_schema_ready: { Args: Record<PropertyKey, never>; Returns: boolean };
      save_clinic_workspace: { Args: { expected_version: number; patch: Json }; Returns: number };
      create_clinic_invite: { Args: { invited_role: MemberRole }; Returns: string };
      read_agenda_patients: { Args: Record<PropertyKey, never>; Returns: { id: string; full_name: string }[] };
      read_clinic_collaboration: { Args: Record<PropertyKey, never>; Returns: Json };
      edit_clinic_member: { Args: { member_id: string; display_name: string; specialty_name: string; room_name: string; share: number; deactivate?: boolean; access_patch?: Json; new_role?: MemberRole }; Returns: undefined };
    };
    Enums: {
      plan_tier: PlanTier;
      verification_status: "pending" | "verified";
      clinic_role: MemberRole;
      budget_status: "draft" | "sent" | "approved";
      transaction_type: "income" | "expense";
      whatsapp_connection: "disconnected" | "connected";
      appointment_status: Database["public"]["Tables"]["appointments"]["Row"]["status"];
    };
    CompositeTypes: Record<never, never>;
  };
};

export type Row<Name extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][Name]["Row"];
