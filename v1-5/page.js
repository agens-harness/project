// The Agensh 1.5 page's script, a file of its own: previews with a strict content policy (such as VS Code's HTML
// Preview) run script files but not inline scripts.
//
// Run fn once, when el first scrolls into the middle of the viewport.
const playWhenVisible = (el, fn) => {
  if (!("IntersectionObserver" in window)) return fn();
  const io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) { io.disconnect(); fn(); }
  }, { rootMargin: "0px 0px -35% 0px" });
  io.observe(el);
};
// Each animated figure is static until it scrolls into view, then plays its generated animation (replayable).
// Its tabs show one panel at a time; choosing a tab (click, or arrow keys) shows that panel and plays it.
// Playing loads the animated SVG inline, so that its curves can answer the pointer (see mount and interact). The SVG
// comes as a script (data-js) that registers its text in window.agensh15Figures under the image's data-figure: a
// script tag loads where fetch is blocked, as from file:// or under a strict content policy.
const NS = "http://www.w3.org/2000/svg";
const svgTexts = new Map();
const loadSvg = (key, url) => {
  if (!svgTexts.has(key)) svgTexts.set(key, new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: url });
    script.onload = () => window.agensh15Figures?.[key] ? resolve(window.agensh15Figures[key]) : reject(new Error(key));
    script.onerror = () => { svgTexts.delete(key); reject(new Error(key)); };
    document.head.append(script);
  }));
  return svgTexts.get(key);
};
let mounts = 0;
// Put the SVG text in the panel, in place of its image. Ids get a prefix of their own, as several figures share
// matplotlib's glyph, marker and clip ids; each figure's styles are scoped by its root class.
const mount = (panel, text, img) => {
  const p = `f${++mounts}-`;
  text = text.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${p}$1"`);
  const svg = document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", img.alt);
  panel.querySelector("svg.agf")?.remove();
  img.hidden = true;
  panel.append(svg);
  interact(panel, svg);
};
// A label's colour: the curve's own, darkened toward black only as far as it takes to read on white (3:1).
const luminance = rgb => rgb.map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + [.2126, .7152, .0722][i] * c, 0);
const readable = hex => {
  let rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  while (1.05 / (luminance(rgb) + .05) < 3) rgb = rgb.map(c => c * .92);
  return `rgb(${rgb.map(c => Math.round(c * 255)).join(",")})`;
};
// Each curve is groups with the same data-s (its segments, dots, rings and fit, in every panel); dots carry data-v.
// Hit shapes: a wide transparent stroke along each segment, a transparent circle around each dot. They answer the
// pointer only once the animation is over (class live). Hovering a curve dims the others and names it, in its colour,
// at its end (its rightmost dot) in every panel; hovering a dot also shows the dot's value in a box at the pointer.
// Dots on a Pareto frontier (data-f, Figure 1) are never dimmed: the frontier stays in view whichever curve is hovered;
// and the hovered curve (class hot) shows its faded, off-frontier dots in full colour and brings back its segments
// where they have vanished (class vanish, Figure 1), which keep their hit shapes, so hovering where a curve runs
// highlights it even while its line is hidden; where they run along the golden frontier curve, the gold gives way
// (class give), so the curve's colour shows over it.
const interact = (panel, svg) => {
  const groups = [...svg.querySelectorAll("[data-s]")];
  const labels = document.createElementNS(NS, "g"), hits = document.createElementNS(NS, "g");
  labels.setAttribute("class", "end-labels");
  hits.setAttribute("class", "hits");
  const keep = (shape, g) => { for (const k of ["s", "l", "c", "v"]) if (g.dataset[k]) shape.dataset[k] = g.dataset[k]; return shape; };
  for (const g of groups) {
    if (g.classList.contains("draw")) {
      const line = document.createElementNS(NS, "path");
      line.setAttribute("d", g.querySelector("path").getAttribute("d"));
      hits.prepend(keep(line, g));
    } else if (g.dataset.v) {
      const at = g.querySelector("use"), dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", at.getAttribute("x"));
      dot.setAttribute("cy", at.getAttribute("y"));
      dot.setAttribute("r", 7);
      hits.append(keep(dot, g));
    }
  }
  svg.append(labels, hits);
  // The label goes right of the curve's end when it fits inside the panel; otherwise above the end dot, or below it
  // when the curve comes in from above. Its size is 13 screen pixels, or the figure's own label size (data-ls, in the
  // SVG's units) when it has one. A curve the figure names itself (a .name group, Figure 1) keeps that name; and a
  // "Pareto Frontier" label (.pf) that a new label lands on fades while the curve is named.
  const nameCurve = shape => {
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, gap = 5 / scale;
    const size = svg.dataset.ls ? +svg.dataset.ls : 13 / scale;
    const ends = new Map();
    for (const g of groups) {
      if (g.dataset.s !== shape.dataset.s || !g.dataset.v) continue;
      const at = g.querySelector("use"), axes = g.closest('g[id*="axes_"]');
      if (!ends.has(axes)) ends.set(axes, []);
      ends.get(axes).push({ x: +at.getAttribute("x"), y: +at.getAttribute("y"), r: at.getBBox().width / 2 });
    }
    labels.replaceChildren();
    for (const pf of svg.querySelectorAll(".pf")) pf.classList.remove("dim");
    for (const [axes, dots] of ends) {
      if (axes.querySelector(`.name[data-s="${shape.dataset.s}"]`)) continue;
      dots.sort((a, b) => a.x - b.x);
      const end = dots.at(-1), before = dots.at(-2), area = axes.getBBox();
      const text = document.createElementNS(NS, "text");
      text.textContent = shape.dataset.l;
      text.setAttribute("fill", readable(shape.dataset.c));
      text.style.fontSize = `${size}px`;
      text.style.strokeWidth = `${3 / scale}px`;
      labels.append(text);
      if (end.x + end.r + gap + text.getComputedTextLength() <= area.x + area.width) {
        text.setAttribute("x", end.x + end.r + gap);
        text.setAttribute("y", end.y + size * .35);
      } else {
        const below = before && before.y < end.y;
        text.setAttribute("x", end.x + end.r);
        text.setAttribute("y", below ? end.y + end.r + gap + size * .75 : end.y - end.r - gap);
        text.setAttribute("text-anchor", "end");
      }
      const box = text.getBBox();
      for (const pf of axes.querySelectorAll(".pf")) {
        const b = pf.getBBox();
        if (b.x < box.x + box.width && box.x < b.x + b.width && b.y < box.y + box.height && box.y < b.y + b.height) pf.classList.add("dim");
      }
    }
  };
  const tip = panel.querySelector(".chart-tip") ?? panel.appendChild(Object.assign(document.createElement("div"), { className: "chart-tip", hidden: true }));
  const place = e => {
    const box = panel.getBoundingClientRect();
    let x = e.clientX - box.left + 14;
    if (x + tip.offsetWidth > box.width) x = e.clientX - box.left - 14 - tip.offsetWidth;
    tip.style.left = `${Math.max(0, x)}px`;
    tip.style.top = `${e.clientY - box.top + 16}px`;
  };
  // Frontier segments (Figure 1) that a team's own segment runs along name it in data-o: they give way to it.
  const along = [...svg.querySelectorAll("[data-o]")];
  const show = (shape, e) => {
    for (const g of groups) {
      g.classList.toggle("dim", g.dataset.s !== shape.dataset.s && !g.dataset.f);
      g.classList.toggle("hot", g.dataset.s === shape.dataset.s);
    }
    for (const f of along) f.classList.toggle("give", f.dataset.o.split(" ").includes(shape.dataset.s));
    nameCurve(shape);
    tip.textContent = shape.dataset.v ?? "";
    tip.hidden = !shape.dataset.v;
    place(e);
  };
  const clear = () => {
    for (const g of groups) g.classList.remove("dim", "hot");
    for (const f of along) f.classList.remove("give");
    for (const pf of svg.querySelectorAll(".pf")) pf.classList.remove("dim");
    labels.replaceChildren();
    tip.hidden = true;
  };
  // The pointer picks, among the hit shapes under it, the dot whose centre is nearest or, off every dot, the segment
  // whose line is nearest, not the topmost shape: where dots or curves sit close together their hit shapes overlap,
  // and the topmost would hide its neighbours even right on them.
  let current = null;
  const pick = e => {
    const under = document.elementsFromPoint(e.clientX, e.clientY).filter(el => el.parentNode === hits);
    const dots = under.filter(el => el.tagName === "circle");
    const away = dots.length
      ? el => { const r = el.getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); }
      : el => {
          const m = el.getScreenCTM(), a = el.getPointAtLength(0).matrixTransform(m), b = el.getPointAtLength(el.getTotalLength()).matrixTransform(m);
          const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((e.clientX - a.x) * dx + (e.clientY - a.y) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(a.x + t * dx - e.clientX, a.y + t * dy - e.clientY);
        };
    const shapes = dots.length ? dots : under;
    return shapes.length ? shapes.reduce((a, b) => away(b) < away(a) ? b : a) : null;
  };
  const follow = e => {
    const shape = pick(e);
    if (shape && shape !== current) { current = shape; show(shape, e); } else place(e);
  };
  hits.addEventListener("pointerover", follow);
  hits.addEventListener("pointermove", follow);
  // A mouse leaving the curves clears; a tap keeps its curve until the next tap elsewhere.
  hits.addEventListener("pointerout", e => { if (e.pointerType === "mouse" && !hits.contains(e.relatedTarget)) { current = null; clear(); } });
  svg.addEventListener("pointerdown", e => { if (!hits.contains(e.target)) { current = null; clear(); } });
  // Live once every animation is over: an element starts at --d and runs for --t, or settles at --e (Figure 1).
  const time = (el, name) => parseFloat(el.style.getPropertyValue(name)) || 0;
  const end = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0
    : Math.max(0, ...[...svg.querySelectorAll('[style*="--d"]')].map(el => Math.max(time(el, "--d") + time(el, "--t"), time(el, "--e")))) + .7;
  setTimeout(() => svg.classList.add("live"), end * 1000);
};
document.querySelectorAll(".anim-figure").forEach(figure => {
  const tabs = [...figure.querySelectorAll('[role="tab"]')];
  let plays = 0;
  const play = () => {
    const panel = figure.querySelector(".panel:not([hidden])"), img = panel.querySelector("img[data-src]");
    loadSvg(img.dataset.figure, img.dataset.js).then(text => mount(panel, text, img)).catch(() => {
      // If the script can't load, play the animation as an image: no hover then.
      const url = new URL(img.dataset.src, document.baseURI);
      url.searchParams.set("play", ++plays);
      img.src = url.href;
    });
  };
  const select = tab => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    play();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      next.focus();
      select(next);
    });
  });
  figure.querySelector(".replay-btn").addEventListener("click", play);
  playWhenVisible(figure, play);
});
