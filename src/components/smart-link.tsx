import Link from "next/link";
import type { ComponentProps } from "react";
import { isExternal, isSafeHref } from "@/lib/href";

/** One link component for addresses that come from content: a page here, a file, or elsewhere. */
export function SmartLink({ href, ...rest }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  if (!isSafeHref(href)) return <span className={rest.className}>{rest.children}</span>;
  if (isExternal(href)) return <a href={href} rel="noopener" {...rest} />;
  if (href.startsWith("mailto:") || href.startsWith("#")) return <a href={href} {...rest} />;
  return <Link href={href} {...rest} />;
}
