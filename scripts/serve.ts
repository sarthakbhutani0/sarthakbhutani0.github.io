/** Shows the finished site at http://localhost:4173, behaving like GitHub Pages. Run a build first. */
import path from "node:path";
import { servePages } from "./lib/pages-server.ts";

const port = Number(process.env.PORT ?? 4173);
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
await servePages(path.resolve(import.meta.dirname, "../out"), port, basePath);
console.log(`Serving out/ at http://localhost:${port}${basePath}/`);
