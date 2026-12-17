import WebSocket from "ws";
// Free Microsoft Edge "Read Aloud" neural TTS (same service the edge-tts tool uses). No key needed.
const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const GEC_VERSION = "2-155.0.4283.45";
const HOST = "api.msedgeservices.com/tts/cognitiveservices/websocket/v1";
const WINDOWS_EPOCH = 11644473600n;
const PREFIX = new TextEncoder().encode("Copyright (C) Microsoft Corporation. All rights reserved.");
const mul = Math.imul;
const rol16 = (x: number) => ((x << 16) | (x >>> 16)) >>> 0;

function wordsLe4Even(data: Uint8Array): number[] {
  const padded = new Uint8Array(Math.ceil(data.length / 4) * 4 + (Math.ceil(data.length / 4) % 2) * 4);
  padded.set(data);
  const view = new DataView(padded.buffer);
  return Array.from({ length: padded.length / 4 }, (_, i) => view.getUint32(i * 4, true));
}

function cs64Digest(data: Uint8Array, sha: Uint8Array): Uint8Array {
  const words = wordsLe4Even(data);
  const key = wordsLe4Even(sha);
  const keyA = (key[0] ?? 0) | 1;
  const keyB = (key[1] ?? 0) | 1;
  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let i = 0; i < words.length; i += 2) {
    const x = words[i] ?? 0, y = words[i + 1] ?? 0;
    let t = rol16((mul(rol16(x), 0xef0569fb) + mul(x, keyA)) >>> 0);
    let q = mul(t, 0x76f50f34);
    swapAcc = (swapAcc + mul(rol16(q), 0xc3efea97) + q) >>> 0;
    t = rol16((mul(rol16(y), 0xc31713db) + mul(y, keyB)) >>> 0);
    q = mul(t, 0x1881ce3c);
    swapLast = (mul(rol16(q), 0x35bd1ec9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;
    state = mul((state + x) >>> 0, keyA);
    for (const k of [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83]) state = mul(rol16(state), k);
    t = mul(rol16((y + mul(state, keyB)) >>> 0), 0xa27416f5);
    t = mul(rol16(t), 0xd38396ff);
    acc = (acc + state) >>> 0;
    state = mul(rol16(mul(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = (acc + state) >>> 0;
  }
  const result = new Uint8Array(8);
  const out = new DataView(result.buffer);
  out.setUint32(0, (swapLast ^ state) >>> 0, true);
  out.setUint32(4, (swapAcc ^ acc) >>> 0, true);
  return result;
}

export async function generateSecMsGec() {
  const epochSeconds = BigInt(Math.floor(Date.now() / 1000)) + WINDOWS_EPOCH;
  const ticks = (epochSeconds - (epochSeconds % 300n)) * 10000000n;
  const suffix = new TextEncoder().encode(`${ticks}${TOKEN}`);
  const hashInput = new Uint8Array(PREFIX.length + suffix.length);
  hashInput.set(PREFIX);
  hashInput.set(suffix, PREFIX.length);
  const sha = new Uint8Array(await crypto.subtle.digest("SHA-256", hashInput));
  const cs64 = cs64Digest(hashInput, sha);
  const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${hex(cs64)}-${hex(sha)}`;
}

export type WordMark = { offset: number; duration: number; text: string }; // seconds
export type TtsResult = { audio: Uint8Array; words: WordMark[] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");
// Edge TTS requires canonical UUIDs for ConnectionId and X-RequestId.
const uid = () => crypto.randomUUID();

type Sock = { send(d: string): void; close(): void; addEventListener(t: string, f: (e: any) => void): void };

async function open(url: string): Promise<Sock> {
  const headers = {
    Upgrade: "websocket",
    Pragma: "no-cache",
    "Cache-Control": "no-cache",
    Cookie: `muid=${uid().toUpperCase()};`,
    Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
    "Sec-WebSocket-Version": "13",
    "Accept-Encoding": "gzip, deflate, br, zstd",
    "Accept-Language": "en-US,en;q=0.9",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.4283.45 Safari/537.36 Edg/155.0.4283.45",
  };
  if (typeof (globalThis as any).WebSocketPair !== "undefined") {
    const res = await fetch(url.replace("wss://", "https://"), { headers });
    const ws = (res as any).webSocket;
    if (!ws) throw new Error(`TTS conexión rechazada (${res.status})`);
    ws.accept();
    return ws;
  }
  const ws = new WebSocket(url, {
    headers: {
      Origin: headers.Origin,
      "User-Agent": headers["User-Agent"],
      Cookie: headers.Cookie,
      Pragma: headers.Pragma,
      "Cache-Control": headers["Cache-Control"],
      "Accept-Encoding": headers["Accept-Encoding"],
      "Accept-Language": headers["Accept-Language"],
      "Sec-WebSocket-Version": headers["Sec-WebSocket-Version"],
    },
  }) as unknown as WebSocket;
  ws.binaryType = "arraybuffer";
  await new Promise<void>((ok, ko) => {
    ws.addEventListener("open", () => ok());
    (ws as any).on("unexpected-response", (_request: unknown, response: { statusCode?: number; statusMessage?: string }) => {
      ko(new Error(`TTS handshake rechazado (${response.statusCode ?? "desconocido"} ${response.statusMessage ?? ""})`.trim()));
    });
    ws.addEventListener("error", (e: any) => ko(new Error(`TTS conexión fallida${e?.message ? `: ${e.message}` : ""}`)));
  });
  return ws as unknown as Sock;
}

export async function synthesize(text: string, voice = "es-US-AlonsoNeural", ratePct = 10, pitchHz = 0): Promise<TtsResult> {
  const url = `wss://${HOST}?Ocp-Apim-Subscription-Key=${TOKEN}&Sec-MS-GEC=${await generateSecMsGec()}&Sec-MS-GEC-Version=${GEC_VERSION}&ConnectionId=${uid()}`;
  const ws = await open(url);
  const ts = new Date().toString();
  const chunks: Uint8Array[] = [];
  const words: WordMark[] = [];
  const done = new Promise<void>((ok, ko) => {
    const timer = setTimeout(() => ko(new Error("TTS tiempo agotado")), 30000);
    ws.addEventListener("message", async (e: any) => {
      const d = e.data;
      if (typeof d === "string") {
        const sep = d.indexOf("\r\n\r\n");
        const head = d.slice(0, sep);
        if (head.includes("Path:turn.end")) { clearTimeout(timer); ok(); }
        else if (head.includes("Path:audio.metadata")) {
          let j: { Metadata?: Array<{ Type?: string; Data?: { Offset?: number; Duration?: number; text?: { Text?: string } } }> };
          try { j = JSON.parse(d.slice(sep + 4)); } catch { return; }
          for (const m of j.Metadata ?? []) if (m.Type === "WordBoundary")
            words.push({ offset: (m.Data?.Offset ?? 0) / 1e7, duration: (m.Data?.Duration ?? 0) / 1e7, text: m.Data?.text?.Text ?? "" });
        }
        return;
      }
      const buf = d instanceof ArrayBuffer
        ? new Uint8Array(d)
        : d instanceof Uint8Array
          ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength)
          : new Uint8Array(await (d as Blob).arrayBuffer());
      const first = buf[0], second = buf[1];
      if (first === undefined || second === undefined) return;
      const hl = (first << 8) | second;
      const head = new TextDecoder().decode(buf.slice(2, 2 + hl));
      if (head.includes("Path:audio")) chunks.push(buf.slice(2 + hl));
    });
    ws.addEventListener("close", () => { clearTimeout(timer); ok(); });
    ws.addEventListener("error", (e: any) => {
      clearTimeout(timer);
      ko(new Error(`TTS error${e?.message ? `: ${e.message}` : ""}`));
    });
  });
  ws.send(`X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"true"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`);
  const r = ratePct >= 0 ? `+${ratePct}%` : `${ratePct}%`;
  const pitch = `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`;
  const language = voice.split("-").slice(0, 2).join("-");
  ws.send(`X-RequestId:${uid()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${language}'><voice name='${voice}'><prosody pitch='${pitch}' rate='${r}' volume='+0%'>${esc(text)}</prosody></voice></speak>`);
  await done;
  try { ws.close(); } catch {}
  const len = chunks.reduce((a, c) => a + c.length, 0);
  if (!len) throw new Error("TTS sin audio");
  const audio = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { audio.set(c, o); o += c.length; }
  return { audio, words };
}
