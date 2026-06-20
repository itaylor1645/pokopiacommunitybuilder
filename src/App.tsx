import { useEffect, useMemo, useState } from "react";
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

const pokemon = loadPokemon();
const pokemonById = new Map(pokemon.map((entry) => [entry.id, entry]));

type DragPayload =
  | { source: "pool"; pokemonId: string }
  | { source: "home"; pokemonId: string; homeId: string };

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

export function App() {
  const [assignments, setAssignments] = useState(loadAssignments);
  const [selectedHomeId, setSelectedHomeId] = useState<string>();
  const [expandedAreas, setExpandedAreas] = useState<Set<string>>(() => new Set(assignments.areas.map((area) => area.id)));
  const [expandedHomes, setExpandedHomes] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [habitatFilter, setHabitatFilter] = useState("");
  const [favoriteFilter, setFavoriteFilter] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [message, setMessage] = useState("");

  const selected = findHome(assignments, selectedHomeId);
  const selectedHome = selected?.home;
  const selectedAnchor = getAnchor(selectedHome);
  const hasAvailableFilters = Boolean(query || habitatFilter || favoriteFilter || specialtyFilter);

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

  const availablePokemon = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return pokemon
      .filter((entry) => !assignedIds.has(entry.id))
      .filter((entry) => {
        if (!normalizedQuery) return true;
        return entry.name.toLocaleLowerCase().includes(normalizedQuery) || entry.displayNumber.includes(normalizedQuery);
      })
      .filter((entry) => normalizedQuery || !habitatFilter || entry.idealHabitat === habitatFilter)
      .filter((entry) => normalizedQuery || !favoriteFilter || entry.favorites.includes(favoriteFilter))
      .filter((entry) => {
        if (normalizedQuery) return true;
        if (!specialtyFilter) return true;
        return specialtyBadges(entry).includes(specialtyFilter as "Litter" | "Gather");
      })
      .sort((a, b) => {
        if (!selectedAnchor) return a.number - b.number;
        const habitatDelta =
          Number(b.normalizedHabitat === selectedAnchor.normalizedHabitat) -
          Number(a.normalizedHabitat === selectedAnchor.normalizedHabitat);
        if (habitatDelta) return habitatDelta;
        const sharedDelta = sharedFavorites(selectedAnchor, b) - sharedFavorites(selectedAnchor, a);
        if (sharedDelta) return sharedDelta;
        return a.number - b.number;
      });
  }, [assignedIds, favoriteFilter, habitatFilter, query, selectedAnchor, specialtyFilter]);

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
          ? { ...area, homes: [...area.homes, { id, name, size: 4, pokemonIds: [] }] }
          : area,
      ),
    }));
    setSelectedHomeId(id);
    setExpandedHomes((current) => new Set(current).add(id));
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

  function assignToHome(pokemonId: string, homeId: string, index?: number): boolean {
    const target = findHome(assignments, homeId)?.home;
    if (!target) return false;
    const alreadyInTarget = target.pokemonIds.includes(pokemonId);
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
            return { ...home, pokemonIds: nextIds };
          }),
        })),
      };
    });
    setMessage("");
    return true;
  }

  function returnToPool(pokemonId: string) {
    updateAssignments((state) => removePokemonEverywhere(state, pokemonId));
  }

  function dragStart(event: React.DragEvent, payload: DragPayload) {
    event.dataTransfer.setData("application/json", JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
  }

  function dragPayload(event: React.DragEvent): DragPayload | undefined {
    try {
      return JSON.parse(event.dataTransfer.getData("application/json")) as DragPayload;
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
                                return `<li>${index === 0 ? "* " : ""}${entry.displayNumber} ${entry.name} [${entry.idealHabitat}] ${badges} ${mismatch}</li>`;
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
        <aside className="sidebar left">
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
                      return (
                        <div
                          key={home.id}
                          className={`home-node ${selectedHomeId === home.id ? "selected" : ""}`}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const payload = dragPayload(event);
                            if (payload && assignToHome(payload.pokemonId, home.id) && payload.source === "pool") {
                              clearAvailableFilters();
                            }
                          }}
                        >
                          <div className="home-row" onClick={() => setSelectedHomeId(home.id)}>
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
                            <span>{home.name} ({home.pokemonIds.length}/{home.size}) - {habitatOf(home)}</span>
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

        <section className="panel">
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
              </div>

              {message ? <div className="message">{message}</div> : null}

              <div className="slots">
                {Array.from({ length: selectedHome.size }).map((_, index) => {
                  const id = selectedHome.pokemonIds[index];
                  const entry = id ? pokemonById.get(id) : undefined;
                  return (
                    <div
                      key={index}
                      className="slot"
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
                            {index === 0 ? <strong title="Anchor Pokemon">* Anchor</strong> : <span>Resident</span>}
                            <button onClick={() => returnToPool(entry.id)}>Return</button>
                          </div>
                          <PokemonLine entry={entry} anchor={selectedAnchor} />
                          <p>Favorites: {entry.favorites.join(", ")}</p>
                          <p>Food: {entry.favoriteFood}</p>
                        </div>
                      ) : (
                        <span className="empty-slot">Empty slot</span>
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
          className="sidebar right"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const payload = dragPayload(event);
            if (payload) returnToPool(payload.pokemonId);
          }}
        >
          <h2>Available Pokemon</h2>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or number" />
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
            <option value="Litter">Litter</option>
            <option value="Gather">Gather</option>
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

          <div className="available-list">
            {availablePokemon.map((entry) => (
              <article
                key={entry.id}
                className="pokemon-card"
                draggable
                onDragStart={(event) => dragStart(event, { source: "pool", pokemonId: entry.id })}
              >
                <PokemonLine entry={entry} anchor={selectedAnchor} />
                <p>Favorites: {entry.favorites.join(", ")}</p>
                <p>Food: {entry.favoriteFood}</p>
                {selectedAnchor ? (
                  <small>
                    {compatibilityLabel(selectedAnchor, entry)} - {sharedFavorites(selectedAnchor, entry)} shared favorites
                  </small>
                ) : null}
              </article>
            ))}
          </div>
        </aside>
      </main>
    </div>
  );
}
