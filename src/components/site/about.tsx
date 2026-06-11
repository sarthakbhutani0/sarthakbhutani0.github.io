import { Github, Globe, Linkedin, Mail, MapPin, Twitter } from "lucide-react";
import type { SiteConfig } from "@/lib/schema";
import { Markdown } from "@/components/markdown";
import { Reveal, SectionHeading } from "./reveal";

export function About({ config, body }: { config: SiteConfig; body: string }) {
  const links = [
    { href: config.socials.github, label: "GitHub", Icon: Github },
    { href: config.socials.linkedin, label: "LinkedIn", Icon: Linkedin },
    { href: config.socials.twitter, label: "Twitter", Icon: Twitter },
    { href: config.socials.website, label: "Website", Icon: Globe },
  ].filter((l) => l.href);

  return (
    <section id="about" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="About" title="A little bit about me" />
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <Markdown
              content={body}
              className="text-base text-muted-foreground sm:text-lg [&_strong]:text-foreground"
            />
          </Reveal>
          <Reveal delay={0.15}>
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <h3 className="mb-5 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                Quick facts
              </h3>
              <ul className="space-y-4 text-sm">
                <li className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-medium">{config.location || "Planet Earth"}</p>
                    <p className="text-muted-foreground">Based in</p>
                  </div>
                </li>
                {config.email && (
                  <li className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                      <Mail className="h-4 w-4" />
                    </span>
                    <div>
                      <a href={`mailto:${config.email}`} className="font-medium hover:text-accent">
                        {config.email}
                      </a>
                      <p className="text-muted-foreground">Email</p>
                    </div>
                  </li>
                )}
              </ul>
              {links.length > 0 && (
                <>
                  <div className="my-5 border-t border-border" />
                  <div className="flex flex-wrap gap-2">
                    {links.map(({ href, label, Icon }) => (
                      <a
                        key={label}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
