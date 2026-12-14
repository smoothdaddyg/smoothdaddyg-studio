(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const colors = ["#67efe4", "#fbc770", "#f4a5fb"];
  const stages = [
    { goal: 8, flight: 4.2, gap: 1.18, max: 2, symbol: "✦" },
    { goal: 12, flight: 3.12, gap: .53, max: 8, symbol: "✦✦" },
    { goal: 16, flight: 2.32, gap: .42, max: 12, symbol: "✦✦✦" }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const hint = $("tutorial");
  const props = [...$("ground").children].map((el, i) => ({
    el, start: [.13, .38, .61, .78][i], pace: [.063, -.032, .145, .20][i], travel: 0, x: 0, respawn: 0
  }));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audio = typeof makeAudio === "function" ? makeAudio() : null;
  const music = audio?.makeMusic({
    bpm: 108, div: 4, steps: 32,
    lead: [392,0,0,494,0,587,0,0,523,0,0,392,0,0,294,0,349,0,0,440,0,523,0,0,494,0,0,440,0,0,330,0],
    harmony: [294,0,0,0,0,392,0,0,330,0,0,0,0,0,196,0,262,0,0,0,0,349,0,0,330,0,0,0,0,0,247,0],
    bass: [98,0,0,0,0,98,0,0,147,0,0,0,98,0,0,0,87,0,0,0,0,87,0,0,131,0,0,0,110,0,0,0],
    bassVol: .2, leadVol: .055, harmonyVol: .025, kickVol: .07, snareVol: .021, hatVol: .009,
    kicks: [0,7,8,16,23,24], snares: [4,12,20,28]
  });
  let mode = "start", stage = 0, saved = 0, score = 0, taught = false, order = 0, delay = 0, previous = null;
  let drops = [], shots = [], rings = [], sparks = [], misses = 0;
  let pointTags = [], drySpell = 0;
  let victory = null, lastTap = -Infinity, lastBoom = -Infinity;
  let width = 600, height = 320, groundY = 277, bottomInset = 0;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

  function node(tag, attributes, root) {
    const el = document.createElementNS(svgNS, tag);
    for (const [k, value] of Object.entries(attributes)) el.setAttribute(k, value);
    root.append(el);
    return el;
  }
  function initArt() {
    for (let i = 0; i < 76; i++) {
      const x = (i * 89 + (i % 5) * 23) % 598;
      const y = (i * 37 + 8) % 250;
      node("rect", { x, y, width: i % 9 === 0 ? 3 : 1.4, height: i % 9 === 0 ? 3 : 1.4, fill: i % 3 === 0 ? "#b8a2e9" : "#dce7ff", opacity: .25 + (i % 5) * .12 }, $("stars"));
    }
  }
  const propEdge = 36;
  const propX = (prop, travel = prop.travel) =>
    prop.pace > 0 ? -propEdge + travel * (width + 2 * propEdge) :
      width + propEdge - travel * (width + 2 * propEdge);
  function moveProp(prop) {
    const face = prop.pace > 0 ? 1 : -1;
    prop.x = mode === "start" ? width * prop.start : propX(prop);
    const offset = prop.el.dataset.prop === "plane" ? -8 : 0;
    prop.el.setAttribute("transform", `translate(${prop.x} ${groundY + offset}) scale(${face} 1)`);
  }
  function resize() {
    const box = $("sky").getBoundingClientRect();
    if (!box.width || !box.height) return;
    const sx = box.width / width, sy = box.height / height;
    for (const d of drops) {
      d.x *= sx; d.y *= sy; d.vx *= sx;
      drawComet(d);
    }
    for (const tag of pointTags) { tag.x *= sx; tag.y *= sy; }
    for (const shot of shots) { shot.x *= sx; shot.y *= sy; shot.marker.setAttribute("cx", shot.x); shot.marker.setAttribute("cy", shot.y); }
    for (const fx of rings) { fx.x *= sx; fx.y *= sy; fx.el.setAttribute("cx", fx.x); fx.el.setAttribute("cy", fx.y); }
    width = box.width; height = box.height;
    // The progress row incorporates the safe-area inset, including Safari's home indicator.
    bottomInset = Math.max(0, $("progress").offsetParent.clientHeight - $("progress").offsetTop - 21);
    groundY = height - 54 - bottomInset;
    $("sky").setAttribute("viewBox", `0 0 ${width} ${height}`);
    $("beacon").setAttribute("transform", `translate(${width / 2} ${height - 37 - bottomInset})`);
    const sunRx = Math.min(72, height * 600 / width * .19);
    const planet = $("sky").querySelector(".planet");
    planet.setAttribute("rx", sunRx);
    planet.setAttribute("ry", sunRx * width / height * 320 / 600);
    props.forEach(moveProp);
    $("victory").setAttribute("viewBox", `0 0 ${width} ${height}`);
  }

  function showOverlay(next) {
    mode = next;
    $("overlay").hidden = false;
    $("badge").textContent = next === "win" ? "✦ ★ ✦" : stages[stage].symbol;
    $("action").textContent = next === "win" ? "↻" : "▶";
    $("action").setAttribute("aria-label", next === "win" ? "Play again" : next === "next" ? "Start next level" : "Play game");
    if (next !== "start") $("action").focus({ preventScroll: true });
    if (next === "win") {
      music?.stop();
      celebrate();
    }
  }
  const victoryWaves = [
    [0,.23,.32,0], [0,.77,.32,2], [.26,.50,.17,1], [.53,.12,.61,1], [.53,.88,.61,0],
    [1.05,.27,.20,2], [1.23,.74,.21,0], [1.52,.50,.10,1], [1.82,.21,.73,0], [1.82,.79,.73,2]
  ];
  function celebrate() {
    const root = $("victory");
    root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    victory = { root, bursts: [], elapsed: 0, next: 0 };
    advanceVictory(0);
    audio?.arp([392, 494, 587, 784, 587, 784, 988, 1175, 1568], .12, "square", .09);
    audio?.arp([196, 196, 294, 392, 294, 392, 494, 587, 784], .12, "triangle", .13);
  }
  function advanceVictory(dt) {
    const { root, bursts } = victory;
    const t = victory.elapsed += dt;
    if (!reduced && t >= 3.5) {
      root.replaceChildren();
      victory = null;
      return;
    }
    while (victory.next < victoryWaves.length && (reduced || victoryWaves[victory.next][0] <= t)) {
      const [at, x, y, palette] = victoryWaves[victory.next++];
      const group = node("g", {}, root);
      const ring = node("circle", { fill: "none", stroke: colors[palette], "stroke-width": 2 }, group);
      const particles = [];
      const count = reduced ? 10 : 23;
      for (let i = 0; i < count; i++) {
        const angle = i / count * 2 * Math.PI + at;
        const speed = 66 + i % 5 * 28;
        const spark = node(i % 4 === 0 ? "rect" : "circle", i % 4 === 0 ?
          { width: 7, height: 7, fill: "#fff6bc" } :
          { r: 2 + i % 3, fill: colors[(palette + (i % 4 === 1 ? 1 : 0)) % colors.length] }, group);
        particles.push({ spark, square: i % 4 === 0, vx: Math.cos(angle)*speed, vy: Math.sin(angle)*speed });
      }
      bursts.push({ group, ring, x, y, at, particles });
      if (!reduced && at > 0) audio?.noise(.16, { vol: .081, freq: 1400, slideTo: 480 });
    }
    for (const { group, ring, x, y, at, particles } of bursts) {
      const age = reduced ? .35 : Math.max(0, t - at);
      group.setAttribute("opacity", clamp((1.47 - age) * 1.65, 0, 1));
      ring.setAttribute("cx", x*width);
      ring.setAttribute("cy", y*height);
      ring.setAttribute("r", 5 + 108 * Math.min(age, 1));
      for (const { spark, square, vx, vy } of particles) {
        const px = x*width + vx * age, py = y*height + vy * age + 51 * age * age;
        spark.setAttribute(square ? "x" : "cx", px);
        spark.setAttribute(square ? "y" : "cy", py);
        if (square) spark.setAttribute("transform", `rotate(${age*160} ${px} ${py})`);
      }
    }
    if (reduced) victory = null;
  }
  function pips() {
    $("points").textContent = score;
    const root = $("progress");
    const goal = stages[stage].goal;
    root.setAttribute("aria-valuemax", goal);
    root.setAttribute("aria-valuenow", saved);
    root.replaceChildren(...Array.from({ length: goal }, (_, i) => {
      const dot = document.createElement("span");
      if (i < saved) dot.className = "filled";
      return dot;
    }));
  }
  function resetField() {
    victory = null;
    $("victory").replaceChildren();
    $("victory").removeAttribute("opacity");
    drops = []; shots = []; rings = []; sparks = []; pointTags = [];
    hint.setAttribute("visibility", "hidden");
    $("drops").replaceChildren();
    $("effects").replaceChildren();
    for (const prop of props) {
      prop.respawn = 0;
      prop.travel = 0;
      prop.el.classList.remove("is-hidden");
      moveProp(prop);
    }
  }
  function begin(event) {
    if (mode === "play") return;
    if (mode === "next") stage++;
    else {
      stage = 0; score = 0;
      window.SDGplays?.played("neon-outpost");
    }
    audio?.unlock();
    music?.start();
    mode = "play";
    resetField();
    taught = false; drySpell = 0;
    saved = 0; order = 0; misses = 0; lastTap = -Infinity;
    $("level").textContent = stage + 1;
    $("screen").dataset.theme = stage + 1;
    pips();
    $("overlay").hidden = true;
    if (event.detail === 0) $("screen").focus({ preventScroll: true });
    spawn();
  }

  function comet(x, y, vx, kind) {
    const element = node("g", { class: "comet", "data-kind": kind }, $("drops"));
    const color = { split: "#ff94ee", turn: "#77eaff", shard: "#ffc4fd", rock: "#ff715b", piano: "#af86fb", straight: ["#ffbd84", "#ffe298", "#ff9d82"][stage] }[kind];
    if (kind === "piano") {
      node("path", { d: "M-20-6-11-32M11-10 17-38M-1-12 3-47", fill: "none",
        stroke: "#ddb7ff", "stroke-width": 3, opacity: .56 }, element);
      node("path", { d: "M-25-10h13v-8h19c12 0 22 7 22 17v10H-25ZM-20 9v10m43-10v10",
        fill: "#47245e", stroke: "#f7cbff", "stroke-width": 3, "stroke-linejoin": "round" }, element);
      node("rect", { x: -21, y: 0, width: 34, height: 8, fill: "#ffedcf" }, element);
      node("path", { d: "M-15 0v6m6-6v6m6-6v6m6-6v6m6-6v6", stroke: "#47245e", "stroke-width": 2 }, element);
    } else if (kind === "rock") {
      node("path", { d: "M-24 0-14-32-20-76 0-52 8-89 13-39 27 1Z", fill: "#ff714b", opacity: .56 }, element);
      node("path", { d: "M-25-6-14-23 7-26 25-15 29 2 18 23-5 28-25 15-31 4Z",
        fill: "#7a3450", stroke: "#ffd185", "stroke-width": 3 }, element);
      node("path", { d: "M-14-23-3-5-11 7 4 16-5 28M25-15 11-13 3 0-3-5M4 16l13-2 12-12",
        fill: "none", stroke: "#ff8969", "stroke-width": 3, "stroke-linejoin": "round" }, element);
    } else {
      node("path", { d: "M-9 -2-5-20 1-39 6-20 10-3Z", fill: color, opacity: .49 }, element);
      node("path", { d: "M0-14 6-8 13-6 10 3 8 11-2 13-11 8-14-2-7-8Z",
        fill: color, stroke: "#fff5cf", "stroke-width": 2 }, element);
      node("path", { d: kind === "split" ? "M1-12-4-3 3 0-2 10" : kind === "turn" ? "M-5-4 0 1 5-4" : "M-5 0h3",
        fill: "none", stroke: "#963b76", "stroke-width": 2.5, "stroke-linecap": "round" }, element);
    }
    const d = { x, y, vx, kind, element, changed: false };
    drops.push(d);
    drawComet(d);
    return d;
  }
  const isSurprise = (d) => d.kind === "piano" || d.kind === "rock";
  const fallRate = (d) => ({ shard: 1.10, piano: 1.65, rock: 3.8 }[d.kind] || 1);
  function drawComet(d) {
    const angle = Math.atan2(-d.vx, Math.max(1, groundY / stages[stage].flight * fallRate(d))) * 180 / Math.PI;
    const size = d.kind === "shard" ? .67 : 1;
    d.element.setAttribute("transform", `translate(${d.x} ${d.y}) rotate(${angle}) scale(${size})`);
  }
  function spawn() {
    const setup = stages[stage];
    // Count reserved shard slots before spawning so the busy waves still render smoothly.
    const extra = stage === 2 ? 2 : 1;
    const reserved = drops.filter((d) => d.kind === "split").length * extra;
    const occupied = drops.length + reserved;
    if (occupied >= setup.max) return;
    const serial = order++;
    const pattern = stage === 2 ? ["split", "split", "turn", "split", "straight", "split", "turn", "split"] :
      stage === 1 ? ["split", "straight", "split", "turn", "split", "split", "turn", "straight"] : ["straight", "straight", "split", "straight"];
    let kind = pattern[serial % pattern.length];
    if (stage === 1 && serial % 11 === 4) kind = "piano";
    if (stage === 2 && serial % 9 === 4) kind = "rock";
    else if (stage === 2 && serial % 17 === 8) kind = "piano";
    if (kind === "split" && occupied + 1 + extra > setup.max) kind = "turn";
    const offset = [.23, .76, .43, .88, .12, .62, .31, .53][serial % 8];
    const drift = [-.15, .26, -.30, .24, .19, -.22, .31, -.12][serial % 8] * (stage === 2 ? 1.22 : 1);
    const x = width * offset;
    let vx = width * drift / setup.flight;
    // Occasional straight comets cross a prop's lane, while the others make a wider shower.
    if (kind === "piano" || kind === "rock" ||
        (kind === "straight" && (serial % 3 === 0 || stage === 2))) {
      const prop = props[(serial + stage) % props.length];
      const flight = setup.flight / fallRate({ kind });
      const travelTime = flight / (1 - Math.min(misses, 5) * .041);
      const projected = (prop.travel + Math.abs(prop.pace) * travelTime) % 1;
      const landing = clamp(propX(prop, projected), 15, width - 15);
      vx = (landing - x) / flight;
    }
    comet(x, 30, vx, kind);
    if (kind === "piano") audio?.arp([784, 587, 392, 196], .085, "triangle", .11);
    if (kind === "rock") audio?.tone(178, .29, { type: "triangle", vol: .16, slideTo: 55 });
    // Room to recover if several tries go by without a safe crossing.
    const breathingRoom = stage > 0 ? Math.min(1.22, Math.max(0, drySpell - 5) * .14) : 0;
    delay = setup.gap + breathingRoom + (stage === 2 ? Math.min(misses, 14) * .021 : 0);
  }
  function retire(drop) {
    drop.element.remove();
    drops = drops.filter((d) => d !== drop);
  }
  function evolve(d) {
    if (d.kind !== "split" && d.kind !== "turn") return;
    const threshold = d.kind === "split" ? (stage === 2 ? .09 : stage === 1 ? .12 : .19) : .40;
    if (d.changed || d.y < Math.min(groundY - 24, Math.max(42, groundY * threshold))) return;
    d.changed = true;
    if (d.kind === "split") {
      retire(d);
      const drift = width / stages[stage].flight * .37;
      comet(d.x - 7, d.y + 5, -drift, "shard");
      comet(d.x + 7, d.y + 5, drift, "shard");
      if (stage === 2) comet(d.x, d.y + 13, d.vx * .38, "shard");
      fireworks(d.x, d.y, false);
      audio?.tone(720, .11, { type: "triangle", vol: .065, slideTo: 270 });
    } else if (d.kind === "turn") {
      d.vx = -Math.sign(d.vx || 1) * width / stages[stage].flight * .51;
      d.element.dataset.turned = "true";
      fireworks(d.x, d.y, false);
    }
  }
  function ringAt(x, y, color, max, life, friendly = false) {
    const el = node("circle", { cx: x, cy: y, r: 9, fill: color, "fill-opacity": friendly ? .15 : .045,
      stroke: color, "stroke-width": friendly ? 3 : 2, "pointer-events": "none" }, $("effects"));
    return { el, x, y, age: 0, max, life, radius: 9, friendly };
  }
  function grow(fx, dt) {
    fx.age += dt;
    if (fx.age >= fx.life) { fx.el.remove(); return false; }
    fx.radius = reduced ? fx.max : 9 + (fx.max - 9) * Math.min(1, fx.age / .21);
    fx.el.setAttribute("r", fx.radius);
    fx.el.setAttribute("opacity", Math.min(1, (fx.life - fx.age) / .29));
    return true;
  }
  function fireworks(x, y, big) {
    const palette = ["#fff4b2", "#f9a6ed", "#ffc687", "#7ff6ff", "#e0b7ff"];
    const count = reduced ? (big ? 8 : 4) : (big ? 32 : 8);
    if (big) {
      rings.push(ringAt(x, y, palette[0], 69, .63), ringAt(x, y, palette[1], 106, .78));
    }
    for (let i = 0; i < count && sparks.length < 170; i++) {
      const a = (i / count) * 2 * Math.PI + (i % 3) * .07;
      const speed = (big ? 73 : 35) + (i % 7) * (big ? 17 : 8);
      const vx = Math.cos(a) * speed, vy = Math.sin(a) * speed - (big ? 57 : 12);
      const el = node("circle", { class: big ? "impact-spark" : "comet-spark", cx: x, cy: y,
        r: big ? 2.2 + i % 3 : 1.9, fill: palette[i % palette.length] }, $("effects"));
      sparks.push({ el, x, y, vx, vy, age: reduced ? .3 : 0, life: big ? 1.02 : .49 });
    }
  }
  function updateSparks(dt) {
    sparks = sparks.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) { p.el.remove(); return false; }
      const t = reduced ? .32 : p.age;
      p.el.setAttribute("cx", p.x + p.vx * t);
      p.el.setAttribute("cy", p.y + p.vy * t + 83 * t * t);
      p.el.setAttribute("opacity", Math.min(1, (p.life - p.age) * 2.2));
      return true;
    });
  }
  function impact(d, now) {
    retire(d);
    misses++;
    const surprise = isSurprise(d);
    const reach = d.kind === "rock" ? 85 : surprise ? 53 : 35;
    const nearby = props.filter((p) => p.respawn <= 0 && p.x >= -10 && p.x <= width + 10 && Math.abs(p.x - d.x) < reach)
      .sort((a,b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x));
    const prop = nearby[0];
    fireworks(prop?.x ?? d.x, groundY, Boolean(prop) || surprise);
    if (surprise && !reduced) fireworks(d.x, groundY - 35, true);
    if (!prop && !surprise) return;
    // Props leave the field temporarily; wave progress never resets.
    for (const hit of nearby.slice(0, d.kind === "rock" ? 2 : 1)) {
      hit.el.classList.add("is-hidden");
      hit.respawn = 2.65;
      hit.travel = 0;
    }
    if (d.kind === "piano") {
      audio?.tone(147, .37, { type: "square", vol: .10, slideTo: 55 });
      audio?.tone(208, .26, { type: "triangle", vol: .12, slideTo: 88 });
    }
    if (now - lastBoom > 190) {
      lastBoom = now;
      audio?.noise(.43, { vol: .22, freq: 1800, slideTo: 190 });
      audio?.tone(96, .38, { type: "triangle", vol: .19, slideTo: 38 });
    }
  }
  function fire(x, y) {
    const now = performance.now();
    if (mode !== "play" || now - lastTap < 83 || shots.length >= 10) return;
    lastTap = now;
    x = clamp(x, 0, width); y = clamp(y, 0, height);
    const anchorY = height - 37 - bottomInset;
    const trail = node("line", { x1: width/2, y1: anchorY, x2: width/2, y2: anchorY,
      stroke: "#59edeb", "stroke-width": 4, opacity: .48 }, $("effects"));
    const light = node("circle", { cx: width/2, cy: anchorY, r: 5, fill: "#d5fffb",
      stroke: "#62fff0", "stroke-width": 3 }, $("effects"));
    const marker = node("circle", { cx: x, cy: y, r: 11, fill: "none", stroke: "#b5fff7",
      "stroke-width": 2, "stroke-dasharray": "3 4" }, $("effects"));
    shots.push({ x, y, age: 0, duration: reduced ? .08 : .17, trail, light, marker });
    audio?.tone(330, .12, { type: "triangle", vol: .075 });
  }
  function clearShot(s) { s.light.remove(); s.trail.remove(); s.marker.remove(); }
  function finishLevel() {
    shots.forEach(clearShot);
    shots = [];
    rings = rings.filter((fx) => { if (fx.friendly) fx.el.remove(); return !fx.friendly; });
    drops.slice().forEach(retire);
    hint.setAttribute("visibility", "hidden");
    if (stage === stages.length - 1) showOverlay("win");
    else {
      audio?.arp([523, 659, 784, 1047], .085, "square", .065);
      showOverlay("next");
      $("badge").textContent = stages[stage + 1].symbol;
    }
  }
  function pointTag(x) {
    const y = groundY - 35;
    const el = node("text", { x, y, class: "point-tag", "text-anchor": "middle" }, $("effects"));
    el.textContent = "+1";
    pointTags.push({ el, x, y, age: 0 });
  }
  function updatePointTags(dt) {
    pointTags = pointTags.filter((tag) => {
      tag.age += dt;
      if (tag.age >= .82) { tag.el.remove(); return false; }
      tag.el.setAttribute("x", tag.x);
      tag.el.setAttribute("y", tag.y - (reduced ? 0 : tag.age * 38));
      tag.el.setAttribute("opacity", Math.min(1, (.82 - tag.age) * 4));
      return true;
    });
  }
  function frame(now) {
    const dt = previous === null ? 0 : Math.min((now - previous) / 1000, .05);
    previous = now;
    music?.tick(dt);
    if (victory) advanceVictory(dt);
    if (mode === "play") {
      drySpell += dt;
      delay -= dt;
      if (delay <= 0) spawn();
      for (const prop of props) {
        if (prop.respawn > 0) {
          prop.respawn = Math.max(0, prop.respawn - dt);
          if (prop.respawn > 0) continue;
          prop.el.classList.remove("is-hidden");
        }
        prop.travel += Math.abs(prop.pace) * dt;
        moveProp(prop);
      }
      const slow = 1 - Math.min(misses, 5) * .041;
      const speed = (groundY - 30) / stages[stage].flight * slow;
      for (const d of drops) {
        d.x += d.vx * slow * dt;
        if ((d.x < 12 && d.vx < 0) || (d.x > width - 12 && d.vx > 0)) d.vx *= -1;
        d.x = clamp(d.x, 12, width - 12);
        d.y += speed * fallRate(d) * dt;
        drawComet(d);
      }
      shots = shots.filter((s) => {
        s.age += dt;
        const t = Math.min(1, s.age / s.duration), anchorY = height - 37 - bottomInset;
        const x = width/2 + (s.x-width/2)*t, y = anchorY + (s.y-anchorY)*t;
        s.light.setAttribute("cx", x); s.light.setAttribute("cy", y);
        s.trail.setAttribute("x1", width/2); s.trail.setAttribute("y1", anchorY);
        s.trail.setAttribute("x2", x); s.trail.setAttribute("y2", y);
        if (t < 1) return true;
        clearShot(s);
        rings.push(ringAt(s.x, s.y, "#66ffe4", clamp(width*.115, 47, 76) + Math.min(misses, 4)*5, .74, true));
        audio?.tone(590, .13, { type: "sine", vol: .085 });
        return false;
      });
      for (const d of drops.slice()) {
        if (rings.some((fx) => fx.friendly && Math.hypot(fx.x-d.x, fx.y-d.y) <= fx.radius + 11)) {
          retire(d); fireworks(d.x, d.y, isSurprise(d));
          audio?.arp([659, 988, 1318], .04, "triangle", .1);
          taught = true;
        } else if (d.y >= groundY - 5) impact(d, now);
        else evolve(d);
      }
      hint.setAttribute("visibility", "hidden");
      if (stage === 0 && !taught && now - lastTap > 950 && drops.length) {
        const d = drops[0];
        hint.setAttribute("cx", clamp(d.x + d.vx * .22, 13, width - 13));
        hint.setAttribute("cy", Math.min(groundY - 18, d.y + speed * .42 + 13));
        hint.setAttribute("visibility", "visible");
      }
      let crossed = 0;
      for (const prop of props) {
        if (prop.respawn > 0 || prop.travel < 1) continue;
        prop.travel -= 1;
        moveProp(prop);
        score++;
        crossed++;
        pointTag(prop.pace > 0 ? width - 32 : 32);
      }
      if (crossed) {
        drySpell = 0;
        saved = Math.min(stages[stage].goal, saved + crossed);
        pips();
        audio?.arp([523, 784, 1047], .055, "triangle", .12);
      }
      if (saved >= stages[stage].goal) finishLevel();
    }
    rings = rings.filter((fx) => grow(fx, dt));
    updateSparks(dt);
    updatePointTags(dt);
    requestAnimationFrame(frame);
  }
  $("screen").addEventListener("pointerdown", (e) => {
    if (mode !== "play" || e.button !== 0) return;
    const box = $("sky").getBoundingClientRect();
    fire((e.clientX-box.left)*width/box.width, (e.clientY-box.top)*height/box.height);
  });
  $("screen").addEventListener("keydown", (e) => {
    if (mode !== "play" || e.target !== $("screen") || e.repeat || !["Enter", " "].includes(e.key)) return;
    e.preventDefault();
    const d = drops.reduce((closest, item) => !closest || item.y > closest.y ? item : closest, null);
    fire(d ? d.x + d.vx * .24 : width/2, d ? d.y + 28 : height * .5);
  });
  $("action").addEventListener("click", begin);
  initArt();
  pips();
  resize();
  new ResizeObserver(resize).observe($("screen"));
  requestAnimationFrame(frame);
})();
