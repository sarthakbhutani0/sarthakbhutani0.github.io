"use client";

import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import type { Dated } from "@/components/entries/use-latest";
import { ArrowDown } from "@/components/icons";
import { hasDatabase } from "@/lib/api";
import { Conversation, type AnswerText } from "./answer";
import { AskForm } from "./ask-form";
import styles from "./ask.module.css";

export function AskPage({ answers }: { answers: Record<string, Dated<AnswerText>> }) {
  const { questions, settings } = useContent();
  const section = settings.home.sections.find(({ id }) => id === "questions");
  const open = hasDatabase && settings.site.questions_open;
  return (
    <>
      <Opening title={section?.title ?? "Questions"} summary={section?.intro}>
        {open && questions.length > 0 && (
          <a href="#ask" className={`button ${styles.jump}`}>
            <ArrowDown size={19} aria-hidden="true" />
            Ask something
          </a>
        )}
      </Opening>
      <div className={styles.talk}>
        <div className={`wrap ${styles.columns}`} data-form={open || undefined}>
          <div>
            {questions.map((question) => (
              <Conversation key={question.id} question={question} built={answers[question.id] ?? null} />
            ))}
            {questions.length === 0 && <p>Nobody has asked anything yet. You could be first.</p>}
          </div>
          {open && (
            <div id="ask" className={styles.corner}>
              <AskForm title="Ask your own" />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
