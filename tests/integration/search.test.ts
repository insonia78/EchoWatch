import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/search/route";
import fixtures from "../fixtures/upstreams.json";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("search handler and upstream contracts", () => {
  it("geocodes a ZIP and maps, sorts and counts eligible EPA facilities", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname === "api.zippopotam.us") {
        expect(url.pathname).toBe("/us/20001");
        return Response.json(fixtures.zip);
      }
      expect(url.hostname).toBe("echodata.epa.gov");
      expect(url.searchParams.get("p_lat")).toBe("38.9");
      expect(url.searchParams.get("p_long")).toBe("-77");
      expect(url.searchParams.get("p_radius")).toBe("5");
      return Response.json({
        Results: { ...fixtures.epa.Results, Facilities: [...fixtures.epa.Results.Facilities].reverse() },
      });
    });
    vi.stubGlobal("fetch", fetch);

    const response = await GET(new Request("http://localhost/api/search?location=20001&radius=5"));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.location.label).toContain("20001");
    expect(result).toMatchObject({ total: 3, returned: 3, omitted: 1 });
    expect(result.facilities.map((facility: { id: string }) => facility.id)).toEqual(["100", "200"]);
    expect(result.facilities[0]).toMatchObject({
      name: "Nearby Waste Facility",
      programs: ["Waste"],
      statuses: [{ program: "Waste", status: "No Violation Identified" }],
      inspections: "2",
    });
    expect(result.facilities[0].distance).toBeLessThan(result.facilities[1].distance);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("collects and deduplicates results from subdivided EPA bounds", async () => {
    const facility = fixtures.epa.Results.Facilities[0];
    let epaCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname === "api.zippopotam.us") return Response.json(fixtures.zip);
      epaCalls++;
      if (!url.searchParams.has("xmin")) {
        return Response.json({ Results: { Message: "Success", QueryRows: 2, Facilities: [facility] } });
      }
      if (epaCalls === 2) {
        return Response.json({ Results: { Message: "Success", QueryRows: 2, Facilities: [facility] } });
      }
      return Response.json({ Results: { Message: "Success", QueryRows: 1, Facilities: [facility] } });
    }));

    const response = await GET(new Request("http://localhost/api/search?location=20001&radius=5"));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(epaCalls).toBe(6);
    expect(result).toMatchObject({ total: 2, returned: 1, omitted: 0 });
    expect(result.facilities.map((item: { id: string }) => item.id)).toEqual(["100"]);
  });

  it("uses address geocoding and returns an empty result when EPA has no matches", async () => {
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "nominatim.openstreetmap.org") {
        expect(url.searchParams.get("q")).toBe("1 Main St");
        expect(url.searchParams.get("countrycodes")).toBe("us");
        expect(init?.headers).toMatchObject({ "User-Agent": expect.stringContaining("EchoWatch") });
        return Response.json([{ lat: "38.9", lon: "-77", display_name: "1 Main St, Washington, DC" }]);
      }
      expect(url.hostname).toBe("echodata.epa.gov");
      return Response.json({ Results: { Message: "No Results" } });
    });
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request("http://localhost/api/search?location=1%20Main%20St&radius=1"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      location: { lat: 38.9, lon: -77, label: "1 Main St, Washington, DC" },
      facilities: [], total: 0, returned: 0, omitted: 0,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("surfaces upstream errors as a 502 response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(new Request("http://localhost/api/search?location=20001&radius=5"));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Upstream service returned HTTP 503." });
  });
});
