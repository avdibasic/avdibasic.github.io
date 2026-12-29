// Everything in the building that moves on its own: security cameras, robot
// arms and conveyors, the light curtain, keypads and the machine in the core.
import * as T from "../vendor/three.min.js";
import { U, clamp, damp, lerp, smooth, turn } from "./shared.js?v=50";

const RAD = Math.PI / 180, L1 = 1.15, L2 = 1.05, ARM = 1.35, SPEED = 0.42, CYCLE = 9, GAP = (SPEED * CYCLE) / 2;

export class Machines {
  constructor(building, gltf) {
    this.b = building; this.src = {}; gltf.scene.traverse((o) => { if (o.name) this.src[o.name] = o; }); this.mats = new Map(); this.t = 0;
    this.cams = []; this.arms = []; this.pads = {};
  }
  // a clone of a named part, lit by the room it stands in
  make(name, zone) {
    const g = this.src[name].clone(true); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.traverse((o) => { if (!o.isMesh) return; const k = o.material.name + zone; if (!this.mats.has(k)) { const m = this.b.material(o.material.name, null, false); if (m.isMeshStandardMaterial) { m.envMap = this.b.zones[zone].env; m.envMapIntensity = 1.1; } this.mats.set(k, m); } o.material = this.mats.get(k); if (o.material.transparent) o.layers.set(1); o.castShadow = o.receiveShadow = false; }); return g;
  }
  put(o, zone, p, r = 0) { o.position.set(p[0], p[2], -p[1]); o.rotation.y = r * RAD; this.b.zones[zone].group.add(o); return o; }
  build() {
    const L = this.b.level; for (const c of L.cam) this.camera(c);
    for (const k of L.key) { if (k.id === "console" || k.id === "hmi") continue; const z = k.id === "entry" ? "outside" : k.id === "office" ? "hall" : k.id === "server" ? "office" : "server", g = this.put(this.make("keypad", z), z, k.p, k.r), led = this.make("keyled", z), m = new T.MeshBasicMaterial({ color: 0xff3a26 }); led.traverse((o) => { if (o.isMesh) o.material = m; }); m.color.setRGB(2.4, 0.25, 0.14); g.add(led); this.pads[k.id] = m; }
    for (const a of L.label.filter((l) => l.k === "arm")) this.arm(a); this.belts(); this.curtain(); this.robot(L.robot);
  }
  granted(id) { this.pads[id]?.color.setRGB(0.2, 2.2, 0.9); }
  denied() { for (const k in this.pads) this.pads[k].color.setRGB(2.4, 0.25, 0.14); }

  /* ---------- security cameras ---------- */
  camera(c) {
    const g = this.put(this.make("campod", c.z), c.z, c.p, c.r), head = g.getObjectByName("camhead"), it = { c, g, head, zone: c.z, pos: new T.Vector3(c.p[0], c.p[2], -c.p[1]), dir: new T.Vector3(), seen: 0, ph: this.cams.length * 1.7 };
    head.rotation.order = "YXZ"; it.live = c.sw > 0; it.len = Math.min(8.5, c.p[2] / Math.sin(0.5) + 0.4); it.half = 0.23;
    if (it.live) { const h = it.len, q = new T.ConeGeometry(Math.tan(it.half) * h, h, 40, 1, true); q.translate(0, -h / 2, 0); q.rotateX(-Math.PI / 2); it.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Color(0.95, 0.55, 0.18) }, uL: { value: h }, uK: { value: 1 } },
      vertexShader: "varying vec3 vN, vV; varying float vD; void main(){ vD = length(position); vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform vec3 uC; uniform float uL, uK; varying vec3 vN, vV; varying float vD; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.4); float d = vD / uL; gl_FragColor = vec4(uC * e * (.05 + .16 * pow(1. - d, 2.)) * smoothstep(0., .06, d) * uK, 1.); }" });
      const m = new T.Mesh(q, it.mat); m.layers.set(1); m.renderOrder = 4; m.position.set(0, -0.055, 0.1); head.add(m);
      const s = new T.Mesh(new T.CircleGeometry(1, 40), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uC: it.mat.uniforms.uC, uK: it.mat.uniforms.uK }, vertexShader: "varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform vec3 uC; uniform float uK; varying vec2 vU; void main(){ float r = length(vU); gl_FragColor = vec4(uC * (smoothstep(1., .82, r) * .1 + smoothstep(.06, 0., abs(r - .95)) * .22) * uK, 1.); }" })); s.rotation.x = -Math.PI / 2; s.layers.set(1); s.renderOrder = 3; this.b.zones[c.z].group.add(s); it.spot = s; }
    this.cams.push(it);
  }
  watch(dt, p, on) { // returns true when a camera has the player in its cone
    let hit = false; const P = new T.Vector3(p.x, 1.1, p.z), tilt = 0.52; for (const c of this.cams) {
      const a = c.live ? Math.sin(this.t * 0.55 + c.ph) * c.c.sw * RAD * 1.15 : 0; c.head.rotation.set(tilt, a, 0); if (!c.live) continue; const yaw = c.c.r * RAD + a; c.dir.set(Math.sin(yaw) * Math.cos(tilt), -Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
      const far = c.pos.y / Math.sin(tilt), rr = Math.tan(c.half) * far; c.spot.position.set(c.pos.x + c.dir.x * far, 0.02, c.pos.z + c.dir.z * far); c.spot.scale.set(rr, rr / Math.sin(tilt), 1); c.spot.rotation.z = yaw; let see = false; if (on) { const v = P.clone().sub(c.pos), d = v.length(); if (d < c.len + 0.6 && v.dot(c.dir) / d > Math.cos(c.half * 1.02) && this.b.ray(c.pos.clone().addScaledVector(c.dir, 0.3), P) > 0.98) see = true; } c.seen = damp(c.seen, see ? 1 : 0, 9, dt); c.mat.uniforms.uC.value.setRGB(0.95 + c.seen * 0.8, 0.55 - c.seen * 0.4, 0.18 - c.seen * 0.08); c.mat.uniforms.uK.value = on === null ? 0.35 : 1; hit = hit || see;
    } return hit;
  }

  /* ---------- OT production hall ---------- */
  arm(l) {
    const g = this.make("arm0", "ot"); g.scale.setScalar(ARM); this.put(g, "ot", l.p, 0); const n = (k) => g.getObjectByName("arm" + k), a = { g, j: [0, 1, 2, 3, 4, 5].map(n), s: l.s, first: l.p[1] < 77, y: l.p[1], box: this.make("parcel", "ot"), left: this.make("parcel", "ot") };
    this.b.zones.ot.group.add(a.box, a.left); this.arms.push(a);
  }
  belts() { // two lines, every second box belongs to the first arm, the others to the second
    this.boxes = []; for (const s of [-1, 1]) for (let i = 0; i < Math.ceil(17.4 / GAP) + 1; i++) { const q = this.make("parcel", "ot"); this.b.zones.ot.group.add(q); this.boxes.push({ q, s, i }); }
  }
  reach(a, yaw, h, v) { const d = Math.min(Math.hypot(h, v), L1 + L2 - 0.02), e = Math.atan2(v, h), A = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), u = e + A, f = Math.atan2(v - L1 * Math.sin(u), h - L1 * Math.cos(u)), t = Math.PI / 2 - u; a.j[1].rotation.y = yaw; a.j[2].rotation.x = -t; a.j[3].rotation.x = f + t; a.j[4].rotation.x = -Math.PI / 2 - f; }
  line(dt) {
    // boxes: position along the belt is y = 68.6 + GAP * n + SPEED * time
    const run = SPEED * this.t, n0 = Math.floor(run / GAP), frac = run - n0 * GAP; for (const b of this.boxes) { const y = 68.6 + b.i * GAP + frac, id = b.i - n0, first = ((id % 2) + 2) % 2 === 0, stop = first ? this.arms[0].y : this.arms[1].y; b.q.visible = y < stop && y < 85.4; b.q.position.set(b.s * 5.6, 0.775, -y); }
    for (const a of this.arms) { // time since this arm last took a box
      const want = a.first ? 0 : 1; let ph = 1e9, y0 = a.y; for (let i = 0; i < 14; i++) { const id = i - n0; if (((id % 2) + 2) % 2 !== want) continue; const d = 68.6 + i * GAP + frac - y0; if (d >= 0 && d < 2 * GAP) ph = Math.min(ph, d / SPEED); } if (ph > CYCLE) ph = 0;
      const T0 = CYCLE, side = -a.s, belt = side * -Math.PI / 2, away = belt + side * 1.95, k = (u, v) => smooth(u, v, ph); let yaw, h = 1.93, v; const low = 0.36, high = 0.95;
      if (ph < 1) { yaw = belt; v = lerp(low, high, k(0.1, 1)); } else if (ph < 3) { yaw = lerp(belt, away, k(1, 3)); v = high; } else if (ph < 4.2) { yaw = away; v = lerp(high, low - 0.45, k(3, 4)); } else if (ph < 5.2) { yaw = away; v = lerp(low - 0.45, high, k(4.3, 5.2)); } else if (ph < 7.2) { yaw = lerp(away, belt, k(5.2, 7)); v = high; } else { yaw = belt; v = lerp(high, low, k(7.6, T0)); } h = lerp(1.93, 1.55, clamp((yaw - belt) / (away - belt), 0, 1)); this.reach(a, yaw, h, v);
      const held = ph < 4.2; a.g.updateMatrixWorld(true); const tip = a.j[5].localToWorld(new T.Vector3(0, 0.3, -0.04)); if (held) { a.box.visible = true; a.box.position.set(tip.x, tip.y - 0.3, tip.z); a.box.rotation.y = yaw - belt; a.drop = a.box.position.clone(); a.dr = a.box.rotation.y; a.left.visible = false; } else { a.box.visible = false; a.left.visible = !!a.drop; if (a.drop) { a.left.position.copy(a.drop); a.left.rotation.y = a.dr; } }
    }
  }
  curtain() { // red safety beams across the way to the core
    const g = new T.Group(); const m = this.beam = new T.MeshBasicMaterial({ color: new T.Color(3.2, 0.22, 0.12), transparent: true }); for (let i = 0; i < 9; i++) { const q = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 4.2, 6), m); q.rotation.z = Math.PI / 2; q.position.set(0, 0.25 + i * 0.24, -89.45); q.layers.set(1); g.add(q); } this.beams = g; this.b.zones.ot.group.add(g); this.gate = { on: true, c: [-2.2, 89.35, 2.2, 89.55, 0, 2.5] }; this.b.extra.push(this.gate);
  }
  setGate(on) { this.gate.on = on; }

  /* ---------- the AI core ---------- */
  robot(p) {
    const g = this.bot = this.make("bot_base", "core"); g.scale.setScalar(2.7); this.put(g, "core", p, 0); const n = (k) => g.getObjectByName(k); this.B = { torso: n("bot_torso"), head: n("bot_head"), eyes: n("bot_eyes"), aL: n("bot_armL"), aR: n("bot_armR"), fL: n("bot_foreL"), fR: n("bot_foreR") }; this.wake = 0; this.wakeTo = 0; this.B.ty = this.B.torso.position.y; this.look = 0; this.nod = 0;
    this.eyeM = []; const seen = new Map(); g.traverse((o) => { if (o.isMesh && o.material.name === "eye") { if (!seen.has(o.material)) { const m = o.material.clone(); m.userData.c = m.color.clone(); seen.set(o.material, m); this.eyeM.push(m); } o.material = seen.get(o.material); } });
    this.lamp = new T.PointLight(0xbfe6ff, 0, 9, 1.6); this.lamp.position.set(0, 4.2, -106.6); this.b.scene.add(this.lamp);
  }
  brain(dt, p, talk) {
    this.wake = damp(this.wake, this.wakeTo, 1.1, dt); const B = this.B, w = this.wake, t = this.t, a = Math.atan2(p.x - this.bot.position.x, p.z - this.bot.position.z), br = Math.sin(t * 1.1) * 0.006 * w; this.look = damp(this.look, clamp(turn(0, a), -0.9, 0.9) * w, 2.4, dt); this.nod = damp(this.nod, lerp(0.42, 0.24, w), 2, dt);
    B.torso.position.y = B.ty + br + (w - 1) * 0.03; B.torso.rotation.set(lerp(0.16, 0.05, w), this.look * 0.35, 0); B.head.rotation.set(this.nod + Math.sin(t * 0.7) * 0.015 * w, this.look * 0.65, Math.sin(t * 0.43) * 0.03 * w);
    const g = talk ? 1 : 0; this.gest = damp(this.gest || 0, g, 1.4, dt); const q = this.gest, s = Math.sin(t * 1.3) * 0.06 * q; B.aL.rotation.set(-0.1 * w - 0.5 * q + s, 0, 0.1 + 0.12 * w); B.aR.rotation.set(-0.1 * w - 0.5 * q - s, 0, -0.1 - 0.12 * w); B.fL.rotation.set(-0.25 * w - 0.75 * q, 0, 0); B.fR.rotation.set(-0.25 * w - 0.75 * q, 0, 0);
    const blink = Math.sin(t * 0.9) > 0.995 ? 0.1 : 1, e = (0.06 + 0.94 * w) * blink; for (const m of this.eyeM) m.color.copy(m.userData.c).multiplyScalar(e); this.lamp.intensity = 14 * w;
  }
  update(dt, p, o) {
    this.t += dt; const vis = this.b.visible; if (vis?.has("ot")) { this.line(dt); this.beams.visible = this.gate.on; this.beam.opacity = 0.75 + 0.2 * Math.sin(this.t * 9); } if (vis?.has("core")) this.brain(dt, p, o.talk); else this.lamp.intensity = 0; return this.watch(dt, p, o.watch);
  }
}
