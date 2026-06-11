import { Github, Globe, Linkedin, Mail, Twitter } from "lucide-react";
import type { SiteConfig } from "@/lib/schema";

export function Footer({ config, note }: { config: SiteConfig; note: string }) {
  const socials = [
    { href: config.socials.github, label: "GitHub", Icon: Github },
    { href: config.socials.linkedin, label: "LinkedIn", Icon: Linkedin },
    { href: config.socials.twitter, label: "Twitter", Icon: Twitter },
    { href: config.socials.website, label: "Website", Icon: Globe },
    { href: config.email ? `mailto:${config.email}` : "", label: "Email", Icon: Mail },
  ].filter((s) => s.href);

  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
        <p className="text-sm text-muted-foreground">
          © {new Date().getFullYear()} {config.name}. {note}
        </p>
        <div className="flex items-center gap-1">
          {socials.map(({ href, label, Icon }) => (
            <a
              key={label}
              href={href}
              target={href.startsWith("mailto:") ? undefined : "_blank"}
              rel="noopener noreferrer"
              aria-label={label}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Icon className="h-[18px] w-[18px]" />
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
