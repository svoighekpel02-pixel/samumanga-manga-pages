import { describe, expect, it } from "vitest";
import { asuraComicUrl, asuraSlugFromUrl, parseAsuraCatalog, parseAsuraChapter, parseAsuraSeries } from "@/lib/asura";

const catalogHtml = `
<a href="/comics/nano-machine-a2cee785" class="block group"><div>
<img src="https://cdn.asurascans.com/asura-images/covers/nano-machine.e31bdb-400.webp" alt="Nano Machine">
<span>9.2</span><span>343 Chs.</span><span>Chapters</span><span>ongoing</span><span>manhwa</span>
</div></a>
<a href="/comics/nano-machine-a2cee785"><img src="https://cdn.asurascans.com/asura-images/covers/nano-machine.e31bdb-400.webp" alt="Nano Machine"></a>
<a href="/browse?page=5">5</a>`;

const seriesHtml = `
<meta property="og:title" content="Damn Reincarnation | Asura Scans">
<img src="https://cdn.asurascans.com/asura-images/covers/damn-reincarnation.d3e33a-400.webp" alt="Damn Reincarnation">
<h1>Damn Reincarnation</h1>
<div id="description-text"><p>Hamel died. &quot;Yes.&quot; He returned.</p></div>
<div>Status</div><span>ongoing</span><div>Type</div><span>manhwa</span>
<div>Author</div><a href="/browse?author=Park">Park Jungyeol</a>
<div>Artist</div><a href="/browse?artist=Terapin">Terapin Studio</a>
<span data-series-rating> 9.6 </span>
<a href="/browse?genres=action">Action</a>
<a href="https://asurascans.com/comics/damn-reincarnation-a2cee785/chapter/81.5"><span>Chapter <!-- -->81.5</span><span>Nov 13, 2026</span></a>
<a href="https://asurascans.com/comics/damn-reincarnation-a2cee785/chapter/1"><span>Chapter <!-- -->1</span><span>Aug 21, 2022</span></a>`;

const chapterHtml = `
<title>Damn Reincarnation Chapter 1 - Read Online | Asura Scans</title>
<link rel="next" href="https://asurascans.com/comics/damn-reincarnation-a2cee785/chapter/2">
<div data-page="0" style="aspect-ratio:1200 / 800"><img src="https://cdn.asurascans.com/asura-images/chapters/damn-reincarnation/1/001.webp?v=1" data-page-index="0"></div>
<div data-page="1" style="aspect-ratio:760 / 13000"><img src="https://cdn.asurascans.com/asura-images/chapters/damn-reincarnation/1/002.webp?v=1" data-page-index="1"></div>
<img src="https://cdn.asurascans.com/asura-images/covers/damn-reincarnation.d3e33a-400.webp" alt="cover">`;

describe("Asura Scans adapter", () => {
  it("parses and deduplicates catalog cards and discovers all pages", () => {
    const result = parseAsuraCatalog(catalogHtml);
    expect(result.lastPage).toBe(5);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ slug: "nano-machine-a2cee785", title: "Nano Machine", chapters: 343, rating: "9.2", status: "ongoing" });
  });

  it("keeps the full synopsis, decimal chapters, and ascending reading order", () => {
    const series = parseAsuraSeries(seriesHtml, asuraComicUrl("damn-reincarnation-a2cee785"));
    expect(series.synopsis).toBe('Hamel died. "Yes." He returned.');
    expect(series.chapters.map((chapter) => chapter.number)).toEqual(["1", "81.5"]);
    expect(series.author).toBe("Park Jungyeol");
    expect(series.genres).toEqual(["Action"]);
  });

  it("returns only reader pages with their reserved dimensions", () => {
    const chapter = parseAsuraChapter(chapterHtml, "https://asurascans.com/comics/damn-reincarnation-a2cee785/chapter/1");
    expect(chapter.pages).toHaveLength(2);
    expect(chapter.pages[1]).toMatchObject({ width: 760, height: 13000 });
    expect(chapter.nextUrl).toContain("/chapter/2");
  });

  it("accepts only Asura comic URLs when deriving reader routes", () => {
    expect(asuraSlugFromUrl("https://asurascans.com/comics/nano-machine-a2cee785/chapter/1")).toBe("nano-machine-a2cee785");
    expect(asuraSlugFromUrl("https://example.com/comics/nano-machine-a2cee785")).toBe("");
  });
});
