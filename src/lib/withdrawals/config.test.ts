import { describe, expect, it } from "vitest";
import { withdrawalsEnabled } from "./config";

describe("withdrawal deployment switch", () => {
  it("keeps withdrawals off in production unless explicitly enabled", () => {
    expect(withdrawalsEnabled("production", "")).toBe(false);
    expect(withdrawalsEnabled("production", "false")).toBe(false);
    expect(withdrawalsEnabled("production", "true")).toBe(true);
  });

  it("keeps local development enabled unless explicitly disabled", () => {
    expect(withdrawalsEnabled("development", undefined)).toBe(true);
    expect(withdrawalsEnabled("development", "false")).toBe(false);
  });
});
