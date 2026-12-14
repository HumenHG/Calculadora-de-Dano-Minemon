// Capa entre la interfaz y @smogon/calc. No toca el DOM.
(function () {
  "use strict";
  const C = window.calc;
  const gen = C.Generations.get(9);
  const toID = C.toID;
  const STATS = ["hp", "atk", "def", "spa", "spd", "spe"];
  // Nivel y stats base son libres; IVs y EVs respetan los topes del juego.
  const MAX_IV = 31;
  const MAX_EV = 252;

  const custom = (window.MINEMON_CUSTOM && window.MINEMON_CUSTOM.species) || {};

  // ── Especies y formas ──────────────────────────────────────────────
  const speciesByName = new Map();
  for (const s of gen.species) speciesByName.set(s.name, s);
  for (const [name, data] of Object.entries(custom)) {
    speciesByName.set(name, Object.assign({}, speciesByName.get(name), data, { name, isCustom: true }));
  }

  function species(name) {
    return speciesByName.get(name);
  }

  function baseName(name) {
    const s = species(name);
    return (s && s.baseSpecies) || name;
  }

  // Gmax se activa con el botón de Dynamax y los Totem no cambian el cálculo.
  const HIDDEN_FORME = /-(Gmax|Totem)$|-Totem-/;

  function formes(base) {
    const out = [base];
    for (const s of speciesByName.values()) {
      if (s.baseSpecies === base && s.name !== base && !HIDDEN_FORME.test(s.name)) out.push(s.name);
    }
    return out;
  }

  const megaStoneByForme = new Map();
  for (const item of gen.items) {
    if (!item.megaStone) continue;
    for (const forme of Object.values(item.megaStone)) megaStoneByForme.set(forme, item.name);
  }
  megaStoneByForme.set("Groudon-Primal", "Red Orb");
  megaStoneByForme.set("Kyogre-Primal", "Blue Orb");

  function isTransformation(name) {
    return /-Mega(-[XYZ])?$|-Primal$/.test(name);
  }

  // El motor no tiene un "Aegislash" a secas: su especie base es la forma Filo.
  const GROUPS = { "Aegislash-Blade": { name: "Aegislash", first: "Aegislash-Shield" } };
  const groupName = (base) => (GROUPS[base] ? GROUPS[base].name : base);
  const firstForme = (base) => (GROUPS[base] ? GROUPS[base].first : base);

  function formeLabel(name, base) {
    if (GROUPS[base]) return name.slice(GROUPS[base].name.length + 1);
    if (name === base) return "Normal";
    return name.slice(base.length + 1).replace(/-/g, " ");
  }

  // ── Habilidades con interruptor ────────────────────────────────────
  // true = viene activada al elegirla (se dispara al entrar en combate).
  const TOGGLE_ABILITIES = {
    "Intimidate": true,
    "Intrepid Sword": true,
    "Dauntless Shield": true,
    "Flash Fire": false,
    "Stakeout": false,
    "Slow Start": false,
    "Unburden": false,
    "Plus": false,
    "Minus": false,
    "Electromorphosis": false,
    "Teraform Zero": false,
    "Analytic": false,
  };

  const WEATHER_SETTERS = {
    "Desolate Land": "Harsh Sunshine",
    "Primordial Sea": "Heavy Rain",
    "Delta Stream": "Strong Winds",
    "Drought": "Sun",
    "Orichalcum Pulse": "Sun",
    "Drizzle": "Rain",
    "Sand Stream": "Sand",
    "Snow Warning": "Snow",
  };
  const PRIMAL_WEATHER = new Set(["Desolate Land", "Primordial Sea", "Delta Stream"]);
  const TERRAIN_SETTERS = {
    "Electric Surge": "Electric",
    "Hadron Engine": "Electric",
    "Grassy Surge": "Grassy",
    "Misty Surge": "Misty",
    "Psychic Surge": "Psychic",
  };

  const OHKO_MOVES = new Set(["Fissure", "Guillotine", "Horn Drill", "Sheer Cold"]);

  // ── Construcción de objetos del motor ──────────────────────────────
  const num = (v, def) => (v === "" || v === null || v === undefined || !Number.isFinite(+v) ? def : +v);

  function buildPokemon(side) {
    const data = species(side.forme);
    if (!data) return null;

    const baseStats = {};
    for (const k of STATS) baseStats[k] = Math.max(1, Math.floor(num(side.base[k], data.baseStats[k])));

    const ivs = {}, evs = {}, boosts = {};
    for (const k of STATS) {
      ivs[k] = Math.max(0, Math.min(MAX_IV, Math.floor(num(side.ivs[k], MAX_IV))));
      evs[k] = Math.max(0, Math.min(MAX_EV, Math.floor(num(side.evs[k], 0))));
      if (k !== "hp") boosts[k] = Math.max(-6, Math.min(6, Math.floor(num(side.boosts[k], 0))));
    }

    const overrides = { baseStats, types: data.types.slice(), weightkg: num(side.weight, data.weightkg) };
    if (data.isCustom) Object.assign(overrides, { name: side.forme, id: toID(side.forme), kind: "Species" });

    const options = {
      level: Math.max(1, Math.floor(num(side.level, 100))),
      ability: side.ability || (data.abilities && data.abilities[0]) || undefined,
      abilityOn: !!side.abilityOn,
      item: side.item || undefined,
      nature: side.nature || "Hardy",
      ivs, evs, boosts,
      status: side.status || "",
      toxicCounter: side.status === "tox" ? num(side.toxicCounter, 1) : 0,
      gender: side.gender || undefined,
      teraType: side.tera ? side.teraType : undefined,
      isDynamaxed: side.max ? (side.gmax ? "gmax" : true) : false,
      alliesFainted: num(side.alliesFainted, 0),
      boostedStat: side.boostedStat || "auto",
      overrides,
    };

    const apply = (p) => {
      const max = p.rawStats.hp;
      const typed = num(side.curHP, null);
      const pct = Math.max(0, Math.min(100, num(side.hpPct, 100)));
      const cur = typed !== null ? Math.floor(typed) : Math.floor((max * pct) / 100);
      p.originalCurHP = Math.max(1, Math.min(max, cur));
      const plainClone = p.clone;
      p.clone = function () {
        return apply(plainClone.call(this));
      };
      return p;
    };

    // El nombre debe existir en los datos del motor; las formas propias usan el de su base.
    const engineName = gen.species.get(toID(side.forme)) ? side.forme : data.baseSpecies;
    const p = new C.Pokemon(gen, engineName, options);
    if (engineName !== side.forme) p.name = side.forme;
    return apply(p);
  }

  function buildMove(side, slot) {
    if (!slot || !slot.name || !gen.moves.get(toID(slot.name))) return null;
    const overrides = {};
    if (num(slot.bp, null) !== null) overrides.basePower = Math.max(0, Math.floor(+slot.bp));
    if (slot.type) overrides.type = slot.type;
    if (slot.category) overrides.category = slot.category;
    const data = species(side.forme);
    return new C.Move(gen, slot.name, {
      ability: side.ability,
      item: side.item || undefined,
      species: gen.species.get(toID(side.forme)) ? side.forme : data.baseSpecies,
      useZ: !!side.z,
      useMax: !!side.max,
      overrideMove: side.max && side.gmax && data ? gigantamaxMove(side.forme) : undefined,
      isCrit: !!slot.crit,
      isStellarFirstUse: side.tera && side.teraType === "Stellar",
      hits: num(slot.hits, null) || undefined,
      timesUsed: num(slot.timesUsed, 1),
      overrides: Object.keys(overrides).length ? overrides : undefined,
    });
  }

  // Solo las formas que de verdad tienen Gigamax (p. ej. no el Meowth de Alola).
  function gigantamaxMove(forme) {
    const own = gen.species.get(toID(forme));
    return (own && own.canGigantamax) || undefined;
  }

  // ── Campo ──────────────────────────────────────────────────────────
  function sideOptions(s) {
    return {
      isReflect: !!s.reflect,
      isLightScreen: !!s.lightScreen,
      isAuroraVeil: !!s.auroraVeil,
      isHelpingHand: !!s.helpingHand,
      isTailwind: !!s.tailwind,
      isFriendGuard: !!s.friendGuard,
      isProtected: !!s.protected,
      isSeeded: !!s.seeded,
      isSaltCured: !!s.saltCured,
      isNightmared: !!s.nightmared,
      isForesight: !!s.foresight,
      isCharge: !!s.charge,
      isFlowerGift: !!s.flowerGift,
      isPowerTrick: !!s.powerTrick,
      isBattery: !!s.battery,
      isPowerSpot: !!s.powerSpot,
      isSteelySpirit: !!s.steelySpirit,
      isSR: !!s.stealthRock,
      spikes: num(s.spikes, 0),
      steelsurge: !!s.steelsurge,
      vinelash: !!s.vinelash,
      wildfire: !!s.wildfire,
      cannonade: !!s.cannonade,
      volcalith: !!s.volcalith,
      isSwitching: s.switchingOut ? "out" : undefined,
    };
  }

  // Velocidad efectiva calculada por el motor (objetos, habilidades, estado, campo).
  function effectiveSpeeds(state, weather, terrain) {
    const a = buildPokemon(state.A), b = buildPokemon(state.B);
    if (!a || !b) return null;
    const probe = new C.Move(gen, "Tackle");
    const res = C.calculate(gen, a, b, probe, buildField(state, "A", weather, terrain));
    return { A: res.attacker.stats.spe, B: res.defender.stats.spe };
  }

  // Quién pone el clima/terreno: los climas primigenios mandan; si no, el más lento.
  function resolveAuto(state, table, current) {
    const sources = ["A", "B"]
      .filter((s) => state[s].forme && table[state[s].ability])
      .map((s) => ({ side: s, ability: state[s].ability, value: table[state[s].ability] }));
    if (!sources.length) return { value: "", source: null };
    let winner = sources[0];
    if (sources.length === 2) {
      const [x, y] = sources;
      const px = PRIMAL_WEATHER.has(x.ability), py = PRIMAL_WEATHER.has(y.ability);
      if (px !== py) winner = px ? x : y;
      else {
        const speeds = effectiveSpeeds(state, current.weather, current.terrain);
        winner = speeds && speeds[x.side] < speeds[y.side] ? x : y;
      }
    }
    return { value: winner.value, source: winner };
  }

  function conditions(state) {
    const manual = {
      weather: state.field.weather === "auto" ? "" : state.field.weather,
      terrain: state.field.terrain === "auto" ? "" : state.field.terrain,
    };
    const weather = state.field.weather === "auto"
      ? resolveAuto(state, WEATHER_SETTERS, manual) : { value: manual.weather, source: null };
    const terrain = state.field.terrain === "auto"
      ? resolveAuto(state, TERRAIN_SETTERS, { weather: weather.value, terrain: manual.terrain })
      : { value: manual.terrain, source: null };
    return { weather, terrain };
  }

  function buildField(state, attackerKey, weather, terrain) {
    const f = state.field;
    const other = attackerKey === "A" ? "B" : "A";
    return new C.Field({
      gameType: f.gameType || "Singles",
      weather: weather || undefined,
      terrain: terrain || undefined,
      isGravity: !!f.gravity,
      isMagicRoom: !!f.magicRoom,
      isWonderRoom: !!f.wonderRoom,
      isAuraBreak: !!f.auraBreak,
      isFairyAura: !!f.fairyAura,
      isDarkAura: !!f.darkAura,
      isBeadsOfRuin: !!f.beadsOfRuin,
      isSwordOfRuin: !!f.swordOfRuin,
      isTabletsOfRuin: !!f.tabletsOfRuin,
      isVesselOfRuin: !!f.vesselOfRuin,
      attackerSide: sideOptions(state[attackerKey].side),
      defenderSide: sideOptions(state[other].side),
    });
  }

  // ── Resultado de un movimiento ─────────────────────────────────────
  function effectiveness(moveName, moveType, defender) {
    const types = defender.teraType && defender.teraType !== "Stellar" ? [defender.teraType] : defender.types;
    const chart = gen.types.get(toID(moveType));
    if (!chart) return 1;
    let total = 1;
    for (const t of types) {
      let e = chart.effectiveness[t];
      if (e === undefined) e = 1;
      if (moveName === "Freeze-Dry" && t === "Water") e = 2;
      if (moveName === "Flying Press") e *= gen.types.get("flying").effectiveness[t];
      total *= e;
    }
    return total;
  }

  function perHit(damage) {
    if (typeof damage === "number") return [[damage]];
    if (typeof damage[0] === "number") return [damage];
    return damage;
  }

  function computeMove(state, attackerKey, slotIndex, cond) {
    const defenderKey = attackerKey === "A" ? "B" : "A";
    const aSide = state[attackerKey], dSide = state[defenderKey];
    const slot = aSide.moves[slotIndex];
    const attacker = buildPokemon(aSide), defender = buildPokemon(dSide);
    if (!attacker || !defender) return null;
    const move = buildMove(aSide, slot);
    if (!move) return null;
    cond = cond || conditions(state);
    const field = buildField(state, attackerKey, cond.weather.value, cond.terrain.value);
    const result = C.calculate(gen, attacker, defender, move, field);

    const used = result.move;
    const defHP = result.defender.maxHP();
    const curHP = result.defender.curHP();
    const out = {
      name: used.name,
      originalName: slot.name,
      type: used.type,
      category: used.category,
      bp: result.rawDesc.moveBP || used.bp,
      priority: used.priority,
      defHP, curHP,
      applied: result.rawDesc,
      crit: !!used.isCrit,
    };

    if (OHKO_MOVES.has(slot.name)) {
      const immune = effectiveness(slot.name, used.type, result.defender) === 0 ||
        result.defender.ability === "Sturdy" ||
        result.attacker.level < result.defender.level;
      return Object.assign(out, { kind: immune ? "none" : "ohko" });
    }

    const [min, max] = result.range();
    if (max === 0) return Object.assign(out, { kind: used.category === "Status" ? "status" : "none" });

    let ko = null;
    try {
      ko = result.kochance(false);
    } catch (e) {
      console.warn("kochance", e);
    }
    let description = "";
    try {
      description = result.fullDesc("%", false);
    } catch (e) {
      console.warn("desc", e);
    }

    const full = curHP === defHP;
    const hits = perHit(result.damage);
    const survives = full && hits.length === 1 && max >= curHP &&
      (result.defender.item === "Focus Sash" ||
        (result.defender.ability === "Sturdy" &&
          !["Mold Breaker", "Teravolt", "Turboblaze"].includes(result.attacker.ability)));

    return Object.assign(out, {
      kind: "damage",
      min, max,
      minPct: (min / defHP) * 100,
      maxPct: (max / defHP) * 100,
      hits,
      effectiveness: effectiveness(slot.name, used.type, result.defender),
      ko,
      description,
      survives: survives ? (result.defender.item === "Focus Sash" ? "Banda Focus" : "Robustez") : null,
      recoil: safe(() => result.recoil("%").text),
      recovery: safe(() => result.recovery("%").text),
    });
  }

  function safe(fn) {
    try {
      return fn() || "";
    } catch (e) {
      return "";
    }
  }

  // Stats que se muestran en la tabla (sin objetos ni habilidades).
  function stats(side) {
    const p = buildPokemon(side);
    if (!p) return null;
    return { raw: p.rawStats, maxHP: p.maxHP(), curHP: p.curHP(), baseStats: p.species.baseStats };
  }

  window.Engine = {
    gen, toID, STATS, MAX_IV, MAX_EV, species, speciesByName, baseName, formes, formeLabel, groupName, firstForme, isTransformation,
    megaStoneByForme, gigantamaxMove, TOGGLE_ABILITIES,
    buildPokemon, buildMove, buildField, conditions, effectiveSpeeds, computeMove, stats,
  };
})();
