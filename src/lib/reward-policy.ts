export const COINS_PER_DOLLAR = 1_000;
export const MINIMUM_WITHDRAWAL_COINS = 3_000;
export const PENDING_DAYS_MIN = 30;
export const PENDING_DAYS_MAX = 45;
const MAX_NET_REVENUE_CENTS = Math.floor(Number.MAX_SAFE_INTEGER / 10);

export function splitNetRevenueCents(netRevenueCents: number, hasReferrer: boolean) {
  if (!Number.isSafeInteger(netRevenueCents) || netRevenueCents < 0 || netRevenueCents > MAX_NET_REVENUE_CENTS) {
    throw new RangeError("Net revenue must be a non-negative integer number of cents");
  }

  return {
    userCoins: netRevenueCents * 7,
    referrerCoins: hasReferrer ? netRevenueCents : 0,
    platformCoinsEquivalent: netRevenueCents * (hasReferrer ? 2 : 3),
  };
}
