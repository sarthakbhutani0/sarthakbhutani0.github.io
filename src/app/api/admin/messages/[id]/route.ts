import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteMessage, setMessageRead } from "@/lib/data";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({ read: z.boolean() });

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const ok = await setMessageRead(id, parsed.data.read);
  if (!ok) {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const removed = await deleteMessage(id);
  if (!removed) {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
