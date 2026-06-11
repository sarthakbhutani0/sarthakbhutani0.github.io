import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR } from "@/lib/db";
import { addMediaRecord, getMedia } from "@/lib/data";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export async function GET() {
  return NextResponse.json({ media: await getMedia() });
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No files provided." }, { status: 400 });
  }
  if (files.length > 12) {
    return NextResponse.json({ error: "Upload at most 12 files at a time." }, { status: 400 });
  }

  for (const file of files) {
    if (!ALLOWED[file.type]) {
      return NextResponse.json(
        { error: `Unsupported file type "${file.type || "unknown"}" (${file.name}). Allowed: JPEG, PNG, WebP, GIF, AVIF.` },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `"${file.name}" is larger than 8 MB.` },
        { status: 400 }
      );
    }
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });

  const uploaded = [];
  for (const file of files) {
    const ext = ALLOWED[file.type];
    const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    const asset = await addMediaRecord({
      filename,
      originalName: file.name,
      url: `/media/${filename}`,
      mime: file.type,
      size: file.size,
      alt: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
    });
    uploaded.push(asset);
  }

  return NextResponse.json({ media: uploaded }, { status: 201 });
}
