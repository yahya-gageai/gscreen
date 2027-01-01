import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { withdrawalsEnabled } from "@/lib/withdrawals/config";
import {
  reviewWithdrawal,
  WithdrawalAlreadyReviewedError,
  WithdrawalsDisabledError,
  WithdrawalNotFoundError,
  WithdrawalRuleError,
} from "@/lib/withdrawals/service";

const reviewSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("approve"),
    paymentReference: z.string().trim().min(1).max(150),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    decision: z.literal("reject"),
    reason: z.string().trim().min(3).max(500),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ withdrawalId: string }> },
) {
  const admin = await getCurrentUser();
  if (!admin) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (admin.role !== "ADMIN") return NextResponse.json({ error: "Admin access is required." }, { status: 403 });
  if (!withdrawalsEnabled()) {
    return NextResponse.json({ error: "Withdrawals are currently disabled." }, { status: 503 });
  }

  try {
    const body = reviewSchema.parse(await request.json());
    const { withdrawalId } = await context.params;
    const withdrawal = await reviewWithdrawal(admin.id, withdrawalId, body);
    return NextResponse.json({ withdrawal });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Check the review decision and required details." }, { status: 400 });
    }
    if (error instanceof WithdrawalRuleError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof WithdrawalsDisabledError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof WithdrawalNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof WithdrawalAlreadyReviewedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
