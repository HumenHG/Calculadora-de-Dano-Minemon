// Interfaz: estado, dibujo y eventos.
(function () {
  "use strict";
  const E = window.Engine;
  const D = window.Data;
  const STORE = "mm2:state";
  const SIDES = ["A", "B"];

  const STAT_LABEL = { hp: "PS", atk: "Ataque", def: "Defensa", spa: "At. Esp.", spd: "Def. Esp.", spe: "Velocidad" };
  const LEVEL_SLIDER = 200; // el deslizador llega hasta aquí; escribiendo no hay tope
  const STAT_SHORT = { hp: "PS", atk: "Atq", def: "Def", spa: "AtEs", spd: "DfEs", spe: "Vel" };
  const TYPES = ["Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground",
    "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"];
  const CATEGORY = { Physical: "Físico", Special: "Especial", Status: "Estado" };
  const STATUS = [["", "Ninguno"], ["brn", "Quemado"], ["par", "Paralizado"], ["psn", "Envenenado"],
    ["tox", "Gravemente envenenado"], ["slp", "Dormido"], ["frz", "Congelado"]];
  const WEATHER = [["auto", "Auto", "✨"], ["", "Ninguno", "∅"], ["Sun", "Sol", "☀️"], ["Rain", "Lluvia", "🌧️"],
    ["Sand", "Arena", "🌪️"], ["Snow", "Nieve", "❄️"], ["Hail", "Granizo", "🧊"], ["Harsh Sunshine", "Sol abrasador", "🔥"],
    ["Heavy Rain", "Diluvio", "🌊"], ["Strong Winds", "Turbulencias", "💨"]];
  const TERRAIN = [["auto", "Auto", "✨"], ["", "Ninguno", "∅"], ["Electric", "Eléctrico", "⚡"],
    ["Grassy", "Hierba", "🌿"], ["Misty", "Niebla", "🌫️"], ["Psychic", "Psíquico", "🔮"]];
  const WEATHER_NAME = Object.fromEntries(WEATHER);
  const TERRAIN_NAME = Object.fromEntries(TERRAIN);

  const GLOBAL_TOGGLES = [["gravity", "Gravedad"], ["magicRoom", "Zona Mágica"], ["wonderRoom", "Zona Extraña"],
    ["fairyAura", "Aura Feérica"], ["darkAura", "Aura Oscura"], ["auraBreak", "Rompeaura"],
    ["swordOfRuin", "Espada Debacle"], ["beadsOfRuin", "Abalorio Debacle"], ["tabletsOfRuin", "Tablilla Debacle"],
    ["vesselOfRuin", "Caldero Debacle"]];
  const SIDE_TOGGLES = [["reflect", "Reflejo"], ["lightScreen", "Pantalla de Luz"], ["auroraVeil", "Velo Aurora"],
    ["helpingHand", "Refuerzo"], ["tailwind", "Viento Afín"], ["friendGuard", "Compiescolta"],
    ["protected", "Protección"], ["stealthRock", "Trampa Rocas"], ["seeded", "Drenadoras"], ["saltCured", "Salazón"],
    ["nightmared", "Pesadilla"], ["foresight", "Profecía"], ["charge", "Carga"], ["flowerGift", "Don Floral"],
    ["powerTrick", "Truco Fuerza"], ["battery", "Batería"], ["powerSpot", "Fuente Energía"],
    ["steelySpirit", "Alma Acerada"], ["switchingOut", "Se está retirando"], ["steelsurge", "Gigatrampa Acero"],
    ["vinelash", "Gigalianas"], ["wildfire", "Gigallamas"], ["cannonade", "Gigacañonazo"], ["volcalith", "Gigarroca"]];

  // ── Estado ─────────────────────────────────────────────────────────
  const emptyMove = () => ({ name: "", crit: false, hits: "", bp: "", type: "", category: "", timesUsed: "", open: false });

  const emptySide = () => ({
    forme: "", level: 100, nature: "Hardy", ability: "", abilityOn: false, item: "", prevItem: null,
    prevAbility: null, status: "", toxicCounter: 1, gender: "", tera: false, teraType: "Normal",
    z: false, max: false, gmax: false, shiny: false, hpPct: 100, curHP: "", weight: "",
    alliesFainted: 0, boostedStat: "auto",
    ivs: {}, evs: {}, boosts: {}, base: {}, byForme: {},
    moves: [emptyMove(), emptyMove(), emptyMove(), emptyMove()],
    side: { spikes: 0 },
  });

  const emptyState = () => ({
    A: emptySide(), B: emptySide(),
    field: { weather: "auto", terrain: "auto", gameType: "Singles" },
    tab: "A", fieldOpen: false,
  });

  const clamp = (v, min, max) => Math.max(min, Math.min(max, Math.floor(+v || 0)));

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (!saved) return emptyState();
      const st = emptyState();
      for (const k of SIDES) {
        Object.assign(st[k], saved[k]);
        if (st[k].forme && !E.species(st[k].forme)) st[k] = emptySide();
        // Estados guardados antes de los topes.
        for (const [prop, max] of [["ivs", E.MAX_IV], ["evs", E.MAX_EV]]) {
          for (const stat of Object.keys(st[k][prop])) st[k][prop][stat] = clamp(st[k][prop][stat], 0, max);
        }
      }
      Object.assign(st.field, saved.field);
      st.tab = saved.tab || "A";
      st.fieldOpen = !!saved.fieldOpen;
      return st;
    } catch (e) {
      return emptyState();
    }
  }

  let state = loadState();

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch (e) {
      /* sin almacenamiento: la sesión sigue funcionando */
    }
  }

  // ── Utilidades ─────────────────────────────────────────────────────
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[-.'’]/g, " ");
  const typeSlug = (t) => t.toLowerCase().replace(/\W/g, "");
  const typeName = (t) => (t === "Stellar" ? "Astral" : TYPE_ES[t.toLowerCase()] || t);
  const typeBadge = (t) => `<span class="type t-${typeSlug(t)}">${esc(typeName(t))}</span>`;
  const pct = (n) => (Math.round(n * 10) / 10).toFixed(1);

  const img = (name, shiny, small, cls, gmax) => {
    const [first, ...rest] = D.sprites(name, shiny, small, gmax);
    return `<img class="${cls}" src="${esc(first)}" data-id="${esc(first)}" data-fallback="${esc(rest.join("|"))}" alt="${esc(name)}"${small ? ' loading="lazy"' : ""}>`;
  };

  // Si un sprite no existe se prueba el siguiente de la lista.
  document.addEventListener("error", (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLImageElement)) return;
    const list = (el.dataset.fallback || "").split("|").filter(Boolean);
    if (!list.length) {
      el.style.visibility = "hidden";
      return;
    }
    el.src = list.shift();
    el.dataset.fallback = list.join("|");
  }, true);

  const options = (list, current) => list.map(([v, label]) =>
    `<option value="${esc(v)}"${String(v) === String(current) ? " selected" : ""}>${esc(label)}</option>`).join("");

  const check = (path, checked, label) =>
    `<label class="switch" data-k="${path}.wrap"><input type="checkbox" data-path="${path}" data-key="${path}"${checked ? " checked" : ""}><i></i><span>${esc(label)}</span></label>`;

  const numberInput = (path, value, extra = "") =>
    `<input type="number" inputmode="numeric" data-path="${path}" data-key="${path}" value="${esc(value)}" ${extra}>`;

  const slider = (path, value, min, max, label, cls = "") =>
    `<input type="range" class="range ${cls}" data-path="${path}" data-key="${path}.range" min="${min}" max="${max}" value="${value}" aria-label="${esc(label)}" style="--p:${((value - min) / (max - min)) * 100}%">`;

  function displayName(forme) {
    const base = E.baseName(forme);
    if (E.groupName(base) !== base) return `${E.groupName(base)} ${E.formeLabel(forme, base)}`;
    if (forme === base) return base;
    const t = /-(Mega|Primal)(?:-([XYZ]))?$/.exec(forme);
    if (!t) return `${base} ${E.formeLabel(forme, base)}`;
    const middle = forme.slice(base.length, t.index).replace(/-/g, " "); // p. ej. Meowstic-F-Mega
    return `${t[1]} ${base}${middle}${t[2] ? " " + t[2] : ""}`;
  }

  // ── Cambios de Pokémon y forma ─────────────────────────────────────
  function defaultAbility(forme) {
    const s = E.species(forme);
    return (s && s.abilities && s.abilities[0]) || "";
  }

  function setAbility(side, ability) {
    side.ability = ability;
    side.abilityOn = !!E.TOGGLE_ABILITIES[ability];
  }

  function setForme(key, forme) {
    const side = state[key];
    const old = side.forme;
    if (!old || old === forme) return;
    side.byForme[old] = { base: side.base };
    side.base = (side.byForme[forme] || { base: {} }).base;
    side.forme = forme;
    side.curHP = "";

    const wasT = E.isTransformation(old), isT = E.isTransformation(forme);
    if (wasT) {
      side.item = side.prevItem || "";
      side.prevItem = null;
    }
    if (isT) {
      const stone = E.megaStoneByForme.get(forme);
      if (stone) {
        side.prevItem = side.item;
        side.item = stone;
      }
      if (!wasT) side.prevAbility = side.ability;
      setAbility(side, defaultAbility(forme));
    } else if (wasT && side.prevAbility !== null) {
      setAbility(side, side.prevAbility);
      side.prevAbility = null;
    } else {
      setAbility(side, defaultAbility(forme));
    }
    if (side.gmax && !E.gigantamaxMove(forme)) side.gmax = side.max = false;
    loadSideData(key);
  }

  function setSpecies(key, forme) {
    const old = state[key];
    const side = emptySide();
    side.level = old.level;
    side.side = old.side;
    const base = E.baseName(forme);
    // Si se eligió la especie, se empieza por su forma inicial.
    const target = forme === base ? E.firstForme(base) : forme;
    const start = target === E.firstForme(base) ? target : E.firstForme(base);
    side.forme = start;
    setAbility(side, defaultAbility(start));
    state[key] = side;
    if (target !== start) setForme(key, target);
    else loadSideData(key);
  }

  async function loadSideData(key) {
    const forme = state[key].forme;
    if (!forme) return;
    const info = await D.loadDetails(forme);
    if (!info || state[key].forme !== forme) return;
    scheduleRender();
    if (await D.loadMoveNames(info.moves)) scheduleRender();
  }

  // ── Selector con buscador ──────────────────────────────────────────
  const picker = { options: [], onPick: null, type: "" };

  function openPicker(title, opts, onPick) {
    picker.options = opts.map((o) => Object.assign(o, { hay: norm(o.search || o.label) }));
    picker.onPick = onPick;
    picker.type = "";
    $("#pickerTitle").textContent = title;
    const input = $("#pickerSearch");
    input.value = "";
    drawPickerTypes();
    drawPicker("");
    $("#picker").showModal();
    $("#pickerList").scrollTop = 0;
    input.focus();
  }

  function drawPickerTypes() {
    const box = $("#pickerTypes");
    box.hidden = !picker.options.some((o) => o.types);
    box.innerHTML = box.hidden ? "" : TYPES.map((t) =>
      `<button type="button" class="type t-${typeSlug(t)}" data-filter="${t}" aria-pressed="false">${esc(typeName(t))}</button>`).join("");
    box.scrollLeft = 0;
  }

  function drawPicker(query) {
    const q = norm(query.trim());
    const words = q.split(/\s+/).filter(Boolean);
    let found = picker.options
      .map((o, i) => ({ o, i }))
      .filter(({ o }) => words.every((w) => o.hay.includes(w)) && (!picker.type || (o.types && o.types.includes(picker.type))));
    if (q) {
      const rank = (o) => (o.hay.startsWith(q) ? 0 : 1);
      found.sort((x, y) => (x.o.order || 0) - (y.o.order || 0) || rank(x.o) - rank(y.o) || x.i - y.i);
    }
    const total = found.length;
    found = found.slice(0, 120);
    let group = null;
    let html = "";
    for (const { o, i } of found) {
      if (o.group !== group) {
        group = o.group;
        if (group) html += `<div class="pick-group">${esc(group)}</div>`;
      }
      html += `<button type="button" class="pick" data-pick="${i}">${o.icon || ""}<span class="pick-text"><b>${esc(o.label)}</b>${o.sub ? `<small>${o.sub}</small>` : ""}</span></button>`;
    }
    if (!total) html = '<p class="empty">Sin resultados</p>';
    else if (total > found.length) html += `<p class="empty">${total - found.length} más: sigue escribiendo</p>`;
    $("#pickerList").innerHTML = html;
  }

  function pickSpecies(key) {
    const list = [];
    for (const s of E.speciesByName.values()) {
      if (s.baseSpecies) continue;
      const num = D.dexNumber(s.name);
      // Con la lista oficial cargada se ocultan los Pokémon inventados por Smogon (CAP).
      if (D.listsReady() && !num && !s.isCustom) continue;
      // Las megas y primigenios no se buscan aparte: son botones dentro del Pokémon.
      const others = E.groupName(s.name) !== s.name ? [] : E.formes(s.name).slice(1).filter((f) => !E.isTransformation(f));
      list.push({
        value: s.name, label: E.groupName(s.name), num: num || 9999, types: s.types,
        sub: `${num ? "#" + String(num).padStart(4, "0") + " " : ""}${s.types.map(typeName).join(" / ")}`,
        search: `${E.groupName(s.name)} ${num || ""}`,
        icon: img(s.name, false, true, "pick-img"),
        others,
      });
    }
    list.sort((a, b) => a.num - b.num || a.label.localeCompare(b.label));
    const regional = [];
    for (const o of list) {
      for (const f of o.others) {
        const s = E.species(f);
        regional.push({
          value: f, label: `${o.value} · ${E.formeLabel(f, o.value)}`, order: 1, types: s.types,
          group: "Otras formas", sub: s.types.map(typeName).join(" / "),
          search: f, icon: img(f, false, true, "pick-img"),
        });
      }
    }
    openPicker("Elegir Pokémon", list.concat(regional), (v) => setSpecies(key, v));
  }

  function pickAbility(key) {
    const side = state[key];
    const info = D.detailsFor(side.forme);
    const own = E.isTransformation(side.forme)
      ? [defaultAbility(side.forme)]
      : [...new Set([defaultAbility(side.forme), ...(info ? info.abilities : [])])].filter(Boolean);
    const make = (name, group, order) => ({
      value: name, label: D.abilityName(name), group, order,
      sub: D.abilityName(name) !== name ? esc(name) : "",
      search: `${D.abilityName(name)} ${name}`,
    });
    const all = [...E.gen.abilities].map((a) => a.name).filter((n) => !own.includes(n) && n !== "No Ability").sort();
    openPicker("Elegir habilidad",
      [...own.map((n) => make(n, "De este Pokémon", 0)),
        { value: "No Ability", label: "Sin habilidad", group: "Otras", order: 1 },
        ...all.map((n) => make(n, "Otras", 1))],
      (v) => setAbility(side, v));
  }

  function pickItem(key) {
    const side = state[key];
    const items = [...E.gen.items].map((i) => i.name).sort((a, b) => D.itemName(a).localeCompare(D.itemName(b)));
    openPicker("Elegir objeto",
      [{ value: "", label: "Ninguno" }, ...items.map((n) => ({
        value: n, label: D.itemName(n), sub: D.itemName(n) !== n ? esc(n) : "",
        search: `${D.itemName(n)} ${n}`,
        icon: `<img class="pick-item" src="${esc(D.itemSprite(n))}" alt="" loading="lazy">`,
      }))],
      (v) => {
        side.item = v;
        side.prevItem = null;
      });
  }

  function pickMove(key, i) {
    const side = state[key];
    const info = D.detailsFor(side.forme);
    const learns = new Set(info ? info.moves : []);
    const make = (m, group, order) => ({
      value: m.name, label: D.moveName(m.name), group, order, types: [m.type],
      sub: `${typeBadge(m.type)} ${CATEGORY[m.category] || "Estado"}${m.basePower > 1 ? " · " + m.basePower + " pot." : ""}${D.moveName(m.name) !== m.name ? " · " + esc(m.name) : ""}`,
      search: `${D.moveName(m.name)} ${m.name} ${typeName(m.type)}`,
    });
    // Los movimientos Z y Max se obtienen con sus botones, no se eligen a mano.
    const all = [...E.gen.moves].filter((m) => !m.isZ && !m.isMax && m.name !== "(No Move)")
      .sort((a, b) => D.moveName(a.name).localeCompare(D.moveName(b.name)));
    openPicker(`Movimiento ${i + 1}`,
      [{ value: "", label: "Quitar movimiento" },
        ...all.filter((m) => learns.has(m.name)).map((m) => make(m, "Aprende este Pokémon", 0)),
        ...all.filter((m) => !learns.has(m.name)).map((m) => make(m, learns.size ? "Resto de movimientos" : "Todos", 1))],
      (v) => {
        side.moves[i] = Object.assign(emptyMove(), { name: v });
        if (v) D.loadMoveNames([v]).then((c) => c && scheduleRender());
      });
  }

  // ── Paneles ────────────────────────────────────────────────────────
  const MECH_ICON = { tera: "💎", z: "⚡", max: "🔴", gmax: "🌀", shiny: "✨" };

  function heroHTML(key, side, species, st) {
    const base = E.baseName(side.forme);
    const num = D.dexNumber(base);
    const types = side.tera && side.teraType !== "Stellar" ? [side.teraType] : species.types;
    const hpPct = Math.round((st.curHP / st.maxHP) * 100);
    const aura = side.gmax ? "gmax" : side.max ? "max" : side.tera ? "tera" : E.isTransformation(side.forme) ? "mega" : "";
    const name = side.gmax ? `${displayName(side.forme)} Gigamax` : displayName(side.forme);
    return `<div class="hero ${aura}" data-k="${key}.hero" style="--t1:var(--c-${typeSlug(types[0])});--t2:var(--c-${typeSlug(types[types.length - 1])})">
      <div class="hero-top">
        <span class="badge-side">${key}</span>
        ${num ? `<span class="dex">#${String(num).padStart(4, "0")}</span>` : ""}
        <button type="button" class="hero-btn" data-action="clear" data-side="${key}" data-key="${key}.clear">Quitar</button>
      </div>
      <button type="button" class="art" data-action="species" data-side="${key}" data-key="${key}.art" aria-label="Cambiar Pokémon">
        ${img(side.forme, side.shiny, false, "sprite", side.gmax)}
      </button>
      <button type="button" class="hero-name" data-action="species" data-side="${key}" data-key="${key}.species"><span>${esc(name)}</span><i>▾</i></button>
      <div class="hero-types">${types.map(typeBadge).join("")}</div>
      <div class="hp">
        <div class="hp-text"><span>PS</span><b>${st.curHP}</b> / ${st.maxHP}<em>${hpPct}%</em></div>
        <div class="hp-bar ${hpPct > 50 ? "ok" : hpPct > 20 ? "warn" : "low"}"><i style="width:${hpPct}%"></i></div>
      </div>
    </div>`;
  }

  function mechHTML(key, side) {
    const button = (name, label, on) =>
      `<button type="button" class="mech m-${name}" data-action="mech" data-side="${key}" data-value="${name}" data-key="${key}.mech.${name}" aria-pressed="${!!on}"><i>${MECH_ICON[name]}</i><span>${label}</span></button>`;
    return `<div class="mechs" data-k="${key}.mechs" role="group" aria-label="Mecánicas">
        ${button("tera", "Tera", side.tera)}
        ${button("z", "Mov. Z", side.z)}
        ${button("max", "Dinamax", side.max && !side.gmax)}
        ${E.gigantamaxMove(side.forme) ? button("gmax", "Gigamax", side.gmax) : ""}
        ${button("shiny", "Shiny", side.shiny)}
      </div>
      ${side.tera ? `<label class="field" data-k="${key}.teraBox"><span>Teratipo</span><select data-path="${key}.teraType" data-key="${key}.teraType">${options([...TYPES, "Stellar"].map((t) => [t, typeName(t)]), side.teraType)}</select></label>` : ""}`;
  }

  function movesHTML(key, side, info) {
    const moves = side.moves.map((m, i) => {
      const data = m.name && E.gen.moves.get(E.toID(m.name));
      const p = `${key}.moves.${i}`;
      const multi = (data && Array.isArray(data.multihit)) || (data && data.multiaccuracy);
      const maxHits = multi ? (Array.isArray(data.multihit) ? data.multihit[1] : data.multihit) : 0;
      const sub = data
        ? `${CATEGORY[data.category] || "Estado"}${data.basePower > 1 ? " · " + esc(m.bp !== "" ? m.bp : data.basePower) + " pot." : ""}`
        : "Toca para elegir";
      return `<div class="move${data ? " edge-" + typeSlug(m.type || data.type) : " empty-move"}" data-k="${p}">
        <div class="move-main">
          <button type="button" class="move-pick" data-action="move" data-side="${key}" data-index="${i}" data-key="${p}.pick">
            <span class="move-name">${m.name ? esc(D.moveName(m.name)) : `Movimiento ${i + 1}`}</span>
            <span class="move-sub">${data ? typeBadge(m.type || data.type) : ""}${sub}</span>
          </button>
          ${m.name ? `<label class="crit" title="Golpe crítico" data-k="${p}.critBox"><input type="checkbox" data-path="${p}.crit" data-key="${p}.crit"${m.crit ? " checked" : ""}><span>CRIT</span></label>
          <button type="button" class="icon-btn" data-action="moveOptions" data-side="${key}" data-index="${i}" data-key="${p}.opts" aria-expanded="${!!m.open}" aria-label="Ajustes del movimiento">⚙</button>` : ""}
        </div>
        ${multi ? `<select data-path="${p}.hits" data-key="${p}.hits" aria-label="Golpes">${options(
          [["", "Golpes: auto"], ...Array.from({ length: maxHits }, (_, n) => [n + 1, `${n + 1} golpe${n ? "s" : ""}`])], m.hits)}</select>` : ""}
        ${m.name && m.open ? `<div class="move-extra" data-k="${p}.extra">
          <label class="field"><span>Potencia</span>${numberInput(`${p}.bp`, m.bp, `min="0" placeholder="${data.basePower}"`)}</label>
          <label class="field"><span>Tipo</span><select data-path="${p}.type" data-key="${p}.type">${options([["", "Original"], ...TYPES.map((t) => [t, typeName(t)])], m.type)}</select></label>
          <label class="field"><span>Categoría</span><select data-path="${p}.category" data-key="${p}.category">${options([["", "Original"], ["Physical", "Físico"], ["Special", "Especial"]], m.category)}</select></label>
          <label class="field"><span>Usos seguidos</span>${numberInput(`${p}.timesUsed`, m.timesUsed, 'min="1" placeholder="1"')}</label>
        </div>` : ""}
      </div>`;
    }).join("");
    return `<div class="block" data-k="${key}.movesBlock"><h3>Movimientos</h3>${moves}${info ? "" : '<p class="hint">Cargando la lista de movimientos del Pokémon…</p>'}</div>`;
  }

  function buildHTML(key, side, species, st) {
    const level = +side.level || 100;
    const natures = [...E.gen.natures].map((n) => {
      const effect = n.plus && n.minus && n.plus !== n.minus ? ` (+${STAT_LABEL[n.plus]} −${STAT_LABEL[n.minus]})` : "";
      return [n.name, `${NATURE_ES[n.name] || n.name}${effect}`];
    });

    const extra = [];
    if (side.ability in E.TOGGLE_ABILITIES) extra.push(check(`${key}.abilityOn`, side.abilityOn, "Habilidad activada"));
    if (side.ability === "Supreme Overlord") {
      extra.push(`<label class="field inline" data-k="${key}.fainted"><span>Aliados caídos</span>${numberInput(`${key}.alliesFainted`, side.alliesFainted, 'min="0" max="5"')}</label>`);
    }
    if (side.ability === "Protosynthesis" || side.ability === "Quark Drive") {
      extra.push(`<label class="field" data-k="${key}.boosted"><span>Stat potenciada</span><select data-path="${key}.boostedStat" data-key="${key}.boostedStat">${options(
        [["auto", "Auto (sol / campo / energía)"], ...["atk", "def", "spa", "spd", "spe"].map((k) => [k, "Forzar " + STAT_LABEL[k]])], side.boostedStat)}</select></label>`);
    }
    if (side.ability === "Rivalry") {
      extra.push(`<label class="field" data-k="${key}.genderBox"><span>Género</span><select data-path="${key}.gender" data-key="${key}.gender">${options([["", "Por defecto"], ["M", "Macho"], ["F", "Hembra"], ["N", "Sin género"]], side.gender)}</select></label>`);
    }

    const step = (delta) => `<button type="button" class="icon-btn" data-action="level" data-side="${key}" data-value="${delta}" data-key="${key}.level${delta}" aria-label="${delta > 0 ? "Subir" : "Bajar"} nivel">${delta > 0 ? "+" : "−"}</button>`;
    const item = side.item ? D.itemSprite(side.item) : "";

    return `<div class="block" data-k="${key}.build"><h3>Configuración</h3>
      <div class="slider-field">
        <div class="slider-head"><span>Nivel</span>
          <div class="stepper">${step(-1)}${numberInput(`${key}.level`, level, 'min="1" aria-label="Nivel"')}${step(1)}</div>
        </div>
        ${slider(`${key}.level`, level, 1, Math.max(LEVEL_SLIDER, level), "Deslizador de nivel")}
      </div>
      <div class="slider-field">
        <div class="slider-head"><span>PS actuales</span>
          <div class="hp-inputs">
            ${numberInput(`${key}.curHP`, side.curHP, `min="1" placeholder="${st.curHP}" aria-label="PS actuales exactos"`)}
            ${numberInput(`${key}.hpPct`, side.hpPct, 'min="0" max="100" aria-label="PS actuales en porcentaje"')}<small>%</small>
          </div>
        </div>
        ${slider(`${key}.hpPct`, Math.round((st.curHP / st.maxHP) * 100), 0, 100, "Deslizador de PS", "hp-range")}
      </div>
      <div class="grid2">
        <div class="field"><span>Habilidad</span><button type="button" class="choose" data-action="ability" data-side="${key}" data-key="${key}.abilityPick"><span>${esc(side.ability === "No Ability" ? "Sin habilidad" : D.abilityName(side.ability))}</span></button></div>
        <div class="field"><span>Objeto</span><button type="button" class="choose" data-action="item" data-side="${key}" data-key="${key}.itemPick">${item ? `<img class="item-icon" src="${esc(item)}" data-id="${esc(item)}" alt="">` : ""}<span>${esc(side.item ? D.itemName(side.item) : "Ninguno")}</span></button></div>
        <label class="field"><span>Naturaleza</span><select data-path="${key}.nature" data-key="${key}.nature">${options(natures, side.nature)}</select></label>
        <label class="field"><span>Estado</span><select data-path="${key}.status" data-key="${key}.status">${options(STATUS, side.status)}</select></label>
        ${side.status === "tox" ? `<label class="field" data-k="${key}.tox"><span>Turno de tóxico</span>${numberInput(`${key}.toxicCounter`, side.toxicCounter, 'min="1" max="15"')}</label>` : ""}
        <label class="field" data-k="${key}.weightBox"><span>Peso (kg)</span>${numberInput(`${key}.weight`, side.weight, `min="0.1" step="0.1" placeholder="${species.weightkg}"`)}</label>
      </div>
      ${extra.length ? `<div class="switches" data-k="${key}.extra">${extra.join("")}</div>` : ""}
    </div>`;
  }

  function statsHTML(key, side, species, st) {
    const nature = E.gen.natures.get(E.toID(side.nature || "Hardy"));
    const rows = E.STATS.map((k) => {
      const changed = side.base[k] !== undefined && side.base[k] !== "";
      const ev = side.evs[k] ?? 0;
      const mark = nature && nature.plus !== nature.minus ? (nature.plus === k ? "▲" : nature.minus === k ? "▼" : "") : "";
      const boost = k === "hp" ? "<span></span>"
        : `<select class="boost" data-path="${key}.boosts.${k}" data-key="${key}.boosts.${k}" aria-label="Cambios de ${STAT_LABEL[k]}">${options(
          [6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map((v) => [v, v > 0 ? "+" + v : v]), side.boosts[k] || 0)}</select>`;
      return `<div class="stat s-${k}" data-k="${key}.stat.${k}">
        <div class="stat-row">
          <b title="${STAT_LABEL[k]}">${STAT_SHORT[k]}<small>${mark}</small></b>
          ${numberInput(`${key}.base.${k}`, side.base[k] ?? species.baseStats[k], `min="1" class="${changed ? "edited" : ""}" aria-label="Base ${STAT_LABEL[k]}"`)}
          ${numberInput(`${key}.ivs.${k}`, side.ivs[k] ?? E.MAX_IV, `min="0" max="${E.MAX_IV}" aria-label="IV ${STAT_LABEL[k]}"`)}
          ${numberInput(`${key}.evs.${k}`, ev, `min="0" max="${E.MAX_EV}" step="4" aria-label="EV ${STAT_LABEL[k]}"`)}
          ${boost}
          <output>${st.raw[k]}</output>
        </div>
        <div class="ev-line"><span>EV</span>${slider(`${key}.evs.${k}`, ev, 0, E.MAX_EV, `Deslizador de EV ${STAT_LABEL[k]}`, "ev-range")}</div>
      </div>`;
    }).join("");
    const evTotal = E.STATS.reduce((sum, k) => sum + (+side.evs[k] || 0), 0);

    return `<div class="block" data-k="${key}.statsBlock"><h3>Estadísticas</h3>
      <div class="stat-row stat-head"><span></span><span>Base</span><span>IV</span><span>EV</span><span>+/−</span><span>Total</span></div>
      ${rows}
      <div class="stat-foot"><span>EVs repartidos: <b>${evTotal}</b></span><button type="button" class="btn small" data-action="resetStats" data-side="${key}" data-key="${key}.reset">Restablecer</button></div>
      <p class="hint">Base sin límite · IV hasta ${E.MAX_IV} · EV hasta ${E.MAX_EV}</p>
    </div>`;
  }

  function panelHTML(key) {
    const side = state[key];
    const species = side.forme && E.species(side.forme);
    if (!species) {
      return `<button type="button" class="empty-slot" data-action="species" data-side="${key}" data-key="${key}.species">
        <span class="plus">＋</span><b>Elegir Pokémon ${key}</b><small>Busca por nombre, número o tipo</small></button>`;
    }
    const base = E.baseName(side.forme);
    const formes = E.formes(base);
    const st = E.stats(side);

    const formeChips = formes.length > 1
      ? `<div class="formes" data-k="${key}.formes" role="group" aria-label="Formas">${formes.map((f) =>
        `<button type="button" class="forme${E.isTransformation(f) ? " is-mega" : ""}" aria-pressed="${f === side.forme}" data-action="forme" data-side="${key}" data-value="${esc(f)}" data-key="${key}.forme.${esc(f)}">${esc(E.formeLabel(f, base))}</button>`).join("")}</div>`
      : "";

    return heroHTML(key, side, species, st) +
      `<div class="panel-body" data-k="${key}.body">
        ${formeChips}
        ${mechHTML(key, side)}
        ${movesHTML(key, side, D.detailsFor(side.forme))}
        ${buildHTML(key, side, species, st)}
        ${statsHTML(key, side, species, st)}
      </div>`;
  }

  // ── Campo ──────────────────────────────────────────────────────────
  function fieldHTML(cond) {
    const f = state.field;
    const segment = (prop, list, current) => list.map(([v, label, icon]) =>
      `<button type="button" class="seg" data-action="set" data-target="field.${prop}" data-value="${esc(v)}" data-key="field.${prop}.${esc(v)}" aria-pressed="${current === v}">${icon ? `<i>${icon}</i>` : ""}${esc(label)}</button>`).join("");
    const note = (c, names) => c.source
      ? `<small class="auto-note" data-k="note">${esc(names[c.value])} por ${esc(D.abilityName(c.source.ability))} (${c.source.side})</small>` : "";
    const sideBlock = (key) => `<fieldset class="side-${key}"><legend>Lado ${key}</legend><div class="switches">
      ${SIDE_TOGGLES.map(([k, label]) => check(`${key}.side.${k}`, !!state[key].side[k], label)).join("")}
      <label class="field inline"><span>Púas</span><select data-path="${key}.side.spikes" data-key="${key}.side.spikes">${options([[0, "0"], [1, "1"], [2, "2"], [3, "3"]], state[key].side.spikes || 0)}</select></label>
    </div></fieldset>`;
    const active = GLOBAL_TOGGLES.filter(([k]) => f[k]).length +
      SIDES.reduce((n, s) => n + Object.values(state[s].side).filter(Boolean).length, 0);

    return `<div class="field-main">
        <div class="field-group"><span class="label">Clima ${note(cond.weather, WEATHER_NAME)}</span><div class="segs">${segment("weather", WEATHER, f.weather)}</div></div>
        <div class="field-group"><span class="label">Terreno ${note(cond.terrain, TERRAIN_NAME)}</span><div class="segs">${segment("terrain", TERRAIN, f.terrain)}</div></div>
        <div class="field-group"><span class="label">Formato</span><div class="segs">${segment("gameType", [["Singles", "Individual"], ["Doubles", "Dobles"]], f.gameType)}</div></div>
        <button type="button" class="btn more" data-action="toggleField" data-key="field.more" aria-expanded="${state.fieldOpen}">Más condiciones${active ? ` <b class="count">${active}</b>` : ""} ${state.fieldOpen ? "▲" : "▼"}</button>
      </div>
      ${state.fieldOpen ? `<div class="field-more" data-k="field.panel">
        <fieldset class="wide"><legend>Todo el campo</legend><div class="switches">${GLOBAL_TOGGLES.map(([k, label]) => check(`field.${k}`, !!f[k], label)).join("")}</div></fieldset>
        ${sideBlock("A")}${sideBlock("B")}
      </div>` : ""}`;
  }

  // ── Resultados ─────────────────────────────────────────────────────
  function koText(r) {
    if (r.kind === "ohko") return "KO directo si acierta";
    const ko = r.ko;
    if (!ko || !ko.n || !ko.text) return "Sin KO a la vista";
    const name = ko.n === 1 ? "OHKO" : `${ko.n}HKO`;
    let head;
    if (ko.chance === 1) head = `${name} garantizado`;
    else if (ko.chance === undefined || ko.chance === null) head = `Posible ${name}`;
    else head = `${pct(ko.chance * 100)}% de ${name}`;
    const after = /after (.+?)\)?$/.exec(ko.text);
    if (after) {
      const es = after[1]
        .replace(/Stealth Rock/g, "Trampa Rocas").replace(/(\d) layers? of Spikes/g, "$1 de Púas")
        .replace(/Leftovers recovery/g, "Restos").replace(/Black Sludge recovery/g, "Lodo Negro")
        .replace(/sandstorm damage/g, "daño de arena").replace(/hail damage/g, "daño de granizo")
        .replace(/burn damage/g, "daño de quemadura").replace(/(toxic|poison) damage/g, "daño de veneno")
        .replace(/Leech Seed damage/g, "Drenadoras").replace(/Grassy Terrain recovery/g, "recuperación del campo de hierba")
        .replace(/Steelsurge damage/g, "daño de Gigatrampa Acero").replace(/Vine Lash damage/g, "daño de Gigalianas")
        .replace(/Wildfire damage/g, "daño de Gigallamas").replace(/Cannonade damage/g, "daño de Gigacañonazo")
        .replace(/Volcalith damage/g, "daño de Gigarroca").replace(/Salt Cure damage/g, "daño de Salazón")
        .replace(/ and /g, " y ");
      head += ` (contando ${es})`;
    }
    return head;
  }

  function appliedChips(r) {
    const d = r.applied;
    const chips = [];
    const add = (text, cls = "") => chips.push(`<span class="tag ${cls}">${esc(text)}</span>`);
    if (r.crit) add("Golpe crítico");
    if (d.attackerAbility) add("Atacante: " + D.abilityName(d.attackerAbility), "ability");
    if (d.defenderAbility) add("Rival: " + D.abilityName(d.defenderAbility), "ability");
    if (d.attackerItem) add("Atacante: " + D.itemName(d.attackerItem), "item");
    if (d.defenderItem) add("Rival: " + D.itemName(d.defenderItem), "item");
    if (d.attackerTera) add("Tera " + typeName(d.attackerTera), "tera");
    if (d.defenderTera) add("Rival Tera " + typeName(d.defenderTera), "tera");
    if (d.weather) add("Clima: " + (WEATHER_NAME[d.weather] || d.weather), "field");
    if (d.terrain) add("Terreno: " + (TERRAIN_NAME[d.terrain] || d.terrain), "field");
    if (d.attackBoost) add(`Ataque ${d.attackBoost > 0 ? "+" : ""}${d.attackBoost}`);
    if (d.defenseBoost) add(`Defensa rival ${d.defenseBoost > 0 ? "+" : ""}${d.defenseBoost}`);
    if (d.rivalry) add(d.rivalry === "buffed" ? "Rivalidad a favor" : "Rivalidad en contra");
    if (d.alliesFainted) add(`${d.alliesFainted} aliados caídos`);
    const flags = {
      isBurned: "Quemadura", isReflect: "Reflejo", isLightScreen: "Pantalla de Luz", isAuroraVeil: "Velo Aurora",
      isHelpingHand: "Refuerzo", isFriendGuard: "Compiescolta", isProtected: "A través de Protección",
      isBattery: "Batería", isPowerSpot: "Fuente Energía", isSteelySpiritAttacker: "Alma Acerada",
      isFlowerGiftAttacker: "Don Floral", isFlowerGiftDefender: "Don Floral rival", isTailwind: "Viento Afín",
      isFairyAura: "Aura Feérica", isDarkAura: "Aura Oscura", isAuraBreak: "Rompeaura",
      isSwordOfRuin: "Espada Debacle", isBeadsOfRuin: "Abalorio Debacle", isTabletsOfRuin: "Tablilla Debacle",
      isVesselOfRuin: "Caldero Debacle", isWonderRoom: "Zona Extraña", isSwitching: "Rival retirándose",
    };
    for (const [k, label] of Object.entries(flags)) if (d[k]) add(label);
    return chips.join("");
  }

  function effTag(e) {
    if (e === 1) return "";
    return `<span class="tag ${e > 1 ? "good" : "bad"}">×${e} ${e > 1 ? "supereficaz" : "poco eficaz"}</span>`;
  }

  function resultCard(r, key, i) {
    const head = `<div class="res-head">${typeBadge(r.type)}<b>${esc(D.moveName(r.originalName))}</b>
      ${r.name !== r.originalName ? `<em>${esc(r.name)}</em>` : ""}
      <span class="res-meta">${CATEGORY[r.category] || ""}${r.bp > 1 ? ` · ${r.bp} pot.` : ""}${r.priority > 0 ? ` · prioridad +${r.priority}` : ""}</span></div>`;
    if (r.kind === "status") return `<article class="res" data-k="res.${key}.${i}">${head}<p class="res-none">Movimiento de estado: no hace daño directo.</p></article>`;
    if (r.kind === "none") return `<article class="res" data-k="res.${key}.${i}">${head}<p class="res-none">No hace daño (inmunidad o condición no cumplida).</p><div class="tags">${appliedChips(r)}</div></article>`;
    if (r.kind === "ohko") return `<article class="res" data-k="res.${key}.${i}">${head}<p class="res-ko">${koText(r)}</p></article>`;

    const level = r.maxPct >= 100 ? "kill" : r.maxPct >= 50 ? "high" : r.maxPct >= 25 ? "mid" : "low";
    const rolls = r.hits.map((h, n) => `<div>${r.hits.length > 1 ? `Golpe ${n + 1}: ` : ""}${h.join(", ")}</div>`).join("");
    return `<article class="res ${level} edge-${typeSlug(r.type)}" data-k="res.${key}.${i}">${head}
      <div class="res-dmg"><span class="res-pct">${pct(r.minPct)} – ${pct(r.maxPct)}%</span><span class="res-hp">${r.min}–${r.max} de ${r.defHP} PS</span></div>
      <div class="bar"><i style="width:${Math.min(100, r.maxPct)}%"></i><u style="width:${Math.min(100, r.minPct)}%"></u></div>
      <p class="res-ko">${esc(koText(r))}${r.survives ? ` · sobrevive con 1 PS por ${r.survives}` : ""}</p>
      <div class="tags">${effTag(r.effectiveness)}${r.hits.length > 1 ? `<span class="tag">${r.hits.length} golpes</span>` : ""}${appliedChips(r)}</div>
      <details data-k="detail.${key}.${i}"><summary>Detalle</summary>
        <p class="desc">${esc(r.description)}</p>
        <div class="rolls">${rolls}</div>
        <button type="button" class="btn ghost" data-action="copy" data-value="${esc(r.description)}">Copiar</button>
      </details>
    </article>`;
  }

  function computeAll(cond) {
    const out = { A: [], B: [] };
    if (!state.A.forme || !state.B.forme) return out;
    for (const key of SIDES) {
      state[key].moves.forEach((m, i) => {
        if (!m.name) return;
        try {
          out[key].push({ i, r: E.computeMove(state, key, i, cond) });
        } catch (e) {
          console.error(e);
          out[key].push({ i, error: m.name });
        }
      });
    }
    return out;
  }

  function speedHTML(cond) {
    const speeds = E.effectiveSpeeds(state, cond.weather.value, cond.terrain.value);
    if (!speeds) return "";
    const name = (k) => esc(displayName(state[k].forme));
    let text;
    if (speeds.A === speeds.B) text = `Empate de velocidad (${speeds.A})`;
    else {
      const first = speeds.A > speeds.B ? "A" : "B";
      const second = first === "A" ? "B" : "A";
      text = `<b class="c-${first}">${name(first)}</b> va antes: ${speeds[first]} contra ${speeds[second]}`;
    }
    return `<div class="speed">⚡ ${text}</div>`;
  }

  function resultsHTML(results, cond) {
    if (!state.A.forme || !state.B.forme) return '<h2>Resultados</h2><p class="empty">Elige los dos Pokémon para empezar.</p>';
    const block = (key) => {
      const other = key === "A" ? "B" : "A";
      const list = results[key].map(({ i, r, error }) => error
        ? `<article class="res"><p class="res-none">No se pudo calcular ${esc(error)}.</p></article>`
        : r ? resultCard(r, key, i) : "").join("");
      return `<section><h3><span class="c-${key}">${esc(displayName(state[key].forme))}</span> → <span class="c-${other}">${esc(displayName(state[other].forme))}</span></h3>
        ${list || `<p class="empty">Añade movimientos al Pokémon ${key}.</p>`}</section>`;
    };
    return `<h2>Resultados</h2>${speedHTML(cond)}${block("A")}${block("B")}`;
  }

  // Pestañas de móvil: sprite de cada lado y su golpe más fuerte.
  function tabsHTML(results) {
    const tab = (key) => {
      const side = state[key];
      const best = results[key].filter((x) => x.r && x.r.kind === "damage").sort((a, b) => b.r.maxPct - a.r.maxPct)[0];
      const label = side.forme ? esc(displayName(side.forme)) : `Pokémon ${key}`;
      return `<button type="button" class="tab c-${key}" data-tab="${key}" data-k="tab.${key}" aria-selected="${state.tab === key}">
        ${side.forme ? img(side.forme, side.shiny, true, "tab-img", side.gmax) : '<span class="tab-icon">＋</span>'}
        <span class="tab-text"><span>${label}</span><b>${best ? `${pct(best.r.minPct)}–${pct(best.r.maxPct)}%` : "—"}</b></span></button>`;
    };
    return `${tab("A")}<button type="button" class="tab mid" data-tab="R" data-k="tab.R" aria-selected="${state.tab === "R"}"><span class="tab-icon">⚔️</span><span class="tab-text"><span>Daño y campo</span></span></button>${tab("B")}`;
  }

  // ── Dibujo ─────────────────────────────────────────────────────────
  // Actualiza el DOM sin reconstruirlo, para no cortar el arrastre de un
  // deslizador, perder el foco ni hacer parpadear los sprites.
  const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute("data-k") || n.getAttribute("data-key") : null);
  const sameKind = (a, b) => a.nodeName === b.nodeName &&
    (a.nodeName !== "IMG" || a.getAttribute("data-id") === b.getAttribute("data-id"));

  function morphChildren(from, to) {
    const keyed = new Map();
    for (const n of from.childNodes) if (keyOf(n)) keyed.set(keyOf(n), n);
    let ref = from.firstChild;
    for (const next of [...to.childNodes]) {
      const k = keyOf(next);
      const cur = k ? keyed.get(k) : ref && !keyOf(ref) ? ref : null;
      if (cur && sameKind(cur, next)) {
        if (cur === ref) ref = ref.nextSibling;
        else from.insertBefore(cur, ref);
        patch(cur, next);
      } else {
        from.insertBefore(next, ref);
      }
    }
    while (ref) {
      const after = ref.nextSibling;
      ref.remove();
      ref = after;
    }
  }

  function patch(a, b) {
    if (a.nodeType !== 1) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      return;
    }
    // En imágenes y desplegables hay cosas que cambia el navegador y se respetan.
    const keep = a.nodeName === "IMG" ? ["src", "data-fallback", "style"] : a.nodeName === "DETAILS" ? ["open"] : [];
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !keep.includes(name)) a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) {
      if (!keep.includes(name) && a.getAttribute(name) !== value) a.setAttribute(name, value);
    }
    const selected = b.nodeName === "SELECT" ? b.value : null;
    morphChildren(a, b);
    if (a.nodeName === "SELECT") a.value = selected;
    if (a.nodeName === "INPUT") {
      if (a.type === "checkbox") a.checked = b.hasAttribute("checked");
      else if (a.value !== (b.getAttribute("value") || "")) a.value = b.getAttribute("value") || "";
    }
  }

  function paint(selector, html) {
    const box = document.createElement("template");
    box.innerHTML = html;
    morphChildren($(selector), box.content);
  }

  let pending = false;
  function scheduleRender() {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      render();
    }, 0);
  }

  function render() {
    const cond = E.conditions(state);
    paint("#field", fieldHTML(cond));
    for (const key of SIDES) paint("#panel" + key, panelHTML(key));
    const results = computeAll(cond);
    paint("#results", resultsHTML(results, cond));
    paint("#tabs", tabsHTML(results));
    document.body.dataset.tab = state.tab;
    save();
  }

  // ── Eventos ────────────────────────────────────────────────────────
  function setPath(path, value) {
    const parts = path.split(".");
    let obj = state;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
  }

  function onEdit(ev) {
    const el = ev.target;
    const path = el.dataset.path;
    if (!path) return;
    // Los deslizadores actualizan mientras se arrastran; el resto, al confirmar.
    if (ev.type === "input" && el.type !== "range") return;
    let value = el.type === "checkbox" ? el.checked : el.value;
    const numeric = el.type === "number" || el.type === "range";
    if (numeric && value !== "") value = +value;
    const [key, prop, stat] = path.split(".");

    if (SIDES.includes(key)) {
      const side = state[key];
      if (prop === "level") value = value === "" ? 100 : Math.max(1, Math.floor(value));
      if (value !== "" && prop === "ivs") value = clamp(value, 0, E.MAX_IV);
      if (value !== "" && prop === "evs") value = clamp(value, 0, E.MAX_EV);
      if (value !== "" && prop === "hpPct") value = clamp(value, 0, 100);
      // Un campo de stat vaciado vuelve al valor por defecto.
      if (["base", "ivs", "evs"].includes(prop) && value === "") delete side[prop][stat];
      else setPath(path, value);
      if (prop === "base" && side.base[stat] === E.species(side.forme).baseStats[stat]) delete side.base[stat];
      if (prop === "hpPct") side.curHP = "";
      // El número escrito puede haber sido recortado.
      if (el.type === "number" && value !== "") el.value = value;
    } else {
      setPath(path, value);
    }
    scheduleRender();
  }
  document.addEventListener("input", onEdit);
  document.addEventListener("change", onEdit);

  function toggleMechanic(side, name) {
    if (name === "gmax") {
      side.gmax = !side.gmax;
      side.max = side.gmax;
    } else if (name === "max") {
      side.max = side.gmax ? true : !side.max;
      side.gmax = false;
    } else {
      side[name] = !side[name];
    }
    // Movimiento Z y Dinamax no pueden estar a la vez.
    if (name === "z" && side.z) side.max = side.gmax = false;
    if ((name === "max" || name === "gmax") && side.max) side.z = false;
  }

  document.addEventListener("click", (ev) => {
    const pickButton = ev.target.closest("[data-pick]");
    if (pickButton) {
      const option = picker.options[+pickButton.dataset.pick];
      $("#picker").close();
      picker.onPick(option.value);
      scheduleRender();
      return;
    }
    const filter = ev.target.closest("[data-filter]");
    if (filter) {
      picker.type = picker.type === filter.dataset.filter ? "" : filter.dataset.filter;
      for (const b of $("#pickerTypes").children) b.setAttribute("aria-pressed", b.dataset.filter === picker.type);
      drawPicker($("#pickerSearch").value);
      $("#pickerList").scrollTop = 0;
      return;
    }
    const tab = ev.target.closest("button[data-tab]");
    if (tab) {
      state.tab = tab.dataset.tab;
      window.scrollTo(0, 0);
      render();
      return;
    }
    const button = ev.target.closest("[data-action]");
    if (!button) return;
    const { action, side: key, value, index } = button.dataset;
    switch (action) {
      case "species": return pickSpecies(key);
      case "ability": return pickAbility(key);
      case "item": return pickItem(key);
      case "move": return pickMove(key, +index);
      case "forme": setForme(key, value); break;
      case "mech": toggleMechanic(state[key], value); break;
      case "set": setPath(button.dataset.target, value); break;
      case "level": state[key].level = Math.max(1, (+state[key].level || 100) + +value); break;
      case "moveOptions": state[key].moves[+index].open = !state[key].moves[+index].open; break;
      case "toggleField": state.fieldOpen = !state.fieldOpen; break;
      case "clear": {
        const next = emptySide();
        next.side = state[key].side;
        state[key] = next;
        break;
      }
      case "resetStats":
        Object.assign(state[key], { ivs: {}, evs: {}, boosts: {}, base: {}, byForme: {}, curHP: "", weight: "", hpPct: 100 });
        break;
      case "swap":
        [state.A, state.B] = [state.B, state.A];
        break;
      case "reset": {
        const tab2 = state.tab;
        state = emptyState();
        state.tab = tab2;
        break;
      }
      case "copy":
        navigator.clipboard.writeText(value).then(() => (button.textContent = "Copiado"), () => (button.textContent = "No se pudo copiar"));
        return;
      case "closePicker":
        $("#picker").close();
        return;
      default:
        return;
    }
    scheduleRender();
  });

  $("#pickerSearch").addEventListener("input", (ev) => drawPicker(ev.target.value));
  $("#pickerSearch").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    const first = $("#pickerList [data-pick]");
    if (first) first.click();
  });
  $("#picker").addEventListener("click", (ev) => {
    if (ev.target.id === "picker") ev.target.close();
  });

  window.App = { get state() { return state; }, render, setSpecies, setForme };

  render();
  D.loadLists().then(() => {
    render();
    SIDES.forEach(loadSideData);
  }).catch((e) => {
    console.warn("PokeAPI no disponible", e);
    SIDES.forEach(loadSideData);
  });
})();
