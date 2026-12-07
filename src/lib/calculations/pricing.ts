type PricingInputs = {
  duration: number;
  material: number;
  laboratory: number;
  taxes: number;
  cardFee: number;
  commission: number;
  margin: number;
};

function roundPriceUp(amount: number): number {
  return Math.ceil(Number((amount * 100).toFixed(8))) / 100;
}

export function calculateProcedurePrice(inputs: PricingInputs, costPerMinute: number | null) {
  const fees = (inputs.taxes + inputs.cardFee + inputs.commission) / 100;
  const margin = inputs.margin / 100;

  if (costPerMinute === null || inputs.duration <= 0 || fees >= 1) {
    return { minimum: null, suggested: null, profit: null };
  }

  const cost = inputs.duration * costPerMinute + inputs.material + inputs.laboratory;
  const minimum = roundPriceUp(cost / (1 - fees));

  if (fees + margin >= 1) return { minimum, suggested: null, profit: null };

  const suggested = roundPriceUp(cost / (1 - fees - margin));
  const profit = (suggested * (1 - fees)) - cost;

  return { minimum, suggested, profit };
}
