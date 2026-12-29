"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Upload, X } from "@/components/icons";
import { slugify } from "@/lib/slug";
import styles from "./admin.module.css";
import { ask, db, messageOf } from "./db";
import { Dialog, useConfirm } from "./dialog";
import { Said, Screen } from "./screen";
import { useStore } from "./store";
import { count, fileSize } from "./text";

const BUCKET = "media";
const WIDEST = 1800;
const TYPES = { image: "image/webp,image/jpeg,image/png,image/gif,image/avif", pdf: "application/pdf" } as const;
const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "application/pdf": "pdf",
};

export type Accept = keyof typeof TYPES;

interface Ready {
  blob: Blob;
  /** Goes in the file's name, such as "-1800x1350". */
  size: string;
}

/**
 * Redraws a photo at a sensible size. That makes pages quick to open, and it drops hidden
 * details such as where the photo was taken. A moving picture would stop moving, so it stays as it is.
 */
async function shrink(file: File): Promise<Ready> {
  if (file.type === "application/pdf") return { blob: file, size: "" };
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("This picture couldn't be opened. Save it as JPEG or PNG and try again.");
  });
  if (file.type === "image/gif") return { blob: file, size: `-${picture.width}x${picture.height}` };
  const scale = Math.min(1, WIDEST / picture.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const as = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  const webp = await as("image/webp");
  // Safari can't write WebP and hands back a PNG, which is far too big for a photo.
  const result = webp?.type === "image/webp" || file.type === "image/png" ? webp : await as("image/jpeg");
  if (!result) throw new Error("This picture couldn't be prepared for upload.");
  return { blob: result, size: `-${canvas.width}x${canvas.height}` };
}

/** Stores a file and returns its public address. */
export async function upload(file: File): Promise<string> {
  if (!Object.values(TYPES).join(",").split(",").includes(file.type)) {
    throw new Error("Only pictures (JPEG, PNG, WebP, GIF, AVIF) and PDFs can be uploaded.");
  }
  const { blob, size } = await shrink(file);
  if (blob.size > 10 * 1024 * 1024) throw new Error("Files can be up to 10 MB.");
  const name = `${slugify(file.name.replace(/\.[^.]+$/, "")).slice(0, 50) || "file"}-${crypto.randomUUID().slice(0, 6)}${size}.${EXTENSIONS[blob.type]}`;
  const bucket = db().storage.from(BUCKET);
  await ask(bucket.upload(name, blob, { contentType: blob.type, cacheControl: "31536000" }));
  return bucket.getPublicUrl(name).data.publicUrl;
}

interface Item {
  name: string;
  url: string;
  type: string;
  size: number;
}

async function readFiles(): Promise<Item[]> {
  const bucket = db().storage.from(BUCKET);
  const files = await ask(bucket.list("", { limit: 1000, sortBy: { column: "created_at", order: "desc" } }));
  return files
    .filter((file) => file.id !== null)
    .map((file) => ({ name: file.name, url: bucket.getPublicUrl(file.name).data.publicUrl, type: String(file.metadata?.mimetype ?? ""), size: Number(file.metadata?.size ?? 0) }));
}

function useMedia() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(() => readFiles().then(setItems, (error) => setProblem(messageOf(error))), []);

  useEffect(() => {
    void load();
  }, [load]);

  return { items, problem, setProblem, load };
}

function UploadButton({ accept, several, onDone, onProblem }: { accept: string; several?: boolean; onDone: (urls: string[]) => void; onProblem: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const send = async (files: File[]) => {
    setBusy(true);
    onProblem("");
    try {
      const urls: string[] = [];
      for (const file of files) urls.push(await upload(file));
      onDone(urls);
    } catch (error) {
      onProblem(messageOf(error));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <button type="button" className="button small" disabled={busy} onClick={() => input.current?.click()}>
        <Upload size={18} aria-hidden="true" />
        {busy ? "Uploading" : "Upload"}
      </button>
      <input ref={input} type="file" multiple={several} hidden accept={accept} onChange={(event) => void send([...(event.target.files ?? [])])} />
    </>
  );
}

const Thumb = ({ item }: { item: Item }) =>
  item.type.startsWith("image/") ? <img src={item.url} alt="" loading="lazy" /> : <FileText size={40} strokeWidth={1.4} aria-hidden="true" />;

/** Pick a file that is already uploaded, or upload one now. */
export function MediaDialog({ accept, onChoose, onClose }: { accept: Accept; onChoose: (url: string) => void; onClose: () => void }) {
  const { items, problem, setProblem } = useMedia();
  const shown = items?.filter((item) => (accept === "pdf" ? item.type === "application/pdf" : item.type.startsWith("image/")));

  return (
    <Dialog title={accept === "pdf" ? "Choose a PDF" : "Choose a picture"} onClose={onClose} size="wide">
      <div className={styles.buttons}>
        <UploadButton accept={TYPES[accept]} onDone={([url]) => url && onChoose(url)} onProblem={setProblem} />
      </div>
      {problem && <Said note={{ text: problem, bad: true }} />}
      {shown?.length === 0 && <p className={styles.help}>Nothing uploaded yet.</p>}
      <ul className={styles.media}>
        {shown?.map((item) => (
          <li key={item.name}>
            <button type="button" onClick={() => onChoose(item.url)} aria-label={`Use ${item.name}`}>
              <Thumb item={item} />
            </button>
            <span>{item.name}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export function FileField({ value, accept, onChange }: { value: string; accept: Accept; onChange: (next: string) => void }) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className={styles.file}>
      {value && accept === "image" && <img src={value} alt="" />}
      {value && accept === "pdf" && (
        <a href={value} target="_blank" rel="noopener">
          {value.split("/").at(-1)}
        </a>
      )}
      <div className={styles.buttons}>
        <button type="button" className="button small quiet" onClick={() => setChoosing(true)}>
          {value ? "Change" : accept === "pdf" ? "Choose a PDF" : "Choose a picture"}
        </button>
        {value && (
          <button type="button" className={styles.textButton} onClick={() => onChange("")}>
            <X size={17} aria-hidden="true" />
            Remove
          </button>
        )}
      </div>
      {choosing && (
        <MediaDialog
          accept={accept}
          onClose={() => setChoosing(false)}
          onChoose={(url) => {
            onChange(url);
            setChoosing(false);
          }}
        />
      )}
    </div>
  );
}

export function MediaScreen() {
  const { items, problem, setProblem, load } = useMedia();
  const { rows, settings } = useStore();
  const confirm = useConfirm();
  const [copied, setCopied] = useState("");
  const everything = JSON.stringify([rows, settings]);
  const total = items?.reduce((sum, item) => sum + item.size, 0) ?? 0;

  const remove = async (item: Item) => {
    const used = everything.includes(item.name);
    const sure = await confirm({
      title: "Delete this file?",
      text: used ? "It's used on your site. The place that shows it will be left with a gap." : "Nothing on your site uses it. This can't be undone.",
      yes: "Delete file",
    });
    if (!sure) return;
    try {
      await ask(db().storage.from(BUCKET).remove([item.name]));
      await load();
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  return (
    <Screen
      title="Media"
      intro="Pictures and PDFs. Photos are made smaller and lose their location before they're uploaded."
      art={{ name: "Media", area: "security" }}
      actions={<UploadButton several accept={Object.values(TYPES).join(",")} onDone={() => void load()} onProblem={setProblem} />}
    >
      {problem && <Said note={{ text: problem, bad: true }} />}
      {items && items.length > 0 && (
        <p className={styles.help}>
          {count(items.length, "file")}, {fileSize(total)} of the 1 GB that comes with the free plan
        </p>
      )}
      {items?.length === 0 && <p>Nothing uploaded yet.</p>}
      <ul className={styles.media}>
        {items?.map((item) => (
          <li key={item.name}>
            <a href={item.url} target="_blank" rel="noopener" aria-label={`Open ${item.name}`}>
              <Thumb item={item} />
            </a>
            <span>{item.name}</span>
            <span className={styles.help}>
              {fileSize(item.size)}
              {everything.includes(item.name) ? "" : ", not used"}
            </span>
            <div className={styles.buttons}>
              <button type="button" className={styles.textButton} onClick={() => void navigator.clipboard.writeText(item.url).then(() => setCopied(item.name))}>
                {copied === item.name ? "Copied" : "Copy address"}
              </button>
              <button type="button" className={styles.textButton} onClick={() => void remove(item)}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
