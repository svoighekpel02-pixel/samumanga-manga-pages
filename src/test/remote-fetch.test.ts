import { describe, expect, it } from "vitest";
import { readBounded, validateRemoteUrl } from "@/lib/remote-fetch";

describe("remote comic safety", () => {
  it("rejects local and unrelated destinations", () => {
    for (const url of ["https://127.0.0.1/", "https://localhost/", "https://169.254.169.254/", "https://webtoons.com.attacker.test/", "https://[::1]/"]) {
      expect(() => validateRemoteUrl(url)).toThrow();
    }
  });
  it("allows provider pages and their panel CDNs", () => {
    expect(validateRemoteUrl("https://www.webtoons.com/es/action/a/viewer").hostname).toBe("www.webtoons.com");
    expect(validateRemoteUrl("https://uploads.mangadex.org/covers/a.jpg").hostname).toBe("uploads.mangadex.org");
  });
  it("rejects credentials and non-HTTPS URLs", () => {
    expect(() => validateRemoteUrl("https://user:password@www.webtoons.com/")).toThrow();
    expect(() => validateRemoteUrl("http://www.webtoons.com/")).toThrow();
  });
  it("limits the downloaded body", async () => {
    await expect(readBounded(new Response("12345"), 4)).rejects.toThrow();
    expect(await readBounded(new Response("1234"), 4)).toHaveLength(4);
  });
});