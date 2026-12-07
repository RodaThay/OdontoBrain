export function calculateClinicalHour(fixedCosts: number, hoursPerMonth: number, chairs: number) {
  const capacity = hoursPerMonth * chairs;
  if (capacity <= 0) return { capacity, costPerHour: null, costPerMinute: null };

  const costPerHour = fixedCosts / capacity;
  return { capacity, costPerHour, costPerMinute: costPerHour / 60 };
}
