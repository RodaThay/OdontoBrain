export const panoramicBucket = "panoramic-exams";
export const clinicDocumentsBucket = "clinic-documents";
export const panoramicUrlLifetime = 3600;
export const documentUrlLifetime = 60;

export function isClinicObjectPath(path: unknown, clinicId: string) {
  if (typeof path !== "string" || /[%]/.test(path)) return false;
  const parts = path.split("/");
  return parts.length > 1 && parts[0] === clinicId &&
    parts.slice(1).every((part) => part.length > 0 && part !== "." && part !== ".." && !part.includes("\\"));
}
