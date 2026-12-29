/**
 * Makes sure it really is Supabase's server before the database password goes there. An
 * encrypted connection keeps others from listening in, but it doesn't say who's at the end of it.
 */
import { once } from "node:events";
import { readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";

/** Supabase signs its database servers' certificates itself. The public authorities count too, in case that ever changes. */
export const trusted = () => [readFileSync(path.resolve(import.meta.dirname, "../../supabase/certificates.pem"), "utf8"), ...tls.getCACertificates("default")];

/** The copy on your own computer has no certificate, and needs none. */
export const isLocal = (address: string) => ["localhost", "127.0.0.1"].includes(new URL(address).hostname);

/** How Postgres is asked for an encrypted connection, before anything else is said. */
const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]);
const YES = "S".charCodeAt(0);

export type Introduction = { proven: true } | { proven: false; answered: boolean; reason: string };

/** Says hello the way Postgres does, looks at the certificate and leaves. No name or password is sent. */
export async function introduction(address: string, authorities = trusted(), patience = 20_000): Promise<Introduction> {
  const { hostname, port } = new URL(address);
  let answered = false;
  const socket = net.connect({ host: hostname, port: Number(port || 5432) });
  socket.setTimeout(patience, () => socket.destroy(new Error("it took too long")));
  try {
    await once(socket, "connect");
    socket.write(SSL_REQUEST);
    const [answer] = (await once(socket, "data")) as [Buffer];
    answered = true;
    if (answer[0] !== YES) throw new Error("it doesn't offer encryption");
    const secure = tls.connect({ socket, servername: hostname, ca: authorities });
    await once(secure, "secureConnect");
    secure.destroy();
    return { proven: true };
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    return { proven: false, answered, reason: code ?? message };
  } finally {
    socket.destroy();
  }
}
