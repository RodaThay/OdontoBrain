import type { StaffPermissions } from "./clinic-access";
import type { PlanTier } from "./plans";
import type { MemberRole } from "@/types/database";

export type ClinicSession = {
  userId: string;
  fullName: string;
  memberRole: MemberRole;
  permissions: StaffPermissions;
  clinicId: string;
  clinicName: string;
  plan: PlanTier;
  verification: "pending" | "verified";
};
