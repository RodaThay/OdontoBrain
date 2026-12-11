export function calculateClinicalHour(fixedCosts: number, totalHours: number, idleRate: number, evaluationRate: number) {
  const usefulHours = totalHours * (1 - idleRate / 100);
  const baseHour = fixedCosts / usefulHours;
  const realHour = baseHour * (1 + evaluationRate / 100);
  return { usefulHours, baseHour, realHour, costPerMinute: realHour / 60 };
}
