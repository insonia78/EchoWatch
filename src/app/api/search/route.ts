import { NextResponse } from "next/server";
import type { Facility, SearchResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const columns = "1,2,3,4,5,6,19,20,21,23,24,27,32,33,34,35,38,39,40,41,42,43,45,51,56,57,76";
const limit = 2000;
let lastAddressSearch = 0;
type RawFacility = Record<string, string | number | null>;
type EpaResults = { Message?: string; QueryRows?: string | number; Facilities?: RawFacility[] };
type Bounds = { west: number; east: number; south: number; north: number };

async function getJson(url: string, headers?: HeadersInit): Promise<unknown> {
  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Upstream service returned HTTP ${response.status}.`);
  return response.json();
}

function text(value: unknown): string | null {
  return value === null || value === undefined || value === "" ? null : String(value);
}

function distance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function epaSearch(params: URLSearchParams, bounds?: Bounds): Promise<EpaResults> {
  const search = new URLSearchParams(params);
  if (bounds) {
    search.set("xmin", String(bounds.west));
    search.set("xmax", String(bounds.east));
    search.set("ymin", String(bounds.south));
    search.set("ymax", String(bounds.north));
  }
  const data = await getJson(`https://echodata.epa.gov/echo/echo_rest_services.get_facility_info?${search}`) as { Results?: EpaResults };
  if (!data.Results || (data.Results.Message !== "Success" && data.Results.Message !== "No Results")) {
    throw new Error(`EPA search failed: ${data.Results?.Message || "unexpected response"}.`);
  }
  return data.Results;
}

async function collectBounds(params: URLSearchParams, bounds: Bounds, depth: number): Promise<RawFacility[]> {
  const result = await epaSearch(params, bounds);
  const count = Number(result.QueryRows ?? 0);
  if (!Number.isFinite(count)) throw new Error("EPA returned an invalid result count.");
  if (Array.isArray(result.Facilities) && result.Facilities.length >= count) return result.Facilities;
  if (count === 0) return [];
  if (depth >= 5) throw new Error("EPA returned too many facilities for this area. Try a smaller radius.");
  const midLon = (bounds.west + bounds.east) / 2;
  const midLat = (bounds.south + bounds.north) / 2;
  const parts: Bounds[] = [
    { west: bounds.west, east: midLon, south: bounds.south, north: midLat },
    { west: midLon, east: bounds.east, south: bounds.south, north: midLat },
    { west: bounds.west, east: midLon, south: midLat, north: bounds.north },
    { west: midLon, east: bounds.east, south: midLat, north: bounds.north },
  ];
  const records: RawFacility[] = [];
  for (const part of parts) records.push(...await collectBounds(params, part, depth + 1));
  return records;
}

function searchBounds(lat: number, lon: number, radius: number): Bounds[] {
  const angular = radius / 3958.8;
  const latitude = lat * Math.PI / 180;
  const latDelta = angular * 180 / Math.PI;
  const south = Math.max(-90, lat - latDelta);
  const north = Math.min(90, lat + latDelta);
  const lonDelta = south <= -90 || north >= 90 ? 180 : Math.asin(Math.min(1, Math.sin(angular) / Math.cos(latitude))) * 180 / Math.PI;
  const west = lon - lonDelta;
  const east = lon + lonDelta;
  if (west < -180) return [{ west: -180, east, south, north }, { west: west + 360, east: 180, south, north }];
  if (east > 180) return [{ west, east: 180, south, north }, { west: -180, east: east - 360, south, north }];
  return [{ west, east, south, north }];
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("location")?.trim() ?? "";
  const radius = Number(params.get("radius"));
  if (!query || query.length > 200 || ![1, 5, 10, 25].includes(radius)) {
    return NextResponse.json({ error: "Enter an address or ZIP code and select a valid radius." }, { status: 400 });
  }

  try {
    let location: SearchResult["location"];
    if (/^\d{5}$/.test(query)) {
      const data = await getJson(`https://api.zippopotam.us/us/${query}`) as {
        places?: { latitude: string; longitude: string; "place name": string; "state abbreviation": string }[];
      };
      const place = data.places?.[0];
      if (!place) throw new Error("No location was found for that ZIP code.");
      location = { lat: Number(place.latitude), lon: Number(place.longitude), label: `${query} · ${place["place name"]}, ${place["state abbreviation"]} (approximate ZIP center)` };
    } else {
      if (Date.now() - lastAddressSearch < 1100) {
        return NextResponse.json({ error: "Please wait a moment before searching another address." }, { status: 429 });
      }
      lastAddressSearch = Date.now();
      const geoParams = new URLSearchParams({ q: query, format: "jsonv2", countrycodes: "us", limit: "1" });
      const data = await getJson(`https://nominatim.openstreetmap.org/search?${geoParams}`, {
        "User-Agent": "EchoWatch local development (EPA facility explorer)",
      }) as { lat: string; lon: string; display_name: string }[];
      if (!data[0]) throw new Error("No US address was found. Try a more complete address.");
      location = { lat: Number(data[0].lat), lon: Number(data[0].lon), label: data[0].display_name };
    }
    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lon)) throw new Error("The geocoder returned an invalid location.");

    const epaParams = new URLSearchParams({
      output: "JSON", p_lat: String(location.lat), p_long: String(location.lon),
      p_radius: String(radius), qcolumns: columns,
    });
    const results = await epaSearch(epaParams);
    if (results.QueryRows == null && results.Message !== "No Results") throw new Error("EPA did not return a result count.");
    const total = Number(results.QueryRows ?? 0);
    if (!Number.isFinite(total)) throw new Error("EPA returned an invalid result count.");
    let records = results.Facilities ?? [];
    if (!Array.isArray(records)) throw new Error("EPA returned an unexpected facility list.");
    if (records.length < total) {
      const byId = new Map<string, RawFacility>();
      for (const bounds of searchBounds(location.lat, location.lon, radius)) {
        for (const record of await collectBounds(epaParams, bounds, 0)) {
          const id = text(record.RegistryID);
          if (id) byId.set(id, record);
        }
      }
      records = [...byId.values()];
    }

    const facilities: Facility[] = [];
    for (const record of records) {
      const groups = [
        { name: "Waste", id: record.RCRAIDs, type: record.RCRAPermitTypes, status: record.RCRAComplianceStatus },
        { name: "Clean water", id: record.NPDESIDs, type: record.CWAPermitTypes, status: record.CWAComplianceStatus },
        { name: "Clean air", id: record.AIRIDs, type: record.CAAPermitTypes, status: record.CAAComplianceStatus },
        { name: "Drinking water", id: record.SDWAIDs, type: record.SDWASystemTypes, status: record.SDWAComplianceStatus },
      ].filter((group) => text(group.id) || text(group.type) || text(group.status));
      const lat = Number(record.FacLat);
      const lon = Number(record.FacLong);
      if (!groups.length || !text(record.RegistryID) || !text(record.FacLat) || !text(record.FacLong) ||
          !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      facilities.push({
        id: String(record.RegistryID),
        name: text(record.FacName) ?? "Unnamed facility",
        address: [record.FacStreet, record.FacCity, record.FacState, record.FacZip].filter(Boolean).join(", "),
        lat, lon,
        programs: groups.map((group) => group.name),
        statuses: groups.map((group) => ({ program: group.name, status: text(group.status) ?? "Not reported" })),
        lastInspection: text(record.FacDateLastInspection),
        inspections: text(record.FacInspectionCount),
        formalActions: text(record.FacFormalActionCount),
        informalActions: text(record.FacInformalCount),
        lastFormalAction: text(record.FacDateLastFormalAction),
        lastInformalAction: text(record.FacDateLastInformalAction),
        distance: distance(location.lat, location.lon, lat, lon),
      });
    }
    facilities.sort((a, b) => a.distance - b.distance);
    return NextResponse.json({
      location, facilities: facilities.slice(0, limit), total, returned: records.length,
      omitted: records.length - Math.min(facilities.length, limit),
    } satisfies SearchResult);
  } catch (error) {
    console.error("Search failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "The search failed. Please try again." }, { status: 502 });
  }
}
