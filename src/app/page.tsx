"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type { Facility, SearchResult } from "@/lib/types";

const Map = dynamic(() => import("@/components/Map"), { ssr: false, loading: () => <div className="map-placeholder">Loading map…</div> });
const programs = ["All", "Waste", "Clean water", "Clean air", "Drinking water"];

function FacilityDetails({ facility, onClose }: { facility: Facility; onClose: () => void }) {
  return <section className="details">
    <button className="back" onClick={onClose}>← Back to results</button>
    <div className="eyebrow">FACILITY RECORD</div>
    <h2>{facility.name}</h2>
    <p className="muted">{facility.address || "Address not reported"}</p>
    <div className="tags">{facility.programs.map((program) => <span className="tag" key={program}>{program}</span>)}</div>
    <div className="detail-block"><h3>Reported compliance</h3>
      {facility.statuses.map(({ program, status }) => <div className="detail-row" key={program}><span>{program}</span><strong>{status}</strong></div>)}
      <p className="fine">“No Violation Identified” means EPA reports no identified violation for that program; it is not a safety guarantee. Violation or noncompliance statuses indicate a reported compliance issue, which may be an allegation rather than a final adjudication. “Not reported” means no status was provided in this response. Definitions and reporting periods vary by program. <a className="inline-link" href="https://echo.epa.gov/help/reports/dfr-data-dictionary" target="_blank" rel="noreferrer">See EPA&apos;s definitions ↗</a></p>
    </div>
    <div className="detail-block"><h3>Inspection &amp; enforcement</h3>
      <div className="detail-row"><span>Last inspection</span><strong>{facility.lastInspection ?? "Not reported"}</strong></div>
      <div className="detail-row"><span>Inspections, past 5 years</span><strong>{facility.inspections ?? "Not reported"}</strong></div>
      <div className="detail-row"><span>Formal actions, past 5 years</span><strong>{facility.formalActions ?? "Not reported"}</strong></div>
      <div className="detail-row"><span>Informal actions, past 5 years</span><strong>{facility.informalActions ?? "Not reported"}</strong></div>
      <div className="detail-row"><span>Last formal action</span><strong>{facility.lastFormalAction ?? "Not reported"}</strong></div>
      <div className="detail-row"><span>Last informal action</span><strong>{facility.lastInformalAction ?? "Not reported"}</strong></div>
    </div>
    <div className="detail-block"><h3>Location &amp; source</h3>
      <div className="detail-row"><span>Coordinates</span><strong>{facility.lat.toFixed(5)}, {facility.lon.toFixed(5)}</strong></div>
      <div className="detail-row"><span>Distance</span><strong>{facility.distance.toFixed(1)} miles</strong></div>
      <div className="detail-row"><span>EPA registry ID</span><strong>{facility.id}</strong></div>
    </div>
    <a className="source-button" href={`https://echo.epa.gov/detailed-facility-report?fid=${encodeURIComponent(facility.id)}`} target="_blank" rel="noreferrer">View full EPA report <span>↗</span></a>
    <p className="fine">The EPA report provides additional inspection, compliance, and enforcement history and context.</p>
  </section>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [radius, setRadius] = useState(5);
  const [searchRadius, setSearchRadius] = useState(5);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ location: query, radius: String(radius) });
      const response = await fetch(`/api/search?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Search failed.");
      setResult(data as SearchResult);
      setSearchRadius(radius);
      setSelected(null);
      setFilter("All");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => result?.facilities.filter((facility) => filter === "All" || facility.programs.includes(filter)) ?? [], [result, filter]);
  const selectedFacility = result?.facilities.find((facility) => facility.id === selected);
  const mapResult = useMemo(() => result ? { ...result, facilities: filtered } : null, [result, filtered]);

  return <main>
    <header className="header"><Link href="/" className="brand"><span className="brand-icon">◉</span> echowatch<span className="brand-dot">.</span></Link><span className="header-note"><span className="live-dot" /> PUBLIC EPA DATA, MADE EXPLORABLE</span><a className="header-link" href="https://echo.epa.gov/" target="_blank" rel="noreferrer">About EPA ECHO ↗</a></header>
    <section className="intro">
      <div className="intro-copy"><div className="eyebrow"><span className="eyebrow-line" /> A LITTLE MORE LOCAL KNOWLEDGE</div><h1>Know what&apos;s<br /><em>around you.</em></h1><p>Explore environmental facility records in your neighborhood, straight from the EPA. Just the data, with the context to understand it.</p></div>
      <div className="intro-aside"><span className="aside-symbol">✳</span><p>A clearer picture<br /><strong>starts close to home.</strong></p><span>EPA ECHO FACILITY EXPLORER / 01</span></div>
    </section>
    <section className="search-panel">
      <form onSubmit={search}>
        <div className="search-heading"><div><span className="step">01</span><strong>Start with a location</strong></div><span className="search-hint">Search anywhere in the United States</span></div>
        <div className="search-controls"><label className="input-wrap"><span className="search-icon">⌕</span><span className="sr-only">Address or ZIP code</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Enter an address or ZIP code" required maxLength={200} /></label>
          <label className="radius-select"><span>RADIUS</span><select value={radius} onChange={(event) => setRadius(Number(event.target.value))} aria-label="Search radius"><option value={1}>1 mile</option><option value={5}>5 miles</option><option value={10}>10 miles</option><option value={25}>25 miles</option></select></label>
          <button className="search-button" disabled={loading}>{loading ? "Searching…" : "Explore area"} <span>↗</span></button></div>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </section>
    <section className="workspace">
      <div className="section-title"><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR AREA, IN CONTEXT</div><h2>Explore the records<span>.</span></h2></div><p>Real places. Public records.<br />A better-informed perspective.</p></div>
      <div className="explorer">
        <div className="sidebar">
          {!result ? <div className="empty-sidebar"><div className="empty-icon">⌁</div><h3>Your search starts here.</h3><p>Enter a location above to see EPA-regulated facilities nearby.</p><div className="empty-divider" /><span>WHAT YOU CAN EXPLORE</span><ul><li>Waste handlers</li><li>Clean Water Act facilities</li><li>Clean Air Act facilities</li><li>Drinking-water systems</li></ul></div> : selectedFacility ? <FacilityDetails facility={selectedFacility} onClose={() => setSelected(null)} /> :
            <><div className="results-header"><div className="eyebrow">NEAR YOUR SEARCH</div><h3>{filtered.length.toLocaleString()} mapped {filtered.length === 1 ? "facility" : "facilities"}</h3><p>{result.location.label}</p><p className="fine">{result.total.toLocaleString()} total ECHO records; {result.returned.toLocaleString()} returned by EPA. {result.omitted.toLocaleString()} returned records omitted because they are outside the four programs, lack usable coordinates or IDs, or exceed the 2,000 map limit. When limited, only the nearest eligible facilities are shown; filters apply to those mapped records. {result.returned < result.total && "EPA did not return every matching record; narrow the radius for more complete results."}</p></div>
              <div className="filters" aria-label="Filter by program">{programs.map((program) => <button key={program} className={filter === program ? "active" : ""} onClick={() => { setFilter(program); setSelected(null); }}>{program}</button>)}</div>
              <div className="results-list">{filtered.length === 0 ? <p className="muted no-results">No mapped facilities match this filter.</p> : filtered.map((facility) => <button className="facility-card" key={facility.id} onClick={() => setSelected(facility.id)}><div className="card-top"><span className="card-marker">●</span><span>{facility.distance.toFixed(1)} MI AWAY</span><span className="card-arrow">↗</span></div><strong>{facility.name}</strong><p>{facility.address || "Address not reported"}</p><div className="tags">{facility.programs.map((program) => <span className="tag" key={program}>{program}</span>)}</div></button>)}</div></>}
        </div>
        <div className="map-area">{mapResult ? <Map result={mapResult} radius={searchRadius} selected={selected} onSelect={setSelected} /> : <div className="map-empty"><div className="map-grid" /><div className="map-empty-content"><div className="map-pin">✳</div><strong>A closer look at your corner of the world.</strong><span>Your map will appear here after you search.</span></div><span className="map-empty-label">YOUR NEIGHBORHOOD AWAITS</span></div>}
          {result && <div className="map-legend"><span className="legend-home" /> Search location <span className="legend-facility" /> EPA facility</div>}
        </div>
      </div>
      <div className="context"><div className="context-icon">i</div><div><strong>Data, not a safety verdict.</strong><p>A facility&apos;s presence or compliance status does not automatically mean it is unsafe. EPA records can be incomplete or delayed; “no violation identified” is not a guarantee of safety. Open the full EPA report for details, dates, and context.</p></div><a href="https://echo.epa.gov/resources/echo-data/about-the-data" target="_blank" rel="noreferrer">Understand the data ↗</a></div>
    </section>
    <footer><span className="brand">echowatch<span className="brand-dot">.</span></span><span>Built for curiosity. Grounded in public data.</span><span>DATA: US EPA ECHO · MAP: OPENSTREETMAP</span></footer>
  </main>;
}
