// The big televisions: each one shows a record of the portfolio.
import * as T from "../vendor/three.min.js";
import { U } from "./shared.js?v=50";
import { KINDS, advisory } from "./portfolio.js?v=50";

const FONT = `"Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`, MONO = `"Martian Mono", ui-monospace, Menlo, monospace`;
function wrap(x, text, w) { const out = []; let l = ""; for (const k of text.split(" ")) { const q = l ? l + " " + k : k; if (x.measureText(q).width > w && l) { out.push(l); l = k; } else l = q; } out.push(l); return out; }

// a board: the title and what is done here, point by point
function board(x, s, open, total, col) {
  let size = 68, k = 39; do { size -= 2; x.font = `700 ${size}px ${FONT}`; } while (size > 40 && x.measureText(s.title).width > 912); x.fillStyle = "#f6f8fb"; x.fillText(s.title, 54, 106 + size * 0.84);
  const y0 = 106 + size + 52, st = Math.min(62, (498 - y0) / Math.max(1, s.points.length - 1)); do { k -= 1; x.font = `500 ${k}px ${FONT}`; } while (k > 26 && (k > st * 0.8 || s.points.some((p) => x.measureText(p).width > 872)));
  s.points.forEach((p, i) => { x.fillStyle = col; x.fillRect(56, y0 + i * st - k * 0.42, 14, 5); x.fillStyle = "#b5e4ff"; x.fillText(p, 92, y0 + i * st); });
  x.fillStyle = open ? "#7fe0b4" : "#c6d0dc"; x.font = `600 28px ${FONT}`; x.fillText(open ? "Unlocked" : `Record ${s.i + 1} of ${total}`, 56, 551); x.restore();
}

function paint(c, s, total, open) {
  const x = c.getContext("2d"), [label, col] = KINDS[s.kind]; x.save(); x.scale(c.width / 1024, c.height / 576);
  const g = x.createLinearGradient(0, 0, 700, 576); g.addColorStop(0, "#1c2834"); g.addColorStop(1, "#0b1118"); x.fillStyle = g; x.fillRect(0, 0, 1024, 576);
  x.fillStyle = col; x.fillRect(56, 60, 40, 6); x.font = `600 28px ${FONT}`; x.fillText(label, 112, 73);
  // the title shrinks until every line fits and leaves room for what stands below it
  let k = 37, subs; do { x.font = `500 ${k}px ${FONT}`; subs = wrap(x, s.sub, 910); k--; } while (k > 31 && subs.length > (k > 33 ? 3 : 4)); const sf = x.font, lh = Math.round((k + 1) * 1.243); subs = subs.slice(0, 5); const end = (z, n) => 128 + z * 0.84 + n * z * 1.06 + 8 + subs.length * lh;
  let size = s.kind === "about" && s.i === 0 ? 106 : 82, lines; do { x.font = `700 ${size}px ${FONT}`; lines = wrap(x, s.title, 910); size -= 2; } while (size > 40 && (lines.length > 3 || end(size + 2, lines.length) > 486 || lines.some((l) => x.measureText(l).width > 912)));
  if (s.points) return board(x, s, open, total, col);
  size += 2; x.fillStyle = "#f6f8fb"; let y = 128 + size * 0.84; for (const l of lines) { x.fillText(l, 54, y); y += size * 1.06; }
  x.fillStyle = "#ccd5e0"; x.font = sf; y += 2; for (const l of subs) { x.fillText(l, 56, y); y += lh; }
  const my = Math.min(y + 6, 486), foot = 540, left = open ? "Unlocked" : `Record ${s.i + 1} of ${total}`;
  x.fillStyle = "#d3dbe5"; x.font = `500 34px ${FONT}`; x.fillText(s.meta, 56, my); const mw = x.measureText(s.meta).width;
  x.fillStyle = open ? "#7fe0b4" : "#c6d0dc"; x.font = `600 34px ${FONT}`; x.fillText(left, 56, foot); const lw = x.measureText(left).width;
  // a certificate's abbreviation goes bottom right, unless the title already says it: as large as the free space allows
  if (s.kind === "cert" && !s.title.toLowerCase().includes(s.short.toLowerCase())) {
    let k = 104; const free = () => 912 - 48 - Math.max(lw, my > foot - k * 0.74 - 14 ? mw : 0); do { k -= 4; x.font = `700 ${k}px ${FONT}`; } while (k > 40 && (x.measureText(s.short).width > free() || y - 32 > foot - k * 0.74 && k > 72));
    x.textAlign = "right"; x.fillStyle = col; x.fillText(s.short, 968, foot);
  }
  x.restore();
}

// a printed aluminium panel, not a screen
function notice(a) {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 1280; c.height = 800; const g = x.createLinearGradient(0, 0, 500, 800); g.addColorStop(0, "#e9ebec"); g.addColorStop(1, "#cfd3d6"); x.fillStyle = g; x.fillRect(0, 0, 1280, 800);
  const fit = (t, k, w, f = FONT) => { do { x.font = `${w} ${k}px ${f}`; k -= 2; } while (x.measureText(t).width > 1130 && k > 24); };
  x.fillStyle = "#b3261e"; x.fillRect(0, 0, 1280, 26); x.font = `600 46px ${FONT}`; x.fillText("Security advisory", 74, 128); x.textAlign = "right"; x.fillStyle = "#23282d"; x.fillText(a.severity, 1206, 128); x.textAlign = "left";
  x.fillStyle = "#14181c"; x.font = `700 104px ${FONT}`; wrap(x, a.title, 1130).slice(0, 2).forEach((l, i) => x.fillText(l, 70, 276 + i * 114));
  x.fillStyle = "#23282d"; fit(a.id, 66, 600, MONO); x.fillText(a.id, 74, 520); x.fillStyle = "#9aa1a7"; x.fillRect(74, 580, 1132, 3);
  x.fillStyle = "#23282d"; x.font = `500 44px ${FONT}`; x.fillText(a.org, 74, 656); const u = a.repo.replace("https://", ""); x.fillStyle = "#14181c"; fit(u, 50, 700); x.fillText(u, 74, 728); return c;
}

const ROOMS = { edu: [-8, 16.5, 0], work: [8, 16.5, Math.PI], cert: [-9, 28.5, 0], tools: [8, 28.5, Math.PI] };
const shader = (map, uK) => new T.ShaderMaterial({ uniforms: { map: { value: map }, uK: { value: uK }, uScan: { value: 0 }, uTime: U.uTime },
  vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform sampler2D map; uniform float uK, uScan, uTime; varying vec2 vU;
    void main(){ vec3 c = texture2D(map, vU).rgb; float on = step(.001, uScan) * step(uScan, .999), bar = exp(-pow((vU.y - (1. - uScan)) * 30., 2.)) * on; c += vec3(.3, .75, .6) * bar * .55; c *= mix(1., .55 + .45 * step(1. - uScan, vU.y), on);
      gl_FragColor = vec4(c * uK, 1.); }` });

export class Screens {
  constructor(building, stops, size) {
    this.b = building; this.size = size; this.total = stops.length; const frame = new T.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.32, metalness: 0.5 }), slots = {};
    for (const s of building.level.tv) (slots[s.z] ||= []).push(s);
    // use as many walls as there are records, then hang them left to right, starting from the door
    for (const k in slots) { const n = stops.filter((s) => s.room === k).length, L = slots[k] = slots[k].slice(0, n); if (!ROOMS[k]) continue; const [cx, cy, a0] = ROOMS[k], turnTo = (s) => { const a = a0 - Math.atan2(s.p[1] - cy, s.p[0] - cx); return ((a % 6.2832) + 6.2832) % 6.2832; }; L.sort((a, b) => turnTo(a) - turnTo(b)); }
    this.items = stops.map((s) => {
      const L = slots[s.room] || [], slot = L.shift(); if (!slot) return { s, off: true };
      const w = slot.w, h = (w * 9) / 16, g = new T.Group(); g.position.set(slot.p[0], slot.p[2], -slot.p[1]); g.rotation.y = (slot.r * Math.PI) / 180;
      const n = new T.Vector3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)), zone = building.zoneAt(g.position.x + n.x * 0.5, g.position.z + n.z * 0.5), fm = frame.clone(); fm.envMap = building.zones[zone].env;
      const back = new T.Mesh(new T.BoxGeometry(w + 0.05, h + 0.05, 0.07), fm); back.position.z = 0.01; g.add(back); const mount = new T.Mesh(new T.BoxGeometry(w * 0.4, h * 0.4, 0.06), fm); mount.position.z = -0.04; g.add(mount);
      if (slot.st) { const leg = (px, py, pz, sx, sy, sz) => { const b = new T.Mesh(new T.BoxGeometry(sx, sy, sz), fm); b.position.set(px, py, pz); g.add(b); }; for (const q of [-1, 1]) { leg(q * w * 0.36, -slot.p[2] / 2, -0.07, 0.06, slot.p[2], 0.05); leg(q * w * 0.36, 0.02 - slot.p[2], -0.02, 0.09, 0.04, 0.62); } } // free standing
      const c = document.createElement("canvas"); c.width = size; c.height = (size * 9) / 16; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
      const sc = new T.Mesh(new T.PlaneGeometry(w, h), shader(tex, 1.75)); sc.position.z = 0.0465; g.add(sc); building.zones[zone].group.add(g);
      const it = { s, g, sc, c, tex, zone, n, pos: g.position.clone(), stand: new T.Vector3(slot.p[0] + n.x * 2.7 - n.z * 0.85, 0, -slot.p[1] + n.z * 2.7 + n.x * 0.85), open: false, scan: 0, w }; this.draw(it, stops.length); return it;
    });
    this.total = stops.length; this.live = this.items.filter((i) => !i.off);
    // the advisory hangs on the same wall, in the gap opposite the opening between the racks
    const src = this.live.find((i) => i.zone === "server" && i.s.advisory); if (src) {
      const w = 1.9, h = w / 1.6, B = building.zones.server.b, z = -(B[1] + B[3]) / 2, g = new T.Group(); g.position.set(src.pos.x - src.n.x * 0.03, 1.8, z); g.rotation.y = src.g.rotation.y; const edge = new T.MeshStandardMaterial({ color: 0xaeb4b8, roughness: 0.35, metalness: 0.9, envMap: building.zones.server.env });
      const plate = new T.Mesh(new T.BoxGeometry(w + 0.03, h + 0.03, 0.03), edge); g.add(plate); const tex = new T.CanvasTexture(notice(src.s.advisory)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const face = new T.Mesh(new T.PlaneGeometry(w, h), shader(tex, 0.62)); face.position.z = 0.017; g.add(face);
      building.zones.server.group.add(g); this.notice = { s: advisory(src.s.advisory), pos: g.position.clone(), n: src.n, g }; }
    // in a corner the spot beside one television can belong to its neighbour: then stand straight in front
    for (const i of this.live) if (this.at(i.stand, i.zone, Math.atan2(i.n.x, i.n.z)) !== i) { i.stand.x += i.n.z * 0.85; i.stand.z -= i.n.x * 0.85; }
  }
  draw(it) { paint(it.c, it.s, this.total, it.open); it.tex.needsUpdate = true; }
  redraw() { this.live.forEach((i) => this.draw(i)); }
  reset() { this.live.forEach((i) => { const o = i.open; i.open = false; i.scan = 0; i.sc.material.uniforms.uScan.value = 0; if (o) this.draw(i); }); }
  // standing at the advisory on the wall, and looking at it
  atNotice(p, zone, yaw) { const i = this.notice; if (!i || zone !== "server") return null; const dx = p.x - i.pos.x, dz = p.z - i.pos.z, front = dx * i.n.x + dz * i.n.z, side = Math.abs(dx * i.n.z - dz * i.n.x); return front > 0.2 && front < 3.4 && side < 0.95 && -Math.sin(yaw) * i.n.x - Math.cos(yaw) * i.n.z < -0.5 ? i : null; }
  // the television the visitor is standing at
  at(p, zone, yaw = 0, reach = 4.2) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = null, bd = 1e9; for (const i of this.live) { if (i.zone !== zone) continue; const dx = p.x - i.pos.x, dz = p.z - i.pos.z, front = dx * i.n.x + dz * i.n.z, side = Math.abs(dx * i.n.z - dz * i.n.x); if (front < 0.2 || front > reach || side > i.w * 0.5 + 0.7) continue; const d = front + side * 1.4 + (1 + fx * i.n.x + fz * i.n.z) * 2.5; // the one in view wins in a corner
      if (d < bd) { bd = d; best = i; } } return best; }
}
