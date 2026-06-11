import { NextResponse } from "next/server";
import { customPageInputSchema } from "@/lib/schema";
import { deletePage, updatePage } from "@/lib/data";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Params) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = customPageInputSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: `${first?.path.join(".")}: ${first?.message}` },
      { status: 400 }
    );
  }
  const page = await updatePage(id, parsed.data);
  if (!page) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }
  return NextResponse.json({ page });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const removed = await deletePage(id);
  if (!removed) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
