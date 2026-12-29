/** What the scene has to know about the page around it. */

/** The page's typefaces, once they can be used on a canvas. */
export async function lettering() {
  const page = getComputedStyle(document.documentElement);
  // Without the fallbacks after the comma: one that isn't installed counts as a failed download.
  const family = (name: string) => page.getPropertyValue(name).split(",")[0]!.trim();
  const fonts = { text: family("--font-text"), display: family("--font-display"), marker: family("--font-marker") };
  await Promise.allSettled([document.fonts.load(`620 47px ${fonts.text}`), document.fonts.load(`750 84px ${fonts.display}`), document.fonts.load(`400 76px ${fonts.marker}`)]);
  return fonts;
}

let pen: CanvasRenderingContext2D | null = null;

/** The colour behind an element, as plain numbers. The stylesheet mixes its colours in ways three.js can't read. */
export function colourBehind(element: Element): string {
  pen ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = getComputedStyle(element).backgroundColor;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}
