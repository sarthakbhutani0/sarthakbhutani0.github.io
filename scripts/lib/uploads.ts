/**
 * Finds the addresses of uploaded files in a text. Only pictures and PDFs, because whatever is
 * copied from there becomes part of the site, and no folder may start with a dot, so an address
 * can't climb out of the one the files are copied to.
 */
export const uploads = (prefix: string) =>
  new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}((?:[\\w-][\\w.-]*/)*[\\w-][\\w.-]*\\.(?:webp|jpe?g|png|gif|avif|pdf))(?![\\w/-]|\\.\\w)`, "g");
