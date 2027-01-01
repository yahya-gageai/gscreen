import { PrismaClient } from "@prisma/client";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run admin:promote -- member@example.com");
  process.exitCode = 1;
} else {
  const prisma = new PrismaClient();
  try {
    const result = await prisma.user.updateMany({
      where: { email },
      data: { role: "ADMIN" },
    });
    if (result.count !== 1) {
      console.error(`Expected one account for ${email}; updated ${result.count}.`);
      process.exitCode = 1;
    } else {
      console.log(`Administrator role granted to ${email}.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}
