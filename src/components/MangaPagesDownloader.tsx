import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { img } from "@/lib/catalog";
import { readAsuraChapter } from "@/lib/asura.functions";
import type { AsuraChapter } from "@/lib/asura";

type Props = {
  title: string;
  chapters: AsuraChapter[];
};

type ZipEntry = { name: string; data: Uint8Array };

export function MangaPagesDownloader({ title, chapters }: Props) {
  const read = useServerFn(readAsuraChapter);
  const ordered = useMemo(
    () => [...chapters].sort((a, b) => Number(a.number) - Number(b.number)),
    [chapters],
  );
  const [from, setFrom] = useState(ordered[0]?.number ?? "");
  const [to, setTo] = useState(ordered.at(-1)?.number ?? "");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  const selected = useMemo(() => {
    const start = Number(from);
    const end = Number(to);
    return ordered.filter(
      (chapter) =>
        Number(chapter.number) >= Math.min(start, end) &&
        Number(chapter.number) <= Math.max(start, end),
    );
  }, [from, to, ordered]);

  async function downloadRange() {
    if (!selected.length || busy) return;
    setBusy(true);
    setProgress("Hoofdstukken ophalen…");
    try {
      const entries: ZipEntry[] = [];
      for (let chapterIndex = 0; chapterIndex < selected.length; chapterIndex += 1) {
        const chapter = selected[chapterIndex];
        if (!chapter) continue;
        setProgress(`Hoofdstuk ${chapter.number} (${chapterIndex + 1}/${selected.length}) laden…`);
        const result = await read({ data: { url: chapter.url } });
        if (!result.ok || !result.chapter)
          throw new Error(result.error || `Hoofdstuk ${chapter.number} kon niet worden geladen.`);
        for (let pageIndex = 0; pageIndex < result.chapter.pages.length; pageIndex += 1) {
          const page = result.chapter.pages[pageIndex];
          if (!page) continue;
          setProgress(
            `Hoofdstuk ${chapter.number}: pagina ${pageIndex + 1}/${result.chapter.pages.length}…`,
          );
          const response = await fetch(img(page.url, result.chapter.url));
          if (!response.ok)
            throw new Error(
              `Pagina ${pageIndex + 1} van hoofdstuk ${chapter.number} kon niet worden gedownload.`,
            );
          entries.push({
            name: `chapter-${safeName(chapter.number)}/page-${String(pageIndex + 1).padStart(3, "0")}${extension(response.headers.get("content-type"), page.url)}`,
            data: new Uint8Array(await response.arrayBuffer()),
          });
        }
      }
      setProgress("ZIP-bestand maken…");
      const blob = new Blob([createZip(entries)], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeName(title)}-chapters-${safeName(from)}-to-${safeName(to)}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`${entries.length} manga-pagina's gedownload.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "De manga-pagina's konden niet worden gedownload.",
      );
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  if (!ordered.length) return null;
  return (
    <section
      aria-label="Manga Pages downloaden"
      className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-5"
    >
      <div className="flex items-start gap-3">
        <Package className="mt-1 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl tracking-wide">Manga Pages</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Kies van welk hoofdstuk tot welk hoofdstuk. Alle pagina’s komen in één ZIP-bestand.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Van hoofdstuk
              <select
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 font-normal"
              >
                <option value="" disabled>
                  Kies…
                </option>
                {ordered.map((chapter) => (
                  <option key={`from-${chapter.number}`} value={chapter.number}>
                    {chapter.number}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Tot hoofdstuk
              <select
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 font-normal"
              >
                <option value="" disabled>
                  Kies…
                </option>
                {ordered.map((chapter) => (
                  <option key={`to-${chapter.number}`} value={chapter.number}>
                    {chapter.number}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={() => void downloadRange()}
              disabled={busy || !selected.length || !from || !to}
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              {busy
                ? "Bezig…"
                : `Download ${selected.length} ${selected.length === 1 ? "hoofdstuk" : "hoofdstukken"}`}
            </Button>
          </div>
          {progress && (
            <p className="mt-3 text-xs text-muted-foreground" role="status">
              {progress}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function safeName(value: string) {
  return value.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "manga";
}

function extension(contentType: string | null, url: string) {
  if (contentType?.includes("png")) return ".png";
  if (contentType?.includes("webp")) return ".webp";
  if (contentType?.includes("gif")) return ".gif";
  if (contentType?.includes("avif")) return ".avif";
  return url.match(/\.(jpe?g)(?:\?|$)/i)?.[1] ? ".jpg" : ".jpg";
}

function createZip(entries: ZipEntry[]) {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new Uint8Array(30 + name.length);
    write32(local, 0, 0x04034b50);
    write16(local, 4, 20);
    write16(local, 6, 0x800);
    write16(local, 8, 0);
    write16(local, 10, 0);
    write16(local, 12, 0);
    write32(local, 14, crc);
    write32(local, 18, entry.data.length);
    write32(local, 22, entry.data.length);
    write16(local, 26, name.length);
    write16(local, 28, 0);
    local.set(name, 30);
    chunks.push(local, entry.data);
    const record = new Uint8Array(46 + name.length);
    write32(record, 0, 0x02014b50);
    write16(record, 4, 20);
    write16(record, 6, 20);
    write16(record, 8, 0x800);
    write16(record, 10, 0);
    write16(record, 12, 0);
    write16(record, 14, 0);
    write32(record, 16, crc);
    write32(record, 20, entry.data.length);
    write32(record, 24, entry.data.length);
    write16(record, 28, name.length);
    write16(record, 30, 0);
    write16(record, 32, 0);
    write16(record, 34, 0);
    write16(record, 36, 0);
    write32(record, 38, 0);
    write32(record, 42, offset);
    record.set(name, 46);
    central.push(record);
    offset += local.length + entry.data.length;
  }
  const directory = concat(central);
  const end = new Uint8Array(22);
  write32(end, 0, 0x06054b50);
  write16(end, 8, entries.length);
  write16(end, 10, entries.length);
  write32(end, 12, directory.length);
  write32(end, 16, offset);
  return concat([...chunks, directory, end]);
}

function concat(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
function write16(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
}
function write32(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
  target[offset + 3] = (value >>> 24) & 255;
}
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
