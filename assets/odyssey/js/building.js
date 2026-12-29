// The building: baked rooms, their materials and reflections, doors, collision and signs.
// Level files use x = east, y = north, z = up. In the scene that is (x, z, -y).
import * as T from "../vendor/three.min.js";
import { U, BASE, clamp, damp } from "./shared.js?v=51";

const GAIN = { office: 1.4, jobs: 1.6, certs: 2, lab: 1.4, core: 1.3 };  // rooms that are lifted a little after baking
const LM_RANGE = 6;                       // brightest value stored in the light maps
const GLOSSY = /^(terrazzo|concfloor|rfloor|epoxy|corefloor|walnutfloor|asphalt)$/;
const FONT = `"Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`, MONO = `"Martian Mono", ui-monospace, Menlo, monospace`;

const IBL = `
  uniform vec3 uBoxA, uBoxB, uBoxC; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn;
  vec3 roomRadiance(vec3 viewDir, vec3 normal, float rough) {
    vec3 r = reflect(-viewDir, normal); r = normalize(mix(r, normal, rough * rough * rough * rough)); r = transformDirectionByInverseViewMatrix(r, viewMatrix);
    vec3 p = clamp(vWPos, uBoxA, uBoxB), a = (uBoxB - p) / r, b = (uBoxA - p) / r, m = max(a, b); float d = min(min(m.x, m.y), m.z);
    vec3 q = p + r * d - uBoxC;
    return textureLod(envMap, normalize(q), roughnessToMip(rough)).rgb * envMapIntensity;
  }`;
const MIRROR = `
  vec3 iblRadiance = roomRadiance(geometryViewDir, geometryNormal, material.roughness);
  #ifdef FLOOR
    if (uReflOn > .5 && vWPos.y < .02) {
      vec3 wn = transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix); vec4 h = uReflM * vec4(vWPos, 1.); vec2 uvr = h.xy / h.w + wn.xz * .055;
      float dist = length(vViewPosition); vec3 m = textureLod(uRefl, uvr, clamp(roughness * 9. - .6, 0., 5.)).rgb; iblRadiance = mix(iblRadiance, m, step(.6, wn.y));
    }
  #endif`;

export class Building {
  constructor(level, q) {
    this.level = level; this.q = q; this.zones = {}; this.group = new T.Group(); this.doors = []; this.tex = new Map(); this.loader = new T.TextureLoader(); this.pending = [];
    for (const z of level.zone) { const [x0, y0, x1, y1] = z.b; this.zones[z.id] = { ...z, box: new T.Box3(new T.Vector3(x0, 0, -y1), new T.Vector3(x1, z.h, -y0)), mats: [], cols: level.cols[z.id].map((c) => c) }; }
    this.links = { outside: ["lobby"], lobby: ["outside", "hall"], hall: ["lobby", "school", "jobs", "certs", "lab", "office"], office: ["hall", "server"], school: ["hall"], jobs: ["hall"], certs: ["hall"], lab: ["hall"], server: ["office", "ot"], ot: ["server", "core"], core: ["ot"] };
    this.between = { entry: ["outside", "lobby"], hall: ["lobby", "hall"], school: ["hall", "school"], jobs: ["hall", "jobs"], certs: ["hall", "certs"], lab: ["hall", "lab"], office: ["hall", "office"], server: ["office", "server"], ot: ["server", "ot"], core: ["ot", "core"] };
  }
  texture(name, srgb, repeat = true) {
    const k = name + srgb; if (this.tex.has(k)) return this.tex.get(k);
    let done; this.pending.push(new Promise((r) => { done = r; }));
    const t = this.loader.load(BASE + "textures/" + name + ".webp?v=51", done, undefined, done); if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = this.q.name === "low" ? 2 : 8; t.flipY = true; this.tex.set(k, t); return t;
  }
  material(name, zone, uv1) {
    const d = this.level.mats[name];
    if (d.e) { const m = new T.MeshBasicMaterial({ color: new T.Color(...d.e) }); m.name = name; return m; }
    if (d.emap) { const m = new T.MeshBasicMaterial({ map: this.texture(d.tex, true, false) }); m.color.setScalar(d.emap); m.name = name; return m; }
    const m = new T.MeshStandardMaterial({ color: new T.Color(...d.c), roughness: d.r, metalness: d.m }); m.name = name;
    if (d.tex) { m.map = this.texture(d.tex, true); if (d.n && (this.q.name !== "low" || GLOSSY.test(name))) { m.normalMap = this.texture(d.n, false); if (name === "asphalt") m.normalScale.set(0.7, 0.7); else if (name === "corefloor" || name === "epoxy") m.normalScale.set(0.2, 0.2); } }
    if (d.cut) { m.alphaTest = 0.42; m.side = d.fit ? T.DoubleSide : T.FrontSide; }
    if (d.a) { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; }
    if (d.et) { m.emissiveMap = this.texture(d.et, true); m.emissive.setScalar(d.ek); }
    const floor = GLOSSY.test(name) && this.q.refl, B = zone && { uBoxA: { value: zone.box.min }, uBoxB: { value: zone.box.max }, uBoxC: { value: zone.probe } }, s = d.s ? 1 / d.s : 1;
    if (uv1 && zone) { m.lightMap = zone.lm; m.lightMapIntensity = Math.PI * LM_RANGE * (GAIN[zone.id] || 1); }
    m.onBeforeCompile = (sh) => {
      if (B) Object.assign(sh.uniforms, B, { uRefl: U.uRefl, uReflM: U.uReflM, uReflOn: U.uReflOn }); sh.uniforms.uTime = U.uTime;
      if (B) sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWPos;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.)).xyz;");
      if (s !== 1) for (const k of ["vMapUv", "vNormalMapUv"]) sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n#ifdef USE_${k === "vMapUv" ? "MAP" : "NORMALMAP"}\n${k} *= ${s.toFixed(5)};\n#endif`);
      let f = sh.fragmentShader; if (B) f = f.replace("#include <lights_fragment_begin>", T.ShaderChunk.lights_fragment_begin.replace(/NUM_SPOT_LIGHTS > 0/g, "0 > 1").replace(/NUM_DIR_LIGHTS > 0/g, "0 > 1")); // the light is baked
      if (B) f = f.replace("#include <envmap_physical_pars_fragment>", "#include <envmap_physical_pars_fragment>\n#ifdef USE_ENVMAP" + IBL + "\n#endif")
        .replace("#include <lights_fragment_maps>", T.ShaderChunk.lights_fragment_maps.replace("irradiance += getIBLIrradiance( geometryNormal );", uv1 ? "" : "irradiance += getIBLIrradiance( geometryNormal );").replace("vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );", MIRROR));
      if (B) f = f.replace("#include <common>", "#include <common>\nvarying vec3 vWPos;");
      if (floor) f = "#define FLOOR\n" + f;
      if (name === "asphalt") f = f.replace("#include <roughnessmap_fragment>", `float pud = smoothstep(.5, .62, .5 + .28 * sin(vWPos.x * .73 + 1.3 * sin(vWPos.z * .41)) * sin(vWPos.z * .57 + 1.7) + .22 * sin(vWPos.x * 1.9 + vWPos.z * 1.3) * sin(vWPos.z * 2.3 - vWPos.x)); float roughnessFactor = mix(.42, .04, pud); diffuseColor.rgb *= mix(.75, .5, pud);`).replace("#include <normal_fragment_maps>", "vec3 flatN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, flatN, pud * .97));");
      else if (floor) f = f.replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * (.8 + .5 * (1. - dot(diffuseColor.rgb, vec3(.6))));");
      if (d.et) f = f.replace("#include <common>", "#include <common>\nuniform float uTime; float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n{ vec2 cell = floor(vEmissiveMapUv * vec2(220., 330.)) + floor(${B ? "vWPos.xz" : "vec2(1.)"} * 3.); float r = hs(cell); totalEmissiveRadiance *= mix(.25, 1.2, step(.35, hs(cell + floor(uTime * (1.5 + r * 6.) + r * 9.)))); }`);
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => [name === "asphalt", floor, !!d.et, !!B, uv1, s].join();
    return m;
  }
  async load(gltf, scene) {
    this.scene = scene; const g = await gltf.loadAsync(BASE + "models/building.glb?v=51"); const jobs = [];
    for (const z of Object.values(this.zones)) { let ok; jobs.push(new Promise((r) => { ok = r; })); z.lm = this.loader.load(BASE + "textures/lm/" + z.id + ".webp?v=51", ok, undefined, ok); z.lm.flipY = true; z.lm.colorSpace = T.SRGBColorSpace; z.lm.channel = 1; z.lm.generateMipmaps = false; z.lm.minFilter = T.LinearFilter; z.probe = z.box.getCenter(new T.Vector3()); z.probe.y = Math.min(z.h * 0.55, 3.2); if (z.id === "core") z.probe.z = -88; if (z.id === "outside") { z.probe.set(0, 2.2, 5.5); } }
    for (const n of [...g.scene.children]) {
      const z = this.zones[n.name]; if (!z) continue; // the model node carries its own scale, so it gets a clean parent
      z.group = new T.Group(); z.group.name = n.name; z.group.add(n);
      n.traverse((o) => { if (!o.isMesh) return; const mn = o.material.name; o.material = this.material(mn, z, !!o.geometry.attributes.uv1); z.mats.push(o.material); o.receiveShadow = false; if (o.material.transparent) { o.layers.set(1); o.renderOrder = 2; } if (GLOSSY.test(mn)) o.userData.noReflect = true; });
      this.group.add(z.group);
    }
    scene.add(this.group); await Promise.all(jobs); await Promise.all(this.pending); this.pending.length = 0;
  }
  // one reflection probe per room, taken from the finished light
  *probes(renderer, size) {
    const pm = new T.PMREMGenerator(renderer), rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: false }), cam = new T.CubeCamera(0.1, 200, rt); this.scene.add(cam); const on = U.uReflOn.value; U.uReflOn.value = 0;
    for (const z of Object.values(this.zones)) { for (const q of Object.values(this.zones)) q.group.visible = q === z; cam.position.copy(z.probe); cam.update(renderer, this.scene); z.env = pm.fromCubemap(rt.texture).texture; yield; }
    for (const z of Object.values(this.zones)) { z.group.visible = true; for (const m of z.mats) if (m.isMeshStandardMaterial) { m.envMap = z.env; m.envMapIntensity = 1; m.needsUpdate = true; } }
    U.uReflOn.value = on; this.scene.remove(cam); rt.dispose(); pm.dispose();
  }

  /* ---------- where am I ---------- */
  zoneAt(x, z, prev) { const y = -z; if (prev) { const [a, b, c, d] = this.zones[prev].b; if (x > a - 0.12 && x < c + 0.12 && y > b - 0.12 && y < d + 0.12) return prev; } for (const q of this.level.zone) { const [a, b, c, d] = q.b; if (x >= a - 0.12 && x <= c + 0.12 && y >= b - 0.12 && y <= d + 0.12) return q.id; } return prev || "outside"; }
  show(zones) { // draw only what an open door lets you see
    const vis = new Set(zones), stack = [...vis]; while (stack.length) { const z = stack.pop(); for (const d of this.doors) { if (d.open < 0.01) continue; const [a, b] = this.between[d.id]; const o = a === z ? b : b === z ? a : null; if (o && !vis.has(o)) { vis.add(o); stack.push(o); } } } for (const z of Object.values(this.zones)) z.group.visible = vis.has(z.id); this.visible = vis; return vis;
  }

  /* ---------- doors ---------- */
  addDoors(moving, env) {
    const L = this.level.door; for (const d of L) {
      const g = new T.Group(); g.position.set(d.p[0], 0, -d.p[1]); if (d.ax === 1) g.rotation.y = Math.PI / 2; const kind = d.id === "core" ? "door_vault" : "door_" + d.kind, leaves = [];
      if (d.kind === "swing") { const q = moving(kind); q.position.set(-d.w / 2, 0, 0.1); g.add(q); leaves.push(q); } else for (const s of [-1, 1]) { const q = moving(kind); if (s > 0) q.rotation.y = Math.PI; q.position.x = (s * d.w) / 4; q.userData.s = s; g.add(q); leaves.push(q); }
      this.scene.add(g); this.doors.push({ ...d, g, leaves, open: 0, want: 0, locked: !!d.lock });
    }
  }
  updateDoors(dt, p, sound, armed) {
    for (const d of this.doors) {
      const dx = p.x - d.p[0], dy = -p.z - d.p[1], along = d.ax ? dy : dx, across = d.ax ? dx : dy, near = Math.abs(along) < d.w / 2 + 0.5 && Math.abs(across) < (d.kind === "swing" ? 1.9 : d.kind === "heavy" ? 3 : 2.1);
      const want = !d.locked && armed && near ? 1 : d.open > 0.05 && Math.abs(across) < 0.75 && Math.abs(along) < d.w ? 1 : 0; if (want !== d.want) { d.want = want; if (sound) sound.door(d.kind); }
      const k = d.kind === "heavy" ? 1.5 : d.kind === "swing" ? 1.8 : 2.6; d.open = clamp(d.open + Math.sign(want - d.open) * dt * k, 0, 1); if (Math.abs(want - d.open) < dt * k) d.open = want;
      const e = d.open * d.open * (3 - 2 * d.open); if (d.kind === "swing") { d.leaves[0].rotation.y = e * 1.65; } else for (const q of d.leaves) q.position.x = q.userData.s * d.w * (0.25 + 0.49 * e);
      d.g.visible = d.kind === "swing" || d.open < 0.995 || true;
    }
  }
  door(id) { return this.doors.find((d) => d.id === id); }

  /* ---------- collision ---------- */
  prepare() { // static boxes hashed into 2 m cells
    this.grid = new Map(); const add = (c) => { for (let i = Math.floor(c[0] / 2); i <= Math.floor(c[2] / 2); i++) for (let j = Math.floor(c[1] / 2); j <= Math.floor(c[3] / 2); j++) { const k = i * 1000 + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c); } }; for (const z of Object.values(this.zones)) z.cols.forEach(add); this.extra = [];
  }
  near(x, y) { return this.grid.get(Math.floor(x / 2) * 1000 + Math.floor(y / 2)) || []; }
  blocks() { const o = this.extra.filter((e) => e.on).map((e) => e.c); for (const d of this.doors) if (d.open < 0.62) { const [x, y] = d.p, w = d.w / 2, t = 0.09; o.push(d.ax ? [x - t, y - w, x + t, y + w, 0, 3] : [x - w, y - t, x + w, y + t, 0, 3]); } return o; }
  collide(p, r) { // push a circle out of every box; p is a Vector3 on the floor
    let hit = false; const dyn = this.blocks(); for (let it = 0; it < 3; it++) { let x = p.x, y = -p.z, any = false; const seen = new Set(); const test = (c) => { if (seen.has(c) || c[4] > 1.7) return; seen.add(c); const qx = clamp(x, c[0], c[2]), qy = clamp(y, c[1], c[3]), dx = x - qx, dy = y - qy, d2 = dx * dx + dy * dy; if (d2 >= r * r) return; any = true; if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; y += dy * k; } else { const a = [x - c[0] + r, c[2] - x + r, y - c[1] + r, c[3] - y + r], m = Math.min(...a); if (m === a[0]) x -= m; else if (m === a[1]) x += m; else if (m === a[2]) y -= m; else y += m; } };
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.near(x + i * r, y + j * r).forEach(test); dyn.forEach(test); p.x = x; p.z = -y; if (!any) break; hit = true; } return hit;
  }
  // distance along a segment until something solid, used by the camera and by line of sight
  ray(a, b, pad = 0) {
    const ax = a.x, ay = -a.z, az = a.y, dx = b.x - ax, dy = -b.z - ay, dz = b.y - az; let best = 1; const seen = new Set();
    const test = (c) => { if (seen.has(c)) return; seen.add(c); let t0 = 0, t1 = best; const sl = (o, d, lo, hi) => { if (Math.abs(d) < 1e-7) return o > lo && o < hi; let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); return t0 <= t1; }; if (sl(ax, dx, c[0] - pad, c[2] + pad) && sl(ay, dy, c[1] - pad, c[3] + pad) && sl(az, dz, c[4] - pad, c[5] + pad) && t0 < best && t0 > 0) best = t0; };
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 1)); for (let i = 0; i <= n; i++) { const x = ax + (dx * i) / n, y = ay + (dy * i) / n; this.near(x, y).forEach(test); if (pad) { this.near(x + pad, y + pad).forEach(test); this.near(x - pad, y - pad).forEach(test); } } this.blocks().forEach(test); return best;
  }

  /* ---------- path finding for the guided tour ---------- */
  mesh() { const S = 0.25, x0 = -17, y0 = -13.5, W = 136, H = 526, g = new Uint8Array(W * H), r = 0.34; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + (i + 0.5) * S, y = y0 + (j + 0.5) * S; let ok = false; for (const z of this.level.zone) if (x > z.b[0] - 0.25 && x < z.b[2] + 0.25 && y > z.b[1] - 0.25 && y < z.b[3] + 0.25) ok = true; if (ok) for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { for (const c of this.near(x + a, y + b)) if (c[4] < 1.7 && x > c[0] - r && x < c[2] + r && y > c[1] - r && y < c[3] + r) { ok = false; break; } if (!ok) break; } g[j * W + i] = ok ? 1 : 0; } this.nav = { S, x0, y0, W, H, g }; }
  path(ax, ay, bx, by) {
    const { S, x0, y0, W, H, g } = this.nav, cell = (x, y) => { let i = clamp(Math.floor((x - x0) / S), 0, W - 1), j = clamp(Math.floor((y - y0) / S), 0, H - 1); if (g[j * W + i]) return j * W + i; let best = -1, bd = 1e9; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= W || q >= H || !g[q * W + p]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = q * W + p; } } return best; };
    const s = cell(ax, ay), e = cell(bx, by); if (s < 0 || e < 0) return []; const cost = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), ex = e % W, ey = (e / W) | 0, heap = [[0, s]]; cost[s] = 0;
    const push = (v) => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) { const [, c] = pop(); if (c === e) break; const cx = c % W, cy = (c / W) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const p = cx + a, q = cy + b, n = q * W + p; if (p < 0 || q < 0 || p >= W || q >= H || !g[n] || (a && b && (!g[cy * W + p] || !g[q * W + cx]))) continue; const v = cost[c] + (a && b ? 1.414 : 1); if (v < cost[n]) { cost[n] = v; from[n] = c; push([v + Math.hypot(p - ex, q - ey), n]); } } }
    if (cost[e] > 1e8) return []; const P = []; for (let c = e; c >= 0; c = from[c]) P.push([x0 + ((c % W) + 0.5) * S, y0 + (((c / W) | 0) + 0.5) * S]); P.reverse(); const free = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12); for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n; if (!g[Math.floor((y - y0) / S) * W + Math.floor((x - x0) / S)]) return false; } return true; };
    const O = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 60); while (j > i + 1 && !free(P[i], P[j])) j--; O.push(P[j]); i = j; } return O;
  }

  /* ---------- lettering on the walls ---------- */
  signs() {
    for (const s of this.level.sign) {
      const W = 1024, H = 160, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.textBaseline = "middle"; x.textAlign = "left";
      let z = 118; do { x.font = `600 ${z}px ${FONT}`; z -= 4; } while (x.measureText(s.t).width > W - 30); x.fillText(s.t, 14, H / 2);
      const t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; const lit = 0.62, m = new T.Mesh(new T.PlaneGeometry(s.w, (s.w * H) / W), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new T.Color(lit, lit * 0.95, lit * 0.88) }));
      m.position.set(s.p[0], s.p[2], -s.p[1]); m.rotation.y = (s.r * Math.PI) / 180; m.renderOrder = 1; const zid = this.zoneAt(m.position.x + Math.sin(m.rotation.y) * 0.3, m.position.z + Math.cos(m.rotation.y) * 0.3); this.zones[zid].group.add(m);
    }
  }
}
