import pokemonCsv from "../data/Pokopia_cleaned.csv?raw";

export type Pokemon = {
  id: string;
  number: number;
  displayNumber: string;
  name: string;
  specialties: string[];
  idealHabitat: string;
  normalizedHabitat: string;
  favorites: string[];
  normalizedFavorites: string[];
  favoriteFood: string;
  missingFromCsv?: boolean;
};

export type Home = {
  id: string;
  name: string;
  size: 1 | 2 | 4;
  pokemonIds: string[];
  awesomePokemonIds: string[];
};

export type Area = {
  id: string;
  name: string;
  homes: Home[];
};

export type AssignmentState = {
  version: 1;
  areas: Area[];
};

export const DEFAULT_AREAS: Area[] = [
  { id: "wasted-wasteland", name: "Wasted Wasteland", homes: [] },
  { id: "bleak-beach", name: "Bleak Beach", homes: [] },
  { id: "rocky-highlands", name: "Rocky Highlands", homes: [] },
  { id: "shimmering-skylands", name: "Shimmering Skylands", homes: [] },
  { id: "pallatte-town", name: "Pallatte Town", homes: [] },
];

export const STORAGE_KEY = "pokopia-community-builder:v1";

export function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function slug(value: string): string {
  return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(field);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  row.push(field);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

export function loadPokemon(): Pokemon[] {
  const rows = parseCsv(pokemonCsv);
  const headers = rows[0].map((header) => normalize(header));

  const at = (row: string[], header: string) => row[headers.indexOf(normalize(header))]?.trim() ?? "";
  const numberCounts = new Map<string, number>();
  rows.slice(1).forEach((row) => {
    const displayNumber = at(row, "Number");
    numberCounts.set(displayNumber, (numberCounts.get(displayNumber) ?? 0) + 1);
  });

  return rows.slice(1).map((row) => {
    const displayNumber = at(row, "Number");
    const favorites = ["Favorite 1", "Favorite 2", "Favorite 3", "Favorite 4", "Favorite 5"]
      .map((header) => at(row, header))
      .filter(Boolean);
    const specialties = [at(row, "Specialty 1"), at(row, "Specialty 2")].filter(Boolean);
    const idealHabitat = at(row, "Ideal Habitat");

    return {
      id: numberCounts.get(displayNumber) === 1 ? displayNumber : `${displayNumber}-${slug(at(row, "Name"))}`,
      number: Number(displayNumber.replace(/\D/g, "")),
      displayNumber,
      name: at(row, "Name"),
      specialties,
      idealHabitat,
      normalizedHabitat: normalize(idealHabitat),
      favorites,
      normalizedFavorites: favorites.map(normalize),
      favoriteFood: at(row, "Favorite Food"),
    };
  });
}

export function initialAssignments(): AssignmentState {
  return {
    version: 1,
    areas: DEFAULT_AREAS.map((area) => ({ ...area, homes: [] })),
  };
}

export function loadAssignments(): AssignmentState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return initialAssignments();

  try {
    const parsed = JSON.parse(raw) as AssignmentState;
    const knownAreas = new Map(
      parsed.areas.map((area) => [
        area.id,
        {
          ...area,
          homes: area.homes.map((home) => ({
            ...home,
            awesomePokemonIds: (home.awesomePokemonIds ?? []).filter((id) => home.pokemonIds.includes(id)),
          })),
        },
      ]),
    );
    return {
      version: 1,
      areas: DEFAULT_AREAS.map((area) => knownAreas.get(area.id) ?? { ...area, homes: [] }),
    };
  } catch {
    return initialAssignments();
  }
}

export function saveAssignments(assignments: AssignmentState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments, null, 2));
}

export function specialtyBadges(pokemon: Pokemon): Array<"Litter" | "Gather"> {
  const values = pokemon.specialties.map(normalize);
  const badges: Array<"Litter" | "Gather"> = [];
  if (values.includes("litter")) badges.push("Litter");
  if (values.some((value) => value === "gather" || value.startsWith("gather "))) badges.push("Gather");
  return badges;
}

export function sharedFavorites(a?: Pokemon, b?: Pokemon): number {
  if (!a || !b) return 0;
  const anchorFavorites = new Set(a.normalizedFavorites);
  return b.normalizedFavorites.filter((favorite) => anchorFavorites.has(favorite)).length;
}

export function compatibilityLabel(anchor?: Pokemon, candidate?: Pokemon): string {
  if (!anchor || !candidate) return "Ready";
  if (anchor.normalizedHabitat !== candidate.normalizedHabitat) return "Caution";
  const shared = sharedFavorites(anchor, candidate);
  if (shared >= 3) return "Excellent";
  if (shared >= 1) return "Good";
  return "Habitat Match";
}
