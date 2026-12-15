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
// matplotlib's glyph, marker and clip ids; each figure's styles are scoped by its root class. A still figure (class
// still) shows its finished state at once, with no animation, and answers the pointer straight away.
const mount = (panel, text, img, still = false) => {
  const p = `f${++mounts}-`;
  text = text.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${p}$1"`);
  const svg = document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", img.alt);
  svg.classList.toggle("still", still);
  panel.querySelector("svg.agf")?.remove();
  img.hidden = true;
  panel.append(svg);
  interact(panel, svg);
};
// Each curve is groups with the same data-s (its segments, dots, rings and fit, in every panel); dots carry data-v.
// Hit shapes: a wide transparent stroke along each segment, a transparent circle around each dot. They answer the
// pointer only once the animation is over (class live). Hovering a curve dims the others and names it, in its colour,
// at its end (its rightmost dot) in every panel; hovering a dot also shows the dot's value in a box at the pointer.
// Dots on a Pareto frontier (data-f, Figures 1 to 3) are never dimmed: the frontier stays in view whichever curve is hovered;
// and the hovered curve (class hot) shows its faded, off-frontier dots in full colour and brings back its segments
// where they have vanished (class vanish, Figures 1 to 3), which keep their hit shapes, so hovering where a curve runs
// highlights it even while its line is hidden; where they run along the golden frontier curve, the gold gives way
// (class give), so the curve's colour shows over it. The frontier curve (data-s "frontier", Figures 1 to 3) and the
// single agent's can be hovered too, at a dot or anywhere along them: each brings the other forward (data-vs) and
// compares the two at that point (see compare).
const interact = (panel, svg) => {
  const groups = [...svg.querySelectorAll("[data-s]")];
  const labels = document.createElementNS(NS, "g"), guides = document.createElementNS(NS, "g"), hits = document.createElementNS(NS, "g");
  labels.setAttribute("class", "end-labels");
  guides.setAttribute("class", "end-labels guides");
  hits.setAttribute("class", "hits");
  const keep = (shape, g) => {
    for (const k of ["s", "l", "c", "v", "vs", "n"]) if (g.dataset[k]) shape.dataset[k] = g.dataset[k];
    if (g.dataset.vs) shape.dataset.axes = g.closest('g[id*="axes_"]').id;
    return shape;
  };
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
  svg.append(labels, guides, hits);
  // The label goes right of the curve's end when it fits inside the panel; otherwise above the end dot, or below it
  // when the curve comes in from above. Its size is 13 screen pixels, or the figure's own label size (data-ls, in the
  // SVG's units) when it has one. A curve the figure names itself (a .name group, or the frontier's label, a .pf group,
  // with the same name in data-l; Figures 1 to 3) keeps that name; and
  // a "Pareto frontier" label (.pf) that a new label lands on fades while the curve is named.
  const nameCurves = keys => {
    labels.replaceChildren();
    for (const pf of svg.querySelectorAll(".pf")) pf.classList.remove("dim");
    for (const key of keys) nameCurve(groups.find(g => g.dataset.s === key && g.dataset.l));
  };
  const nameCurve = curve => {
    if (!curve) return;
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, gap = 5 / scale;
    const size = svg.dataset.ls ? +svg.dataset.ls : 13 / scale;
    const ends = new Map();
    for (const g of groups) {
      if (g.dataset.s !== curve.dataset.s || !g.dataset.v) continue;
      const at = g.querySelector("use"), axes = g.closest('g[id*="axes_"]');
      if (!ends.has(axes)) ends.set(axes, []);
      ends.get(axes).push({ x: +at.getAttribute("x"), y: +at.getAttribute("y"), r: at.getBBox().width / 2 });
    }
    for (const [axes, dots] of ends) {
      if (axes.querySelector(`.name[data-s="${curve.dataset.s}"], .pf[data-l="${curve.dataset.l}"]`)) continue;
      dots.sort((a, b) => a.x - b.x);
      const end = dots.at(-1), before = dots.at(-2), area = axes.getBBox();
      const text = document.createElementNS(NS, "text");
      text.textContent = curve.dataset.l;
      text.setAttribute("fill", curve.dataset.c);   // the curve's own colour, as the figures' own labels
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
  // The value box goes right of the pointer, or left of it where it would run out of the panel or cover a comparison's
  // values, which go right of the line up or down from the dot.
  const place = e => {
    const box = panel.getBoundingClientRect();
    let x = e.clientX - box.left + 14;
    if (x + tip.offsetWidth > box.width || guides.childElementCount && x - 28 - tip.offsetWidth >= 0) x = e.clientX - box.left - 14 - tip.offsetWidth;
    tip.style.left = `${Math.max(0, x)}px`;
    tip.style.top = `${e.clientY - box.top + 16}px`;
  };
  // The hovered point: a dot's centre, or on a segment, the point of it nearest the pointer (in the SVG's units).
  const spot = (shape, e) => {
    if (shape.tagName === "circle") return { x: +shape.getAttribute("cx"), y: +shape.getAttribute("cy") };
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const a = shape.getPointAtLength(0), b = shape.getPointAtLength(shape.getTotalLength()), dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return { x: a.x + t * dx, y: a.y + t * dy };
  };
  // A point's value off a panel's scales, as a dot's own is given: on a linear axis (data-scale; Figure 2's budget, the
  // user's request, 2026-12-15, and Figure 3's wall time, data-u "h"), data-ox is where 0 is and data-kx a dollar (or an
  // hour) across; on a log budget axis (Figure 1), data-ox is where $100 is and data-kx a tenfold budget across. data-oy
  // is where 50% is, data-ky a pass-rate point up.
  const hours = axes => axes.dataset.u === "h";
  const amount = (axes, x) => axes.dataset.scale === "linear" ? (x - +axes.dataset.ox) / +axes.dataset.kx
    : 100 * 10 ** ((x - +axes.dataset.ox) / +axes.dataset.kx);
  const value = (axes, p) => axes?.dataset.ox ? `${(50 + (+axes.dataset.oy - p.y) / +axes.dataset.ky).toFixed(2)}% at ${
    hours(axes) ? `${+amount(axes, p.x).toFixed(1)}h` : `$${Math.round(amount(axes, p.x)).toLocaleString("en-US")}`}` : "";
  // A hovered point on the frontier or the single agent's curve (data-vs, the curve it is compared with) compares the
  // two curves in its panel, as drawn (the other curve's segments, in the panel; the user's requests, 2026-12-14): a
  // dashed line across, at the point's pass rate, to where the other curve first reaches it, and one up or down, at
  // the point's budget, to the other curve there, each where the other curve gets that far. Their values are the
  // larger team's advantage over the smaller (data-n, each side's team size; the frontier's is the larger): the budget
  // (or on wall time, the time) it saves at that pass rate and the pass rate it gains at that budget, in points, from
  // the panel's scales. Off a dot, a small dot marks the point.
  const compare = (shape, p) => {
    guides.replaceChildren();
    const axes = shape.dataset.vs && svg.getElementById(shape.dataset.axes);
    if (!axes?.dataset.kx) return;
    const kx = +axes.dataset.kx, ky = +axes.dataset.ky;
    const segments = groups.filter(g => g.dataset.s === shape.dataset.vs && g.classList.contains("draw") && g.closest('g[id*="axes_"]') === axes);
    if (!segments.length) return;
    // The other curve's drawn segments, cheapest first: where it has a gap (a joint curve between its models), it is
    // not read across.
    const pieces = segments.map(g => {
      const path = g.querySelector("path"), a = path.getPointAtLength(0), b = path.getPointAtLength(path.getTotalLength());
      return a.x <= b.x ? [a, b] : [b, a];
    }).sort((u, v) => u[0].x - v[0].x);
    let up = null, across = null;
    for (const [a, b] of pieces) {
      if (up === null && a.x <= p.x && p.x <= b.x) up = a.y + (b.y - a.y) * (p.x - a.x) / (b.x - a.x || 1);
      if (across === null && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y)) across = a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y || 1);
    }
    const larger = +shape.dataset.n > +segments[0].dataset.n ? 1 : -1;
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, gap = 5 / scale;
    const size = svg.dataset.ls ? +svg.dataset.ls : 13 / scale, area = axes.getBBox(), left = Math.max(0, area.x), right = area.x + area.width;
    const rule = (x2, y2) => {
      const l = document.createElementNS(NS, "line");
      for (const [k, v] of Object.entries({ x1: p.x, y1: p.y, x2, y2, stroke: "#52514E", "stroke-width": 1.2 / scale,
        "stroke-dasharray": `${4 / scale} ${3 / scale}` })) l.setAttribute(k, v);
      guides.append(l);
    };
    const note = (words, x, y, anchor) => {
      const t = document.createElementNS(NS, "text");
      t.textContent = words;
      for (const [k, v] of Object.entries({ x, y, fill: "#3B3A37", "text-anchor": anchor })) t.setAttribute(k, v);
      t.style.fontSize = `${size}px`;
      t.style.strokeWidth = `${3 / scale}px`;
      guides.append(t);
      return t;
    };
    const signed = (v, digits) => `${v < 0 ? "\u2212" : "+"}${Math.abs(v).toFixed(digits)}`;
    // Each value goes on the side of its line away from the other line: the gain right of its line, unless the line
    // across runs right (or the panel ends); the saving above its line, unless the line up or down runs up.
    const sideways = across !== null && across > p.x;
    if (up !== null && Math.abs(up - p.y) > 1) {
      rule(p.x, up);
      const gain = larger * (up - p.y) / ky, t = note(`${signed(gain, 1)}% performance`, p.x + gap, (p.y + up) / 2 + size * .35, "start");
      if (sideways || t.getBBox().x + t.getBBox().width > right) { t.setAttribute("x", p.x - gap); t.setAttribute("text-anchor", "end"); }
      if (t.getBBox().x < left) { t.setAttribute("x", p.x + gap); t.setAttribute("text-anchor", "start"); }
    }
    if (across !== null && Math.abs(across - p.x) > 1) {
      rule(across, p.y);
      const save = 1 - (amount(axes, p.x) / amount(axes, across)) ** larger;
      const t = note(`${signed(-save * 100, 0)}% ${hours(axes) ? "time" : "budget"}`, (p.x + across) / 2, up !== null && up < p.y ? p.y + gap + size * .75 : p.y - gap, "middle");
      const b = t.getBBox(), shift = Math.max(0, left - b.x) - Math.max(0, b.x + b.width - right);   // kept inside the panel
      if (shift) t.setAttribute("x", (p.x + across) / 2 + shift);
    }
    if (shape.tagName !== "circle") {
      const c = document.createElementNS(NS, "circle");
      for (const [k, v] of Object.entries({ cx: p.x, cy: p.y, r: 3.2 / scale, fill: shape.dataset.c, stroke: "#fff", "stroke-width": 1 / scale })) c.setAttribute(k, v);
      guides.append(c);
    }
  };
  // Frontier segments that a curve's own segment runs along name it in data-o: they give way to it, unless the
  // frontier itself is hovered.
  const along = [...svg.querySelectorAll("[data-o]")];
  const show = shape => {
    // On the frontier (a dot on it too) or the single agent's curve (data-vs), the two curves compared; else the curve.
    const vs = shape.dataset.vs, keys = !vs ? [shape.dataset.s] : vs === "frontier" ? [shape.dataset.s, vs] : ["frontier", vs];
    for (const g of groups) {
      g.classList.toggle("dim", !keys.includes(g.dataset.s) && !g.dataset.f);
      g.classList.toggle("hot", keys.includes(g.dataset.s));
    }
    for (const f of along) f.classList.toggle("give", !keys.includes(f.dataset.s) && f.dataset.o.split(" ").some(k => keys.includes(k)));
    nameCurves(keys);
  };
  // As the pointer moves: the comparison at the hovered point, and its value (a dot's own, or read off the scales).
  const track = (shape, e) => {
    const p = spot(shape, e);
    compare(shape, p);
    tip.textContent = shape.dataset.v ?? value(shape.dataset.axes && svg.getElementById(shape.dataset.axes), p);
    tip.hidden = !tip.textContent;
    place(e);
  };
  const clear = () => {
    for (const g of groups) g.classList.remove("dim", "hot");
    for (const f of along) f.classList.remove("give");
    for (const pf of svg.querySelectorAll(".pf")) pf.classList.remove("dim");
    labels.replaceChildren();
    guides.replaceChildren();
    tip.hidden = true;
  };
  // The pointer picks, among the hit shapes under it, the dot whose centre is nearest or, off every dot, the golden
  // frontier if it is under the pointer (a curve can run along it, and the frontier is what compares), else the
  // segment whose line is nearest, not the topmost shape: where dots or curves sit close together their hit shapes
  // overlap, and the topmost would hide its neighbours even right on them.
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
    const front = under.filter(el => el.dataset.s === "frontier"), shapes = dots.length ? dots : front.length ? front : under;
    return shapes.length ? shapes.reduce((a, b) => away(b) < away(a) ? b : a) : null;
  };
  const follow = e => {
    const shape = pick(e);
    if (shape && shape !== current) { current = shape; show(shape); }
    if (shape) track(shape, e); else place(e);
  };
  hits.addEventListener("pointerover", follow);
  hits.addEventListener("pointermove", follow);
  // A mouse leaving the curves clears; a tap keeps its curve until the next tap elsewhere.
  hits.addEventListener("pointerout", e => { if (e.pointerType === "mouse" && !hits.contains(e.relatedTarget)) { current = null; clear(); } });
  svg.addEventListener("pointerdown", e => { if (!hits.contains(e.target)) { current = null; clear(); } });
  // Live once every animation is over: an element starts at --d and runs for --t, or settles at --e (Figures 1 to 3).
  const time = (el, name) => parseFloat(el.style.getPropertyValue(name)) || 0;
  const end = matchMedia("(prefers-reduced-motion: reduce)").matches || svg.classList.contains("still") ? 0
    : Math.max(0, ...[...svg.querySelectorAll('[style*="--d"]')].map(el => Math.max(time(el, "--d") + time(el, "--t"), time(el, "--e")))) + .7;
  setTimeout(() => svg.classList.add("live"), end * 1000);
};
// The blog's dark theme (<html data-theme="dark">; the project site has none) shows each figure's dark copies, drawn
// for a dark page (data-dark-static, data-dark-src and data-dark-js, beside the light src, data-src and data-js), and
// swaps them in whenever the theme changes: the static image, and a figure already played, in its finished state.
const dark = () => document.documentElement.dataset.theme === "dark";
const copy = img => dark() && img.dataset.darkJs
  ? { key: `${img.dataset.figure}-dark`, still: img.dataset.darkStatic, src: img.dataset.darkSrc, js: img.dataset.darkJs }
  : { key: img.dataset.figure, still: img.dataset.lightStatic, src: img.dataset.src, js: img.dataset.js };
const paint = img => {
  img.dataset.lightStatic ??= img.getAttribute("src");
  const src = copy(img).still;
  if (img.getAttribute("src") !== src) img.setAttribute("src", src);
};
const rethemes = [];
new MutationObserver(() => rethemes.forEach(f => f())).observe(document.documentElement, { attributeFilter: ["data-theme"] });
document.querySelectorAll(".anim-figure").forEach(figure => {
  const tabs = [...figure.querySelectorAll('[role="tab"]')];
  let plays = 0;
  const show = (panel, still) => {
    const img = panel.querySelector("img[data-src]"), { key, src, js } = copy(img);
    loadSvg(key, js).then(text => mount(panel, text, img, still)).catch(() => {
      // If the script can't load, play the animation as an image (no hover then), or for a still one show the image.
      panel.querySelector("svg.agf")?.remove();
      img.hidden = false;
      if (still) return paint(img);
      const url = new URL(src, document.baseURI);
      url.searchParams.set("play", ++plays);
      img.src = url.href;
    });
  };
  const play = () => show(figure.querySelector(".panel:not([hidden])"), false);
  figure.querySelectorAll("img[data-src]").forEach(paint);
  rethemes.push(() => figure.querySelectorAll(".panel").forEach(panel => {
    paint(panel.querySelector("img[data-src]"));
    if (panel.querySelector("svg.agf")) show(panel, true);
  }));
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
// The citation's Copy button copies its code box's text and says Copied for a moment. Where the clipboard API is out
// of reach (a page not served over https), it selects the text and copies the selection; failing that, the text is
// left selected, for the reader to copy.
document.querySelectorAll(".copy-btn").forEach(button => {
  const text = button.parentElement.querySelector("pre"), label = button.querySelector("span");
  let timer;
  const say = word => {
    label.textContent = word;
    clearTimeout(timer);
    timer = setTimeout(() => { label.textContent = "Copy"; }, 1600);
  };
  button.addEventListener("click", () => {
    (navigator.clipboard?.writeText(text.textContent) ?? Promise.reject()).then(() => say("Copied"), () => {
      getSelection().selectAllChildren(text);
      say(document.execCommand("copy") ? "Copied" : "Selected");
    });
  });
});
