/**
 * Uploaded pictures carry their size at the end of their name, such as "rack-1a2b3c-1800x1350.webp".
 * With it a page can keep their place free, so nothing jumps while they load.
 */
export function sizeIn(address: string): { width?: number; height?: number } {
  const [, width, height] = address.match(/-(\d{1,5})x(\d{1,5})\.\w+$/) ?? [];
  return width && height ? { width: Number(width), height: Number(height) } : {};
}
