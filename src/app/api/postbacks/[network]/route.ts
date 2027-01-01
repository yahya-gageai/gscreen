import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { networkAdapters } from "@/lib/networks";
import { PostbackConflictError, PostbackNotFoundError, PostbackUserSuspendedError, processMockPostback } from "@/lib/networks/postback-service";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ network: string }> }) {
  const { network } = await context.params;
  const adapter = networkAdapters[network.toUpperCase() as keyof typeof networkAdapters];
  if (process.env.NODE_ENV === "production" || !adapter?.enabled()) {
    return NextResponse.json({ error: "Mock network is disabled." }, { status: 404 });
  }

  const rawBody = await request.text();
  if (rawBody.length > 16_384) return NextResponse.json({ error: "Postback body is too large." }, { status: 413 });
  if (!adapter.verify(rawBody, request.headers.get("x-mock-signature"))) {
    return NextResponse.json({ error: "Invalid mock postback signature." }, { status: 401 });
  }

  try {
    const event = adapter.parse(rawBody);
    const result = await processMockPostback(adapter.provider, event);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid mock postback payload." }, { status: 400 });
    }
    if (error instanceof PostbackNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof PostbackUserSuspendedError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof PostbackConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
