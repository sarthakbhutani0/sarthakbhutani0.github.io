"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Mail, MailOpen, Trash2 } from "lucide-react";
import type { ContactMessage } from "@/lib/schema";
import { cn, fetchJson, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

export function MessagesList({ messages }: { messages: ContactMessage[] }) {
  const router = useRouter();
  const toast = useToast();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ContactMessage | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggle(message: ContactMessage) {
    const next = expanded === message.id ? null : message.id;
    setExpanded(next);
    if (next && !message.read) {
      try {
        await fetchJson(`/api/admin/messages/${message.id}`, {
          method: "PATCH",
          body: JSON.stringify({ read: true }),
        });
        router.refresh();
      } catch {
        // Non-fatal; the unread badge will simply persist.
      }
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/messages/${deleting.id}`, { method: "DELETE" });
      toast("Message deleted");
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Submissions from your contact form. Opening a message marks it as read.
        </p>
      </div>

      {messages.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          Your inbox is empty.
        </p>
      ) : (
        <ul className="space-y-3">
          {messages.map((message) => {
            const isOpen = expanded === message.id;
            return (
              <li
                key={message.id}
                className={cn(
                  "overflow-hidden rounded-2xl border bg-card shadow-sm transition-colors",
                  message.read ? "border-border" : "border-accent/40"
                )}
              >
                <button
                  onClick={() => toggle(message)}
                  className="flex w-full items-center gap-4 px-5 py-4 text-left"
                  aria-expanded={isOpen}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      message.read ? "bg-muted text-muted-foreground" : "bg-accent/10 text-accent"
                    )}
                  >
                    {message.read ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {message.subject}
                      {!message.read && (
                        <Badge variant="accent" className="ml-2">
                          New
                        </Badge>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {message.name} · {message.email}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDate(message.createdAt)}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                      isOpen && "rotate-180"
                    )}
                  />
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-border px-5 py-4">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {message.message}
                        </p>
                        <div className="mt-4 flex items-center justify-between">
                          <a
                            href={`mailto:${message.email}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`}
                            className="text-sm font-medium text-accent hover:underline"
                          >
                            Reply via email
                          </a>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleting(message)}
                            className="hover:text-red-500"
                          >
                            <Trash2 className="h-4 w-4" /> Delete
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Delete message"
        description={`The message from ${deleting?.name} will be permanently removed.`}
      />
    </div>
  );
}
