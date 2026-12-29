import { SmartLink } from "./smart-link";

const TOKEN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** A line of text that may contain **bold** and [links](/like-this). Nothing else is read as markup. */
export function RichLine({ children }: { children: string }) {
  const parts: React.ReactNode[] = [];
  let end = 0;
  for (const match of children.matchAll(TOKEN)) {
    parts.push(children.slice(end, match.index));
    const [whole, bold, label, href] = match;
    parts.push(
      bold ? <strong key={match.index}>{bold}</strong> : <SmartLink key={match.index} href={href!}>{label}</SmartLink>,
    );
    end = match.index + whole.length;
  }
  parts.push(children.slice(end));
  return <>{parts}</>;
}
