import { PrismaClient } from "@prisma/client";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run admin:promote -- member@example.com");

  const prisma = new PrismaClient();
  try {
    const result = await prisma.user.updateMany({
      where: { email },
      data: { role: "ADMIN" },
    });
    if (result.count !== 1) throw new Error(`Expected one account for ${email}; updated ${result.count}.`);
    console.log(`Administrator role granted to ${email}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
