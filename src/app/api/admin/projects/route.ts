import { NextResponse } from "next/server";
import { projectInputSchema } from "@/lib/schema";
import { createProject, getAllProjects } from "@/lib/data";

export async function GET() {
  return NextResponse.json({ projects: await getAllProjects() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = projectInputSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: `${first?.path.join(".")}: ${first?.message}` },
      { status: 400 }
    );
  }
  const project = await createProject(parsed.data);
  return NextResponse.json({ project }, { status: 201 });
}
