import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AsuraChapterContent, AsuraComic, AsuraSeries } from "./asura";

const urlInput = (input: unknown) => z.object({ url: z.string().url().max(1000) }).parse(input);

export const listAsuraComics = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ query: z.string().trim().max(100).optional() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const { fetchAsuraCatalog } = await import("./asura.server");
      return { items: await fetchAsuraCatalog(data.query ?? ""), error: "" };
    } catch (error) {
      console.error("Asura catalog failed", error);
      return { items: [] as AsuraComic[], error: "No se pudo cargar Asura Scans. Pulsa Recargar para intentarlo otra vez." };
    }
  });

export const getAsuraSeries = createServerFn({ method: "GET" })
  .inputValidator(urlInput)
  .handler(async ({ data }) => {
    try {
      const { fetchAsuraSeries } = await import("./asura.server");
      return { series: await fetchAsuraSeries(data.url), error: "" };
    } catch (error) {
      console.error("Asura series failed", error);
      return { series: null as AsuraSeries | null, error: "No se pudo abrir esta obra en Asura Scans." };
    }
  });

export const readAsuraChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(urlInput)
  .handler(async ({ data }) => {
    try {
      const { fetchAsuraChapter } = await import("./asura.server");
      const chapter = await fetchAsuraChapter(data.url);
      if (chapter.pages.length === 0) return { ok: false as const, chapter: null as AsuraChapterContent | null, error: "Asura no mostró páginas para este capítulo." };
      return { ok: true as const, chapter, error: "" };
    } catch (error) {
      console.error("Asura chapter failed", error);
      return { ok: false as const, chapter: null as AsuraChapterContent | null, error: "No se pudo cargar el capítulo desde Asura Scans." };
    }
  });

export const importAsuraComic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ url: z.string().url().max(1000), chapter: z.string().regex(/^\d+(?:\.\d+)?$/).optional() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const { importFirstAsuraChapter } = await import("./asura.server");
      const { series, chapter, content } = await importFirstAsuraChapter(data.url, data.chapter ?? "");
      return {
        ok: true as const,
        error: "",
        title: series.title,
        synopsis: series.synopsis,
        cover: series.cover,
        sourceUrl: series.url,
        chapter: chapter.number,
        images: content.pages.map((page) => page.url),
      };
    } catch (error) {
      console.error("Asura import failed", error);
      return { ok: false as const, error: "No se pudieron obtener las viñetas desde Asura Scans.", title: "", synopsis: "", cover: "", sourceUrl: "", chapter: "", images: [] as string[] };
    }
  });
