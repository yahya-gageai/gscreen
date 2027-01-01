import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const signupSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(72),
  referralCode: z.string().trim().max(64).optional(),
});

export async function POST(request: Request) {
  const parsed = signupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and a password of at least 12 characters." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const referralCode = randomBytes(12).toString("hex");

  try {
    const user = await prisma.$transaction(async (tx) => {
      const referrer = parsed.data.referralCode
        ? await tx.user.findUnique({ where: { referralCode: parsed.data.referralCode } })
        : null;
      if (parsed.data.referralCode && !referrer) throw new Error("INVALID_REFERRAL");

      return tx.user.create({
        data: {
          email,
          name: parsed.data.name || null,
          passwordHash,
          referralCode,
          referredById: referrer?.id,
        },
        select: { id: true },
      });
    });
    await createSession(user.id);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_REFERRAL") {
      return NextResponse.json({ error: "That referral code is not valid." }, { status: 400 });
    }
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    }
    throw error;
  }
}
