import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

function assertDevelopmentDatabaseTarget() {
  if (process.env.TEST_COINS_ENABLED !== "true") {
    throw new Error("Test coin grants require TEST_COINS_ENABLED=true.");
  }
  if (
    process.env.NODE_ENV === "production" ||
    process.env.RENDER ||
    process.env.RENDER_SERVICE_ID ||
    process.env.VERCEL
  ) {
    throw new Error("Test coin grants are disabled in production and hosted deployments.");
  }

  const rawDatabaseUrl = process.env.DATABASE_URL;
  if (!rawDatabaseUrl) throw new Error("DATABASE_URL is not set.");

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(rawDatabaseUrl);
  } catch {
    throw new Error("DATABASE_URL is invalid; refusing to grant test coins.");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
  if (
    !localHosts.has(databaseUrl.hostname) ||
    databaseUrl.port !== "5432" ||
    databaseName !== "gscreen" ||
    decodeURIComponent(databaseUrl.username) !== "gscreen"
  ) {
    throw new Error("Test coin grants require the local gscreen database at 127.0.0.1:5432.");
  }
}

async function main() {
  assertDevelopmentDatabaseTarget();

  const email = "doctordiet78f@gmail.com";
  if (process.argv[2]) throw new Error("This development-only grant is fixed to doctordiet78f@gmail.com; do not pass an account argument.");

  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (!user) throw new Error(`No signup account found for ${email}. Sign up in the local preview, then retry.`);

      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { suspendedAt: true },
      });
      if (currentUser?.suspendedAt) throw new Error("Cannot grant test coins to a suspended account.");
      const reference = `dev-test-grant:10000:${user.id}`;
      const previousGrant = await tx.walletEntry.findUnique({ where: { reference } });
      if (previousGrant) throw new Error(`The 10,000 test-coin grant was already used for ${email}.`);

      await tx.walletEntry.create({
        data: {
          userId: user.id,
          type: "ADMIN_ADJUSTMENT",
          status: "AVAILABLE",
          amountCoins: 10_000,
          reference,
          description: "One-time development test-coin grant",
        },
      });
    });
    console.log(`Granted 10,000 available test coins to ${email}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
