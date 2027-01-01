import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { NetworkProvider } from "@prisma/client";
import { splitNetRevenueCents } from "@/lib/reward-policy";

const identifier = z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/);

const mockPostbackSchema = z.discriminatedUnion("action", [
  z.object({
    eventId: identifier,
    transactionId: identifier,
    action: z.literal("credit"),
    userId: z.string().min(1).max(64),
    netRevenueCents: z.number().int().min(1).max(Math.floor(2_147_483_647 / 7)),
  }).strict(),
  z.object({
    eventId: identifier,
    transactionId: identifier,
    action: z.literal("reversal"),
  }).strict(),
]);

export type MockPostback = z.infer<typeof mockPostbackSchema>;

export type MockNetworkAdapter = {
  provider: NetworkProvider;
  enabled(): boolean;
  verify(rawBody: string, signature: string | null): boolean;
  parse(rawBody: string): MockPostback;
};

export function signMockPostback(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

export function verifyMockSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature ?? "")) return false;
  const expected = Buffer.from(signMockPostback(rawBody, secret), "hex");
  const received = Buffer.from(signature!, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function createMockAdapter(provider: NetworkProvider, secretName: string): MockNetworkAdapter {
  function getSecret() {
    const secret = process.env[secretName];
    return secret?.trim() || null;
  }

  return {
    provider,
    enabled: () =>
      process.env.NODE_ENV !== "production" &&
      process.env.MOCK_NETWORKS_ENABLED !== "false" &&
      getSecret() !== null,
    verify: (rawBody, signature) => {
      const secret = getSecret();
      return secret !== null && verifyMockSignature(rawBody, signature, secret);
    },
    parse: (rawBody) => mockPostbackSchema.parse(JSON.parse(rawBody)),
  };
}

export { splitNetRevenueCents };
