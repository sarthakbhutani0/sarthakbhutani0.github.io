import { NextResponse } from "next/server";
import { textBlocksUpdateSchema } from "@/lib/schema";
import { updateTextBlocks } from "@/lib/data";

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = textBlocksUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  await updateTextBlocks(parsed.data);
  return NextResponse.json({ ok: true });
}
