import { NextResponse } from "next/server";
import { z } from "zod";
import { reorderMedia } from "@/lib/data";

const schema = z.object({ ids: z.array(z.string()).max(1000) });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  await reorderMedia(parsed.data.ids);
  return NextResponse.json({ ok: true });
}
