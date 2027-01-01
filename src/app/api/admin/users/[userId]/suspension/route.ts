import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  setUserSuspended,
  UserSuspensionConflictError,
  UserSuspensionNotFoundError,
  UserSuspensionRuleError,
} from "@/lib/users/suspension-service";

const suspensionSchema = z.object({ suspended: z.boolean() });

export async function POST(request: Request, context: { params: Promise<{ userId: string }> }) {
  const admin = await getCurrentUser();
  if (!admin) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (admin.role !== "ADMIN") return NextResponse.json({ error: "Admin access is required." }, { status: 403 });

  try {
    const body = suspensionSchema.parse(await request.json());
    const { userId } = await context.params;
    const user = await setUserSuspended(admin.id, userId, body.suspended);
    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Choose a valid account status." }, { status: 400 });
    }
    if (error instanceof UserSuspensionNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof UserSuspensionConflictError || error instanceof UserSuspensionRuleError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}