// Cyber Odyssey: game loop, rules and interface.
import * as T from "../vendor/three.min.js";
import { U, BASE, clamp, lerp, damp, smooth, turn, esc } from "./shared.js?v=53";
import { Building } from "./building.js?v=53";
import { Machines } from "./machines.js?v=53";
import { Actor } from "./actor.js?v=53";
import { Screens } from "./screens.js?v=53";
import { View, QUALITY, rain } from "./view.js?v=53";
import { buildStops, ZONES, KINDS } from "./portfolio.js?v=53";
import { Sound } from "./audio.js?v=53";

const store = { get() { try { return JSON.parse(localStorage.getItem("odyssey") || "{}"); } catch (e) { return {}; } }, set(o) { try { localStorage.setItem("odyssey", JSON.stringify({ ...store.get(), ...o })); } catch (e) {} } };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const RANKS = [[0, "Recon"], [0.25, "Foothold"], [0.5, "Lateral movement"], [0.8, "Domain admin"], [1, "Full compromise"]];
const ROUTE = ["outside", "lobby", "hall", "office", "server", "ot", "core"], DOOR = { lobby: "entry", hall: "hall", office: "office", server: "server", ot: "ot", core: "core" };
const START = { outside: [0, -9.6], lobby: [0, 1.3], hall: [0, 11.4], office: [0, 35.3], server: [0, 47.3], ot: [0, 65.6], core: [0, 95.4] };
// what can be hacked, in the order the story needs it
const KEYS = {
  entry: { verb: "Hack the front door", goal: "Break in through the front door", done: "Front door open", line: "Reception is ahead", opens: "entry", need: [] },
  office: { verb: "Hack the office door", goal: "Look around the four rooms, then get into the IT office", done: "Office door open", line: "Desks, screens and a camera over the far door", opens: "office", need: [] },
  server: { verb: "Hack the server room lock", goal: "Cross the office and get into the server room", done: "Server room open", line: "Mind the cameras", opens: "server", need: [] },
  console: { verb: "Hack the admin console", goal: "Find the admin console at the back of the server room", done: "Plant badge cloned", line: "It opens the OT production hall", need: [] },
  ot: { verb: "Use the cloned badge", goal: "Use the badge on the OT production door", done: "Badge accepted", line: "The production hall is live", opens: "ot", need: ["console"] },
  hmi: { verb: "Hack the operator panel", goal: "Switch off the light curtain at the operator panel", done: "Light curtain off", line: "The way to the AI core is clear", need: [] }
};
const KEYLIST = Object.keys(KEYS);

function pickQuality() {
  const s = store.get().quality; if (QUALITY[s]) return s; const coarse = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900; if (coarse) return "low";
  try { const g = document.createElement("canvas").getContext("webgl2"), e = g.getExtension("WEBGL_debug_renderer_info"), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; g.getExtension("WEBGL_lose_context")?.loseContext(); if (/swiftshader|llvmpipe|software/i.test(n)) return "low"; if (/intel|mali|adreno|uhd|iris/i.test(n)) return "medium"; } catch (e) {} return "high";
}

export class Game {
  constructor(root, S) {
    this.root = root; this.S = S; this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.state = "loading"; this.time = 0; this.sound = new Sound(); this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches; this.isTouch = matchMedia("(pointer: coarse)").matches; this.lookT = 9;
  }
  async load(progress) {
    const qn = this.qn = pickQuality(), q = this.q = { ...QUALITY[qn] }, pause = () => new Promise((r) => setTimeout(r)); let n = 0; const got = (v) => { progress(++n * 0.13); return v; };
    this.canvas = this.root.querySelector("canvas"); this.view = new View(this.canvas, q); const sc = this.view.scene, gltf = new T.GLTFLoader(); gltf.setMeshoptDecoder(T.MeshoptDecoder); const model = (f) => gltf.loadAsync(BASE + "models/" + f).then(got);
    const [level, moving, hacker] = await Promise.all([fetch(BASE + "level.json?v=53").then((r) => { if (!r.ok) throw new Error("level.json?v=53"); return r.json(); }).then(got), model("moving.glb?v=53"), model("hacker.glb?v=53"), document.fonts?.load ? Promise.race([Promise.all(["700 40px 'Hanken Grotesk'", "600 20px 'Martian Mono'"].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {}) : 0]);
    const b = this.b = new Building(level, q); this.lamps = level.lamps; await b.load(gltf, sc); got(); b.prepare(); b.signs(); this.view.key.intensity = 0; for (const _ of b.probes(this.view.renderer, q.probe)) await pause(); got();
    this.stops = buildStops(this.S); this.m = new Machines(b, moving); b.addDoors((k) => this.m.make(k, "hall")); this.m.build(); this.screens = new Screens(b, this.stops, q.tv); b.mesh(); await pause();
    this.a = new Actor(hacker, b); this.a.hold(this.m.make("device", "hall")); this.rain = rain(q.rain); sc.add(this.rain); this.places();
    this.ui(); this.reset(); this.input(); new ResizeObserver(() => this.resize()).observe(this.root); this.resize();
    // build every shader now, so that no door opens with a stutter
    for (const z of Object.keys(b.zones)) { this.a.env(b.zones[z].env); b.show([z]); this.view.renderer.compile(sc, this.view.camera); await pause(); } this.idle(); await this.warm(pause);
    if ("IntersectionObserver" in window) new IntersectionObserver((e) => { this.seen = e[0].isIntersecting; }, { threshold: 0.02 }).observe(this.root); this.seen = true; this.update(0.016); progress(0.99);
  }
  // draw every room once behind the loading bar, so that its pictures and shapes are on the graphics card before its door opens
  async warm(pause) {
    const v = this.view, c = v.camera, b = this.b, off = []; v.scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; off.push(o); } });
    for (const z of Object.values(b.zones)) { b.show([z.id]); this.a.env(z.env); c.position.copy(z.probe); c.lookAt(z.probe.x, z.probe.y - 0.2, z.probe.z - 4); v.render(0.016, 0); await pause(); }
    for (const o of off) o.frustumCulled = true; this.a.camInit = false; this.snap = true;
  }
  places() { this.spot = {}; for (const k of this.b.level.key) { const a = (k.r * Math.PI) / 180, d = k.id === "console" || k.id === "hmi" ? 0.85 : 0.62; this.spot[k.id] = { id: k.id, x: k.p[0] + Math.sin(a) * d, z: -k.p[1] + Math.cos(a) * d, face: a, zone: { entry: "outside", office: "hall", server: "office", console: "server", ot: "server", hmi: "ot" }[k.id], at: new T.Vector3(k.p[0], k.p[2], -k.p[1]) }; const s = this.spot[k.id], q = this.b.path(s.x, -s.z, s.x, -s.z)[0]; if (q && Math.hypot(q[0] - s.x, -q[1] - s.z) > 0.3) { s.x = q[0]; s.z = -q[1]; s.face = Math.atan2(-(k.p[0] - s.x), -(-k.p[1] - s.z)); } } } // next to the chair, if one is in the way
  resize() { const w = this.root.clientWidth, h = this.root.clientHeight; if (w && h && (w !== this.view.w || h !== this.view.h)) { this.view.resize(w, h); this.shift(); } }
  shift() { const c = this.view.camera, w = this.view.w, h = this.view.h; if (this.state === "idle" && w > 900) c.setViewOffset(w, h, -w * 0.2, 0, w, h); else if (this.state === "idle") c.setViewOffset(w, h, 0, h * 0.17, w, h); else c.clearViewOffset(); }
  run() { let last = performance.now(); const f = (n) => { this.raf = requestAnimationFrame(f); if (document.hidden || (!this.live() && !this.seen)) { last = n; return; } if (this.state === "idle" && n - last < 30) return; let dt = (n - last) / 1000; last = n; this.adapt(dt); dt = Math.min(dt, 0.05); this.update(dt); this.view.render(dt, this.time); }; this.raf = requestAnimationFrame(f); }
  live() { return this.state !== "idle"; }
  // keep it smooth: lower the internal resolution first, then the extras
  adapt(dt) { if (this.state !== "play" || dt > 0.4) return; this.fa = (this.fa || 0) + dt; this.fn = (this.fn || 0) + 1; if (this.fa < 1.2) return; const ms = (this.fa / this.fn) * 1000; this.fa = this.fn = 0; this.ms = ms; const v = this.view; if (ms > 21) { if (v.scale > 0.62) v.setScale(Math.max(0.6, v.scale * (ms > 34 ? 0.78 : 0.9))); else if (U.uReflOn.value) U.uReflOn.value = 0; else if (v.key.castShadow) v.key.castShadow = v.catch.visible = false; this.good = 0; } else if (ms < 12.5 && v.scale < 1) { if (++this.good > 4) { v.setScale(Math.min(1, v.scale * 1.08)); this.good = 0; } } }

  reset() {
    this.score = 0; this.spin = 0; this.lookT = 9; this.runTime = 0; this.trace = 0; this.traced = 0; this.found = new Set(); this.open = new Set(); this.zone = null; this.done = false; this.asked = false; this.hack = null; this.plan = null; this.visited = new Set(); this.talking = false; this.stun = 0; clearTimeout(this.goT); this.going = false; this.fadeTo = 0;
    this.m.denied(); this.m.setGate(true); this.m.wakeTo = 0; this.m.wake = 0; for (const d of this.b.doors) { d.locked = !!d.lock; d.open = d.want = 0; } this.screens.reset(); this.el.hack.hidden = true; this.goal(); this.hud(true);
  }
  idle() { clearTimeout(this.goT); this.going = false; this.fadeTo = 0; this.state = "idle"; this.root.dataset.state = "idle"; this.a.place(0.15, -3.2, Math.PI + 0.32); this.a.act = null; this.zone = null; this.idleT = 0; this.m.setGate(true); for (const d of this.b.doors) { d.locked = !!d.lock; d.open = d.want = 0; } this.shift(); this.snap = true; }

  /* ---------- modes ---------- */
  start(tour) {
    this.root.classList.add("is-live"); document.documentElement.classList.add("oy-lock"); this.reset(); this.resize(); this.sound.start(); this.sound.mute(!!store.get().mute); this.tour = !!tour; this.a.place(START.outside[0], START.outside[1], 0); this.a.pitch = 0.08; this.introT = 0; this.setState("intro"); this.shift(); this.snap = true; this.canvas.focus({ preventScroll: true }); this.el.tour.setAttribute("aria-pressed", String(this.tour)); this.lock();
    if (!this.pushed) { this.pushed = true; history.pushState({ odyssey: 1 }, ""); }
  }
  touch() { if (this.isTouch) return; this.isTouch = true; this.root.classList.add("is-touch"); } // a laptop with a touch screen
  setState(s) { this.state = s; this.root.dataset.state = s; }
  lock() { if (this.isTouch || this.tour || !this.canvas.requestPointerLock) return; try { const p = this.canvas.requestPointerLock(); p?.catch?.(() => {}); } catch (e) {} }
  unlock() { if (document.pointerLockElement === this.canvas) { this.freeing = true; document.exitPointerLock(); } }
  exit(fromPop) { this.unlock(); this.closeAll(); this.sound.stop(); this.root.classList.remove("is-live"); document.documentElement.classList.remove("oy-lock"); if (document.fullscreenElement) document.exitFullscreen?.(); this.idle(); this.resize(); if (this.pushed) { this.pushed = false; if (!fromPop) history.back(); } this.onExit?.(); }
  closeAll() { for (const k of ["panel", "pause", "index", "reader", "talk", "report", "hack", "prompt"]) this.el[k].hidden = true; this.toast(null); }

  /* ---------- simulation ---------- */
  update(dt) {
    this.time += dt; U.uTime.value = this.time; const st = this.state, a = this.a, b = this.b, cam = this.view.camera, run = st === "play" || st === "intro" || st === "finale", p = a.pos;
    if (run && st !== "intro") { const i = this.control(dt); a.update(dt, i, i.run, i.dir, i.pace); if (a.foot && st !== "held") this.sound.step(a.foot, b.zoneAt(p.x, p.z, this.zone)); } else a.update(dt, { x: 0, y: 0 }, 0);
    const z = b.zoneAt(p.x, p.z, this.zone || undefined), lit = this.m.update(dt, p, { watch: st === "play" ? !this.tour && this.stun <= 0 : null, talk: this.talking }); b.updateDoors(dt, p, st === "idle" ? null : this.sound, st !== "idle");
    if (st === "idle") this.idleCam(dt); else if (st === "intro") this.introCam(dt); else if (st === "finale" || st === "report" || (st === "held" && this.back === "report")) this.finaleCam(dt); else { this.near1 = damp(this.near1 || 0, a.act ? 1 : 0, 5, dt); a.camera(cam, dt, { near: this.near1, wide: !!this.screens.at(p, z, a.yaw, 4) && a.v < 1 }); }
    if (st === "play") { this.runTime += dt; this.rules(dt, z, lit); }
    this.place(z, dt);
    const f = this.view.final.uniforms; f.uHit.value = damp(f.uHit.value, this.stun > 0 ? 0.6 : 0, 8, dt); this.fade = damp(this.fade || 0, this.fadeTo || 0, 7, dt); f.uFade.value = this.fade < 0.004 ? 0 : this.fade; if (st !== "idle") this.hud(); this.snap = false;
  }
  // light, air and sound of the room
  place(z, dt) {
    const b = this.b, cam = this.view.camera, cz = b.zoneAt(cam.position.x, cam.position.z, this.camZone), v = this.view, p = this.a.pos; this.camZone = cz; b.show([z, cz]); this.a.env(b.zones[z].env); const e = this.snap ? 1 : 1 - Math.exp(-3 * dt), A = { outside: [0.02, 0.028, 0.04, 0.026, 40, 1.12], ot: [0.05, 0.058, 0.066, 0.011, 70, 1.05], core: [0.03, 0.045, 0.06, 0.012, 60, 1.05], server: [0.03, 0.04, 0.05, 0.006, 48, 1.08] }[z] || [0.05, 0.05, 0.05, 0.002, 40, 1];
    v.side = this.state === "idle" ? 0.7 : 1.3; v.high = this.state === "idle" ? 0.8 : 1; if (this.state === "idle") A[4] = 15; v.fill.intensity = this.state === "idle" ? 1.5 : 0.6; const g = v.scene.fog; g.color.r += (A[0] - g.color.r) * e; g.color.g += (A[1] - g.color.g) * e; g.color.b += (A[2] - g.color.b) * e; g.density += (A[3] - g.density) * e; v.key.intensity += (A[4] - v.key.intensity) * e; const x = v.final.uniforms.uExp; x.value += (A[5] - x.value) * e; v.light(p, this.lamps[z], dt, this.snap); this.rain.visible = b.visible.has("outside"); this.rain.material.uniforms.uCam.value.copy(cam.position); if (this.state !== "idle") this.sound.zone(z, b.door("entry").open);
  }
  control(dt) {
    const k = this.keys, h = (...a) => a.some((q) => k.has(q)); let x = (h("d", "arrowright") ? 1 : 0) - (h("a", "arrowleft") ? 1 : 0), y = (h("w", "arrowup") ? 1 : 0) - (h("s", "arrowdown") ? 1 : 0), run = h("shift"), lx = 0, ly = 0; const a = this.a;
    if (this.stick.on) { x = this.stick.x; y = this.stick.y; run = !!this.padRun; }
    const p = navigator.getGamepads && [...navigator.getGamepads()].find((g) => g && g.connected && g.axes.length > 1); if (p) { if (Math.hypot(p.axes[0], p.axes[1]) > 0.16) { x = p.axes[0]; y = -p.axes[1]; } if (Math.hypot(p.axes[2] || 0, p.axes[3] || 0) > 0.16) { lx = p.axes[2]; ly = p.axes[3]; } run = run || p.buttons[7]?.pressed || p.buttons[10]?.pressed; const e = p.buttons[0]?.pressed, s = p.buttons[9]?.pressed; if (e && !this.pE) this.press("e"); if (s && !this.pS) this.press("escape"); this.pE = e; this.pS = s; }
    if (this.state === "finale") return this.walkTo(0, -102.6, dt, 1.6); if (this.stun > 0) return { x: 0, y: 0 };
    if (this.spin) { a.yaw -= this.spin * 2.1 * dt; this.lookT = 0; this.looked = true; }
    if ((x || y || lx) && this.tour) this.setTour(false);
    if (this.tour) { const yaw = a.yaw, pitch = a.pitch, move = this.pilot(dt); if (this.lookT < 2) { a.yaw = yaw; a.pitch = pitch; } this.lookT += dt; return move; } // whoever looks around on the tour keeps the camera for a moment
    if (lx || ly) { a.yaw -= lx * 2.6 * dt; a.pitch = clamp(a.pitch + ly * 1.8 * dt, -0.55, 0.9); this.lookT = 0; }
    // without a mouse the camera swings in behind the walker
    this.lookT += dt; if (this.lookT > 1.6 && (x || y) && !(y < -0.3 && !x)) { a.yaw += turn(a.yaw, a.face) * (1 - Math.exp(-1.5 * dt)); a.pitch = damp(a.pitch, 0.08, 1, dt); } return { x, y, run };
  }
  walkTo(x, z, dt, pace) { const p = this.a.pos, d = Math.hypot(x - p.x, z - p.z); return d < 0.12 ? { x: 0, y: 0 } : { x: 0, y: 0, dir: Math.atan2(-(x - p.x), -(z - p.z)), pace: Math.min(pace, d * 3) }; }

  /* ---------- the guided tour ---------- */
  next() { // first thing on the route that has not been done yet
    const L = []; const tv = (r) => this.screens.live.filter((i) => i.s.room === r && !this.toured?.has(i)).forEach((i) => L.push({ tv: i })), key = (id) => { if (!this.open.has(id)) L.push({ key: id }); }; key("entry"); tv("about"); tv("duty_lobby"); tv("edu"); tv("work"); tv("cert"); tv("tools"); key("office"); tv("duty_office"); key("server"); tv("research_it"); tv("duty_server"); key("console"); key("ot"); tv("duty_ot"); tv("research_ot"); key("hmi"); tv("duty_core"); tv("research_ai"); return L[0] || { end: 1 };
  }
  pilot(dt) {
    const a = this.a, p = a.pos; if (this.hack || a.act) { if (a.act?.face !== undefined) a.yaw += turn(a.yaw, a.act.face) * (1 - Math.exp(-3 * dt)); a.pitch = damp(a.pitch, 0.02, 2, dt); return { x: 0, y: 0 }; }
    let g = this.plan; if (!g) { const t = this.next(), q = t.tv ? t.tv.stand : t.key ? this.spot[t.key] : { x: 0, z: -101.5 }; g = this.plan = { ...t, q, path: this.b.path(p.x, -p.z, q.x, -q.z), i: 1, t: 0, dwell: 0 }; if (t.key) g.path.push([q.x, -q.z]); if (g.path.length < 2) g.path = [[p.x, -p.z], [q.x, -q.z]]; }
    if (g.arrived) { const dir = g.tv ? Math.atan2(g.tv.n.x, g.tv.n.z) : a.face; a.face += turn(a.face, dir) * (1 - Math.exp(-6 * dt)); a.yaw += turn(a.yaw, dir) * (1 - Math.exp(-3.2 * dt)); a.pitch = damp(a.pitch, -0.03, 2, dt); g.dwell += dt; if (g.dwell > (this.reduced ? 3 : 2.3)) { (this.toured ||= new Set()).add(g.tv); this.plan = null; } return { x: 0, y: 0 }; }
    const c = g.path[g.i], d = Math.hypot(c[0] - p.x, -c[1] - p.z); let left = d; for (let i = g.i; i < g.path.length - 1; i++) left += Math.hypot(g.path[i + 1][0] - g.path[i][0], g.path[i + 1][1] - g.path[i][1]);
    if (d < (g.i === g.path.length - 1 ? 0.22 : 0.34)) { if (++g.i >= g.path.length) { if (g.key) { this.use(g.key); this.plan = null; } else if (g.tv) g.arrived = true; return { x: 0, y: 0 }; } }
    g.t += dt; if (!g.last || g.last - left > 0.15) { g.last = left; g.stuck = 0; } else g.stuck = (g.stuck || 0) + dt; if (g.stuck > 5) { p.x = g.q.x; p.z = g.q.z; g.i = g.path.length - 1; g.stuck = 0; } // never leave the visitor standing
    const n = g.path[Math.min(g.i, g.path.length - 1)], dir = Math.atan2(-(n[0] - p.x), -(-n[1] - p.z)); a.yaw += turn(a.yaw, dir) * (1 - Math.exp(-2.4 * dt)); a.pitch = damp(a.pitch, 0.08, 1.5, dt); return { x: 0, y: 0, dir, pace: Math.min(left > 5 ? 3.3 : 2.3, 0.7 + left * 1.6) };
  }

  /* ---------- rules ---------- */
  rules(dt, z, lit) {
    const p = this.a.pos; if (z !== this.zone) { const first = !this.visited.has(z); this.zone = z; this.visited.add(z); if (ROUTE.includes(z)) this.check = z; if (first) this.caption(ZONES[z]); if (z === "core") this.m.wakeTo = 1; this.goal(); }
    if (this.stun > 0) { this.stun -= dt; if (this.stun <= 0) this.respawn(); }
    else { const w = lit ? 0.8 : -0.1; this.trace = clamp(this.trace + w * dt, 0, 1); if (lit && !this.lit) this.sound.tone([[980, 0.05]], "square", 0.03); this.lit = lit; if (this.trace >= 1) { this.traced++; this.score = Math.max(0, this.score - 250); this.stun = 1.5; this.endHack(false); this.sound.alarm(); this.note("Traced", "Security has you. Back to the last door.", "bad"); this.fadeTo = 1; } }
    const it = this.tour && this.plan?.arrived ? this.plan.tv : this.screens.at(p, z, this.a.yaw); for (const s of this.screens.live) { if (s.open) { if (s.scan < 1) s.scan = 1; continue; } s.scan = s === it ? Math.min(1, s.scan + dt / 0.75) : Math.max(0, s.scan - dt * 2); s.sc.material.uniforms.uScan.value = s.scan; if (s.scan >= 1) this.capture(s); }
    let k = null; for (const id of KEYLIST) { const s = this.spot[id]; if (!this.open.has(id) && s.zone === z && Math.hypot(s.x - p.x, s.z - p.z) < 1.05) k = id; } this.at = this.hack ? null : k ? { key: k } : it && it.open ? { tv: it } : ((w) => (w ? { tv: w, wall: true } : null))(this.screens.atNotice(p, z, this.a.yaw)); if (this.hack) this.hacking(dt);
    this.prompt(this.at); if (z === "core" && p.z < -99.6 && !this.done) this.finale();
  }
  respawn() { const s = START[this.check || "outside"]; this.a.place(s[0], s[1], 0); this.trace = 0; this.lit = false; this.fadeTo = 0; this.snap = true; }
  capture(it) { it.open = true; this.found.add(it.s.id); this.score += 500; this.screens.draw(it); this.sound.granted(); this.toast(it.s); this.say(`Access granted: ${it.s.title}`); }
  use(id) { // walk up to a lock and start on it
    const K = KEYS[id]; if (this.hack || this.open.has(id)) return; if (K.need.some((n) => !this.open.has(n))) { this.sound.miss(); this.note("No badge yet", "The admin console in this room has one", "bad"); return; }
    const s = this.spot[id]; this.a.act = { clip: "type", face: s.face }; this.hack = { id, n: 0, x: 0, dir: 1, t: 0, zone: 0.5, w: 0.2, quick: id === "ot", perfect: true }; this.aim(); this.el.hack.hidden = false; this.el.hackT.textContent = K.verb; this.el.pins.innerHTML = this.hack.quick ? "" : "<i></i><i></i><i></i>"; this.el.hack.classList.toggle("quick", this.hack.quick); this.el.hackH.innerHTML = this.hack.quick ? "Reading badge" : this.tour ? "Working on it" : this.isTouch ? "Press E when the marker is in the bright section" : "Press <kbd>E</kbd> when the marker is in the bright section"; this.toast(null); this.el.help.hidden = true; this.el.cap.classList.remove("on");
  }
  aim() { const h = this.hack; h.w = [0.24, 0.19, 0.15][h.n] || 0.15; h.zone = 0.12 + Math.random() * (0.76 - h.w); this.el.hackZ.style.left = h.zone * 100 + "%"; this.el.hackZ.style.width = h.w * 100 + "%"; }
  hacking(dt) { const h = this.hack; h.t += dt; if (h.quick) { this.el.hackM.style.left = clamp(h.t / 1.1, 0, 1) * 100 + "%"; if (h.t > 1.2) this.endHack(true); return; } h.x += h.dir * dt * (0.62 + h.n * 0.16); if (h.x > 1) { h.x = 1; h.dir = -1; } else if (h.x < 0) { h.x = 0; h.dir = 1; } this.el.hackM.style.left = h.x * 100 + "%"; if (this.tour && h.x > h.zone + h.w * 0.3 && h.x < h.zone + h.w * 0.7) this.tap(); }
  tap() {
    const h = this.hack; if (!h || h.quick || h.t < 0.25) return; if (h.x >= h.zone - 0.012 && h.x <= h.zone + h.w + 0.012) { this.el.pins.children[h.n]?.classList.add("on"); this.sound.lock(h.n); if (++h.n >= 3) this.endHack(true); else this.aim(); } else { h.perfect = false; this.sound.miss(); if (!this.tour) this.trace = Math.min(0.99, this.trace + 0.14); const e = this.el.hack; e.classList.remove("miss"); void e.offsetWidth; e.classList.add("miss"); }
  }
  endHack(ok) {
    const h = this.hack; if (!h) return; this.hack = null; this.a.act = null; this.el.hack.hidden = true; if (!ok) return; this.unlockKey(h.id); this.score += h.quick ? 100 : h.perfect ? 450 : 300; this.sound.granted(); this.note(KEYS[h.id].done, KEYS[h.id].line); this.say(KEYS[h.id].done);
  }
  unlockKey(id) { this.open.add(id); this.m.granted(id); if (KEYS[id].opens) this.b.door(KEYS[id].opens).locked = false; if (id === "hmi") this.m.setGate(false); this.goal(); }
  // the next thing to do, and which way it is
  goal() { const id = KEYLIST.find((k) => !this.open.has(k)); this.target = id || "robot"; const t = id ? KEYS[id].goal : "Walk into the AI core"; if (this.el) this.el.goal.textContent = t; }
  marker() {
    const z = this.zone || "outside"; let v, tz; if (this.target === "robot") { v = new T.Vector3(0, 3.4, -108.7); tz = "core"; } else { v = this.spot[this.target].at.clone(); v.y += 0.32; tz = this.spot[this.target].zone; }
    if (z !== tz) { let d; if (!ROUTE.includes(z)) d = z; else { const i = ROUTE.indexOf(z), j = ROUTE.indexOf(tz); d = i < j ? DOOR[ROUTE[i + 1]] : DOOR[z]; } const q = this.b.door(d); v = new T.Vector3(q.p[0], 1.9, -q.p[1]); } return v;
  }

  /* ---------- cameras ---------- */
  idleCam(dt) { this.idleT += dt; const p = this.a.pos, cam = this.view.camera, small = this.view.w < 900, a = 0.02 + (this.reduced ? 0 : Math.sin(this.idleT * 0.13) * 0.16), r = small ? 3.3 : 2.65; cam.up.set(0, 1, 0); cam.position.set(p.x + Math.sin(a) * r, 1.28 + (this.reduced ? 0 : Math.sin(this.idleT * 0.09) * 0.07), p.z + Math.cos(a) * r); cam.lookAt(p.x, 1.31, p.z); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); } this.a.model.visible = true; this.a.camInit = false; }
  introCam(dt) { this.introT += dt; const k = smooth(0, 3, this.introT), a = this.a, cam = this.view.camera; a.camera(cam, dt); if (k < 1 && !this.reduced) { const P = cam.position.clone(), Q = cam.quaternion.clone(), t = lerp(2.75, 0, k), r = lerp(2.3, 2.6, k); cam.position.set(a.pos.x + Math.sin(t) * r, lerp(0.75, P.y, k), a.pos.z + Math.cos(t) * r); cam.lookAt(a.pos.x, lerp(1.35, 1.5, k), a.pos.z); const e = smooth(0.7, 1, k); cam.position.lerp(P, e); cam.quaternion.slerp(Q, e); a.model.visible = true; } if (this.introT > 3 || this.reduced) { this.setState("play"); if (!this.told) { this.told = true; this.help(); } } }
  finaleCam(dt) { this.finT = (this.finT || 0) + dt; const a = this.a, cam = this.view.camera, t = this.finT; a.yaw += turn(a.yaw, 0) * (1 - Math.exp(-2 * dt)); a.pitch = damp(a.pitch, 0.02, 2, dt); a.camera(cam, dt); const k = smooth(0.6, 4.4, t), w = this.reduced ? 0 : Math.sin(t * 0.13) * 0.35, G = new T.Vector3(2.3 + w, 1.15, -98.4), L = new T.Vector3(this.view.w > 900 && this.state !== "finale" ? 0.5 : 0, 1.75, -107.6); if (k > 0) { const Q = cam.quaternion.clone(); cam.position.lerp(G, k); const m = new T.Matrix4().lookAt(cam.position, L, new T.Vector3(0, 1, 0)); cam.quaternion.copy(Q.slerp(new T.Quaternion().setFromRotationMatrix(m), k)); a.model.visible = true; } const fov = this.view.w < 700 ? 62 : 48; cam.fov = damp(cam.fov, fov, 2, dt); cam.updateProjectionMatrix(); if (t > 4.2 && !this.asked) { this.asked = true; this.talking = true; this.ask(); } }

  finale() { this.done = true; this.finT = 0; this.asked = false; this.toast(null); this.prompt(null); this.unlock(); this.setState("finale"); this.sound.tone([[110, 0.4], [138.6, 0.4], [164.8, 0.9]], "sine", 0.12); }
  ask() { const e = this.el.talk; delete e.dataset.info; e.hidden = false; e.innerHTML = `<p class="oy-eyebrow">AI core</p><h3>You've reached the end of the building. Are you interested in what I'm working on right now?</h3><div class="oy-row oy-end"><button class="oy-btn" type="button" data-talk="n">No <kbd>N</kbd></button><button class="oy-btn is-main" type="button" data-talk="y">Yes <kbd>Y</kbd></button></div>`; e.querySelector(".is-main").focus({ preventScroll: true }); }
  answer(a) { const e = this.el.talk, L = this.S.links || {}; if (e.hidden) return; if (a === "y" && !e.dataset.info) { e.dataset.info = 1; e.innerHTML = `<p class="oy-eyebrow">Currently</p><h3>What I'm working on now</h3><ul class="oy-now"><li><b>Security research</b> on multiple products used in OT and industrial control environments.</li><li><b>Red teaming:</b> working toward CRTO and CRTL.</li><li><b>Malware development:</b> training with Maldev Academy.</li></ul><div class="oy-row oy-end">${L.linkedin ? `<a class="oy-btn" href="${esc(L.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ""}${L.email ? `<a class="oy-btn" href="${esc(L.email)}">Get in touch</a>` : ""}<button class="oy-btn is-main" type="button" data-talk="done">See my results</button></div>`; e.querySelector(".is-main").focus({ preventScroll: true }); return; } delete e.dataset.info; e.hidden = true; this.talking = false; this.report(); }
  report() {
    this.setState("report"); const n = this.stops.length, f = this.found.size, k = f / n, clean = this.traced === 0; let rank = RANKS[0][1]; for (const [a, r] of RANKS) if (k >= a) rank = r; if (k === 1 && clean) rank = "Ghost"; const bonus = (clean ? 1500 : 0) + (k === 1 ? 2500 : 0), total = this.score + bonus, best = Math.max(total, store.get().best3 || 0); store.set({ best3: best }); const L = this.S.links || {}, e = this.el.report;
    e.innerHTML = `<p class="oy-eyebrow">Engagement report</p><h3>${esc(rank)}</h3><dl><div><dt>Records unlocked</dt><dd>${f} of ${n}</dd></div><div><dt>Rooms entered</dt><dd>${this.visited.size - 1} of ${Object.keys(ZONES).length - 1}</dd></div><div><dt>Time inside</dt><dd>${clock(this.runTime)}</dd></div><div><dt>Times traced</dt><dd>${this.traced}${clean ? " (undetected)" : ""}</dd></div><div><dt>Score</dt><dd>${total.toLocaleString("en-GB")}</dd></div><div><dt>Personal best</dt><dd>${best.toLocaleString("en-GB")}</dd></div></dl>
      <p>This break-in was fiction. The person behind it does the real thing for a living, with written permission.</p><div class="oy-row">${L.email ? `<a class="oy-btn is-main" href="${esc(L.email)}">Email me</a>` : ""}${L.linkedin ? `<a class="oy-btn" href="${esc(L.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ""}${L.github ? `<a class="oy-btn" href="${esc(L.github)}" target="_blank" rel="noopener">GitHub</a>` : ""}</div><div class="oy-row"><button class="oy-btn" type="button" data-act="again">Play again</button><button class="oy-btn" type="button" data-act="index">All records</button><button class="oy-btn" type="button" data-act="exit">Back to the site</button></div>`; e.hidden = false; e.querySelector(".oy-btn").focus({ preventScroll: true });
  }

  /* ---------- interface ---------- */
  ui() {
    const u = document.createElement("div"); u.className = "oy-ui"; u.innerHTML = `
      <div class="oy-hud" aria-hidden="true">
        <div class="oy-tl"><div class="oy-goal"><span>Objective</span><b data-e="goal"></b></div><div class="oy-trace" data-e="trace"><span>Trace</span><i><b data-e="traceBar"></b></i></div></div>
        <div class="oy-mark" data-e="mark"><i></i><span data-e="dist"></span></div>
        <div class="oy-cap" data-e="cap"></div><div class="oy-notes" data-e="notes"></div>
        <div class="oy-map"><canvas data-e="map" width="240" height="400"></canvas><div class="oy-found"><b data-e="found">0</b><span data-e="total"></span></div></div>
      </div>
      <div class="oy-hack oy-glass" data-e="hack" hidden><b data-e="hackT"></b><div class="oy-track"><i data-e="hackZ"></i><u data-e="hackM"></u></div><div class="oy-hf"><span data-e="hackH"></span><div data-e="pins"></div></div></div>
      <button type="button" class="oy-prompt" data-e="prompt" data-act="use" hidden></button>
      <div class="oy-top"><button type="button" data-act="index">Portfolio <kbd>Tab</kbd></button><button type="button" data-act="tour" data-e="tour" aria-pressed="false">Guided tour <kbd>T</kbd></button><button type="button" data-act="pause">Menu <kbd>Esc</kbd></button></div>
      <button type="button" class="oy-toast" data-e="toast" data-act="open" hidden></button>
      <div class="oy-help" data-e="help" hidden></div>
      <div class="oy-pad" data-e="pad" role="group" aria-label="Walk"><i data-d="u"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7l7 9H5z"/></svg></i><i data-d="l"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7l7 9H5z"/></svg></i><i data-d="r"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7l7 9H5z"/></svg></i><i data-d="d"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7l7 9H5z"/></svg></i><button type="button" data-e="run" data-run aria-pressed="false">Run</button></div>
      <div class="oy-turn" role="group" aria-label="Turn the camera"><button type="button" data-turn="-1" aria-label="Turn the camera left"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5a7 7 0 0 1 14 0"/><path d="M14.6 13.2l3.9 3.8 3.4-4.2"/></svg></button><button type="button" data-turn="1" aria-label="Turn the camera right"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5a7 7 0 0 1 14 0"/><path d="M14.6 13.2l3.9 3.8 3.4-4.2"/></svg></button></div>
      <button type="button" class="oy-e" data-e="use" aria-label="Open or hack">E</button>
      <aside class="oy-panel oy-glass" data-e="panel" role="dialog" aria-label="Portfolio record" hidden></aside>
      <div class="oy-index oy-glass" data-e="index" role="dialog" aria-label="All portfolio records" hidden></div>
      <div class="oy-reader" data-e="reader" role="dialog" aria-label="Article" hidden></div>
      <div class="oy-card oy-glass" data-e="pause" role="dialog" aria-label="Game menu" hidden></div>
      <div class="oy-card oy-low oy-glass" data-e="talk" role="dialog" aria-label="Message from the AI core" hidden></div>
      <div class="oy-card oy-report oy-glass" data-e="report" role="dialog" aria-label="Engagement report" hidden></div>
      <div class="oy-live" data-e="live" aria-live="polite"></div>`;
    this.root.appendChild(u); this.el = {}; u.querySelectorAll("[data-e]").forEach((e) => { this.el[e.dataset.e] = e; });
    u.addEventListener("click", (e) => { const b = e.target.closest("[data-act],[data-talk],[data-read],[data-stop],[data-go],[data-q]"); if (!b) return; const d = b.dataset; this.sound.click(); if (d.act) this.act(d.act); else if (d.talk) this.answer(d.talk); else if (d.read) this.read(d.read); else if (d.stop) this.panel(this.stops[+d.stop]); else if (d.go) this.travel(this.stops[+d.go]); else if (d.q) { store.set({ quality: d.q }); location.reload(); } });
    this.el.hack.addEventListener("pointerdown", (e) => { e.preventDefault(); this.tap(); });
    this.el.total.innerHTML = `of ${this.stops.length}<i> records</i>`; if (this.isTouch) this.root.classList.add("is-touch"); this.plan2d();
  }
  plan2d() { // floor plan, drawn once; the visitor and the open records go on top
    const s = this.mapS = 2.98, c = this.mapC = document.createElement("canvas"); c.width = 240; c.height = 400; const x = c.getContext("2d"); this.mapXY = (a, b) => [120 + a * s, 356 - b * s]; for (const z of this.b.level.zone) { if (z.id === "outside") continue; const [a, b] = this.mapXY(z.b[0], z.b[3]); x.fillStyle = "rgba(255,255,255,.13)"; x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 1.5; x.fillRect(a, b, (z.b[2] - z.b[0]) * s, (z.b[3] - z.b[1]) * s); x.strokeRect(a, b, (z.b[2] - z.b[0]) * s, (z.b[3] - z.b[1]) * s); }
  }
  map() { const x = this.el.map.getContext("2d"), p = this.a.pos; x.clearRect(0, 0, 240, 400); x.drawImage(this.mapC, 0, 0); for (const i of this.screens.live) { const [a, b] = this.mapXY(i.pos.x + i.n.x * 0.6, -i.pos.z - i.n.z * 0.6); x.fillStyle = i.open ? KINDS[i.s.kind][1] : "rgba(255,255,255,.55)"; x.fillRect(a - 2.5, b - 2.5, 5, 5); } const v = this.marker(), [g, h] = this.mapXY(v.x, -v.z); x.strokeStyle = "#f0b35a"; x.lineWidth = 2; x.beginPath(); x.arc(g, h, 6, 0, 7); x.stroke(); const [a, b] = this.mapXY(p.x, -p.z); x.save(); x.translate(a, b); x.rotate(-this.a.yaw); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.fill(); x.restore(); }
  hud(force) {
    if (!this.el || !this.view.w) return; const e = this.el, set = (k, v) => { if (this["_" + k] !== v || force) { this["_" + k] = v; e[k].textContent = v; } }; set("found", String(this.found.size)); e.traceBar.style.transform = `scaleX(${this.trace.toFixed(3)})`; const hot = this.trace > 0.02; if (hot !== this._hot) { this._hot = hot; e.trace.classList.toggle("on", hot); } e.trace.classList.toggle("lit", !!this.lit);
    if (this.state !== "play") return; if (!((this.fr = (this.fr || 0) + 1) % 3)) this.map(); const v = this.marker(), d = Math.hypot(v.x - this.a.pos.x, v.z - this.a.pos.z), q = v.clone().project(this.view.camera), on = q.z < 1 && Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.9 && d > 1.6 && !this.hack; e.mark.style.opacity = on ? 1 : 0; if (on) { e.mark.style.transform = `translate(${((q.x * 0.5 + 0.5) * this.view.w).toFixed(1)}px, ${((0.5 - q.y * 0.5) * this.view.h).toFixed(1)}px)`; set("dist", Math.round(d) + " m"); }
  }
  prompt(t) { this.el.use.classList.toggle("on", !!t && !this.tour); const id = t ? (t.key ? "k" + t.key : t.wall ? "wall" : "t" + t.tv.s.id) : ""; const e = this.el.prompt; if (id && !e.hidden && id === this._p) return; if (!id) { if (!e.hidden) e.hidden = true; this._p = ""; return; } if (this.tour) { e.hidden = true; return; } this._p = id; e.innerHTML = `${this.isTouch ? "" : "<kbd>E</kbd> "}${esc(t.key ? KEYS[t.key].verb : t.wall ? "Read the advisory" : "Open the record")}`; e.hidden = false; }
  say(t) { this.el.live.textContent = t; }
  note(a, b, k = "") { const n = document.createElement("div"); n.className = "oy-n " + k; n.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; this.el.notes.prepend(n); while (this.el.notes.children.length > 2) this.el.notes.lastChild.remove(); setTimeout(() => n.remove(), 3400); }
  caption(z) { const e = this.el.cap; e.innerHTML = `<b>${esc(z.name)}</b><i>${esc(z.line)}</i>`; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); }
  toast(s) { const e = this.el.toast; clearTimeout(this.tt); if (!s) { e.hidden = true; return; } if (this.isTouch) { this.el.cap.classList.remove("on"); this.el.help.hidden = true; } this.last = s; const [l, c] = KINDS[s.kind]; e.style.setProperty("--c", c); e.innerHTML = `<span class="oy-eyebrow">Access granted: ${esc(l)}</span><b>${esc(s.title)}</b>${this.tour && !this.isTouch ? "<em><kbd>E</kbd> Open the record</em>" : ""}`; e.hidden = false; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); this.tt = setTimeout(() => { e.hidden = true; }, 4200); }
  help() { const e = this.el.help; e.innerHTML = this.isTouch ? "Drag on the screen or hold the round arrows to turn the camera. Press E to hack a lock or open a screen." : "<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span><span>Mouse to look</span><span><kbd>Shift</kbd> run</span><span><kbd>E</kbd> hack, open</span><span><kbd>Tab</kbd> portfolio</span><span><kbd>T</kbd> guided tour</span>"; e.hidden = false; setTimeout(() => { e.hidden = true; if (this.isTouch && !this.looked && this.state === "play" && !this.hack) this.note("Turn the camera", "Drag on the screen or hold a round arrow"); }, 9000); }
  setTour(v) { this.tour = v; this.plan = null; if (v) { this.toured = new Set(this.screens.live.filter((i) => i.open)); this.unlock(); } else this.lock(); this.el.tour.setAttribute("aria-pressed", String(v)); this.note(v ? "Guided tour on" : "Guided tour off", v ? "Move at any time to take over" : "You have control"); }

  hold() { if (this.going) return; if (this.state === "intro") { this.introT = 9; this.state = "play"; this.root.dataset.state = "play"; } if (this.state === "play") { this.back = "play"; this.setState("held"); this.sound.hush(true); this.keys.clear(); this.stick.on = false; this.spin = 0; this.unlock(); } else if (this.state === "report") { this.back = "report"; this.el.report.hidden = true; this.setState("held"); } }
  resume() { for (const k of ["panel", "pause", "index", "reader"]) this.el[k].hidden = true; if (this.state === "held") { this.setState(this.back || "play"); if (this.back === "report") this.el.report.hidden = false; else this.lock(); this.sound.hush(false); this.canvas.focus({ preventScroll: true }); } }
  panel(s) {
    if (!s) return; this.hold(); this.el.index.hidden = true; this.el.pause.hidden = true; const e = this.el.panel, [l, c] = KINDS[s.kind]; this.cur = s; e.style.setProperty("--c", c); const n = this.stops.length; e.innerHTML = `<div class="oy-scroll"><p class="oy-eyebrow">${esc(l)}</p><h3>${esc(s.title)}</h3><p class="oy-sub">${esc(s.sub)}${s.place ? `<br>${esc(s.place)}` : ""}</p><p class="oy-meta">${esc(s.meta)}</p>${s.html()}</div><footer>${s.wall ? "" : `<button class="oy-btn" type="button" data-stop="${(s.i + n - 1) % n}" aria-label="Previous record">Previous</button><button class="oy-btn" type="button" data-stop="${(s.i + 1) % n}" aria-label="Next record">Next</button>`}<button class="oy-btn is-main" type="button" data-act="resume">${this.back === "report" ? "Close" : "Keep going"}</button></footer>`; e.hidden = false; e.querySelector(".is-main").focus({ preventScroll: true });
  }
  // four plain columns: education, experience, everything written, certifications
  index() {
    this.hold(); this.el.panel.hidden = this.el.pause.hidden = true; const e = this.el.index, tvs = this.screens.live.map((i) => i.s), go = (s) => (s && tvs.includes(s) ? `<button type="button" class="go" data-go="${s.i}">Go there</button>` : "");
    const list = (kind) => this.stops.filter((s) => s.kind === kind).sort((a, b) => (b.t || 0) - (a.t || 0)).map((s) => `<li><button type="button" data-stop="${s.i}"><b>${esc(s.title)}</b><span>${esc(s.sub.replace(/\.$/, ""))}, ${esc(s.meta)}</span></button>${go(s)}</li>`).join("");
    // a post opens as an article. Its place in the building is its own television, or the one in the lab that lists the blog
    const month = (d) => { const t = new Date(d); return isNaN(t) ? "" : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }, texts = [["blog", "Blog", this.S.posts], ["research", "Research", this.S.research]].flatMap(([k, name, L]) => (L || []).filter((x) => x.body).map((x) => ({ k, name, x })));
    texts.sort((a, b) => String(b.x.date).localeCompare(String(a.x.date))); const written = texts.map(({ k, name, x }) => `<li><i class="oy-tag is-${k}" aria-hidden="true">${name[0]}</i><button type="button" data-read="${k}/${esc(x.slug)}"><b>${esc(x.title)}</b><span>${name}, ${month(x.date)}</span></button>${go(this.stops.find((s) => (k === "blog" ? s.kind === "notes" : s.slug === x.slug)))}</li>`).join("") || "<li>Posts are still loading. Open this again in a moment.</li>";
    e.innerHTML = `<header><h3>Portfolio</h3><p>Open an entry to read it, or go to its screen in the building.</p><button class="oy-btn is-main" type="button" data-act="resume">Back</button></header><div class="oy-scroll oy-groups">${[["Education", list("edu")], ["Experience", list("work")], ["Blogs &amp; Research", written], ["Certifications", list("cert")]].map(([t, L]) => `<section><h4>${t}</h4><ul>${L}</ul></section>`).join("")}</div>`; e.hidden = false; e.querySelector(".is-main").focus({ preventScroll: true });
  }
  menu() { this.hold(); this.el.panel.hidden = this.el.index.hidden = true; const e = this.el.pause, m = !!store.get().mute; e.innerHTML = `<p class="oy-eyebrow">Paused</p><h3>Cyber Odyssey</h3><div class="oy-menu"><button class="oy-btn is-main" type="button" data-act="resume">Continue</button><button class="oy-btn" type="button" data-act="index">Portfolio</button><button class="oy-btn" type="button" data-act="again">Start over</button><button class="oy-btn" type="button" data-act="mute">${m ? "Turn sound on" : "Turn sound off"}</button><button class="oy-btn" type="button" data-act="full">Full screen</button><button class="oy-btn" type="button" data-act="exit">Back to the site</button></div><p class="oy-meta">Graphics (reloads the page)</p><div class="oy-row">${Object.keys(QUALITY).map((q) => `<button class="oy-btn${q === this.qn ? " is-on" : ""}" type="button" data-q="${q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join("")}</div><p class="oy-meta">Character by Microsoft Rocketbox, MIT. <a href="assets/odyssey/credits.txt" target="_blank" rel="noopener">All credits</a></p>`; e.hidden = false; e.querySelector(".is-main").focus({ preventScroll: true }); }
  read(path) { const [k, slug] = path.split("/"), p = (k === "blog" ? this.S.posts : this.S.research || []).find((x) => x.slug === slug), e = this.el.reader; e.innerHTML = `<div class="oy-bar"><button class="oy-btn is-main" type="button" data-act="unread">${this.el.index.hidden ? "Back to the game" : "Back to the portfolio"}</button><a class="oy-btn" href="#${esc(path)}" target="_blank" rel="noopener">Open as a page</a></div><article class="article">${p && p.body ? `<h1>${esc(p.title)}</h1>${p.body}` : `<h1>This write-up is still loading</h1><p>Close it and try again in a moment.</p>`}</article>`; e.hidden = false; e.scrollTop = 0; window.SITE_UI?.inlineSvgImages(e); e.querySelector(".is-main").focus({ preventScroll: true }); }
  travel(s) { // straight to a screen, with every door on the way open
    const it = this.screens.live.find((i) => i.s === s); if (!it) return; if (this.going) return; this.going = true; this.endHack(false); this.toast(null); this.closeAll(); this.asked = true; this.keys.clear(); this.fadeTo = 1; const main = ROUTE.includes(it.zone) ? it.zone : "hall", need = { lobby: 1, hall: 1, office: 2, server: 3, ot: 5, core: 6 }[main] || 0;
    // the picture is dark first, and only then does the visitor move: until then the view stays where it is
    this.goT = setTimeout(() => { this.going = false; this.talking = false; this.done = false; this.back = "play"; if (this.state === "held") this.resume(); else { this.setState("play"); this.lock(); this.canvas.focus({ preventScroll: true }); } this.plan = null; if (this.tour) this.setTour(false); KEYLIST.slice(0, need).forEach((k) => { if (!this.open.has(k)) this.unlockKey(k); }); const e = this.b.path(it.stand.x, -it.stand.z, it.stand.x, -it.stand.z)[0] || [it.stand.x, -it.stand.z]; this.a.place(e[0], e[1], Math.atan2(it.n.x, it.n.z)); this.trace = 0; this.stun = 0; this.fadeTo = 0; this.snap = true; }, 420);
  }
  act(a) {
    if (a === "resume") this.resume(); else if (a === "index") this.index(); else if (a === "pause") this.menu(); else if (a === "use") this.press("e"); else if (a === "open") { this.toast(null); this.panel(this.last); } else if (a === "tour") this.setTour(!this.tour); else if (a === "exit") this.exit(); else if (a === "unread") { this.el.reader.hidden = true; (this.el.index.hidden ? this.el.panel : this.el.index).querySelector("button")?.focus({ preventScroll: true }); } else if (a === "again") { this.closeAll(); this.state = "play"; this.toured = null; this.sound.hush(false); this.start(this.tour); } else if (a === "mute") { const m = !store.get().mute; store.set({ mute: m }); this.sound.mute(m); if (!this.el.pause.hidden) this.menu(); } else if (a === "full") { if (document.fullscreenElement) document.exitFullscreen(); else this.root.requestFullscreen?.().catch(() => {}); }
  }
  press(k) {
    const E = this.el; if (this.going) return true; if (!E.reader.hidden) { if (k === "escape" || k === "e") this.act("unread"); return true; }
    if (!E.talk.hidden && E.index.hidden && E.panel.hidden) { if (k === "y") this.answer("y"); else if (k === "n" || k === "escape") this.answer("n"); return k === "y" || k === "n"; }
    if (this.state === "held") { if (k === "escape" || (k === "e" && !E.panel.hidden)) { this.resume(); return true; } return false; }
    if (k === "escape") { if (this.state === "report") this.exit(); else if (this.state === "play") this.menu(); else if (this.state === "intro") this.introT = 9; return true; }
    if (this.state !== "play") return false; if (k === "e" || k === " ") { if (this.hack) this.tap(); else if (this.at?.key) this.use(this.at.key); else if (k === "e") { const s = this.at?.tv ? this.at.tv.s : this.last && !E.toast.hidden ? this.last : null; if (s) { this.toast(null); this.panel(s); } } } else if (k === "tab") this.index(); else if (k === "c") this.a.side = -this.a.side; else if (k === "t") this.setTour(!this.tour); else if (k === "m") this.act("mute"); else if (k === "f") this.act("full"); else return false; return true;
  }
  input() {
    const G = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"], c = this.canvas, a = this.a, look = (x, y, k) => { a.yaw -= x * k; a.pitch = clamp(a.pitch + y * k * 0.8, -0.55, 0.9); this.lookT = 0; };
    addEventListener("keydown", (e) => { if (!this.live() || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (G.includes(k) && ["play", "intro", "finale"].includes(this.state)) { this.keys.add(k); e.preventDefault(); return; } if (e.repeat) return; if (this.press(k)) e.preventDefault(); }); addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase())); addEventListener("blur", () => { this.keys.clear(); if (this.state === "play") this.menu(); }); document.addEventListener("visibilitychange", () => { if (document.hidden && this.state === "play") this.menu(); });
    addEventListener("popstate", () => { if (this.live()) { this.pushed = false; this.exit(true); } });
    // Escape releases the mouse before the page sees the key, so the release itself opens the menu
    document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement === c) return; if (this.freeing) { this.freeing = false; return; } if (this.state === "play") this.menu(); });
    document.addEventListener("mousemove", (e) => { if (document.pointerLockElement === c && this.state === "play" && !this.tour) look(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), 0.0024); });
    // dragging looks around. On a touch screen walking is done with the arrow pad.
    const pt = new Map(), st = this.stick, pad = this.el.pad; c.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") this.touch(); if (this.state !== "play") return; if (this.hack) { this.tap(); return; } if (e.pointerType === "touch") return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch (x) {} if (e.pointerType === "mouse") this.lock(); });
    c.addEventListener("pointermove", (e) => { const p = pt.get(e.pointerId); if (!p || document.pointerLockElement === c) return; look(e.clientX - p.x, e.clientY - p.y, 0.0056); p.x = e.clientX; p.y = e.clientY; });
    for (const k of ["pointerup", "pointercancel"]) c.addEventListener(k, (e) => pt.delete(e.pointerId));
    // a finger anywhere on the picture turns the camera, also over a prompt and while the other thumb walks. These are touch events, because
    // Safari on the iPhone only leaves a gesture alone (no scrolling, zooming or text selection) when they are cancelled.
    const fingers = new Map(), ours = ".oy-pad, .oy-e, .oy-turn, .oy-top, .oy-panel, .oy-index, .oy-reader, .oy-card", on = (k, f) => this.root.addEventListener(k, f, { passive: false }), playing = () => ["play", "intro"].includes(this.state);
    on("touchstart", (e) => { this.touch(); if (!playing()) return; const live = new Set([...e.touches].map((t) => t.identifier)); for (const k of fingers.keys()) if (!live.has(k)) fingers.delete(k); if (e.target.closest(ours)) return; for (const t of e.changedTouches) fingers.set(t.identifier, { x: t.clientX, y: t.clientY, way: 0 }); if (!e.target.closest("button")) e.preventDefault(); });
    on("touchmove", (e) => { if (!playing()) return; for (const t of e.changedTouches) { const f = fingers.get(t.identifier); if (!f) continue; const dx = t.clientX - f.x, dy = t.clientY - f.y; f.x = t.clientX; f.y = t.clientY; f.way += Math.hypot(dx, dy); if (this.hack || this.state !== "play") continue; look(dx, dy, 0.0078); if (f.way > 24) this.looked = true; } if (e.cancelable) e.preventDefault(); });
    for (const k of ["touchend", "touchcancel"]) on(k, (e) => { for (const t of e.changedTouches) { const f = fingers.get(t.identifier); fingers.delete(t.identifier); if (f && f.way > 12 && e.cancelable) e.preventDefault(); } }); // a swipe that began on a prompt is not a tap
    on("gesturestart", (e) => { if (playing()) e.preventDefault(); });
    // the round arrows turn the camera for as long as they are held
    for (const b of this.root.querySelectorAll(".oy-turn button")) { let id = null; const stop = (e) => { if (e.pointerId !== id) return; id = null; this.spin = 0; b.classList.remove("on"); }; b.addEventListener("pointerdown", (e) => { if (this.state !== "play" || id !== null && this.spin) return; id = e.pointerId; try { b.setPointerCapture(id); } catch (x) {} this.spin = +b.dataset.turn; b.classList.add("on"); }); for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(k, stop); b.addEventListener("click", (e) => { if (!e.detail && this.state === "play") look(-b.dataset.turn * 45, 0, -0.0078); }); }
    for (const b of [pad, this.root.querySelector(".oy-turn")]) b.addEventListener("touchstart", (e) => { if (playing()) e.preventDefault(); }, { passive: false });
    // the pad: eight directions, and a thumb can slide from one arrow to the next. The middle switches running on and off.
    let id = null; const steer = (e) => { const b = pad.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = 0.5 - (e.clientY - b.top) / b.height, l = Math.hypot(x, y); if (l < 0.17) { st.x = st.y = 0; } else { const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4); st.x = Math.round(Math.cos(a) * 100) / 100; st.y = Math.round(Math.sin(a) * 100) / 100; } st.on = true; show(); };
    const show = () => { const on = { u: st.y > 0.3, d: st.y < -0.3, l: st.x < -0.3, r: st.x > 0.3 }; for (const b of pad.querySelectorAll("[data-d]")) b.classList.toggle("on", !!on[b.dataset.d]); };
    // E for a thumb: it also works while the other thumb is walking, and stops the lock's marker the moment it is touched
    const use = this.el.use; let eid = null; const press = () => { if (this.state !== "play") return; const had = this.at || (this.last && !this.el.toast.hidden); this.press("e"); if (!had) this.note("Nothing to open here", "Walk up to a screen or a lock"); };
    use.addEventListener("pointerdown", (e) => { if (this.state !== "play") return; if (this.hack) { this.tap(); return; } eid = e.pointerId; });
    use.addEventListener("pointerup", (e) => { if (e.pointerId !== eid) return; eid = null; const b = use.getBoundingClientRect(); if (e.clientX > b.left - 12 && e.clientX < b.right + 12 && e.clientY > b.top - 12 && e.clientY < b.bottom + 12) press(); });
    use.addEventListener("pointercancel", () => { eid = null; }); use.addEventListener("touchend", (e) => e.preventDefault(), { passive: false }); use.addEventListener("click", (e) => { if (!e.detail) press(); });
    pad.addEventListener("pointerdown", (e) => { e.preventDefault(); if (this.state !== "play" || id !== null) return; if (e.target.closest("[data-run]")) { this.padRun = !this.padRun; this.el.run.setAttribute("aria-pressed", String(this.padRun)); this.sound.click(); return; } id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) {} steer(e); });
    pad.addEventListener("pointermove", (e) => { if (e.pointerId === id && this.state === "play") steer(e); });
    for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(k, (e) => { if (e.pointerId !== id) return; id = null; st.on = false; st.x = st.y = 0; show(); }); this.root.addEventListener("contextmenu", (e) => { if (e.target === c) e.preventDefault(); });
  }
}
