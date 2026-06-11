import { NextResponse } from "next/server";
import { customPageInputSchema } from "@/lib/schema";
import { createPage, getPages } from "@/lib/data";

export async function GET() {
  return NextResponse.json({ pages: await getPages() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = customPageInputSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: `${first?.path.join(".")}: ${first?.message}` },
      { status: 400 }
    );
  }
  const page = await createPage(parsed.data);
  return NextResponse.json({ page }, { status: 201 });
}
