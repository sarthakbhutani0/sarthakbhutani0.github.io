"use client";

import { useLatest, type Dated } from "@/components/entries/use-latest";
import { Prose } from "@/components/entries/prose";
import type { Question } from "@/lib/content/schema";
import styles from "./ask.module.css";

export interface AnswerText {
  html: string;
}

const readAnswer = async (source: string): Promise<AnswerText> => ({ html: (await import("@/lib/markdown")).renderMarkdown(source).html });

/** A question, who asked it, and the answer. */
export function Conversation({ question, built, heading: Heading = "h2" }: { question: Question; built: Dated<AnswerText> | null; heading?: "h2" | "h3" }) {
  const answer = useLatest("questions", question.id, question.answered_at ?? undefined, built, readAnswer);
  return (
    <article id={question.id} className={styles.conversation}>
      <header>
        <Heading>{question.question}</Heading>
        {question.name && <p className={styles.who}>{question.name} asked</p>}
      </header>
      {answer ? <Prose html={answer.html} /> : <p>Looking for the answer</p>}
    </article>
  );
}
