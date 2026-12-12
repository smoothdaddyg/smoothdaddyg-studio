(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const colors = ["#67efe4", "#fbc770", "#f4a5fb"];
  const stages = [
    { goal: 4, speed: 54, gap: 1.1, max: 1, pattern: [1, 3, 0, 2], symbol: "✦" },
    { goal: 6, speed: 65, gap: .84, max: 2, pattern: [0, 2, 1, 3], symbol: "✦✦" },
    { goal: 8, speed: 75, gap: .58, max: 4, pattern: [0, 3, 1, 2], symbol: "✦✦✦" }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const lanes = [76, 225, 375, 524];
  const controls = [...$("deck").querySelectorAll("button")];
  const wards = [...$("ground").querySelectorAll(".ward")];
  const hint = $("tutorial");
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
  let drops = [], effects = [], shots = [], rings = [], misses = 0;
  let victory = null, lastTap = -Infinity;
  const activeUntil = [0, 0, 0], wardUntil = [0, 0, 0, 0];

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
  function showOverlay(next) {
    mode = next;
    $("deck").inert = true;
    $("overlay").hidden = false;
    $("badge").textContent = next === "win" ? "✦ ★ ✦" : stages[stage].symbol;
    $("action").textContent = next === "win" ? "↻" : "▶";
    $("action").setAttribute("aria-label", next === "win" ? "Play again" : next === "next" ? "Start next level" : "Play game");
    if (next !== "start") $("action").focus({ preventScroll: true });
    for (const button of controls) button.classList.remove("hit", "hint");
    if (next === "win") {
      music?.stop();
      celebrate();
    }
  }
  function celebrate() {
    const root = $("victory");
    const sparks = [];
    for (const [x, y, color] of [[115, 100, colors[0]], [300, 65, colors[1]], [485, 100, colors[2]]]) {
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
  function resetField() {
    victory = null;
    $("victory").replaceChildren();
    $("victory").removeAttribute("opacity");
    drops = []; effects = []; shots = []; rings = []; activeUntil.fill(0); wardUntil.fill(0);
    wards.forEach((ward) => ward.classList.remove("glow"));
    hint.setAttribute("visibility", "hidden");
    $("drops").replaceChildren();
    $("effects").replaceChildren();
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
  function begin(event) {
    if (mode === "play") return;
    if (mode === "next") stage++;
    if (mode === "start" || mode === "win") {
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
    $("deck").inert = false;
    if (event.detail === 0) controls[1].focus({ preventScroll: true });
    spawn();
  }
  function spawn() {
    const setup = stages[stage];
    if (drops.length >= setup.max) return;
    let lane;
    for (let i = 0; i < lanes.length; i++) {
      const candidate = setup.pattern[order++ % lanes.length];
      if (!drops.some((d) => d.lane === candidate)) { lane = candidate; break; }
    }
    if (lane === undefined) return;
    const element = node("g", { class: "comet" }, $("drops"));
    const color = ["#ffb77c", "#ff83da", "#ffe298"][stage];
    node("path", { d: "M-9 -2-5-20 1-39 6-20 10-3Z", fill: color, opacity: ".49" }, element);
    node("path", { d: stage === 0 ? "M0-13 10-7 12 4 4 12-8 9-12-2-7-10Z" :
      "M0-14 6-8 13-6 10 3 8 11-2 13-11 8-14-2-7-8Z",
      fill: color, stroke: "#fff5cf", "stroke-width": 2 }, element);
    node("circle", { cx: -3, cy: -2, r: 3.5, fill: "#a94965", opacity: .68 }, element);
    const x = lanes[lane], y = 22;
    element.setAttribute("transform", "translate(" + x + " " + y + ")");
    drops.push({ lane, x, y, element, age: 0 });
    delay = setup.gap;
  }
  function retire(drop) {
    drop.element.remove(); drops = drops.filter((d) => d !== drop);
  }
  function ringAt(x, y, color, max, life, root = $("effects")) {
    const el = node("circle", { cx: x, cy: y, r: 9, fill: color, "fill-opacity": .13,
      stroke: color, "stroke-width": 3, "pointer-events": "none" }, root);
    return { el, x, y, age: 0, max, life, radius: 9 };
  }
  function grow(fx, dt) {
    fx.age += dt;
    if (fx.age >= fx.life) { fx.el.remove(); return false; }
    fx.radius = 9 + (fx.max - 9) * Math.min(1, fx.age / .23);
    fx.el.setAttribute("r", reduced ? fx.max : fx.radius);
    fx.el.setAttribute("opacity", Math.min(1, (fx.life - fx.age) / .23));
    return true;
  }
  function fire(x, y) {
    const now = performance.now();
    if (mode !== "play" || now - lastTap < 85 || shots.length > 10) return;
    lastTap = now;
    x = Math.max(17, Math.min(583, x));
    y = Math.max(22, Math.min(244, y));
    const trail = node("line", { x1: 300, y1: 306, x2: 300, y2: 306,
      stroke: "#59edeb", "stroke-width": 4, opacity: .47 }, $("effects"));
    const light = node("circle", { cx: 300, cy: 306, r: 8, fill: "#d5fffb", stroke: "#62fff0", "stroke-width": 3 }, $("effects"));
    const marker = node("circle", { cx: x, cy: y, r: 12, fill: "none",
      stroke: "#b5fff7", "stroke-width": 2, "stroke-dasharray": "3 4" }, $("effects"));
    shots.push({ x, y, age: 0, duration: reduced ? .09 : .22, trail, light, marker });
    audio?.tone(330, .1, { type: "triangle", vol: .075 });
  }
  const deckLane = (x) => x < 200 ? 0 : x > 400 ? 2 : 1;
  function shield(lane) {
    const x = [85, 300, 515][lane];
    const target = drops.filter((d) => d.y > 15 && deckLane(d.x) === lane).sort((a,b) => b.y - a.y)[0];
    activeUntil[lane] = performance.now() + 180;
    fire(target?.x ?? x, target ? target.y + 34 : 170);
  }
  function finishLevel() {
    for (const shot of shots) { shot.light.remove(); shot.trail.remove(); shot.marker.remove(); }
    shots = [];
    for (const ring of rings) ring.el.remove();
    rings = [];
    for (const drop of drops.slice()) retire(drop);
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
      const speed = Math.max(29, stages[stage].speed - Math.min(misses, 5) * 5);
      for (const d of drops) {
        d.age += dt; d.y += speed * dt;
        d.x = lanes[d.lane] + (stage === 2 && !reduced ? Math.sin(d.age * 2.9) * 22 : 0);
        d.element.setAttribute("transform", "translate(" + d.x + " " + d.y + ")");
      }
      shots = shots.filter((s) => {
        s.age += dt;
        const t = Math.min(1, s.age / s.duration);
        const x = 300+(s.x-300)*t, y = 306+(s.y-306)*t;
        s.light.setAttribute("cx", x); s.light.setAttribute("cy", y);
        s.trail.setAttribute("x2", x); s.trail.setAttribute("y2", y);
        if (t < 1) return true;
        s.light.remove(); s.trail.remove(); s.marker.remove();
        rings.push(ringAt(s.x, s.y, "#66ffe4", 55 + Math.min(misses, 4)*6, .86));
        audio?.tone(590, .13, { type: "sine", vol: .085 });
        return false;
      });
      rings = rings.filter((fx) => grow(fx, dt));
      let changed = false;
      for (const d of drops.slice()) {
        if (rings.some((fx) => Math.hypot(fx.x-d.x, fx.y-d.y) <= (reduced ? fx.max : fx.radius) + 15)) {
          retire(d);
          effects.push(ringAt(d.x, d.y, "#ffe7a2", 34, .45));
          audio?.arp([659, 988, 1318], .04, "triangle", .1);
          caught++; changed = true;
          if (caught >= stages[stage].goal) break;
        } else if (d.y >= 266) {
          retire(d);
          misses++;
          wardUntil[d.lane] = now + 470;
          effects.push(ringAt(lanes[d.lane], 249, "#a67dff", 35, .48));
        }
      }
      hint.setAttribute("visibility", "hidden");
      if (stage === 0 && caught === 0 && now - lastTap > 950 && drops.length) {
        const d = drops[0], y = Math.min(241, d.y + 39);
        hint.setAttribute("cx", d.x); hint.setAttribute("cy", y);
        hint.setAttribute("visibility", "visible");
      }
      if (changed) pips();
      if (caught >= stages[stage].goal) finishLevel();
      else for (const button of controls) {
        const lane = +button.dataset.lane;
        button.classList.toggle("hint", drops.some((d) => deckLane(d.x) === lane));
        button.classList.toggle("hit", now < activeUntil[lane]);
      }
    }
    wards.forEach((ward, lane) => ward.classList.toggle("glow", now < wardUntil[lane]));
    effects = effects.filter((fx) => grow(fx, dt));
    requestAnimationFrame(frame);
  }
  $("screen").addEventListener("pointerdown", (e) => {
    if (mode !== "play" || e.button !== 0) return;
    const box = $("sky").getBoundingClientRect();
    fire((e.clientX-box.left)*600/box.width, (e.clientY-box.top)*320/box.height);
  });
  $("action").addEventListener("click", begin);
  controls.forEach((button) => button.addEventListener("click", () => shield(Number(button.dataset.lane))));
  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const lane = { ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, a: 0, s: 1, d: 2 }[e.key];
    if (lane !== undefined && mode === "play") { e.preventDefault(); shield(lane); }
  });
  initArt();
  pips();
  requestAnimationFrame(frame);
})();
