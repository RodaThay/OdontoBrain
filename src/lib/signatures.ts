import { clinicDate } from "@/lib/demo-format";

export type SignaturePoint = [x: number, y: number];
export type SignatureStroke = SignaturePoint[];
export type Signatures = { patient: SignatureStroke[]; dentist: SignatureStroke[]; date: string };
export type DocumentDraft = { fields: Record<string, string>; date: string; signatures: Signatures };

export function blankSignatures(): Signatures {
  return { patient: [], dentist: [], date: clinicDate() };
}
