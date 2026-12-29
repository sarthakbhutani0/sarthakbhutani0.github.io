/**
 * What search engines are told about a page, in the vocabulary they share (schema.org).
 * Only things the page itself says: skills still being learnt and certificates not yet
 * earned are left out.
 */
import "server-only";
import { SITE_URL } from "@/lib/site";
import { content, release } from "./build";
import type { Post } from "./schema";

const { settings } = content;
const ME = `${SITE_URL}/#me`;
const me = { "@type": "Person", "@id": ME, name: settings.profile.name, url: `${SITE_URL}/` };

export function profileFacts() {
  const now = content.experience.find((role) => !role.ended_on && role.kind !== "freelance");
  const skills = content.skill_groups.flatMap((group) => group.skills.filter((skill) => skill.level !== "learning").map((skill) => skill.name));
  const country = settings.profile.location.split(",").at(-1)!.trim();
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: `${SITE_URL}/`,
    dateModified: release.built_at,
    mainEntity: {
      ...me,
      jobTitle: now?.title ?? settings.profile.headline,
      description: settings.site.description,
      image: `${SITE_URL}/og/home.png`,
      sameAs: settings.profile.links.map((link) => link.url),
      ...(country && { address: { "@type": "PostalAddress", addressCountry: country } }),
      ...(now && { worksFor: { "@type": "Organization", name: now.company } }),
      alumniOf: content.education.map((item) => ({ "@type": "CollegeOrUniversity", name: item.school })),
      knowsAbout: skills.slice(0, 60),
      hasCredential: content.certifications
        .filter((cert) => cert.issued_on && (!cert.expires_on || cert.expires_on >= content.as_of))
        .map((cert) => ({
          "@type": "EducationalOccupationalCredential",
          name: cert.name,
          credentialCategory: "certification",
          recognizedBy: { "@type": "Organization", name: cert.issuer },
          dateCreated: cert.issued_on,
          ...(cert.verify_url && { url: cert.verify_url }),
        })),
    },
  };
}

export function postFacts(post: Post) {
  const url = `${SITE_URL}/blog/${post.slug}/`;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    url,
    mainEntityOfPage: url,
    image: `${SITE_URL}/og/posts-${post.slug}.png`,
    datePublished: post.published_at,
    dateModified: post.updated_at,
    inLanguage: "en",
    keywords: post.tags.join(", "),
    articleSection: settings.areas.list.find((area) => area.id === post.area)?.name,
    author: me,
    publisher: me,
  };
}

/** Where a page sits, so a search result can say "Blog, Kubernetes" instead of an address. */
export const trailFacts = (...steps: [name: string, path: string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE_URL}${path}` })),
});

export function questionFacts(answers: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: answers.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
  };
}
