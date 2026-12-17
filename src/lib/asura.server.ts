import { UA } from "./chapter-parse";
import { fetchComic, readBounded, validateRemoteUrl } from "./remote-fetch";
import {
  ASURA_ORIGIN,
  asuraComicUrl,
  asuraSlugFromUrl,
  parseAsuraCatalog,
  parseAsuraChapter,
  parseAsuraSeries,
  type AsuraComic,
} from "./asura";

const headers = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
};

async function getHtml(url: string) {
  const response = await fetchComic(url, { headers });
  if (!response.ok) throw new Error(`Asura Scans returned ${response.status}`);
  return {
    html: new TextDecoder().decode(await readBounded(response, 5 * 1024 * 1024)),
    url: response.url || url,
  };
}

function validateSeriesUrl(value: string) {
  const url = validateRemoteUrl(value);
  if (!asuraSlugFromUrl(url.href) || /\/chapter\//i.test(url.pathname)) throw new Error("Invalid Asura series URL");
  return asuraComicUrl(asuraSlugFromUrl(url.href));
}

function validateChapterUrl(value: string) {
  const url = validateRemoteUrl(value);
  if (!asuraSlugFromUrl(url.href) || !/\/chapter\/\d+(?:\.\d+)?\/?$/i.test(url.pathname)) {
    throw new Error("Invalid Asura chapter URL");
  }
  url.hash = "";
  return url.href;
}

async function getCatalogPage(query: string, page: number) {
  const url = new URL(`${ASURA_ORIGIN}/browse`);
  if (query) url.searchParams.set("search", query);
  if (page > 1) url.searchParams.set("page", String(page));
  const { html, url: finalUrl } = await getHtml(url.href);
  return parseAsuraCatalog(html, finalUrl);
}

export async function fetchAsuraCatalog(query: string) {
  const first = await getCatalogPage(query, 1);
  if (first.lastPage === 1) return first.items;
  const pageNumbers = Array.from({ length: Math.min(first.lastPage, 25) - 1 }, (_, index) => index + 2);
  const rest = await Promise.all(pageNumbers.map((page) => getCatalogPage(query, page)));
  const unique = new Map<string, AsuraComic>();
  for (const item of [...first.items, ...rest.flatMap((page) => page.items)]) unique.set(item.slug, item);
  return [...unique.values()];
}

export async function fetchAsuraSeries(value: string) {
  const url = validateSeriesUrl(value);
  const { html, url: finalUrl } = await getHtml(url);
  return parseAsuraSeries(html, finalUrl);
}

export async function fetchAsuraChapter(value: string) {
  const url = validateChapterUrl(value);
  const { html, url: finalUrl } = await getHtml(url);
  return parseAsuraChapter(html, finalUrl);
}

export async function importFirstAsuraChapter(value: string, requestedChapter = "") {
  const series = await fetchAsuraSeries(value);
  const chapter = requestedChapter
    ? series.chapters.find((item) => item.number === requestedChapter)
    : series.chapters[0];
  if (!chapter) throw new Error("No chapters found");
  const content = await fetchAsuraChapter(chapter.url);
  if (content.pages.length === 0) throw new Error("No reader pages found");
  return { series, chapter, content };
}
