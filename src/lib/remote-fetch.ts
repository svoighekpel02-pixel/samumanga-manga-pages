/** All imported remote URLs must stay on public, HTTPS comic providers. */
const COMIC_DOMAINS = ["webtoons.com", "webtoon.net", "pstatic.net", "mangadex.org", "mangadex.network", "mangadex.tv", "asuracomic.net", "asurascans.com", "asuratoon.com", "flamecomics.com", "reaperscans.com"];

export function validateRemoteUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
    throw new Error("El enlace debe ser HTTPS y de un proveedor de cómics compatible.");
  }
  if (!COMIC_DOMAINS.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) {
      throw new Error("Ese proveedor no es compatible. Usa un enlace de Asura Scans o MangaDex.");
  }
  return url;
}

export async function fetchComic(value: string, init?: RequestInit): Promise<Response> {
  let url = validateRemoteUrl(value);
  for (let redirects = 0; redirects <= 4; redirects++) {
    const response = await fetch(url, { ...init, redirect: "manual" });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Redirección sin destino.");
      url = validateRemoteUrl(new URL(location, url).href);
      continue;
    }
    return response;
  }
  throw new Error("Demasiadas redirecciones.");
}

export async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(response.headers.get("content-length")) > maxBytes) throw new Error("El archivo es demasiado grande.");
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("El archivo es demasiado grande.");
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}