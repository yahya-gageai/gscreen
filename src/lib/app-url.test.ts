import { describe, expect, it } from "vitest";
import { getAppUrl } from "./app-url";

describe("application URL", () => {
  it("prefers APP_URL when configured", () => {
    expect(getAppUrl("https://custom.example", "https://service.onrender.com")?.origin)
      .toBe("https://custom.example");
  });

  it("falls back to Render's external URL", () => {
    expect(getAppUrl("", "https://service.onrender.com")?.origin)
      .toBe("https://service.onrender.com");
  });

  it("returns no base URL when neither variable is set", () => {
    expect(getAppUrl("", "")).toBeUndefined();
  });
});
