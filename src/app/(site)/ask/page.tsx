import type { Metadata } from "next";
import { AskPage } from "@/components/ask/ask-page";
import { JsonLd } from "@/components/json-ld";
import { content } from "@/lib/content/build";
import { pageMetadata } from "@/lib/content/entries";
import { questionFacts } from "@/lib/content/facts";
import { plainText, renderMarkdown } from "@/lib/markdown";

const { profile } = content.settings;

export const metadata: Metadata = pageMetadata({
  title: "Questions",
  description: `Questions about Kubernetes, GPUs, Linux, networks and working in infrastructure, answered by ${profile.name}. Ask your own.`,
  path: "/ask/",
  image: "ask",
});

export default function Ask() {
  const answers = Object.fromEntries(content.questions.map((question) => [question.id, { updatedAt: question.answered_at!, html: renderMarkdown(question.answer).html }]));
  return (
    <>
      {content.questions.length > 0 && <JsonLd data={questionFacts(content.questions.map(({ question, answer }) => ({ question, answer: plainText(answer) })))} />}
      <AskPage answers={answers} />
    </>
  );
}
