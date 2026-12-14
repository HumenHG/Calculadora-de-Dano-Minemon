// Pruebas de la capa propia. Se ejecutan abriendo tests.html en el navegador.
(function () {
  "use strict";
  const E = window.Engine;
  const results = [];

  function side(forme, extra = {}) {
    const s = E.species(forme);
    return Object.assign({
      forme, level: 100, nature: "Hardy", ability: s.abilities[0], abilityOn: false, item: "", status: "",
      ivs: {}, evs: {}, boosts: {}, base: {}, hpPct: 100, curHP: "", side: {},
    }, extra);
  }
  const stateOf = (A, B, field = {}) => ({ A, B, field: Object.assign({ weather: "auto", terrain: "auto", gameType: "Singles" }, field) });

  function run(a, move, b, field, slot = {}) {
    a.moves = [Object.assign({ name: move }, slot)];
    b.moves = b.moves || [];
    return E.computeMove(stateOf(a, b, field), "A", 0);
  }
  const dmg = (...args) => {
    const r = run(...args);
    return r.kind === "damage" ? [r.min, r.max] : r.kind;
  };

  function test(name, fn) {
    try {
      fn();
      results.push({ name, ok: true });
    } catch (e) {
      results.push({ name, ok: false, error: e.message });
    }
  }
  function equal(actual, expected, msg = "") {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`${msg} esperado ${JSON.stringify(expected)}, obtenido ${JSON.stringify(actual)}`);
    }
  }
  function ok(value, msg) {
    if (!value) throw new Error(msg);
  }
  // Cuánto multiplica B respecto a A, comparando la tirada máxima.
  function ratio(withIt, without, expected, msg = "") {
    const r = withIt[1] / without[1];
    ok(Math.abs(r - expected) < 0.04 * expected, `${msg} esperado ×${expected}, obtenido ×${r.toFixed(3)} (${without} → ${withIt})`);
  }

  test("Fórmula base: Terremoto de Garchomp contra Garchomp", () => {
    equal(dmg(side("Garchomp"), "Earthquake", side("Garchomp")), [142, 168]);
  });

  test("Koraidon pone sol y sube solo el Ataque físico", () => {
    const st = stateOf(side("Koraidon"), side("Mew"));
    equal(E.conditions(st).weather.value, "Sun");
    const k = () => side("Koraidon");
    ratio(dmg(k(), "Dragon Claw", side("Mew")), dmg(k(), "Dragon Claw", side("Mew"), { weather: "" }), 1.333);
    equal(dmg(k(), "Dragon Pulse", side("Mew")), dmg(k(), "Dragon Pulse", side("Mew"), { weather: "" }), "especial:");
  });

  test("Miraidon pone campo eléctrico y no sube el Ataque físico", () => {
    const m = () => side("Miraidon");
    equal(E.conditions(stateOf(m(), side("Mew"))).terrain.value, "Electric");
    equal(dmg(m(), "Dragon Claw", side("Mew")), dmg(m(), "Dragon Claw", side("Mew"), { terrain: "" }), "físico:");
    ratio(dmg(m(), "Dragon Pulse", side("Mew")), dmg(m(), "Dragon Pulse", side("Mew"), { terrain: "" }), 1.333);
  });

  test("Tera del mismo tipo da ×2 y no ×2.25", () => {
    const base = dmg(side("Garchomp"), "Earthquake", side("Mew"));
    ratio(dmg(side("Garchomp", { tera: true, teraType: "Ground" }), "Earthquake", side("Mew")), base, 2 / 1.5);
  });

  test("El crítico ignora las subidas de defensa", () => {
    const crit = { crit: true };
    equal(dmg(side("Garchomp"), "Earthquake", side("Mew", { boosts: { def: 6 } }), {}, crit),
      dmg(side("Garchomp"), "Earthquake", side("Mew"), {}, crit));
  });

  test("Ignorante anula las subidas del atacante", () => {
    const def = () => side("Clodsire", { ability: "Unaware" });
    equal(dmg(side("Garchomp", { boosts: { atk: 6 } }), "Dragon Claw", def()), dmg(side("Garchomp"), "Dragon Claw", def()));
  });

  test("Cortante potencia los cortes", () => {
    ratio(dmg(side("Gallade", { ability: "Sharpness" }), "Sacred Sword", side("Mew")),
      dmg(side("Gallade", { ability: "No Ability" }), "Sacred Sword", side("Mew")), 1.5);
  });

  test("Garra Dura usa el contacto real", () => {
    const tc = () => side("Garchomp", { ability: "Tough Claws" });
    ratio(dmg(tc(), "Dragon Claw", side("Mew")), dmg(side("Garchomp", { ability: "No Ability" }), "Dragon Claw", side("Mew")), 1.3);
    equal(dmg(tc(), "Surf", side("Mew")), dmg(side("Garchomp", { ability: "No Ability" }), "Surf", side("Mew")));
  });

  test("Espada Debacle no afecta a ataques especiales", () => {
    equal(dmg(side("Chien-Pao"), "Dark Pulse", side("Mew")), dmg(side("Chien-Pao", { ability: "No Ability" }), "Dark Pulse", side("Mew")));
  });

  test("Desarme, Acróbata y Poder Reserva cambian de potencia", () => {
    ratio(dmg(side("Kingambit"), "Knock Off", side("Blissey", { item: "Leftovers" })), dmg(side("Kingambit"), "Knock Off", side("Blissey")), 1.5);
    equal(run(side("Talonflame"), "Acrobatics", side("Mew")).bp, 110);
    equal(run(side("Espathra", { boosts: { spa: 2, spe: 2 } }), "Stored Power", side("Blissey")).bp, 100);
  });

  test("Liofilización es supereficaz contra Agua", () => {
    equal(run(side("Froslass"), "Freeze-Dry", side("Vaporeon", { ability: "No Ability" })).effectiveness, 2);
  });

  test("Nieve, campo de hierba y campo psíquico", () => {
    ratio(dmg(side("Garchomp"), "Iron Head", side("Abomasnow", { ability: "No Ability" }), { weather: "Snow" }),
      dmg(side("Garchomp"), "Iron Head", side("Abomasnow", { ability: "No Ability" }), { weather: "" }), 1 / 1.5);
    ratio(dmg(side("Garchomp"), "Earthquake", side("Mew"), { terrain: "Grassy" }), dmg(side("Garchomp"), "Earthquake", side("Mew")), 0.5);
    equal(dmg(side("Garchomp"), "Quick Attack", side("Mew"), { terrain: "Psychic" }), "none");
  });

  test("Intimidación baja el ataque rival", () => {
    ratio(dmg(side("Garchomp"), "Earthquake", side("Incineroar", { ability: "Intimidate", abilityOn: true })),
      dmg(side("Garchomp"), "Earthquake", side("Incineroar", { ability: "No Ability" })), 2 / 3);
  });

  test("Reflejo afecta a físicos y Pantalla de Luz no", () => {
    const base = dmg(side("Garchomp"), "Earthquake", side("Mew"));
    ratio(dmg(side("Garchomp"), "Earthquake", side("Mew", { side: { reflect: true } })), base, 0.5);
    equal(dmg(side("Garchomp"), "Earthquake", side("Mew", { side: { lightScreen: true } })), base);
  });

  test("Multigolpe cuenta todos los golpes para el KO", () => {
    const r = run(side("Breloom", { ability: "Technician" }), "Bullet Seed", side("Vaporeon", { ability: "No Ability", hpPct: 50 }), {}, { hits: 5 });
    equal(r.hits.length, 5);
    ok(r.ko && r.ko.n === 1, "debería ser OHKO, obtenido " + JSON.stringify(r.ko));
  });

  test("Todas las megas tienen datos, habilidad y se agrupan en su especie", () => {
    const megas = [...E.speciesByName.keys()].filter((n) => /-Mega(-[XYZ])?$/.test(n));
    ok(megas.length >= 90, "solo hay " + megas.length);
    for (const m of megas) {
      const s = E.species(m);
      ok(s.abilities && s.abilities[0], m + " sin habilidad");
      ok(s.baseSpecies && E.formes(s.baseSpecies).includes(m), m + " no cuelga de su especie");
      ok(m === "Rayquaza-Mega" || E.megaStoneByForme.has(m), m + " sin megapiedra");
      ok(E.buildPokemon(side(m)), m + " no se puede construir");
    }
  });

  test("Mega Gengar usa sus stats y habilidad", () => {
    const st = E.stats(side("Gengar-Mega"));
    equal([st.raw.spa, st.raw.spe], [376, 296]);
    equal(E.species("Gengar-Mega").abilities[0], "Shadow Tag");
  });

  test("Todas las especies construyen y calculan sin errores", () => {
    const failed = [];
    for (const name of E.speciesByName.keys()) {
      try {
        run(side(name, { ability: E.species(name).abilities?.[0] || "No Ability" }), "Tackle", side("Mew"));
      } catch (e) {
        failed.push(name + ": " + e.message);
      }
    }
    equal(failed.slice(0, 5), []);
  });

  test("Todos los movimientos calculan sin errores (normal, Z y Dinamax)", () => {
    const failed = [];
    for (const m of E.gen.moves) {
      if (m.isZ || m.isMax || m.name === "(No Move)") continue;
      for (const mode of [{}, { z: true }, { max: true }]) {
        try {
          run(side("Mew", mode), m.name, side("Snorlax"));
        } catch (e) {
          failed.push(m.name + " " + JSON.stringify(mode) + ": " + e.message);
        }
      }
    }
    equal(failed.slice(0, 5), []);
  });

  test("Todas las habilidades calculan sin errores en ambos lados", () => {
    const failed = [];
    for (const a of E.gen.abilities) {
      try {
        run(side("Mew", { ability: a.name, abilityOn: true }), "Tackle", side("Snorlax"));
        run(side("Mew"), "Flamethrower", side("Snorlax", { ability: a.name, abilityOn: true }));
      } catch (e) {
        failed.push(a.name + ": " + e.message);
      }
    }
    equal(failed.slice(0, 5), []);
  });

  test("Nivel por encima de 100", () => {
    equal(E.stats(side("Garchomp", { level: 200 })).raw.atk, 2 * 130 * 2 + 31 * 2 + 5);
    ok(dmg(side("Garchomp", { level: 500 }), "Earthquake", side("Mew"))[1] > dmg(side("Garchomp"), "Earthquake", side("Mew"))[1], "no sube");
  });

  test("IVs topan en 31 y EVs en 252", () => {
    equal(E.stats(side("Mew", { evs: { atk: 1000 }, ivs: { atk: 100 } })).raw.atk, 200 + 31 + 63 + 5);
  });

  test("Las stats base se pueden subir sin límite", () => {
    equal(E.stats(side("Mew", { base: { atk: 500 } })).raw.atk, 1000 + 31 + 5);
    equal(run(side("Garchomp"), "Earthquake", side("Mew", { base: { hp: 2000 } })).defHP, 4000 + 31 + 110);
  });

  test("Stats enormes no se desbordan", () => {
    const small = dmg(side("Garchomp", { base: { atk: 5000 } }), "Earthquake", side("Mew"));
    const big = dmg(side("Garchomp", { base: { atk: 50000 }, boosts: { atk: 6 } }), "Earthquake", side("Mew"));
    ratio(big, small, (100036 * 4) / 10036);
  });

  test("Gigamax usa su movimiento y solo existe donde toca", () => {
    equal(run(side("Gengar", { max: true, gmax: true }), "Shadow Ball", side("Mew")).name, "G-Max Terror");
    equal(E.gigantamaxMove("Meowth-Alola") || null, null);
    equal(E.gigantamaxMove("Urshifu-Rapid-Strike"), "G-Max Rapid Flow");
  });

  window.TEST_RESULTS = results;
  const failed = results.filter((r) => !r.ok);
  document.getElementById("out").innerHTML =
    `<h1>${results.length - failed.length} de ${results.length} pruebas correctas</h1><ul>` +
    results.map((r) => `<li style="color:${r.ok ? "#35d98a" : "#ff5c5c"}">${r.ok ? "✔" : "✘"} ${r.name}${r.ok ? "" : " — " + r.error.replace(/</g, "&lt;")}</li>`).join("") +
    "</ul>";
})();
