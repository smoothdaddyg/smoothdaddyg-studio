(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const colors = ["#67efe4", "#fbc770", "#f4a5fb"];
  const stages = [
    { goal: 5, flight: 4.2, gap: 1.18, max: 2, symbol: "✦" },
    { goal: 8, flight: 3.65, gap: .78, max: 4, symbol: "✦✦" },
    { goal: 12, flight: 3.0, gap: .47, max: 8, symbol: "✦✦✦" }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const hint = $("tutorial");
  const props = [...$("ground").children].map((el, i) => ({
    el, start: [.13, .38, .61, .78][i], speed: [40, -16, 108, 165][i], x: 0, respawn: 0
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
  let mode = "start", stage = 0, caught = 0, order = 0, delay = 0, previous = null;
  let drops = [], shots = [], rings = [], sparks = [], misses = 0;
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
  function moveProp(prop) {
    const face = prop.speed > 0 ? 1 : -1;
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
    for (const prop of props) prop.x = (mode === "start") ? box.width * prop.start : prop.x * sx;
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
  function celebrate() {
    const root = $("victory");
    const sparks = [];
    root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    for (const [x, y, color] of [[width*.21, height*.36, colors[0]], [width*.5, height*.24, colors[1]], [width*.79, height*.36, colors[2]]]) {
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * 2 * Math.PI;
        const speed = 80 + (i % 3) * 26;
        const spark = node("circle", { r: i % 3 === 0 ? 4 : 2.5, fill: color }, root);
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;
        spark.setAttribute("cx", x + vx * .35);
        spark.setAttribute("cy", y + vy * .35);
        sparks.push({ spark, x, y, vx, vy });
      }
    }
    victory = reduced ? null : { root, sparks, elapsed: 0 };
    if (victory) advanceVictory(0);
    audio?.arp([392, 494, 587, 784, 988, 1175, 1568], .105, "square", .11);
  }
  function advanceVictory(dt) {
    const { root, sparks } = victory;
    const t = victory.elapsed += dt;
    if (t >= 1.1) {
      root.replaceChildren();
      root.removeAttribute("opacity");
      victory = null;
      return;
    }
    root.setAttribute("opacity", Math.min(1, (1.1 - t) * 2));
    for (const { spark, x, y, vx, vy } of sparks) {
      spark.setAttribute("cx", x + vx * t);
      spark.setAttribute("cy", y + vy * t + 52 * t * t);
    }
  }
  function pips() {
    const root = $("progress");
    const goal = stages[stage].goal;
    root.setAttribute("aria-valuemax", goal);
    root.setAttribute("aria-valuenow", caught);
    root.replaceChildren(...Array.from({ length: goal }, (_, i) => {
      const dot = document.createElement("span");
      if (i < caught) dot.className = "filled";
      return dot;
    }));
  }
  function resetField() {
    victory = null;
    $("victory").replaceChildren();
    $("victory").removeAttribute("opacity");
    drops = []; shots = []; rings = []; sparks = [];
    hint.setAttribute("visibility", "hidden");
    $("drops").replaceChildren();
    $("effects").replaceChildren();
    for (const prop of props) {
      prop.respawn = 0;
      prop.x = width * prop.start;
      prop.el.classList.remove("is-hidden");
      moveProp(prop);
    }
  }
  function begin(event) {
    if (mode === "play") return;
    if (mode === "next") stage++;
    else {
      stage = 0;
      window.SDGplays?.played("neon-outpost");
    }
    audio?.unlock();
    music?.start();
    resetField();
    caught = 0; order = 0; misses = 0; lastTap = -Infinity;
    $("level").textContent = stage + 1;
    $("screen").dataset.theme = stage + 1;
    pips();
    mode = "play";
    $("overlay").hidden = true;
    if (event.detail === 0) $("screen").focus({ preventScroll: true });
    spawn();
  }

  function comet(x, y, vx, kind) {
    const element = node("g", { class: "comet", "data-kind": kind }, $("drops"));
    const color = { split: "#ff94ee", turn: "#77eaff", shard: "#ffc4fd", straight: ["#ffbd84", "#ffe298", "#ff9d82"][stage] }[kind];
    node("path", { d: "M-9 -2-5-20 1-39 6-20 10-3Z", fill: color, opacity: .49 }, element);
    node("path", { d: "M0-14 6-8 13-6 10 3 8 11-2 13-11 8-14-2-7-8Z",
      fill: color, stroke: "#fff5cf", "stroke-width": 2 }, element);
    node("path", { d: kind === "split" ? "M1-12-4-3 3 0-2 10" : kind === "turn" ? "M-5-4 0 1 5-4" : "M-5 0h3",
      fill: "none", stroke: "#963b76", "stroke-width": 2.5, "stroke-linecap": "round" }, element);
    const d = { x, y, vx, kind, element, changed: false };
    drops.push(d);
    drawComet(d);
    return d;
  }
  function drawComet(d) {
    const angle = Math.atan2(-d.vx, Math.max(1, groundY / stages[stage].flight)) * 180 / Math.PI;
    const size = d.kind === "shard" ? .67 : 1;
    d.element.setAttribute("transform", `translate(${d.x} ${d.y}) rotate(${angle}) scale(${size})`);
  }
  function spawn() {
    const setup = stages[stage];
    // Reserve one slot for a split, even when the sky is busy.
    const reserved = drops.filter((d) => d.kind === "split" && !d.changed).length;
    if (drops.length + reserved >= setup.max) return;
    const serial = order++;
    const pattern = stage === 2 ? ["split", "turn", "straight", "turn", "split", "straight"] :
      stage === 1 ? ["split", "straight", "turn", "straight"] : ["straight"];
    let kind = pattern[serial % pattern.length];
    if (kind === "split" && drops.length + reserved + 2 > setup.max) kind = "turn";
    const offset = [.23, .76, .43, .88, .12, .62, .31, .53][serial % 8];
    const drift = [-.15, .26, -.30, .24, .19, -.22, .31, -.12][serial % 8] * (stage === 2 ? 1.22 : 1);
    const x = width * offset;
    let vx = width * drift / setup.flight;
    // Occasional straight comets cross a prop's lane, while the others make a wider shower.
    if (kind === "straight" && (serial % 3 === 0 || stage === 2)) {
      const prop = props[(serial + stage) % props.length];
      const circuit = width + 72;
      const travelTime = setup.flight / (1 - Math.min(misses, 5) * .041);
      const projected = prop.x + prop.speed * (reduced ? .65 : 1) * travelTime;
      const landing = clamp((((projected + 36) % circuit) + circuit) % circuit - 36, 15, width - 15);
      vx = (landing - x) / setup.flight;
    }
    comet(x, 30, vx, kind);
    delay = setup.gap;
  }
  function retire(drop) {
    drop.element.remove();
    drops = drops.filter((d) => d !== drop);
  }
  function evolve(d) {
    if (d.changed || d.y < groundY * (d.kind === "split" ? .39 : .48)) return;
    d.changed = true;
    if (d.kind === "split") {
      retire(d);
      const drift = width / stages[stage].flight * .37;
      comet(d.x - 7, d.y + 5, -drift, "shard");
      comet(d.x + 7, d.y + 5, drift, "shard");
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
    const nearby = props.filter((p) => p.respawn <= 0 && Math.abs(p.x - d.x) < 35)
      .sort((a,b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x));
    const prop = nearby[0];
    fireworks(prop?.x ?? d.x, groundY, Boolean(prop));
    if (!prop) return;
    // Props leave the field temporarily; wave progress never resets.
    prop.el.classList.add("is-hidden");
    prop.respawn = 2.65;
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
  function frame(now) {
    const dt = previous === null ? 0 : Math.min((now - previous) / 1000, .05);
    previous = now;
    music?.tick(dt);
    if (victory) advanceVictory(dt);
    if (mode === "play") {
      delay -= dt;
      if (delay <= 0) spawn();
      for (const prop of props) {
        prop.x += prop.speed * dt * (reduced ? .65 : 1);
        if (prop.x < -36) prop.x = width + 36;
        if (prop.x > width + 36) prop.x = -36;
        if (prop.respawn > 0 && (prop.respawn -= dt) <= 0) prop.el.classList.remove("is-hidden");
        moveProp(prop);
      }
      const slow = 1 - Math.min(misses, 5) * .041;
      const speed = (groundY - 30) / stages[stage].flight * slow;
      for (const d of drops) {
        d.x += d.vx * slow * dt;
        if ((d.x < 12 && d.vx < 0) || (d.x > width - 12 && d.vx > 0)) d.vx *= -1;
        d.x = clamp(d.x, 12, width - 12);
        d.y += speed * (d.kind === "shard" ? 1.06 : 1) * dt;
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
      let changed = false;
      for (const d of drops.slice()) {
        if (rings.some((fx) => fx.friendly && Math.hypot(fx.x-d.x, fx.y-d.y) <= fx.radius + 11)) {
          retire(d); fireworks(d.x, d.y, false);
          audio?.arp([659, 988, 1318], .04, "triangle", .1);
          caught++; changed = true;
          if (caught >= stages[stage].goal) break;
        } else if (d.y >= groundY - 5) impact(d, now);
        else evolve(d);
      }
      hint.setAttribute("visibility", "hidden");
      if (stage === 0 && caught === 0 && now - lastTap > 950 && drops.length) {
        const d = drops[0];
        hint.setAttribute("cx", clamp(d.x + d.vx * .22, 13, width - 13));
        hint.setAttribute("cy", Math.min(groundY - 18, d.y + speed * .42 + 13));
        hint.setAttribute("visibility", "visible");
      }
      if (changed) pips();
      if (caught >= stages[stage].goal) finishLevel();
    }
    rings = rings.filter((fx) => grow(fx, dt));
    updateSparks(dt);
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
