// Stylesheets end up in the order they're imported. This one goes first, so that a component's own styles win.
import "./globals.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { themeScript } from "@/components/shell/theme";
import { content } from "@/lib/content/build";
import { SITE_URL, UPTIME_PHRASE } from "@/lib/site";

// Red Hat's open typefaces: they were drawn for the company whose Linux exam is on this site.
const display = localFont({
  src: "../../node_modules/@fontsource-variable/red-hat-display/files/red-hat-display-latin-wght-normal.woff2",
  weight: "300 900",
  variable: "--font-display",
});
const text = localFont({
  src: "../../node_modules/@fontsource-variable/red-hat-text/files/red-hat-text-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-text",
});
// Terminals, code and the printed labels on the servers.
const mono = localFont({
  src: "../../node_modules/@fontsource-variable/red-hat-mono/files/red-hat-mono-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-mono",
  preload: false,
});
// Only for words that would be written on masking tape.
const marker = localFont({
  src: "../../node_modules/@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-marker",
  preload: false,
});

const { site, profile } = content.settings;

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: { default: `${site.title}: ${profile.headline}`, template: `%s | ${site.title}` },
  description: site.description,
  robots: site.allow_search_engines ? undefined : { index: false, follow: false },
  alternates: { types: { "application/rss+xml": `${SITE_URL}/feed.xml` } },
  other: { "uptime-check": UPTIME_PHRASE, ...(site.bing_code && { "msvalidate.01": site.bing_code }) },
  verification: site.google_code ? { google: site.google_code } : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f17" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script may set data-theme before React starts.
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${text.variable} ${mono.variable} ${marker.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
