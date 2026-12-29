/** Finds the links in a Markdown text. Examples between back ticks are only examples, so they don't count. */
const EXAMPLE = /```[\s\S]*?```|`[^`\n]*`/g;
const LINK = /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g;

export interface TextLink {
  picture: boolean;
  /** What's between the square brackets. */
  words: string;
  url: string;
}

export const linksIn = (markdown: string): TextLink[] =>
  [...markdown.replace(EXAMPLE, "").matchAll(LINK)].map(([, mark, words, url]) => ({ picture: mark !== "", words: words!.trim(), url: url! }));
