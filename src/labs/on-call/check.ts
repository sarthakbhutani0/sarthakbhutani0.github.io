/** Finds what's wrong with a drill's script before anyone gets stuck in it. */
import type { DrillScript } from "../../lib/content/schema.ts";
import { find, FIXED, normalise, play, suggestions } from "./engine.ts";

/** One sentence for each problem. An empty list means people can finish it. */
export function problemsIn(script: DrillScript): string[] {
  const problems: string[] = [];
  const switchedOn = new Set(script.commands.flatMap((command) => command.sets ?? []));

  if (!switchedOn.has(FIXED)) problems.push(`Nothing ends the drill. One command has to switch on “${FIXED}”.`);

  let flags: ReadonlySet<string> = new Set();
  let stuck = false;
  for (const [i, step] of script.solution.entries()) {
    if (!find(script, flags, normalise(step))) {
      problems.push(`Step ${i + 1} of the solution, “${step}”, isn't something the machine understands at that point.`);
      stuck = true;
      break;
    }
    flags = play(script, flags, step).flags;
  }
  if (!stuck && script.solution.length > 0 && switchedOn.has(FIXED) && !flags.has(FIXED)) problems.push("The machine is still broken after the last step of the solution.");
  if (script.solution.length === 0) problems.push("Write down the commands that solve it, one on each line.");

  const wanted = new Set(script.commands.flatMap((command) => [...(command.when ?? []), ...(command.offer_when ?? [])]).map((name) => name.replace(/^!/, "")));
  for (const name of wanted) if (!switchedOn.has(name)) problems.push(`Something waits for “${name}”, and no command switches it on.`);

  const first = suggestions(script, new Set()).length;
  if (first === 0) problems.push("There's no button to start with. Give at least one command a label, for people who don't know what to type.");
  if (first > 4) problems.push(`It starts with ${first} buttons. More than four don't fit on a phone, so make some of them wait for something.`);
  return problems;
}
