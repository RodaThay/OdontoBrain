export const aestheticTypes = {
  implant: "Implante Dentário",
  lenses: "Lentes de Contato Dental",
  veneers: "Facetas em Resina/Porcelana",
  whitening: "Clareamento",
  harmonization: "Harmonização Orofacial",
} as const;

export const aestheticStages = {
  planning: "Planejamento",
  mockup: "Mockup / Prova",
  progress: "Em Execução",
  finished: "Finalizado",
} as const;

export type AestheticType = keyof typeof aestheticTypes;
export type AestheticStage = keyof typeof aestheticStages;
export type AestheticPhoto = "before" | "after";

export type AestheticCaseDetails = {
  patientId: string;
  type: AestheticType;
  stage: AestheticStage;
  teeth: string;
  shade: string;
  material: string;
  value: number | null;
};

export type AestheticCase = AestheticCaseDetails & { id: string; photos: Partial<Record<AestheticPhoto, string>> };

export function demoAestheticCases(): AestheticCase[] {
  return [
    { id: "aesthetics-lenses", patientId: "mariana", type: "lenses", stage: "progress", teeth: "13–23", shade: "BL2", material: "Dissilicato de lítio", value: 8400, photos: {} },
    { id: "aesthetics-implant", patientId: "ricardo", type: "implant", stage: "planning", teeth: "36", shade: "A2", material: "Titânio", value: 5900, photos: {} },
    { id: "aesthetics-veneers", patientId: "patricia", type: "veneers", stage: "mockup", teeth: "11, 12, 21, 22", shade: "A1", material: "Resina composta", value: 4600, photos: {} },
  ];
}
