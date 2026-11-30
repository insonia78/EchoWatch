"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Facility, SearchResult } from "@/lib/types";

type Props = {
  result: SearchResult;
  radius: number;
  selected: string | null;
  onSelect: (id: string) => void;
};

export default function Map({ result, radius, selected, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { zoomControl: false });
    map.current = instance;
    L.control.zoom({ position: "bottomright" }).addTo(instance);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(instance);
    return () => { instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const center = L.latLng(result.location.lat, result.location.lon);
    map.current?.fitBounds(center.toBounds(radius * 1609.344 * 2), { padding: [24, 24] });
  }, [result.location, radius]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const layer = L.layerGroup().addTo(instance);
    const center: L.LatLngExpression = [result.location.lat, result.location.lon];
    L.circle(center, { radius: radius * 1609.344, color: "#288a77", fillColor: "#62bca9", fillOpacity: 0.08, weight: 1.5 }).addTo(layer);
    L.circleMarker(center, { radius: 8, color: "#fff", fillColor: "#162e29", fillOpacity: 1, weight: 3 }).addTo(layer).bindTooltip("Your search location");
    result.facilities.forEach((facility: Facility) => {
      const active = selected === facility.id;
      const tooltip = document.createElement("span");
      tooltip.textContent = facility.name;
      L.circleMarker([facility.lat, facility.lon], {
        radius: active ? 9 : 5, color: "#fff", weight: active ? 3 : 1.5,
        fillColor: active ? "#172e29" : "#df8152", fillOpacity: 0.95,
      }).addTo(layer).on("click", () => onSelectRef.current(facility.id)).bindTooltip(tooltip);
    });
    return () => { layer.remove(); };
  }, [result, radius, selected]);

  return <div ref={container} className="map" aria-label="Map of EPA facilities and the selected search radius" />;
}
