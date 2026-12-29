import type { SectionId, SiteContent } from "@/lib/content/schema";

export interface NavItem {
  label: string;
  href: string;
}

/** Links for what the site has. A hidden or empty section gets none. */
export function navigation({ settings, posts, pages, experience, skill_groups, drills, questions }: SiteContent): NavItem[] {
  const shown = new Set<SectionId>(settings.home.sections.filter((section) => section.visible).map((section) => section.id));
  return [
    shown.has("work") && experience.length > 0 && { label: "Work", href: "/#work" },
    shown.has("labs") && drills.length > 0 && { label: "Labs", href: "/labs/" },
    shown.has("skills") && skill_groups.length > 0 && { label: "Skills", href: "/#skills" },
    posts.length > 0 && { label: "Blog", href: "/blog/" },
    shown.has("questions") && (questions.length > 0 || settings.site.questions_open) && { label: "Questions", href: "/ask/" },
    ...pages.filter((page) => page.in_nav).map((page) => ({ label: page.title, href: `/${page.slug}/` })),
    { label: "Résumé", href: "/resume/" },
  ].filter((item) => item !== false);
}
