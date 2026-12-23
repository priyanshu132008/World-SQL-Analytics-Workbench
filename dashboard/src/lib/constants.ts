/** Shared constants safe to import from client components (no engine code). */
export const CONTINENTS = [
  "Asia", "Europe", "North America", "Africa", "Oceania", "Antarctica", "South America",
] as const;
export type Continent = (typeof CONTINENTS)[number];
