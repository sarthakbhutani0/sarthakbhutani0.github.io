/**
 * Serves out/ the way GitHub Pages does: under the base path, folders with a trailing
 * slash, and 404.html with status 404 for everything else.
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".pdf": "application/pdf",
};

const isFile = (file: string) => stat(file).then((s) => s.isFile(), () => false);

export async function servePages(root: string, port: number, basePath = ""): Promise<Server> {
  const server = createServer(async (request, response) => {
    const send = (status: number, file: string) => {
      response.writeHead(status, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
      createReadStream(file).pipe(response);
    };
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const inside = pathname === basePath || pathname.startsWith(`${basePath}/`);
    let file;
    try {
      file = path.join(root, path.normalize(decodeURIComponent(pathname.slice(basePath.length))));
    } catch {
      // A percent sign with nothing sensible after it.
      return response.writeHead(400).end();
    }
    if (inside && file.startsWith(root)) {
      if (pathname.endsWith("/") && (await isFile(path.join(file, "index.html")))) return send(200, path.join(file, "index.html"));
      if (await isFile(file)) return send(200, file);
      if (await isFile(`${file}.html`)) return send(200, `${file}.html`);
      if (await isFile(path.join(file, "index.html"))) {
        response.writeHead(301, { location: `${pathname}/` });
        return response.end();
      }
    }
    send(404, path.join(root, "404.html"));
  });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  return server;
}
