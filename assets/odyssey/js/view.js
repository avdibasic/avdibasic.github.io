// Renderer: planar reflection for polished floors, bloom, tone mapping, grading.
import * as T from "../vendor/three.min.js";
import { U, clamp } from "./shared.js?v=45";

export const QUALITY = {
  high: { name: "high", pr: 1.5, msaa: 4, refl: 0.6, shadow: 1024, bloom: 1, probe: 256, tv: 1024, rain: 1500 },
  medium: { name: "medium", pr: 1.15, msaa: 2, refl: 0.42, shadow: 1024, bloom: 0.8, probe: 128, tv: 1024, rain: 900 },
  low: { name: "low", pr: 0.85, msaa: 0, refl: 0, shadow: 512, bloom: 0.6, probe: 128, tv: 768, rain: 450 }
};

const FINAL = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uFade: { value: 0 }, uAsp: { value: 1.7 }, uHit: { value: 0 }, uExp: { value: 1.0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uFade, uAsp, uHit, uExp; varying vec2 vUv;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 aces(vec3 v){ v = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .432951) + .238081; v = a / b;
      return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.); }
    void main(){
      vec2 c = vUv - vec2(.5, .47); float r = length(c * vec2(uAsp, 1.));
      float j = h(gl_FragCoord.xy + fract(uT) * 60.); vec3 col = texture2D(tDiffuse, vUv).rgb;
      float ca = .0011 + uHit * .012; if (ca > .0012) { col.r = mix(col.r, texture2D(tDiffuse, vUv + c * ca * 2.).r, .7); col.b = mix(col.b, texture2D(tDiffuse, vUv - c * ca * 2.).b, .7); }
      col *= uExp * 1.38; col = aces(col);
      float l = dot(col, vec3(.2126, .7152, .0722));
      col = mix(vec3(l), col, 1.06); col = mix(col, col * vec3(.94, 1., 1.07), (1. - smoothstep(0., .4, l)) * .6); col = mix(col, col * vec3(1.03, 1., .96), smoothstep(.4, 1., l));
      col *= 1. - .3 * smoothstep(.45, 1.15, r); col = pow(col, vec3(1. / 2.2)); col += (j - .5) * .018; col *= 1. - uFade;
      gl_FragColor = vec4(col, 1.);
    }`
};

export class View {
  constructor(canvas, q) {
    this.q = q; const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.shadowMap.enabled = !!q.shadow; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    this.scene = new T.Scene(); this.scene.background = new T.Color(0.004, 0.006, 0.01); this.scene.fog = new T.FogExp2(0x10151d, 0.01);
    this.camera = new T.PerspectiveCamera(56, 1.7, 0.12, 160); this.camera.layers.enable(1); this.mirror = new T.PerspectiveCamera(); this.scale = 1; this.side = 1.3; this.high = 1;
    // key light for the people and machines, it sits at the nearest lamp. The rooms themselves are baked and ignore it.
    const k = this.key = new T.SpotLight(0xfff1de, 0, 0, 0.95, 0.6, 1.4); k.castShadow = true; k.shadow.mapSize.set(q.shadow, q.shadow); k.shadow.camera.near = 0.4; k.shadow.camera.far = 14; k.shadow.bias = -0.0006; k.shadow.normalBias = 0.02; k.shadow.radius = 4; this.scene.add(k, k.target);
    this.rim = new T.DirectionalLight(0xbfd2ef, 1.1); this.scene.add(this.rim, this.rim.target); this.fill = new T.PointLight(0xe6ecf5, 0.6, 2.9, 1.5); this.scene.add(this.fill); // soft light from the viewer's side, for the face
    this.catch = new T.Mesh(new T.PlaneGeometry(7, 7), new T.ShadowMaterial({ opacity: 0.42, depthWrite: false })); this.catch.rotation.x = -Math.PI / 2; this.catch.position.y = 0.008; this.catch.receiveShadow = true; this.catch.userData.noReflect = true; this.scene.add(this.catch);
    this.reflRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: true }); U.uRefl.value = this.reflRT.texture;
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: q.msaa });
    this.composer = new T.EffectComposer(r, rt); this.composer.addPass(new T.RenderPass(this.scene, this.camera));
    this.bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.2, 0.6, 1.5); this.composer.addPass(this.bloom);
    this.final = new T.ShaderPass(FINAL); this.composer.addPass(this.final);
  }
  resize(w, h) {
    this.w = w; this.h = h; const pr = Math.min(window.devicePixelRatio || 1, this.q.pr) * this.scale; this.pr = pr;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.bloom.setSize(w * pr * this.q.bloom, h * pr * this.q.bloom); this.bloom.setSize = () => {};
    const f = this.q.refl || 0.05, rw = Math.max(64, Math.round(w * pr * f)), rh = Math.max(64, Math.round(h * pr * f)); this.reflRT.setSize(rw, rh);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.final.uniforms.uAsp.value = w / h;
  }
  setScale(k) { if (Math.abs(k - this.scale) < 0.02) return; this.scale = k; delete this.bloom.setSize; this.resize(this.w, this.h); }
  reflect() {
    const c = this.camera, m = this.mirror; if (!this.q.refl || !U.uReflOn.value || c.position.y < 0.05) return; c.updateMatrixWorld();
    m.fov = c.fov; m.aspect = c.aspect; m.near = c.near; m.far = 90; m.projectionMatrix.copy(c.projectionMatrix);
    const e = c.matrixWorld.elements, dir = new T.Vector3(-e[8], -e[9], -e[10]), up = new T.Vector3(e[4], e[5], e[6]);
    m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(c.position.x + dir.x, -c.position.y - dir.y, c.position.z + dir.z); m.updateMatrixWorld(); m.matrixWorldInverse.copy(m.matrixWorld).invert();
    // mirrored left-right: the lookup matrix flips x back
    // clip everything under the floor
    const pl = new T.Plane(new T.Vector3(0, 1, 0), -0.02).applyMatrix4(m.matrixWorldInverse), cp = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = m.projectionMatrix, pe = P.elements, q = new T.Vector4((Math.sign(cp.x) + pe[8]) / pe[0], (Math.sign(cp.y) + pe[9]) / pe[5], -1, (1 + pe[10]) / pe[14]);
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(m.matrixWorldInverse);
    cp.multiplyScalar(2 / cp.dot(q)); pe[2] = cp.x; pe[6] = cp.y; pe[10] = cp.z + 1; pe[14] = cp.w; m.projectionMatrixInverse.copy(P).invert();
    const hide = this.noReflect || (this.noReflect = []); if (!hide.length) this.scene.traverse((o) => { if (o.userData.noReflect) hide.push(o); });
    const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
    const au = this.renderer.shadowMap.autoUpdate; this.renderer.shadowMap.autoUpdate = false; this.renderer.setRenderTarget(this.reflRT); this.renderer.clear(); this.renderer.render(this.scene, m); this.renderer.setRenderTarget(null); this.renderer.shadowMap.autoUpdate = au;
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
  // move the key light towards the lamp above the player
  light(p, lamps, dt, snap) {
    let best = null, bd = 1e9; for (const l of lamps) { const d = Math.hypot(l[0] - p.x, -l[1] - p.z) + (l[2] < 1.8 ? 9 : 0); if (d < bd) { bd = d; best = l; } } const k = this.key, y = best ? clamp(best[2], 2.6, 5.5) : 3; // pulled a little to the side of the viewer, so that the figure reads against the room
    const v = this.camera.position, vx = v.x - p.x, vz = v.z - p.z, vl = Math.hypot(vx, vz) || 1, ox = (vx * 2 - vz * this.side) / vl, oz = (vz * 2 + vx * this.side) / vl, tx = p.x + ox + (best ? clamp(best[0] - p.x, -1.6, 1.6) : 0), tz = p.z + oz + (best ? clamp(-best[1] - p.z, -1.6, 1.6) : 0), e = snap ? 1 : 1 - Math.exp(-3 * dt);
    k.position.x += (tx - k.position.x) * e; k.position.y += (y * this.high - k.position.y) * e; k.position.z += (tz - k.position.z) * e; k.target.position.set(p.x, 0.7, p.z); this.catch.position.x = p.x; this.catch.position.z = p.z; const c = this.camera.position; this.rim.position.set(p.x - (c.x - p.x), 3.4, p.z - (c.z - p.z)); this.rim.target.position.set(p.x, 1, p.z); this.fill.position.set(p.x + (vx * 1.35) / vl, 1.75, p.z + (vz * 1.35) / vl);
  }
  render(dt, t) {
    this.renderer.info.reset(); this.final.uniforms.uT.value = t; this.reflect(); this.composer.render(dt);
  }
}

/* ---------- rain ---------- */
export function rain(count) {
  const g = new T.InstancedBufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const o = new Float32Array(count * 4); for (let i = 0; i < o.length; i++) o[i] = Math.random(); g.setAttribute("iO", new T.InstancedBufferAttribute(o, 4)); g.instanceCount = count;
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime, uCam: { value: new T.Vector3() }, uVel: { value: new T.Vector3() }, uK: { value: 1 } },
    vertexShader: `attribute vec4 iO; uniform float uTime; uniform vec3 uCam, uVel; varying float vA; varying float vY;
      void main(){ vec3 B = vec3(22., 11., 22.); vec3 p = iO.xyz * B; p.y -= uTime * (15. + iO.w * 5.); p.x -= uTime * 1.6; p = mod(p - uCam + B * .5, B) - B * .5 + uCam;
        vec3 fall = normalize(vec3(-1.6, -17., 0.) ); float len = .34 + .3 * iO.w; vec3 vd = normalize(p - uCam); vec3 side = normalize(cross(fall, vd));
        if (p.z < .2) p.y += 60.; vec3 w = p + fall * len * position.y + side * position.x * .0085; float D = length(p - uCam); vA = smoothstep(11., 4., D) * smoothstep(.8, 2.4, D); vY = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying float vA; varying float vY; uniform float uK; void main(){ gl_FragColor = vec4(vec3(.62, .66, .74) * vA * sin(vY * 3.14159) * .17 * uK, 1.); }` });
  const x = new T.Mesh(g, m); x.frustumCulled = false; x.layers.set(1); x.renderOrder = 5; return x;
}
