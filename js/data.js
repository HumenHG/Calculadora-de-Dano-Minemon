// Datos complementarios de PokeAPI: número de Pokédex, habilidades, movimientos que
// aprende cada forma, nombres en español y sprites. El cálculo no depende de ellos.
(function () {
  "use strict";
  const E = window.Engine;
  const toID = E.toID;
  const API = "https://pokeapi.co/api/v2";
  const ART = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
  const SHOWDOWN = "https://play.pokemonshowdown.com/sprites";
  const PREFIX = "mm2:";

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(PREFIX + key));
    } catch (e) {
      return null;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      /* almacenamiento lleno o bloqueado */
    }
  }

  async function cached(key, maxDays, load) {
    const hit = read(key);
    if (hit && Date.now() - hit.t < maxDays * 864e5) return hit.v;
    try {
      const v = await load();
      write(key, { v, t: Date.now() });
      return v;
    } catch (e) {
      if (hit) return hit.v;
      throw e;
    }
  }

  async function getJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status + " " + url);
    return r.json();
  }

  const idFromUrl = (url) => +url.replace(/\/$/, "").split("/").pop();

  // ── Slugs ──────────────────────────────────────────────────────────
  const slugify = (name) =>
    name.toLowerCase().replace(/é/g, "e").replace(/[.'’:%,()]/g, "").replace(/\s+/g, "-");

  const SPECIAL_SLUGS = {
    "Meowstic-F": "meowstic-female",
    "Meowstic-F-Mega": "meowstic-female-mega",
    "Meowstic-M-Mega": "meowstic-male-mega",
    "Indeedee-F": "indeedee-female",
    "Basculegion-F": "basculegion-female",
    "Oinkologne-F": "oinkologne-female",
    "Tauros-Paldea-Combat": "tauros-paldea-combat-breed",
    "Tauros-Paldea-Blaze": "tauros-paldea-blaze-breed",
    "Tauros-Paldea-Aqua": "tauros-paldea-aqua-breed",
    "Ogerpon-Wellspring": "ogerpon-wellspring-mask",
    "Ogerpon-Hearthflame": "ogerpon-hearthflame-mask",
    "Ogerpon-Cornerstone": "ogerpon-cornerstone-mask",
    "Necrozma-Dusk-Mane": "necrozma-dusk",
    "Necrozma-Dawn-Wings": "necrozma-dawn",
  };
  const pokemonSlug = (name) => SPECIAL_SLUGS[name] || slugify(name);

  // ── Listas ─────────────────────────────────────────────────────────
  let dex = null; // toID(especie) -> número de Pokédex
  let ids = null; // slug -> id de PokeAPI (sirve para el arte oficial)

  async function loadLists() {
    const [species, pokemon] = await Promise.all([
      cached("species", 3, async () =>
        (await getJSON(API + "/pokemon-species?limit=3000")).results.map((p) => [p.name, idFromUrl(p.url)])),
      cached("pokemon", 3, async () =>
        (await getJSON(API + "/pokemon?limit=3000")).results.map((p) => [p.name, idFromUrl(p.url)])),
    ]);
    dex = new Map(species.map(([n, id]) => [toID(n), id]));
    ids = new Map(pokemon);
  }

  function dexNumber(base) {
    return dex ? dex.get(toID(E.groupName(base))) : undefined;
  }

  function pokemonId(name) {
    if (!ids) return undefined;
    const slug = pokemonSlug(name);
    if (ids.has(slug)) return ids.get(slug);
    // La forma base a veces lleva sufijo en PokeAPI (p. ej. "urshifu-single-strike").
    return E.baseName(name) === name ? dexNumber(name) : undefined;
  }

  // ── Habilidades y movimientos de una forma ─────────────────────────
  const details = new Map();

  async function fetchDetails(name) {
    let slug = pokemonSlug(name);
    if (ids && !ids.has(slug) && E.baseName(name) === name && dexNumber(name)) slug = String(dexNumber(name));
    return cached("p:" + slug, 30, async () => {
      const d = await getJSON(API + "/pokemon/" + slug);
      return {
        abilities: d.abilities.map((a) => a.ability.name),
        moves: d.moves.map((m) => m.move.name),
      };
    });
  }

  async function loadDetails(name) {
    if (details.has(name)) return details.get(name);
    const base = E.baseName(name);
    let own = null, parent = null;
    try {
      own = await fetchDetails(name);
    } catch (e) {
      own = null;
    }
    if (base !== name && (!own || !own.moves.length)) {
      try {
        parent = await fetchDetails(base);
      } catch (e) {
        parent = null;
      }
    }
    if (!own && !parent) return null;
    const abilityNames = (own ? own.abilities : []).map((s) => E.gen.abilities.get(toID(s))).filter(Boolean).map((a) => a.name);
    const moveSlugs = own && own.moves.length ? own.moves : parent ? parent.moves : [];
    const moves = moveSlugs.map((s) => E.gen.moves.get(toID(s))).filter(Boolean).map((m) => m.name);
    const out = { abilities: abilityNames, moves };
    details.set(name, out);
    return out;
  }

  // ── Nombres en español ─────────────────────────────────────────────
  const byID = (dict) => new Map(Object.entries(dict).map(([k, v]) => [toID(k), v]));
  const abilityES = byID(ABILITY_ES);
  const itemES = byID(ITEM_ES);
  const moveES = byID(MOVE_ES_OVERRIDE);
  for (const [id, v] of Object.entries(read("moveES") || {})) if (!moveES.has(id)) moveES.set(id, v);

  async function loadMoveNames(names) {
    const queue = names.filter((n) => !moveES.has(toID(n)));
    if (!queue.length) return false;
    const found = read("moveES") || {};
    let changed = false;
    async function worker() {
      while (queue.length) {
        const name = queue.shift();
        try {
          const d = await getJSON(API + "/move/" + slugify(name));
          const es = (d.names.find((n) => n.language.name === "es") || {}).name;
          moveES.set(toID(name), es || name);
          found[toID(name)] = es || name;
          changed = true;
        } catch (e) {
          /* se queda el nombre en inglés */
        }
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker));
    if (changed) write("moveES", found);
    return changed;
  }

  // ── Sprites ────────────────────────────────────────────────────────
  function spriteId(name) {
    const base = E.baseName(name);
    return base === name ? toID(name) : toID(base) + "-" + toID(name.slice(base.length));
  }

  // PokeAPI nombra algunas formas Gigamax con el estilo completo.
  const GMAX_SLUGS = {
    "Toxtricity": "toxtricity-amped-gmax",
    "Urshifu": "urshifu-single-strike-gmax",
  };

  // Lista de URLs a probar en orden.
  function sprites(name, shiny, small, gmax) {
    const id = pokemonId(name);
    const sh = shiny ? "shiny/" : "";
    const sfx = shiny ? "-shiny" : "";
    const out = [];
    if (gmax) {
      const gid = ids && ids.get(GMAX_SLUGS[name] || pokemonSlug(name) + "-gmax");
      if (gid) out.push(small ? `${ART}/${sh}${gid}.png` : `${ART}/other/official-artwork/${sh}${gid}.png`);
      out.push(`${SHOWDOWN}/gen5${sfx}/${spriteId(name)}-gmax.png`);
    }
    if (id) out.push(small ? `${ART}/${sh}${id}.png` : `${ART}/other/official-artwork/${sh}${id}.png`);
    out.push(`${SHOWDOWN}/home${sfx}/${spriteId(name)}.png`);
    out.push(`${SHOWDOWN}/gen5${sfx}/${spriteId(name)}.png`);
    if (id) out.push(`${ART}/${sh}${id}.png`);
    const base = E.baseName(name);
    if (base !== name) out.push(...sprites(base, shiny, small));
    return out;
  }

  function itemSprite(name) {
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slugify(name)}.png`;
  }

  window.Data = {
    loadLists, loadDetails, loadMoveNames, dexNumber, pokemonId, sprites, itemSprite, slugify,
    detailsFor: (name) => details.get(name) || null,
    abilityName: (n) => abilityES.get(toID(n)) || n,
    itemName: (n) => itemES.get(toID(n)) || n,
    moveName: (n) => moveES.get(toID(n)) || n,
    listsReady: () => !!dex,
  };
})();
