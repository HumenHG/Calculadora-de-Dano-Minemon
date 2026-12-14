// Efectos del tema Stellar: menú, cabecera, destellos y entradas al hacer scroll.
// La calculadora funciona igual sin este archivo.
(function () {
  "use strict";
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navbar = document.getElementById("navbar");
  const burger = navbar.querySelector(".nav-burger");

  const onScroll = () => navbar.classList.toggle("scrolled", window.scrollY > 24);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ── Menú móvil ──
  function setMenu(open) {
    navbar.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", open);
  }
  burger.addEventListener("click", () => setMenu(!navbar.classList.contains("open")));
  document.addEventListener("click", (ev) => {
    if (ev.target.closest(".nav-links a") || !ev.target.closest("#navbar")) setMenu(false);
  });
  document.addEventListener("keydown", (ev) => ev.key === "Escape" && setMenu(false));

  // ── Copiar la IP ──
  const copy = document.getElementById("copyIp");
  copy.addEventListener("click", () => {
    const label = copy.querySelector("span");
    const say = (text) => {
      label.textContent = text;
      setTimeout(() => (label.textContent = "Copiar IP"), 1600);
    };
    navigator.clipboard.writeText(copy.dataset.ip).then(() => say("¡Copiada!"), () => say("Sin permiso"));
  });

  // ── Entrada de las tarjetas ──
  if (!calm && "IntersectionObserver" in window) {
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove("wait");
        seen.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -40px" });
    document.querySelectorAll(".reveal").forEach((el) => {
      el.classList.add("wait");
      seen.observe(el);
    });
  }

  if (calm) return;

  // ── El fondo sigue un poco al ratón ──
  const hero = document.querySelector(".st-hero");
  const bg = hero.querySelector(".st-hero-bg");
  hero.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    bg.style.setProperty("--px", `${(0.5 - ev.clientX / window.innerWidth) * 22}px`);
    bg.style.setProperty("--py", `${(0.5 - ev.clientY / hero.offsetHeight) * 14}px`);
  });

  // ── Destellos ──
  const canvas = document.getElementById("sparks");
  const ctx = canvas.getContext("2d");
  const COLORS = ["#ffffff", "#64dcff", "#52ffe0", "#a98cff"];
  let sparks = [], frame = 0, visible = true;

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    sparks = Array.from({ length: Math.round(w / 18) }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.6 + 0.4,
      vx: Math.random() * 0.25 + 0.05, vy: -(Math.random() * 0.35 + 0.08),
      phase: Math.random() * 6.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
  }

  function draw(time) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    for (const s of sparks) {
      s.x = (s.x + s.vx + w) % w;
      s.y = (s.y + s.vy + h) % h;
      ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(time / 900 + s.phase));
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, 6.3);
      ctx.fill();
    }
    frame = visible ? requestAnimationFrame(draw) : 0;
  }

  resize();
  window.addEventListener("resize", resize);
  // Solo se dibuja mientras la cabecera está a la vista.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame) frame = requestAnimationFrame(draw);
  }).observe(hero);
})();
