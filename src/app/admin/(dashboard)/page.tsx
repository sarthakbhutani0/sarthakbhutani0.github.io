import Link from "next/link";
import {
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Inbox,
  PanelsTopLeft,
  Eye,
} from "lucide-react";
import { getDashboardStats, getMessages, getSiteConfig } from "@/lib/data";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [stats, messages, config] = await Promise.all([
    getDashboardStats(),
    getMessages(),
    getSiteConfig(),
  ]);

  const cards = [
    {
      label: "Projects",
      value: stats.projects,
      sub: `${stats.publishedProjects} published`,
      href: "/admin/projects",
      Icon: FolderKanban,
    },
    {
      label: "Media assets",
      value: stats.media,
      sub: "images in library",
      href: "/admin/media",
      Icon: ImageIcon,
    },
    {
      label: "Custom pages",
      value: stats.pages,
      sub: `${config.sections.filter((s) => s.enabled).length} sections live`,
      href: "/admin/pages",
      Icon: PanelsTopLeft,
    },
    {
      label: "Messages",
      value: stats.messages,
      sub: `${stats.unreadMessages} unread`,
      href: "/admin/messages",
      Icon: Inbox,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back 👋</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage everything that appears on {config.name}&apos;s site.
          </p>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:bg-muted"
        >
          <Eye className="h-4 w-4" /> View live site
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, sub, href, Icon }) => (
          <Link
            key={label}
            href={href}
            className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:border-accent/40 hover:shadow-md"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent transition-transform group-hover:scale-105">
              <Icon className="h-5 w-5" />
            </div>
            <p className="text-3xl font-bold">{value}</p>
            <p className="mt-1 text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">{sub}</p>
          </Link>
        ))}
      </div>

      <div className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText className="h-4 w-4 text-muted-foreground" /> Recent messages
          </h2>
          <Link href="/admin/messages" className="text-sm font-medium text-accent hover:underline">
            View all
          </Link>
        </div>
        {messages.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No messages yet. They&apos;ll appear here when visitors use the contact form.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {messages.slice(0, 5).map((m) => (
              <li key={m.id} className="flex items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.subject}
                    {!m.read && (
                      <Badge variant="accent" className="ml-2">
                        New
                      </Badge>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {m.name} · {m.email}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(m.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
