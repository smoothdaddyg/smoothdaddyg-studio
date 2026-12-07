(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const colors = ["#67efe4", "#fbc770", "#f4a5fb"];
  const stages = [
    { goal: 4, seconds: 5.2, gap: 1.15, max: 1, pattern: [1, 0, 2, 1], symbol: "✦" },
    { goal: 6, seconds: 4.8, gap: .9, max: 2, pattern: [0, 2, 1, 2, 0, 1], symbol: "✦✦" },
    { goal: 8, seconds: 4.4, gap: .72, max: 3, pattern: [2, 0, 1, 0, 2, 1], symbol: "✦✦✦" }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const xFor = (lane) => 100 + 200 * lane;
  const controls = [...$("deck").querySelectorAll("button")];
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
  let drops = [], effects = [], assisted = 0;
  let victory = null;
  const activeUntil = [0, 0, 0];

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
    drops = []; effects = []; activeUntil.fill(0);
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
    if (mode === "win") {
      stage = 0;
      window.SDGplays?.played("neon-outpost");
    }
    audio?.unlock();
    music?.start();
    resetField();
    caught = 0; order = 0; assisted = 0;
    $("level").textContent = stage + 1;
    $("screen").dataset.theme = stage + 1;
    pips();
    mode = "play";
    $("overlay").hidden = true;
    $("deck").inert = false;
    if (event.detail === 0) controls[1].focus({ preventScroll: true });
    spawn();
    refreshControls(performance.now());
  }
  function spawn() {
    const setup = stages[stage];
    if (drops.length >= setup.max) return;
    let lane;
    for (let i = 0; i < setup.pattern.length; i++) {
      const candidate = setup.pattern[order++ % setup.pattern.length];
      if (!drops.some((d) => d.lane === candidate)) { lane = candidate; break; }
    }
    if (lane === undefined) return;
    const color = colors[lane];
    const element = node("g", {}, $("drops"));
    node("path", { d: "M-3 -4l3 -26 3 26Z", fill: color, opacity: ".55" }, element);
    node(stage === 0 ? "circle" : "path", stage === 0
      ? { r: 10, fill: color, stroke: "#fff", "stroke-width": 2 }
      : { d: stage === 1 ? "M0-12 10 0 0 12-10 0Z" : "M0-13 5-5 13 0 5 5 0 13-5 5-13 0-5-5Z", fill: color, stroke: "#fff", "stroke-width": 2 }, element);
    const signal = node("path", { d: "M-14-3 0-9 14-3 14 7 0 15-14 7Z", fill: "none", stroke: color, "stroke-width": 3, transform: "translate(" + xFor(lane) + " 253)" }, $("signals"));
    const drop = { lane, age: 0, y: 25, element, signal };
    element.setAttribute("transform", "translate(" + xFor(lane) + " 25)");
    drops.push(drop);
    delay = setup.gap;
  }
  function retire(drop) {
    drop.element.remove(); drop.signal.remove();
    drops = drops.filter((d) => d !== drop);
  }
  function pulseEffect(lane, y, success) {
    const x = xFor(lane), color = colors[lane];
    const group = node("g", {}, $("effects"));
    node("path", { d: "M" + x + " 272V" + y, stroke: color, "stroke-width": success ? 4 : 2, opacity: .6 }, group);
    const ring = node("circle", { cx: x, cy: y, r: 18, fill: color, "fill-opacity": .16, stroke: color, "stroke-width": 3 }, group);
    effects.push({ group, ring, t: 0, success });
  }
  function refreshControls(now) {
    for (const button of controls) {
      const lane = Number(button.dataset.lane);
      button.classList.toggle("hint", drops.some((d) => d.lane === lane));
      button.classList.toggle("hit", now < activeUntil[lane]);
    }
  }
  function shield(lane) {
    if (mode !== "play") return;
    const now = performance.now();
    activeUntil[lane] = now + 140;
    let match = drops.find((d) => d.lane === lane);
    // After a few misses, gently assist with the visible star closest to the chosen shield.
    if (!match && assisted >= 2 && drops.length) {
      match = drops.slice().sort((a, b) => Math.abs(a.lane - lane) - Math.abs(b.lane - lane))[0];
    }
    if (!match) {
      pulseEffect(lane, 219, false);
      audio?.tone(160, .08, { type: "triangle", vol: .06 });
      refreshControls(now);
      return;
    }
    assisted = Math.max(0, assisted - 1);
    pulseEffect(match.lane, match.y, true);
    retire(match);
    audio?.tone([523, 659, 784][match.lane], .17, { type: "square", vol: .07 });
    caught++;
    pips();
    refreshControls(now);
    if (caught < stages[stage].goal) return;
    for (const drop of drops.slice()) retire(drop);
    if (stage === stages.length - 1) {
      showOverlay("win");
    } else {
      audio?.arp([523, 659, 784, 1047], .085, "square", .065);
      stage++;
      showOverlay("next");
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
      for (const drop of drops.slice()) {
        drop.age += dt;
        const duration = stages[stage].seconds + Math.min(assisted, 3) * .7;
        const fraction = Math.min(drop.age / duration, 1);
        drop.y = 25 + fraction * 226;
        const sway = stage === 2 && !reduced ? Math.sin(fraction * 8) * 24 : 0;
        drop.element.setAttribute("transform", "translate(" + (xFor(drop.lane) + sway) + " " + drop.y + ")");
        if (fraction === 1) {
          retire(drop);
          pulseEffect(drop.lane, 251, false);
          assisted++;
        }
      }
      refreshControls(now);
    }
    effects = effects.filter((fx) => {
      fx.t += dt;
      if (fx.t > .38) { fx.group.remove(); return false; }
      fx.group.setAttribute("opacity", Math.max(0, 1 - fx.t / .38));
      if (!reduced) fx.ring.setAttribute("r", 14 + fx.t * (fx.success ? 146 : 55));
      return true;
    });
    requestAnimationFrame(frame);
  }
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
