import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/auth";
import {
  normalizeEmail,
  SubscribeConfigError,
  subscribeEmail,
} from "@/lib/resend";

export async function POST(request: Request) {
  if (!(await verifySameOrigin())) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const verification = await checkBotId();
  if (verification.isBot) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  let rawPayload: unknown;
  try {
    rawPayload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 },
    );
  }

  if (
    typeof rawPayload !== "object" ||
    rawPayload === null ||
    Array.isArray(rawPayload)
  ) {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 },
    );
  }

  const email = normalizeEmail((rawPayload as Record<string, unknown>).email);
  if (!email) {
    return NextResponse.json(
      { error: "Please enter a valid email." },
      { status: 400 },
    );
  }

  try {
    await subscribeEmail(email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SubscribeConfigError) {
      return NextResponse.json(
        { error: "Subscriptions are temporarily unavailable." },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 502 },
    );
  }
}
