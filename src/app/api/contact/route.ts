import { NextResponse } from "next/server";
import { contactInputSchema } from "@/lib/schema";
import { addMessage } from "@/lib/data";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  if (!rateLimit(`contact:${clientIp(req)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many messages sent. Please try again later." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = contactInputSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first?.message ?? "Invalid submission." },
      { status: 400 }
    );
  }

  // Honeypot: bots fill in the hidden "company" field. Pretend success.
  if (parsed.data.company) {
    return NextResponse.json({ ok: true });
  }

  await addMessage(parsed.data);
  return NextResponse.json({ ok: true });
}
