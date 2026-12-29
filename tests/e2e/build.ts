/**
 * Builds the site for the browser tests. Its pages have to show what the tests start from, so
 * that goes into the local database for the length of the build. What was in there comes back.
 */
import { execFileSync } from "node:child_process";
import { remember, sql } from "../stack.ts";
import { seed } from "./starter.ts";

const putBack = await remember();
try {
  await sql`select public.import_content(${sql.json(seed)})`;
  execFileSync("npm", ["run", "build"], { stdio: "inherit" });
} finally {
  await putBack();
  await sql.end();
}
