/** Runs once around all browser tests, so they leave the local content the way they found it. */
import { remember, sql } from "../stack.ts";

export default async function around() {
  const putBack = await remember();
  return async () => {
    await putBack();
    await sql.end();
  };
}
