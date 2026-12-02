import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/search/route";

afterEach(() => vi.unstubAllGlobals());

describe("search request validation", () => {
  it.each([
    ["missing location", "?radius=5"],
    ["blank location", "?location=%20%20&radius=5"],
    ["location over 200 characters", `?location=${"a".repeat(201)}&radius=5`],
    ["missing radius", "?location=20001"],
    ["unsupported radius", "?location=20001&radius=2"],
    ["non-numeric radius", "?location=20001&radius=abc"],
  ])("rejects %s without contacting upstream services", async (_description, query) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request(`http://localhost/api/search${query}`));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Enter an address or ZIP code and select a valid radius." });
    expect(fetch).not.toHaveBeenCalled();
  });
});
