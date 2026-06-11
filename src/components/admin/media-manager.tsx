"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, Copy, Trash2, UploadCloud } from "lucide-react";
import type { MediaAsset } from "@/lib/schema";
import { cn, fetchJson, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

export function MediaManager({ media }: { media: MediaAsset[] }) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<MediaAsset | null>(null);
  const [busy, setBusy] = useState(false);

  // Local ordering state for drag-to-reorder.
  const [order, setOrder] = useState(media.map((m) => m.id));
  const dragId = useRef<string | null>(null);

  const serverIds = media.map((m) => m.id);
  if (serverIds.length !== order.length || serverIds.some((id) => !order.includes(id))) {
    setOrder(serverIds);
  }

  const byId = new Map(media.map((m) => [m.id, m]));
  const ordered = order.map((id) => byId.get(id)).filter((m): m is MediaAsset => !!m);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading(true);
    try {
      const form = new FormData();
      for (const file of list) form.append("files", file);
      await fetchJson("/api/admin/media", { method: "POST", body: form });
      toast(`Uploaded ${list.length} file${list.length > 1 ? "s" : ""}`);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) upload(e.dataTransfer.files);
  }

  function onItemDragStart(id: string) {
    dragId.current = id;
  }

  function onItemDragEnter(targetId: string) {
    const from = dragId.current;
    if (!from || from === targetId) return;
    setOrder((prev) => {
      const next = prev.filter((id) => id !== from);
      next.splice(next.indexOf(targetId), 0, from);
      return next;
    });
  }

  async function onItemDragEnd() {
    dragId.current = null;
    try {
      await fetchJson("/api/admin/media/reorder", {
        method: "POST",
        body: JSON.stringify({ ids: order }),
      });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save order", "error");
    }
  }

  async function saveAlt(asset: MediaAsset, alt: string) {
    if (alt === asset.alt) return;
    try {
      await fetchJson(`/api/admin/media/${asset.id}`, {
        method: "PATCH",
        body: JSON.stringify({ alt }),
      });
      toast("Alt text saved");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save alt text", "error");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/media/${deleting.id}`, { method: "DELETE" });
      toast("Image deleted");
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
        <h1 className="text-2xl font-bold tracking-tight">Media library</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload images, edit alt text, and drag tiles to reorder.
        </p>
      </div>

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        className={cn(
          "mb-8 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-all",
          dragActive
            ? "border-accent bg-accent/10 scale-[1.01]"
            : "border-border bg-card hover:border-accent/50"
        )}
      >
        <span
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-xl transition-colors",
            dragActive ? "bg-accent text-white" : "bg-accent/10 text-accent"
          )}
        >
          <UploadCloud className="h-6 w-6" />
        </span>
        <div>
          <p className="font-medium">
            {uploading ? "Uploading…" : "Drop images here or click to browse"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            JPEG, PNG, WebP, GIF or AVIF — up to 8 MB each
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && upload(e.target.files)}
        />
      </div>

      {ordered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          Your media library is empty.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {ordered.map((asset) => (
            <MediaTile
              key={asset.id}
              asset={asset}
              onDragStart={() => onItemDragStart(asset.id)}
              onDragEnter={() => onItemDragEnter(asset.id)}
              onDragEnd={onItemDragEnd}
              onSaveAlt={(alt) => saveAlt(asset, alt)}
              onDelete={() => setDeleting(asset)}
              onCopied={() => toast("URL copied to clipboard")}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Delete image"
        description={`"${deleting?.originalName}" will be removed from the library and detached from any projects using it.`}
      />
    </div>
  );
}

function MediaTile({
  asset,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onSaveAlt,
  onDelete,
  onCopied,
}: {
  asset: MediaAsset;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onSaveAlt: (alt: string) => void;
  onDelete: () => void;
  onCopied: () => void;
}) {
  const [alt, setAlt] = useState(asset.alt);
  const [copied, setCopied] = useState(false);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopied(true);
      onCopied();
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (e.g. insecure context) — ignore.
    }
  }

  return (
    <motion.div
      layout
      draggable
      onDragStart={onDragStart}
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <div className="relative aspect-square cursor-grab active:cursor-grabbing">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset.url}
          alt={asset.alt}
          loading="lazy"
          className="h-full w-full object-cover"
          draggable={false}
        />
        <div className="absolute inset-0 flex items-start justify-end gap-1.5 bg-gradient-to-b from-black/50 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
          <Button
            variant="secondary"
            size="icon"
            className="h-8 w-8"
            onClick={copyUrl}
            aria-label="Copy image URL"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          </Button>
          <Button
            variant="secondary"
            size="icon"
            className="h-8 w-8 hover:text-red-500"
            onClick={onDelete}
            aria-label="Delete image"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="space-y-1.5 p-3">
        <input
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={() => onSaveAlt(alt.trim())}
          placeholder="Alt text…"
          aria-label="Alt text"
          className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs transition-colors hover:border-border focus:border-accent focus:outline-none"
        />
        <p className="truncate px-1.5 text-[11px] text-muted-foreground">
          {asset.originalName} · {formatBytes(asset.size)}
        </p>
      </div>
    </motion.div>
  );
}
