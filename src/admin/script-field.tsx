"use client";

/** The editor for a drill's pretend machine, and a way to play what's in the form before saving it. */
import { useId, useMemo, useState } from "react";
import { Copy, Play, X } from "@/components/icons";
import { DrillTrial, type DrillText } from "@/components/labs/drill";
import { problemsIn } from "@/labs/on-call/check";
import type { Drill, DrillCommand, DrillScript } from "@/lib/content/schema";
import styles from "./admin.module.css";
import type { Values } from "./collections";
import { Dialog } from "./dialog";
import { AddButton, ChipsField, LinesField, moved, MoveButtons, tall } from "./fields";
import { Light } from "./screen";

export function ScriptField({ value, drill, onChange }: { value: DrillScript; drill: Values; onChange: (next: DrillScript) => void }) {
  const [trial, setTrial] = useState<DrillText | null>(null);
  // A new command opens by itself. The others stay shut, or the page would be endless.
  const [fresh, setFresh] = useState(-1);
  const problems = useMemo(() => problemsIn(value), [value]);
  const id = useId();
  const set = (changes: Partial<DrillScript>) => onChange({ ...value, ...changes });
  const { commands } = value;
  const edit = (index: number, command: DrillCommand) => set({ commands: commands.map((item, i) => (i === index ? command : item)) });
  const conditions = useMemo(() => [...new Set(commands.flatMap((command) => command.sets ?? []))].join(", "), [commands]);

  const play = async () => {
    const { renderMarkdown } = await import("@/lib/markdown");
    setTrial({ script: value, lesson: renderMarkdown(String(drill.lesson ?? "")).html });
  };

  return (
    <div className={styles.script}>
      <div className={styles.pair}>
        <label>
          What stands before the cursor
          <input type="text" className={styles.mono} value={value.prompt} maxLength={60} spellCheck={false} onChange={(e) => set({ prompt: e.target.value })} />
        </label>
        <label>
          What the graph on the pager shows
          <input type="text" value={value.metric} maxLength={60} onChange={(e) => set({ metric: e.target.value })} />
        </label>
      </div>

      <h2>What it understands</h2>
      <p className={styles.help}>
        The first command that fits what somebody types gives the answer, from top to bottom. A command can switch a condition on, and others can wait for it. The drill ends when <b>fixed</b> is on.
      </p>
      <ol className={styles.commands}>
        {commands.map((command, index) => (
          <li key={index}>
            <details open={index === fresh || undefined}>
              <summary>
                <code>{command.match[0] || "New command"}</code>
                {command.label && <span className={styles.tag}>{command.label}</span>}
                {command.when?.map((name) => (
                  <span key={name} className={styles.condition}>
                    {name.startsWith("!") ? `until ${name.slice(1)}` : `after ${name}`}
                  </span>
                ))}
                {command.sets?.map((name) => (
                  <span key={name} className={styles.condition} data-sets="">
                    {name}
                  </span>
                ))}
              </summary>
              <CommandFields command={command} onChange={(next) => edit(index, next)} known={conditions} />
              <div className={styles.cardHead}>
                <MoveButtons index={index} length={commands.length} name={command.match[0] ?? "command"} onMove={(to) => (setFresh(to), set({ commands: moved(commands, index, to) }))} />
                <button type="button" className={styles.textButton} onClick={() => (setFresh(index + 1), set({ commands: commands.toSpliced(index + 1, 0, structuredClone(command)) }))}>
                  <Copy size={16} aria-hidden="true" />
                  Copy
                </button>
                <button type="button" className={styles.textButton} disabled={commands.length <= 3} onClick={() => (setFresh(-1), set({ commands: commands.filter((_, i) => i !== index) }))}>
                  <X size={16} aria-hidden="true" />
                  Remove
                </button>
              </div>
            </details>
          </li>
        ))}
      </ol>
      <AddButton onClick={() => (setFresh(commands.length), set({ commands: [...commands, { match: [""], output: "" }] }))}>Add a command</AddButton>

      <div className={styles.pair}>
        <label htmlFor={`${id}-hints`}>
          Hints, one on each line, gentle first
          <LinesField value={value.hints} rows={4} onChange={(hints) => set({ hints })} shared={{ id: `${id}-hints` }} />
        </label>
        <label htmlFor={`${id}-solution`}>
          The commands that solve it, one on each line
          <LinesField value={value.solution} rows={4} mono onChange={(solution) => set({ solution })} shared={{ id: `${id}-solution` }} />
        </label>
      </div>

      <div className={styles.verdict} role="status">
        {problems.length === 0 ? (
          <p>
            <Light />
            It can be solved, by typing and with the buttons alone.
          </p>
        ) : (
          <ul>
            {problems.map((problem) => (
              <li key={problem}>
                <Light busy />
                {problem}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="button small" onClick={() => void play()}>
          <Play size={17} aria-hidden="true" />
          Play it
        </button>
      </div>
      {trial && (
        <Dialog title="Playing what's in the form" onClose={() => setTrial(null)} size="huge" dark>
          <DrillTrial drill={{ ...drill, title: drill.title || "Untitled" } as unknown as Drill} text={trial} />
        </Dialog>
      )}
    </div>
  );
}

type Conditions = "when" | "sets" | "clears" | "offer_when";

function CommandFields({ command, known, onChange }: { command: DrillCommand; known: string; onChange: (next: DrillCommand) => void }) {
  const id = useId();
  /** Leaves out what's empty, so the stored script stays as short as it can be. */
  const set = (changes: Partial<DrillCommand>) => {
    const next = { ...command, ...changes };
    for (const name of ["when", "sets", "clears", "offer_when"] as const) if (next[name]?.length === 0) delete next[name];
    for (const name of ["label", "aside"] as const) if (!next[name]) delete next[name];
    onChange(next);
  };
  const conditions = (name: Conditions, label: string) => (
    <div>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <ChipsField value={command[name] ?? []} onChange={(next) => set({ [name]: next })} shared={{ id: `${id}-${name}` }} label={label} placeholder={known ? `Such as ${known.split(", ")[0]}` : "A word, then Enter"} />
    </div>
  );

  return (
    <div className={styles.command}>
      <label htmlFor={`${id}-match`}>
        What people may type, one way on each line. * stands for anything.
        <LinesField value={command.match} rows={3} mono onChange={(match) => set({ match: match.length > 0 ? match : [""] })} shared={{ id: `${id}-match` }} />
      </label>
      <label>
        What the machine answers
        <textarea {...tall(5)} className={styles.mono} spellCheck={false} value={command.output} maxLength={4000} onChange={(e) => set({ output: e.target.value })} />
      </label>
      <label>
        Words on its button
        <input type="text" value={command.label ?? ""} maxLength={60} placeholder="Leave empty if people have to think of it" onChange={(e) => set({ label: e.target.value })} />
      </label>
      <label>
        A remark from you
        <input type="text" value={command.aside ?? ""} maxLength={300} placeholder="A nudge, or a joke" onChange={(e) => set({ aside: e.target.value })} />
      </label>
      <div className={styles.pair}>
        {conditions("sets", "Switches on")}
        {conditions("clears", "Switches off")}
        {conditions("when", "Only answers while this is on (! for off)")}
        {conditions("offer_when", "Shows its button once this is on")}
      </div>
    </div>
  );
}
