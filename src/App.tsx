import { type CSSProperties, useEffect, useMemo, useState } from "react";
import {
  Area,
  AssignmentState,
  Home,
  Pokemon,
  compatibilityLabel,
  loadAssignments,
  loadPokemon,
  saveAssignments,
  sharedFavorites,
  specialtyBadges,
} from "./data";
import { POKEMON_TYPES } from "./typeData";

const pokemon = loadPokemon();
const pokemonById = new Map(pokemon.map((entry) => [entry.id, entry]));
const TYPE_COLORS: Record<string, string> = {
  normal: "#A8A77A",
  fire: "#EE8130",
  water: "#6390F0",
  electric: "#F7D02C",
  grass: "#7AC74C",
  ice: "#96D9D6",
  fighting: "#C22E28",
  poison: "#A33EA1",
  ground: "#E2BF65",
  flying: "#A98FF3",
  psychic: "#F95587",
  bug: "#A6B91A",
  rock: "#B6A136",
  ghost: "#735797",
  dragon: "#6F35FC",
  dark: "#705746",
  steel: "#B7B7CE",
  fairy: "#D685AD",
};

type DragPayload =
  | { source: "pool"; pokemonId: string }
  | { source: "home"; pokemonId: string; homeId: string };

type WorkflowView = "areas" | "home" | "pokemon";

function habitatOf(home: Home): string {
  const anchor = pokemonById.get(home.pokemonIds[0]);
  return anchor?.idealHabitat ?? "Unset";
}

function getAnchor(home?: Home): Pokemon | undefined {
  return home ? pokemonById.get(home.pokemonIds[0]) : undefined;
}

function countAreaPokemon(area: Area): number {
  return area.homes.reduce((total, home) => total + home.pokemonIds.length, 0);
}

function compatibilityScore(anchor: Pokemon | undefined, candidate: Pokemon): number {
  if (!anchor) return 0;
  const habitatScore = candidate.normalizedHabitat === anchor.normalizedHabitat ? 1000 : 0;
  return habitatScore + sharedFavorites(anchor, candidate) * 100;
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function specialtyMatches(entry: Pokemon, specialtyFilter: string): boolean {
  const normalizedFilter = normalizeText(specialtyFilter);
  if (!normalizedFilter) return true;
  return entry.specialties.some((specialty) => {
    const normalizedSpecialty = normalizeText(specialty);
    if (normalizedFilter === "gather") return normalizedSpecialty.startsWith("gather");
    return normalizedSpecialty === normalizedFilter;
  });
}

function pokemonCardStyle(types?: string[]): CSSProperties | undefined {
  const colors = types?.map((type) => TYPE_COLORS[type]).filter(Boolean);
  const color = colors?.[0];
  if (!color) return undefined;
  return {
    "--type-color": color,
    "--type-color-secondary": colors[1] ?? color,
  } as CSSProperties;
}

function awesomeSet(home: Home): Set<string> {
  return new Set(home.awesomePokemonIds);
}

function isPokemonAwesome(home: Home, pokemonId: string): boolean {
  return awesomeSet(home).has(pokemonId);
}

function isHomeAwesome(home: Home): boolean {
  if (!home.pokemonIds.length) return false;
  const awesomeIds = awesomeSet(home);
  return home.pokemonIds.every((pokemonId) => awesomeIds.has(pokemonId));
}

function findHome(state: AssignmentState, homeId?: string): { area: Area; home: Home } | undefined {
  if (!homeId) return undefined;
  for (const area of state.areas) {
    const home = area.homes.find((candidate) => candidate.id === homeId);
    if (home) return { area, home };
  }
  return undefined;
}

function removePokemonEverywhere(state: AssignmentState, pokemonId: string): AssignmentState {
  return {
    ...state,
    areas: state.areas.map((area) => ({
      ...area,
      homes: area.homes.map((home) => ({
        ...home,
        pokemonIds: home.pokemonIds.filter((id) => id !== pokemonId),
        awesomePokemonIds: home.awesomePokemonIds.filter((id) => id !== pokemonId),
      })),
    })),
  };
}

function AppBadge({ label }: { label: "Litter" | "Gather" }) {
  return (
    <span
      className="badge"
      title={`${label} Specialty Pokemon - special handling needed.`}
    >
      {label}
    </span>
  );
}

function PokemonLine({ entry, anchor }: { entry: Pokemon; anchor?: Pokemon }) {
  const mismatched = anchor && anchor.normalizedHabitat !== entry.normalizedHabitat;
  return (
    <div className="pokemon-line">
      <span className="mono">{entry.displayNumber}</span>
      <strong>{entry.name}</strong>
      <span className="habitat">[{entry.idealHabitat}]</span>
      {specialtyBadges(entry).map((badge) => (
        <AppBadge key={badge} label={badge} />
      ))}
      {mismatched ? (
        <span className="warning" title={`Habitat mismatch: anchor is ${anchor.idealHabitat}.`}>
          !
        </span>
      ) : null}
    </div>
  );
}

function FavoriteList({ entry, anchor }: { entry: Pokemon; anchor?: Pokemon }) {
  const anchorFavorites = new Set(anchor?.normalizedFavorites ?? []);
  return (
    <p className="favorite-list">
      Favorites:{" "}
      {entry.favorites.map((favorite, index) => {
        const shared = anchorFavorites.has(entry.normalizedFavorites[index]);
        return (
          <span key={favorite} className={shared ? "shared-favorite" : undefined}>
            {favorite}
            {index < entry.favorites.length - 1 ? ", " : ""}
          </span>
        );
      })}
    </p>
  );
}

function SpecialtyList({ entry }: { entry: Pokemon }) {
  return (
    <p className="specialty-list">
      Specialties:{" "}
      {entry.specialties.length ? (
        entry.specialties.map((specialty) => (
          <span key={specialty} className="specialty-chip">
            {specialty}
          </span>
        ))
      ) : (
        <span>None</span>
      )}
    </p>
  );
}

function TypeList({ types }: { types?: string[] }) {
  if (!types?.length) return null;
  return (
    <div className="type-list" aria-label="Pokemon types">
      {types.map((type) => (
        <span key={type} className="type-chip" style={pokemonCardStyle([type])}>
          {type}
        </span>
      ))}
    </div>
  );
}

export function App() {
  const [assignments, setAssignments] = useState(loadAssignments);
  const [activeAreaId, setActiveAreaId] = useState(() => assignments.areas[0]?.id ?? "");
  const [selectedHomeId, setSelectedHomeId] = useState<string>();
  const [expandedAreas, setExpandedAreas] = useState<Set<string>>(() => new Set(assignments.areas.map((area) => area.id)));
  const [expandedHomes, setExpandedHomes] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [habitatFilter, setHabitatFilter] = useState("");
  const [favoriteFilter, setFavoriteFilter] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [workflowView, setWorkflowView] = useState<WorkflowView>("areas");
  const [targetSlotIndex, setTargetSlotIndex] = useState<number>();
  const [message, setMessage] = useState("");

  const selected = findHome(assignments, selectedHomeId);
  const activeArea = assignments.areas.find((area) => area.id === activeAreaId) ?? assignments.areas[0];
  const selectedHome = selected?.home;
  const selectedAnchor = getAnchor(selectedHome);
  const typedQuery = query.trim();
  const hasAvailableFilters = Boolean(query || habitatFilter || favoriteFilter || specialtyFilter);
  const pickerResultKey = [
    selectedHomeId ?? "no-home",
    selectedAnchor?.id ?? "no-anchor",
    typedQuery.toLocaleLowerCase(),
    habitatFilter,
    favoriteFilter,
    specialtyFilter,
  ].join("|");

  useEffect(() => {
    saveAssignments(assignments);
  }, [assignments]);

  const assignedIds = useMemo(
    () => new Set(assignments.areas.flatMap((area) => area.homes.flatMap((home) => home.pokemonIds))),
    [assignments],
  );

  const habitats = useMemo(
    () => Array.from(new Set(pokemon.map((entry) => entry.idealHabitat))).sort(),
    [],
  );
  const favorites = useMemo(
    () => Array.from(new Set(pokemon.flatMap((entry) => entry.favorites))).sort(),
    [],
  );
  const specialties = useMemo(() => {
    const pinned = ["Litter", "Gather"];
    const allSpecialties = Array.from(new Set(pokemon.flatMap((entry) => entry.specialties))).sort((a, b) =>
      a.localeCompare(b),
    );
    return [
      ...pinned.filter((specialty) =>
        allSpecialties.some((candidate) => normalizeText(candidate) === normalizeText(specialty)),
      ),
      ...allSpecialties.filter(
        (specialty) => !pinned.some((pinnedSpecialty) => normalizeText(pinnedSpecialty) === normalizeText(specialty)),
      ),
    ];
  }, []);

  const availablePokemon = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return pokemon
      .filter((entry) => !assignedIds.has(entry.id))
      .filter((entry) => {
        if (!normalizedQuery) return true;
        return entry.name.toLocaleLowerCase().includes(normalizedQuery);
      })
      .filter((entry) => normalizedQuery || !habitatFilter || entry.idealHabitat === habitatFilter)
      .filter((entry) => normalizedQuery || !favoriteFilter || entry.favorites.includes(favoriteFilter))
      .filter((entry) => {
        if (normalizedQuery) return true;
        if (!specialtyFilter) return true;
        return specialtyMatches(entry, specialtyFilter);
      })
      .sort((a, b) => {
        if (normalizedQuery) return a.number - b.number;
        if (!selectedAnchor) return a.number - b.number;
        const scoreDelta = compatibilityScore(selectedAnchor, b) - compatibilityScore(selectedAnchor, a);
        if (scoreDelta) return scoreDelta;
        return a.number - b.number;
      });
  }, [assignedIds, favoriteFilter, habitatFilter, query, selectedAnchor, specialtyFilter]);

  function updateQuery(value: string) {
    setQuery(value);
  }

  function updateAssignments(updater: (state: AssignmentState) => AssignmentState) {
    setAssignments((current) => updater(current));
  }

  function addHome(areaId: string) {
    const name = window.prompt("Home name", "New Home");
    if (!name) return;
    const id = `home_${Date.now()}`;
    updateAssignments((state) => ({
      ...state,
      areas: state.areas.map((area) =>
        area.id === areaId
          ? { ...area, homes: [...area.homes, { id, name, size: 4, pokemonIds: [], awesomePokemonIds: [] }] }
          : area,
      ),
    }));
    setActiveAreaId(areaId);
    setSelectedHomeId(id);
    setExpandedHomes((current) => new Set(current).add(id));
    clearAvailableFilters();
    setTargetSlotIndex(undefined);
    setWorkflowView("home");
  }

  function selectArea(areaId: string) {
    const area = assignments.areas.find((candidate) => candidate.id === areaId);
    setActiveAreaId(areaId);
    setExpandedAreas((current) => new Set(current).add(areaId));
    setSelectedHomeId(area?.homes[0]?.id);
    setTargetSlotIndex(undefined);
    clearAvailableFilters();
    setWorkflowView(area?.homes[0] ? "home" : "areas");
  }

  function selectHome(homeId: string) {
    const match = findHome(assignments, homeId);
    if (match) {
      setActiveAreaId(match.area.id);
      setExpandedAreas((current) => new Set(current).add(match.area.id));
      setExpandedHomes((current) => new Set(current).add(homeId));
    }
    setSelectedHomeId(homeId || undefined);
    setTargetSlotIndex(undefined);
    clearAvailableFilters();
    setWorkflowView(homeId ? "home" : "areas");
  }

  function patchHome(homeId: string, patch: Partial<Home>) {
    updateAssignments((state) => ({
      ...state,
      areas: state.areas.map((area) => ({
        ...area,
        homes: area.homes.map((home) => (home.id === homeId ? { ...home, ...patch } : home)),
      })),
    }));
  }

  function deleteHome(home: Home) {
    if (home.pokemonIds.length && !window.confirm("Delete this home and return Pokemon to the pool?")) return;
    updateAssignments((state) => ({
      ...state,
      areas: state.areas.map((area) => ({
        ...area,
        homes: area.homes.filter((candidate) => candidate.id !== home.id),
      })),
    }));
    if (selectedHomeId === home.id) setSelectedHomeId(undefined);
  }

  function clearAvailableFilters() {
    setQuery("");
    setHabitatFilter("");
    setFavoriteFilter("");
    setSpecialtyFilter("");
  }

  function openPokemonPicker(index?: number) {
    if (!selectedHome) {
      setMessage("Select or add a home first.");
      setWorkflowView("areas");
      return;
    }
    setTargetSlotIndex(index);
    clearAvailableFilters();
    setWorkflowView("pokemon");
    setMessage("");
  }

  function assignToHome(pokemonId: string, homeId: string, index?: number): boolean {
    const target = findHome(assignments, homeId)?.home;
    if (!target) return false;
    const alreadyInTarget = target.pokemonIds.includes(pokemonId);
    const keepAwesome = alreadyInTarget && isPokemonAwesome(target, pokemonId);
    if (!alreadyInTarget && target.pokemonIds.length >= target.size) {
      setMessage(`${target.name} is full.`);
      return false;
    }

    updateAssignments((state) => {
      const cleaned = removePokemonEverywhere(state, pokemonId);
      return {
        ...cleaned,
        areas: cleaned.areas.map((area) => ({
          ...area,
          homes: area.homes.map((home) => {
            if (home.id !== homeId) return home;
            const nextIds = [...home.pokemonIds];
            const insertAt = index === undefined ? nextIds.length : Math.max(0, Math.min(index, nextIds.length));
            nextIds.splice(insertAt, 0, pokemonId);
            return {
              ...home,
              pokemonIds: nextIds,
              awesomePokemonIds: keepAwesome ? [...home.awesomePokemonIds, pokemonId] : home.awesomePokemonIds,
            };
          }),
        })),
      };
    });
    setMessage("");
    return true;
  }

  function choosePokemon(entry: Pokemon) {
    if (!selectedHome) {
      setMessage("Select an area and home first.");
      setWorkflowView("areas");
      return;
    }
    if (assignToHome(entry.id, selectedHome.id, targetSlotIndex)) {
      clearAvailableFilters();
      setTargetSlotIndex(undefined);
      setWorkflowView("home");
      setMessage(`${entry.name} added to ${selectedHome.name}.`);
    }
  }

  function returnToPool(pokemonId: string) {
    updateAssignments((state) => removePokemonEverywhere(state, pokemonId));
  }

  function toggleAwesome(homeId: string, pokemonId: string, awesome: boolean) {
    updateAssignments((state) => ({
      ...state,
      areas: state.areas.map((area) => ({
        ...area,
        homes: area.homes.map((home) => {
          if (home.id !== homeId) return home;
          const current = awesomeSet(home);
          if (awesome) current.add(pokemonId);
          else current.delete(pokemonId);
          return {
            ...home,
            awesomePokemonIds: home.pokemonIds.filter((id) => current.has(id)),
          };
        }),
      })),
    }));
  }

  function dragStart(event: React.DragEvent, payload: DragPayload) {
    const encoded = JSON.stringify(payload);
    event.dataTransfer.setData("application/json", encoded);
    event.dataTransfer.setData("text/plain", encoded);
    event.dataTransfer.effectAllowed = "move";
  }

  function dragPayload(event: React.DragEvent): DragPayload | undefined {
    try {
      const encoded = event.dataTransfer.getData("application/json") || event.dataTransfer.getData("text/plain");
      return JSON.parse(encoded) as DragPayload;
    } catch {
      return undefined;
    }
  }

  function printPlan() {
    const html = `
      <html>
        <head>
          <title>Pokopia Plan</title>
          <style>
            body { font-family: Arial, sans-serif; color: #111; }
            h1 { font-size: 22px; }
            h2 { border-bottom: 1px solid #333; padding-bottom: 4px; }
            .home { margin: 14px 0 18px; }
            .warning { border: 1px solid #111; padding: 0 4px; margin-left: 5px; }
            .badge { border: 1px solid #111; padding: 1px 4px; margin-left: 5px; }
            li { margin: 4px 0; }
          </style>
        </head>
        <body>
          <h1>Pokopia Community Plan</h1>
          ${assignments.areas
            .map(
              (area) => `
                <h2>${area.name} (${countAreaPokemon(area)} Pokemon)</h2>
                ${area.homes
                  .map((home) => {
                    const anchor = getAnchor(home);
                    return `
                      <div class="home">
                        <strong>${home.name} (${home.pokemonIds.length}/${home.size}) - ${habitatOf(home)}</strong>
                        ${isHomeAwesome(home) ? `<span class="badge">Awesome Home</span>` : ""}
                        <ul>
                          ${
                            home.pokemonIds
                              .map((id, index) => {
                                const entry = pokemonById.get(id);
                                if (!entry) return `<li>${id} <span class="warning">Missing from CSV</span></li>`;
                                const mismatch =
                                  anchor && anchor.normalizedHabitat !== entry.normalizedHabitat
                                    ? `<span class="warning">Habitat mismatch</span>`
                                    : "";
                                const badges = specialtyBadges(entry).map((badge) => `<span class="badge">${badge}</span>`).join("");
                                const awesome = isPokemonAwesome(home, id) ? `<span class="badge">Awesome</span>` : "";
                                return `<li>${index === 0 ? "* " : ""}${entry.displayNumber} ${entry.name} [${entry.idealHabitat}] ${badges} ${awesome} ${mismatch}</li>`;
                              })
                              .join("") || "<li>Empty</li>"
                          }
                        </ul>
                      </div>
                    `;
                  })
                  .join("")}
              `,
            )
            .join("")}
        </body>
      </html>
    `;
    const printWindow = window.open("", "_blank");
    printWindow?.document.write(html);
    printWindow?.document.close();
    printWindow?.print();
  }

  return (
    <div className="app-shell">
      <header>
        <div>
          <h1>Pokopia Community Builder</h1>
          <p>{pokemon.length} Pokemon loaded from CSV. {assignedIds.size} assigned.</p>
        </div>
        <button onClick={printPlan}>Print Plan</button>
      </header>

      <main className="layout">
        <section className="flow-panel" aria-label="Assignment flow">
          <div className="workflow-tabs" role="tablist" aria-label="Assignment steps">
            <button className={workflowView === "areas" ? "active" : ""} onClick={() => setWorkflowView("areas")}>
              1 Areas
            </button>
            <button
              className={workflowView === "home" ? "active" : ""}
              disabled={!selectedHome}
              onClick={() => setWorkflowView("home")}
            >
              2 Home
            </button>
            <button
              className={workflowView === "pokemon" ? "active" : ""}
              disabled={!selectedHome}
              onClick={() => openPokemonPicker()}
            >
              3 Pokemon
            </button>
          </div>
          <button onClick={() => activeArea && addHome(activeArea.id)}>Add Home</button>
          <span>
            {workflowView === "pokemon" && selectedHome
              ? `Adding to ${selectedHome.name}${targetSlotIndex === undefined ? "" : ` slot ${targetSlotIndex + 1}`}.`
              : selectedHome
                ? `${selected?.area.name ?? activeArea?.name ?? "Area"} / ${selectedHome.name}`
                : "Open an area, then add or select a home."}
          </span>
        </section>

        <aside className={`sidebar left workflow-section ${workflowView === "areas" ? "workflow-active" : ""}`}>
          <h2>Areas</h2>
          {assignments.areas.map((area) => {
            const areaOpen = expandedAreas.has(area.id);
            return (
              <section key={area.id} className="tree-group">
                <div className="area-row">
                  <button
                    className="icon-button"
                    onClick={() =>
                      setExpandedAreas((current) => {
                        const next = new Set(current);
                        next.has(area.id) ? next.delete(area.id) : next.add(area.id);
                        return next;
                      })
                    }
                  >
                    {areaOpen ? "v" : ">"}
                  </button>
                  <strong>{area.name} ({countAreaPokemon(area)})</strong>
                  <button onClick={() => addHome(area.id)}>Add</button>
                </div>
                {areaOpen ? (
                  <div className="home-list">
                    {area.homes.map((home) => {
                      const homeOpen = expandedHomes.has(home.id);
                      const anchor = getAnchor(home);
                      const hasMismatch = home.pokemonIds.some((id) => {
                        const entry = pokemonById.get(id);
                        return anchor && entry && entry.normalizedHabitat !== anchor.normalizedHabitat;
                      });
                      const homeAwesome = isHomeAwesome(home);
                      return (
                        <div
                          key={home.id}
                          className={`home-node ${selectedHomeId === home.id ? "selected" : ""} ${homeAwesome ? "awesome-home" : ""}`}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const payload = dragPayload(event);
                            if (payload && assignToHome(payload.pokemonId, home.id) && payload.source === "pool") {
                              clearAvailableFilters();
                            }
                          }}
                        >
                          <div className="home-row" onClick={() => selectHome(home.id)}>
                            <button
                              className="icon-button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setExpandedHomes((current) => {
                                  const next = new Set(current);
                                  next.has(home.id) ? next.delete(home.id) : next.add(home.id);
                                  return next;
                                });
                              }}
                            >
                              {homeOpen ? "v" : ">"}
                            </button>
                            <span className="home-title">{home.name} ({home.pokemonIds.length}/{home.size}) - {habitatOf(home)}</span>
                            {homeAwesome ? <span className="awesome-home-badge" title="All assigned Pokemon have awesome opinions here.">Awesome</span> : null}
                            {hasMismatch ? <span className="warning" title="One or more Pokemon do not match the anchor habitat.">!</span> : null}
                          </div>
                          {homeOpen ? (
                            <div className="tree-pokemon">
                              {home.pokemonIds.map((id, index) => {
                                const entry = pokemonById.get(id);
                                if (!entry) return <div key={id} className="missing">{id} missing from CSV</div>;
                                return (
                                  <div
                                    key={id}
                                    draggable
                                    onDragStart={(event) => dragStart(event, { source: "home", pokemonId: id, homeId: home.id })}
                                  >
                                    {index === 0 ? <span title="Anchor Pokemon">*</span> : null}
                                    <PokemonLine entry={entry} anchor={anchor} />
                                    {isPokemonAwesome(home, id) ? <span className="awesome-inline">Awesome</span> : null}
                                  </div>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </aside>

        <section className={`panel workflow-section ${workflowView === "home" ? "workflow-active" : ""} ${selectedHome && isHomeAwesome(selectedHome) ? "awesome-home-panel" : ""}`}>
          {selected && selectedHome ? (
            <>
              <div className="panel-heading">
                <div>
                  <p>{selected.area.name}</p>
                  <input
                    className="home-name"
                    value={selectedHome.name}
                    onChange={(event) => patchHome(selectedHome.id, { name: event.target.value })}
                  />
                </div>
                <button className="danger" onClick={() => deleteHome(selectedHome)}>Delete</button>
              </div>

              <div className="controls-row">
                <label>
                  Size
                  <select
                    value={selectedHome.size}
                    onChange={(event) => {
                      const size = Number(event.target.value) as 1 | 2 | 4;
                      if (size < selectedHome.pokemonIds.length) {
                        setMessage("Cannot shrink below current occupancy.");
                        return;
                      }
                      patchHome(selectedHome.id, { size });
                      setMessage("");
                    }}
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={4}>4</option>
                  </select>
                </label>
                <span>Habitat: <strong>{habitatOf(selectedHome)}</strong></span>
                <span>Anchor: <strong>{selectedAnchor?.name ?? "Unset"}</strong></span>
                {isHomeAwesome(selectedHome) ? <span className="awesome-home-badge">Awesome Home</span> : null}
                <button
                  disabled={selectedHome.pokemonIds.length >= selectedHome.size}
                  onClick={() => openPokemonPicker()}
                >
                  Add Pokemon
                </button>
              </div>

              {message ? <div className="message">{message}</div> : null}

              <div className="slots">
                {Array.from({ length: selectedHome.size }).map((_, index) => {
                  const id = selectedHome.pokemonIds[index];
                  const entry = id ? pokemonById.get(id) : undefined;
                  const entryTypes = entry ? POKEMON_TYPES[entry.id] : undefined;
                  return (
                    <div
                      key={index}
                      className={`slot ${entry ? "" : "empty-slot-card"}`}
                      style={pokemonCardStyle(entryTypes)}
                      role={entry ? undefined : "button"}
                      tabIndex={entry ? undefined : 0}
                      onClick={() => {
                        if (!entry) openPokemonPicker(index);
                      }}
                      onKeyDown={(event) => {
                        if (!entry && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          openPokemonPicker(index);
                        }
                      }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const payload = dragPayload(event);
                        if (payload && assignToHome(payload.pokemonId, selectedHome.id, index) && payload.source === "pool") {
                          clearAvailableFilters();
                        }
                      }}
                    >
                      {entry ? (
                        <div draggable onDragStart={(event) => dragStart(event, { source: "home", pokemonId: entry.id, homeId: selectedHome.id })}>
                          <div className="slot-actions">
                            <div className="slot-status">
                              {index === 0 ? <strong title="Anchor Pokemon">* Anchor</strong> : <span>Resident</span>}
                              <label className="awesome-toggle">
                                <input
                                  type="checkbox"
                                  checked={isPokemonAwesome(selectedHome, entry.id)}
                                  onChange={(event) => toggleAwesome(selectedHome.id, entry.id, event.currentTarget.checked)}
                                />
                                <span className="awesome-box" aria-hidden="true">
                                  {isPokemonAwesome(selectedHome, entry.id) ? "✓" : ""}
                                </span>
                                <span>Awesome</span>
                              </label>
                            </div>
                            <button onClick={() => returnToPool(entry.id)}>Return</button>
                          </div>
                          <PokemonLine entry={entry} anchor={selectedAnchor} />
                          <TypeList types={entryTypes} />
                          <SpecialtyList entry={entry} />
                          <FavoriteList entry={entry} anchor={selectedAnchor} />
                          <p>Food: {entry.favoriteFood}</p>
                        </div>
                      ) : (
                        <span className="empty-slot">Tap to add Pokemon</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <h2>Select or add a home</h2>
              <p>Choose a home from the area tree to start assigning Pokemon.</p>
            </div>
          )}
        </section>

        <aside
          className={`sidebar right workflow-section ${workflowView === "pokemon" ? "workflow-active" : ""}`}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const payload = dragPayload(event);
            if (payload) returnToPool(payload.pokemonId);
          }}
        >
          <div className="picker-heading">
            <button onClick={() => setWorkflowView(selectedHome ? "home" : "areas")}>Back</button>
            <h2>{selectedHome ? `Add to ${selectedHome.name}` : "Available Pokemon"}</h2>
          </div>
          {selectedAnchor ? (
            <div className="sort-note">
              Anchor: {selectedAnchor.name} [{selectedAnchor.idealHabitat}]
            </div>
          ) : null}
          <input
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.currentTarget.value)}
            onInput={(event) => updateQuery(event.currentTarget.value)}
            placeholder="Search by Pokemon name"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <select value={habitatFilter} onChange={(event) => setHabitatFilter(event.target.value)}>
            <option value="">All habitats</option>
            {habitats.map((habitat) => <option key={habitat}>{habitat}</option>)}
          </select>
          <select value={favoriteFilter} onChange={(event) => setFavoriteFilter(event.target.value)}>
            <option value="">All favorites</option>
            {favorites.map((favorite) => <option key={favorite}>{favorite}</option>)}
          </select>
          <select value={specialtyFilter} onChange={(event) => setSpecialtyFilter(event.target.value)}>
            <option value="">All specialties</option>
            {specialties.map((specialty) => (
              <option key={specialty} value={specialty}>
                {specialty}
              </option>
            ))}
          </select>
          <div className="pool-summary">
            <span>
              Showing {availablePokemon.length} of {pokemon.length - assignedIds.size} unassigned
            </span>
            {hasAvailableFilters ? <button onClick={clearAvailableFilters}>Clear search and filters</button> : null}
          </div>
          {selectedAnchor && !hasAvailableFilters ? (
            <div className="sort-note">
              Sorted for {selectedAnchor.name}: same habitat first, then shared favorites.
            </div>
          ) : null}
          {typedQuery ? (
            <div className="sort-note">
              Searching names containing "{typedQuery}".
            </div>
          ) : null}

          <div key={pickerResultKey} className="available-list">
            {availablePokemon.map((entry) => {
              const entryTypes = POKEMON_TYPES[entry.id];
              return (
                <article
                  key={entry.id}
                  className="pokemon-card"
                  style={pokemonCardStyle(entryTypes)}
                  draggable
                  onDragStart={(event) => dragStart(event, { source: "pool", pokemonId: entry.id })}
                  onClick={() => choosePokemon(entry)}
                >
                  <PokemonLine entry={entry} anchor={selectedAnchor} />
                  <TypeList types={entryTypes} />
                  <SpecialtyList entry={entry} />
                  <FavoriteList entry={entry} anchor={selectedAnchor} />
                  <p>Food: {entry.favoriteFood}</p>
                  <button
                    type="button"
                    disabled={!selectedHome}
                    onClick={(event) => {
                      event.stopPropagation();
                      choosePokemon(entry);
                    }}
                  >
                    Add to Home
                  </button>
                  {selectedAnchor ? (
                    <small>
                      {compatibilityLabel(selectedAnchor, entry)} - {sharedFavorites(selectedAnchor, entry)} shared favorites
                    </small>
                  ) : null}
                </article>
              );
            })}
          </div>
        </aside>
      </main>
    </div>
  );
}
