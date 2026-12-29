// The hacker: body, clips, walking, and the camera over the shoulder.
import * as T from "../vendor/three.min.js";
import { BASE, clamp, damp, lerp, turn } from "./shared.js?v=53";

// The figure. SIZE makes the body 1.87 m tall, shoes and hood come on top. FILL is how much each part is padded, in metres, so that the build is average.
const SIZE = 1.058, FILL = [[/Spine|Clavicle/, 0.015], [/Pelvis/, 0.011], [/UpperArm/, 0.01], [/Forearm/, 0.006], [/Thigh/, 0.011], [/Calf/, 0.006]];
function build(mesh) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, fill = mesh.skeleton.bones.map((b) => FILL.find(([k]) => k.test(b.name))?.[1] || 0), v = new T.Vector3(), n = new T.Vector3(), key = [], sum = new Map();
  // points that share a place move together, otherwise the seams would open
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const k = key[i] = v.toArray().map((q) => q.toFixed(5)).join(); if (sum.has(k)) sum.get(k).add(n); else sum.set(k, n.clone()); }
  // the size of one metre in the units of this mesh
  const unit = 1 / v.setFromMatrixColumn(mesh.bindMatrix.clone().premultiply(mesh.skeleton.boneInverses[0]).premultiply(mesh.skeleton.bones[0].matrixWorld), 0).length(), out = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { let a = 0; for (let j = 0; j < 4; j++) a += W.getComponent(i, j) * fill[I.getComponent(i, j)]; v.fromBufferAttribute(P, i).addScaledVector(n.copy(sum.get(key[i])).normalize(), a * unit).toArray(out, i * 3); }
  g.setAttribute("position", new T.BufferAttribute(out, 3));
}

export class Actor {
  constructor(gltf, building) {
    this.b = building; const m = this.model = gltf.scene; m.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.material.metalness = 0; o.material.envMapIntensity = 1.8; if (/head/.test(o.material.name)) o.material.color.setScalar(0.6); (this.mats ||= []).push(o.material); } }); m.updateMatrixWorld(true); m.traverse((o) => { if (o.isSkinnedMesh) build(o); }); m.scale.setScalar(SIZE); building.scene.add(m);
    this.mix = new T.AnimationMixer(m); this.clip = {}; for (const c of gltf.animations) { const a = this.clip[c.name] = this.mix.clipAction(c); a.play(); a.setEffectiveWeight(c.name === "idle" ? 1 : 0); }
    this.weight = { idle: 1, look: 0, walk: 0, run: 0, type: 0 }; this.pos = new T.Vector3(); this.face = 0; this.v = 0; this.vel = new T.Vector3(); this.act = null; this.step = 0; this.still = 0;
    this.yaw = 0; this.pitch = 0.08; this.cd = 2.6; this.cam = new T.Vector3(); this.side = 0.42; this.hand = m.getObjectByName("Bip01_R_Hand") || m.getObjectByName("Bip01 R Hand"); this.head = m.getObjectByName("Bip01_Head") || m.getObjectByName("Bip01 Head"); this.spine = m.getObjectByName("Bip01_Spine2") || m.getObjectByName("Bip01 Spine2");
    // soft contact shadow
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, "rgba(0,0,0,.85)"); g.addColorStop(0.45, "rgba(0,0,0,.42)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    this.blob = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.8 })); this.blob.rotation.x = -Math.PI / 2; this.blob.renderOrder = 1; this.blob.userData.noReflect = true; building.scene.add(this.blob);
  }
  hold(device) { if (!this.hand) return; this.device = device; device.visible = false; const s = 1 / this.hand.getWorldScale(new T.Vector3()).x; device.scale.setScalar(s); this.hand.add(device); device.position.set(0.095 * s, 0.035 * s, -0.01 * s); device.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.2); }
  place(x, y, face) { this.pitch = 0.08; this.pos.set(x, 0, -y); this.face = this.yaw = face; this.v = 0; this.vel.set(0, 0, 0); this.snap = true; this.act = null; }
  env(tex) { if (this.envTex === tex) return; this.envTex = tex; for (const m of this.mats) { m.envMap = tex; m.needsUpdate = true; } }
  // move: x right, y forward, both relative to the camera; run 0..1
  update(dt, move, run, dir, pace) { // dir and pace are given when the tour is walking
    const l = Math.min(1, Math.hypot(move.x, move.y)), busy = this.act; let want = busy ? 0 : pace ?? l * (run ? 4.3 : 2.05); if (want > 0.05) { const a = dir ?? this.yaw + Math.atan2(-move.x, move.y); this.face += turn(this.face, a) * (1 - Math.exp(-9 * dt)); this.dir = a; }
    if (busy && busy.face !== undefined) this.face += turn(this.face, busy.face) * (1 - Math.exp(-7 * dt));
    this.v = damp(this.v, want, want > this.v ? 6 : 10, dt); if (this.v < 0.02) this.v = 0; const ox = this.pos.x, oz = this.pos.z; this.pos.x -= Math.sin(this.face) * this.v * dt; this.pos.z -= Math.cos(this.face) * this.v * dt; this.hit = this.b.collide(this.pos, 0.3); const real = dt > 0 ? Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt : 0; const show = Math.min(this.v, real + 0.25 * this.v);
    // blend clips by speed
    const r = clamp((show - 2.3) / 1.4, 0, 1), w = clamp(show / 0.9, 0, 1), W = { idle: 0, look: 0, walk: 0, run: 0, type: 0 }; this.still = show > 0.1 || busy ? 0 : this.still + dt; const look = this.still > 6 && this.still % 14 < 5; if (busy && busy.clip === "type") W.type = 1; else { W[look ? "look" : "idle"] = 1 - w; W.walk = w * (1 - r); W.run = w * r; }
    for (const k in W) { this.weight[k] = damp(this.weight[k], W[k], 8, dt); this.clip[k]?.setEffectiveWeight(this.weight[k]); } this.clip.walk.timeScale = clamp(show / (1.4 * SIZE), 0.6, 1.9); this.clip.run.timeScale = clamp(show / (3.07 * SIZE), 0.7, 1.5); if (this.clip.walk.time !== undefined && r > 0 && r < 1) this.clip.run.time = (this.clip.walk.time / this.clip.walk.getClip().duration) * this.clip.run.getClip().duration;
    this.mix.update(dt); this.foot = 0; const ph = r > 0.5 ? this.clip.run.time / this.clip.run.getClip().duration : this.clip.walk.time / this.clip.walk.getClip().duration, st = Math.floor(ph * 2 + 0.2); if (show > 0.4 && st !== this.step) { this.step = st; this.foot = r > 0.5 ? 1 : 0.55; }
    if (this.device) this.device.visible = this.weight.type > 0.4; this.model.position.copy(this.pos); this.model.rotation.y = this.face + Math.PI; this.blob.position.set(this.pos.x, 0.012, this.pos.z); this.show = show;
  }
  // third person view; mode 1 is closer for hacking and reading
  camera(cam, dt, o = {}) {
    const slim = clamp((cam.aspect - 0.3) / 1, 0.15, 1), near = o.near || 0, sd = this.sd = damp(this.sd ?? this.side, lerp(o.wide ? Math.sign(this.side) * 1.05 : this.side, 0.55, near) * slim, 4, dt), dist = lerp((this.show > 3 ? 2.9 : 2.5) + (1 - slim) * 0.5, 1.55 + (1 - slim) * 0.5, near), h = 1.63 - near * 0.06; const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const piv = new T.Vector3(this.pos.x, h, this.pos.z), sh = piv.clone().add(new T.Vector3(cy * sd, 0, -sy * sd)); let k = this.b.ray(piv, sh, 0.12); sh.lerpVectors(piv, sh, Math.max(0, k - 0.02)); const back = new T.Vector3(sy * cp, sp, cy * cp), to = sh.clone().addScaledVector(back, dist); to.y = clamp(to.y, 0.35, 9); k = this.b.ray(sh, to, 0.16); const d = Math.max(0.35, dist * k - 0.03); this.cd = d < this.cd || this.snap ? damp(this.cd, d, this.snap ? 1e3 : 18, dt) : damp(this.cd, d, 3.2, dt);
    const P = sh.clone().addScaledVector(back, this.cd); P.y = Math.max(0.3, P.y); if (this.snap || !this.camInit) { this.cam.copy(P); this.camInit = true; } else this.cam.lerp(P, 1 - Math.exp(-22 * dt)); cam.position.copy(this.cam); const look = sh.clone().addScaledVector(back, -6); cam.up.set(0, 1, 0); cam.lookAt(look); this.snap = false; this.model.visible = this.cd > 0.62;
    const fov = o.fov || (this.show > 3 ? 62 : 56) + (1 - slim) * 8; if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); }
  }
}
