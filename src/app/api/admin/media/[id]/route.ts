import { NextResponse } from "next/server";
import { mediaUpdateSchema } from "@/lib/schema";
import { deleteMedia, updateMediaAlt } from "@/lib/data";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = mediaUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const asset = await updateMediaAlt(id, parsed.data.alt ?? "");
  if (!asset) {
    return NextResponse.json({ error: "Media not found." }, { status: 404 });
  }
  return NextResponse.json({ media: asset });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const removed = await deleteMedia(id);
  if (!removed) {
    return NextResponse.json({ error: "Media not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
