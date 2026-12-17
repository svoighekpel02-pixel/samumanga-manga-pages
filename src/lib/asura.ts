import { attr, decode } from "./chapter-parse";

export const ASURA_ORIGIN = "https://asurascans.com";

export type AsuraComic = {
  slug: string;
  title: string;
  cover: string;
  url: string;
  status: string;
  type: string;
  rating: string;
  chapters: number;
};

export type AsuraChapter = {
  number: string;
  title: string;
  url: string;
  dateLabel: string;
};

export type AsuraSeries = {
  slug: string;
  title: string;
  synopsis: string;
  cover: string;
  url: string;
  status: string;
  type: string;
  author: string;
  artist: string;
  rating: string;
  genres: string[];
  chapters: AsuraChapter[];
};

export type AsuraPage = {
  url: string;
  width: number;
  height: number;
};

export type AsuraChapterContent = {
  title: string;
  url: string;
  pages: AsuraPage[];
  previousUrl: string;
  nextUrl: string;
};

export function asuraComicUrl(slug: string) {
  if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Invalid Asura comic slug");
  return `${ASURA_ORIGIN}/comics/${slug}`;
}

export function asuraSlugFromUrl(value: string | null | undefined) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.hostname !== "asurascans.com" && url.hostname !== "www.asurascans.com") return "";
    return url.pathname.match(/^\/comics\/([a-z0-9-]+)/i)?.[1] ?? "";
  } catch {
    return "";
  }
}

function cleanText(value: string) {
  return decode(
    value
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
      .replace(/&nbsp;/gi, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function absoluteUrl(value: string, baseUrl: string) {
  try {
    const url = new URL(decode(value), baseUrl);
    return url.hostname === "asurascans.com" || url.hostname === "www.asurascans.com" || url.hostname === "cdn.asurascans.com"
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function metaContent(html: string, key: string, attribute: "property" | "name" = "property") {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if (attr(tag, attribute).toLowerCase() === key.toLowerCase()) return decode(attr(tag, "content"));
  }
  return "";
}

/** Parses every comic card on an Asura browse page. */
export function parseAsuraCatalog(html: string, baseUrl = `${ASURA_ORIGIN}/browse`) {
  const items: AsuraComic[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = match[1] ?? "";
    const block = match[2] ?? "";
    const url = absoluteUrl(href, baseUrl);
    const slug = asuraSlugFromUrl(url);
    if (!url || !slug || /\/chapter\//i.test(new URL(url).pathname) || seen.has(slug)) continue;
    const image = block.match(/<img\b[^>]*>/i)?.[0] ?? "";
    const cover = absoluteUrl(attr(image, "src"), baseUrl);
    const text = cleanText(block);
    const title = cleanText(attr(image, "alt")) || text.replace(/\d+(?:\.\d+)?\s+Chs\.?.*$/i, "").trim();
    if (!title || !cover) continue;
    seen.add(slug);
    items.push({
      slug,
      title,
      cover,
      url: asuraComicUrl(slug),
      status: text.match(/\b(ongoing|hiatus|dropped|completed)\b/i)?.[1]?.toLowerCase() ?? "",
      type: text.match(/\b(manhwa|manga|manhua)\b/i)?.[1]?.toLowerCase() ?? "",
      rating: text.match(/\b(\d+\.\d)\b/)?.[1] ?? "",
      chapters: Number(text.match(/(\d+(?:\.\d+)?)\s*Chs\.?/i)?.[1] ?? 0),
    });
  }
  const pages = [...html.matchAll(/[?&]page=(\d+)/gi)].map((match) => Number(match[1]));
  return { items, lastPage: Math.max(1, ...pages) };
}

/** Parses the complete series description and all chapter links. */
export function parseAsuraSeries(html: string, sourceUrl: string): AsuraSeries {
  const slug = asuraSlugFromUrl(sourceUrl);
  if (!slug) throw new Error("Invalid Asura series URL");
  const title = cleanText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "")
    || cleanText(metaContent(html, "og:title")).replace(/\s*\|\s*Asura Scans\s*$/i, "");
  const descriptionBlock = html.match(/<div[^>]+id=["']description-text["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "";
  const synopsis = cleanText(descriptionBlock) || cleanText(metaContent(html, "description", "name"));
  let cover = "";
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const candidate = absoluteUrl(attr(match[0], "src"), sourceUrl);
    if (candidate.includes("/asura-images/covers/")) {
      cover = candidate;
      break;
    }
  }
  const chapters: AsuraChapter[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = absoluteUrl(match[1] ?? "", sourceUrl).replace(/#.*$/, "");
    const number = url.match(/\/chapter\/(\d+(?:\.\d+)?)$/i)?.[1];
    if (!number || seen.has(number)) continue;
    seen.add(number);
    const text = cleanText(match[2] ?? "");
    chapters.push({
      number,
      title: `Chapter ${number}`,
      url,
      dateLabel: text.replace(new RegExp(`^Chapter\\s*${number.replace(".", "\\.")}\\s*`, "i"), "").trim(),
    });
  }
  chapters.sort((a, b) => Number(a.number) - Number(b.number));
  const labeledLink = (label: string) => {
    const expression = new RegExp(`${label}[\\s\\S]{0,700}?<a[^>]*>([\\s\\S]*?)<\\/a>`, "i");
    return cleanText(html.match(expression)?.[1] ?? "");
  };
  const genres = [...html.matchAll(/<a\b[^>]*href=["'][^"']*[?&]genres=[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((match) => cleanText(match[1] ?? ""))
    .filter(Boolean);
  return {
    slug,
    title,
    synopsis,
    cover,
    url: asuraComicUrl(slug),
    status: html.match(/>\s*Status\s*<[\s\S]{0,400}?>\s*(ongoing|hiatus|dropped|completed)\s*</i)?.[1]?.toLowerCase() ?? "",
    type: html.match(/>\s*Type\s*<[\s\S]{0,400}?>\s*(manhwa|manga|manhua)\s*</i)?.[1]?.toLowerCase() ?? "",
    author: labeledLink("Author"),
    artist: labeledLink("Artist"),
    rating: cleanText(html.match(/<span[^>]+data-series-rating[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? ""),
    genres: [...new Set(genres)],
    chapters,
  };
}

/** Parses only real reader pages, excluding covers and recommendation cards. */
export function parseAsuraChapter(html: string, sourceUrl: string): AsuraChapterContent {
  const pages: AsuraPage[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<div\b[^>]*data-page=["'](\d+)["'][^>]*>([\s\S]*?)<\/div>/gi)) {
    const container = match[0];
    const tag = container.match(/<img\b[^>]*>/i)?.[0] ?? "";
    if (!attr(tag, "data-page-index")) continue;
    const url = absoluteUrl(attr(tag, "src"), sourceUrl);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const ratio = container.match(/aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/i);
    pages.push({ url, width: Number(ratio?.[1] ?? 0), height: Number(ratio?.[2] ?? 0) });
  }
  const related = (rel: "next" | "prev") => {
    for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
      if (attr(match[0], "rel").toLowerCase() === rel) return absoluteUrl(attr(match[0], "href"), sourceUrl);
    }
    return "";
  };
  return {
    title: cleanText(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s*-\s*Read Online\s*\|\s*Asura Scans\s*$/i, ""),
    url: sourceUrl,
    pages,
    previousUrl: related("prev"),
    nextUrl: related("next"),
  };
}
