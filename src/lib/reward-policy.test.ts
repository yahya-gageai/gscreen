import { describe, expect, it } from "vitest";
import { splitNetRevenueCents } from "./reward-policy";

describe("splitNetRevenueCents", () => {
  it("allocates 70/10/20 when a referred user earns", () => {
    expect(splitNetRevenueCents(100, true)).toEqual({
      userCoins: 700,
      referrerCoins: 100,
      platformCoinsEquivalent: 200,
    });
  });

  it("allocates the unused referral share to the platform when there is no referrer", () => {
    expect(splitNetRevenueCents(101, false)).toEqual({
      userCoins: 707,
      referrerCoins: 0,
      platformCoinsEquivalent: 303,
    });
  });

  it("rejects fractional and negative revenue amounts", () => {
    expect(() => splitNetRevenueCents(1.5, false)).toThrow(RangeError);
    expect(() => splitNetRevenueCents(-1, false)).toThrow(RangeError);
    expect(() => splitNetRevenueCents(Number.MAX_SAFE_INTEGER, false)).toThrow(RangeError);
  });
});
