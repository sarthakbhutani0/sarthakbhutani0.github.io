import { NextResponse } from "next/server";
import { siteConfigUpdateSchema } from "@/lib/schema";
import { updateSiteConfig } from "@/lib/data";

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = siteConfigUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: `${first?.path.join(".")}: ${first?.message}` },
      { status: 400 }
    );
  }
  const config = await updateSiteConfig(parsed.data);
  return NextResponse.json({ config });
}
