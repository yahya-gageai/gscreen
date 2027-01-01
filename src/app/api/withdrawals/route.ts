import { PayoutMethod } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { withdrawalsEnabled } from "@/lib/withdrawals/config";
import {
  createWithdrawalRequest,
  WithdrawalsDisabledError,
  WithdrawalRuleError,
} from "@/lib/withdrawals/service";

const requestSchema = z.object({
  amountCoins: z.number().int(),
  method: z.nativeEnum(PayoutMethod),
  payoutDetails: z.string().trim().min(4).max(200),
});

export async function POST(request: Request) {
  if (!withdrawalsEnabled()) {
    return NextResponse.json({ error: "Withdrawals are currently disabled." }, { status: 503 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to request a withdrawal." }, { status: 401 });

  try {
    const body = requestSchema.parse(await request.json());
    const withdrawal = await createWithdrawalRequest(user.id, body);
    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Check the amount, payout method, and payout details." }, { status: 400 });
    }
    if (error instanceof WithdrawalRuleError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof WithdrawalsDisabledError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}
