import { readFileSync } from "node:fs";

const fixtures = JSON.parse(readFileSync(new URL("./upstreams.json", import.meta.url), "utf8"));
const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "api.zippopotam.us") {
    if (url.pathname === "/us/20001") return Response.json(fixtures.zip);
    if (url.pathname === "/us/00000") return new Response(null, { status: 404 });
    throw new Error(`Unexpected ZIP request: ${url}`);
  }
  if (url.hostname === "echodata.epa.gov") {
    if (url.pathname === "/echo/echo_rest_services.get_facility_info") return Response.json(fixtures.epa);
    throw new Error(`Unexpected EPA request: ${url}`);
  }
  if (url.hostname === "nominatim.openstreetmap.org") {
    throw new Error(`Unexpected geocoding request: ${url}`);
  }
  return originalFetch(input, init);
};
