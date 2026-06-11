import { getEnabledPages, getSiteConfig, getTextBlocks } from "@/lib/data";
import { Navbar, type NavItem } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [config, pages, blocks] = await Promise.all([
    getSiteConfig(),
    getEnabledPages(),
    getTextBlocks(),
  ]);

  const sectionItems: NavItem[] = config.sections
    .filter((s) => s.enabled && s.key !== "hero")
    .map((s) => ({ label: s.label, href: `/#${s.key}` }));

  const pageItems: NavItem[] = pages
    .filter((p) => p.showInNav)
    .map((p) => ({ label: p.title, href: `/p/${p.slug}` }));

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar name={config.name} items={[...sectionItems, ...pageItems]} />
      <main className="flex-1">{children}</main>
      <Footer config={config} note={blocks["footer.note"]?.value ?? ""} />
    </div>
  );
}
