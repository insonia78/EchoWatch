export type Facility = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
  programs: string[];
  statuses: { program: string; status: string }[];
  lastInspection: string | null;
  inspections: string | null;
  formalActions: string | null;
  informalActions: string | null;
  lastFormalAction: string | null;
  lastInformalAction: string | null;
  distance: number;
};

export type SearchResult = {
  location: { lat: number; lon: number; label: string };
  facilities: Facility[];
  total: number;
  omitted: number;
  returned: number;
};
