/**
 * The scripts that are written into the pages themselves. The build knows every kind there is.
 * Anything else would mean that something got past the cleaning of a text, and it mustn't be
 * approved just because it's in the page.
 */
import { themeScript } from "../../src/components/shell/theme.ts";

const NEXT = [
  // The data of the page, one long text at a time.
  /^self\.__next_f\.push\(\[1,"(?:[^"\\]|\\.)*"\]\)$/,
  /^\(self\.__next_f=self\.__next_f\|\|\[\]\)\.push\(\[0\]\)$/,
  // Which files to start with.
  /^\(globalThis\["TURBOPACK"\] \|\| \(globalThis\["TURBOPACK"\] = \[\]\)\)\.push\(\{"otherChunks":\[[^\]<]*\],"runtimeModuleIds":\[[\d,]*\]\}\);$/,
];

export const belongs = (code: string) => code === themeScript || NEXT.some((shape) => shape.test(code));
