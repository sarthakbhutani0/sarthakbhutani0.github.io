"use client";

import Link from "next/link";
import { AskForm } from "@/components/ask/ask-form";
import { useContent } from "@/components/content-provider";
import { ArrowRight } from "@/components/icons";
import { hasDatabase } from "@/lib/api";
import { Part, type PartProps } from "./part";
import styles from "./questions.module.css";

const SHOWN = 5;

export function Questions(part: PartProps) {
  const { questions, settings } = useContent();
  const open = hasDatabase && settings.site.questions_open;

  return (
    <Part id="questions" tone="soft" {...part}>
      <div className={styles.columns} data-form={open || undefined}>
        {questions.length > 0 && (
          <div>
            <ul className={styles.list}>
              {questions.slice(0, SHOWN).map((question) => (
                <li key={question.id}>
                  <Link href={`/ask/#${question.id}`} className="flips">
                    <h3>{question.question}</h3>
                    {question.name && <small>{question.name} asked</small>}
                    <ArrowRight size={20} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/ask/" className={styles.all}>
              Read the answers
            </Link>
          </div>
        )}
        {open && <AskForm title="Ask your own" />}
      </div>
    </Part>
  );
}
