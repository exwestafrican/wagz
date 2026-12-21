export function formatRideRequestFare(
  amount: string,
  currency: string,
): string {
  const numericAmount = Number(amount);
  const hasKobo = Math.round(numericAmount * 100) % 100 !== 0;
  const formattedAmount = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: hasKobo ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(numericAmount);

  if (currency === 'NGN') {
    return `₦${formattedAmount}`;
  }

  return `${currency} ${formattedAmount}`;
}

export function formatPassengerSummary(
  numberOfPassengers: number,
  hasReturnJourney: boolean,
): string {
  const passengerLabel =
    numberOfPassengers === 1
      ? '1 passenger'
      : `${numberOfPassengers} passengers`;
  const journeyLabel = hasReturnJourney ? 'both journeys' : 'one journey';
  return `${passengerLabel} · ${journeyLabel}`;
}
