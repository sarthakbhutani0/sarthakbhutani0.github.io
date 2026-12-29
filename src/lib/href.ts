/** Links an editor may enter: web, mail, a path on this site, or an anchor. */
export function isSafeHref(value: string): boolean {
  if (/^(\/(?!\/)|#)/.test(value)) return true;
  try {
    return ["https:", "http:", "mailto:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export const isExternal = (href: string) => /^(https?:)?\/\//.test(href);
