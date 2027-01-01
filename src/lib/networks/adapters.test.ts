import { afterEach, describe, expect, it, vi } from "vitest";
import { networkAdapters } from "./index";

const mockSecrets = {
  CPX: "MOCK_CPX_SECRET",
  AYET: "MOCK_AYET_SECRET",
  LOOTABLY: "MOCK_LOOTABLY_SECRET",
  BITLABS: "MOCK_BITLABS_SECRET",
} as const;

const originalSecrets = Object.fromEntries(
  Object.values(mockSecrets).map((name) => [name, process.env[name]]),
);
const originalMockToggle = process.env.MOCK_NETWORKS_ENABLED;

afterEach(() => {
  vi.unstubAllEnvs();
  for (const [name, value] of Object.entries(originalSecrets)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  if (originalMockToggle === undefined) delete process.env.MOCK_NETWORKS_ENABLED;
  else process.env.MOCK_NETWORKS_ENABLED = originalMockToggle;
});

describe("mock network activation", () => {
  it("enables each mock only when its secret exists and never in production", () => {
    vi.stubEnv("NODE_ENV", "test");
    for (const [provider, secretName] of Object.entries(mockSecrets) as [keyof typeof mockSecrets, string][]) {
      delete process.env[secretName];
      expect(networkAdapters[provider].enabled()).toBe(false);
      process.env[secretName] = "test-only-secret";
      expect(networkAdapters[provider].enabled()).toBe(true);
    }

    vi.stubEnv("NODE_ENV", "production");
    expect(Object.values(networkAdapters).every((adapter) => !adapter.enabled())).toBe(true);

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("MOCK_NETWORKS_ENABLED", "false");
    expect(Object.values(networkAdapters).every((adapter) => !adapter.enabled())).toBe(true);
  });
});
