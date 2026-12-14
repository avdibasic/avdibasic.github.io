(() => {
  "use strict";
  const S = window.SITE;
  if (!S) return;

  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const _now = new Date();
  const NOW = _now.getFullYear() + _now.getMonth() / 12;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function frac(str) {
    if (!str) return null;
    if (/present|now|current/i.test(str)) return NOW;
    const m = String(str).match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
    if (m) return +m[2] + (MONTHS[m[1].toLowerCase()] ?? 0) / 12;
    const y = String(str).match(/(\d{4})/);
    return y ? +y[1] : null;
  }

  const works = (S.experience || []).map((e) => ({
    kind: "work", t: frac(e.from) ?? 0, tEnd: frac(e.to) ?? NOW,
    title: e.role, org: e.org, from: e.from, to: e.to, place: e.place,
    blurb: e.blurb, tags: e.tags || [], present: /present/i.test(e.to || "")
  })).filter((s) => s.t);

  const edus = (S.education || []).map((e) => ({
    kind: "edu", t: frac(e.from) ?? 0, tEnd: frac(e.to) ?? NOW,
    title: e.degree, org: e.org, place: e.place, from: e.from, to: e.to, note: e.note, blurb: e.detail
  })).filter((s) => s.t);

  const certs = (S.certs || []).map((c) => ({
    kind: "cert", t: frac(c.issued) ?? 0,
    title: c.name, short: c.short, org: c.issuer, issued: c.issued,
    expires: c.expires, learned: c.learned, url: c.url, group: c.group
  })).filter((s) => s.t);

  const researches = (S.research_stops || []).map((r) => ({
    kind: "research", t: frac(r.from) ?? NOW,
    title: r.title, org: r.org, from: r.from, blurb: r.blurb, slug: r.slug
  })).filter((s) => s.t);

  const leftStops = works.concat(edus).concat(researches).sort((a, b) => a.t - b.t);
  const rightStops = certs.slice().sort((a, b) => a.t - b.t);
  if (!leftStops.length && !rightStops.length) return;

  const SEG = 13, START_Z = -8, SIDE_X = 7.2;
  const laneZ = (i) => START_Z - i * SEG;
  leftStops.forEach((s) => { s.side = -1; });
  rightStops.forEach((s) => { s.side = 1; });
  // Position every stop along the road by its true date, so the road reads
  // chronologically across both lanes (oldest nearest the start).
  const timeline = leftStops.concat(rightStops).sort((a, b) => a.t - b.t);
  timeline.forEach((s, i) => { s.z = laneZ(i); });
  const maxIndex = timeline.length;
  const ROAD_END = laneZ(maxIndex) - 10;
  const WALK_MIN = ROAD_END + 4, WALK_MAX = 6;

  let THREE, renderer, scene, camera, composer, bloom;
  let stage, canvasHolder, panelEl;
  let raf = 0, running = false, mounted = false, built = false;
  let viewW = 0, viewH = 0, io = null;

  const player = { z: WALK_MAX, facing: 0, targetFacing: 0, bob: 0, turn: 0, turnCur: 0, auto: 0 };
  const keys = new Set();
  let avatar, avatarLegL, avatarLegR, avatarArmL, avatarArmR, avatarVisor, avatarCore;
  const markers = [];
  let selected = null;
  let colorsDark = true;

  const SKY_Z = -150;
  let stars = null, galaxy = null, earth = null, city = null, skyPlane = null;
  let meteors = [];
  let meteorTimer = 0;

  function palette() {
    const light = document.documentElement.dataset.theme === "light";
    colorsDark = !light;
    return light ? {
      bg: 0xeef1f6, fog: 0xdfe4ee, road: 0x9aa3b6, roadEdge: 0x2fb3a0,
      ground: 0xe4e8f0, work: 0xb9741a, cert: 0x0f766e, edu: 0x2563a8, research: 0xc0334e,
      sign: 0xd4dae6, signInk: 0x141b2b, lamp: 0xffcf7a, avatar: 0x1f2740
    } : {
      bg: 0x0a0f1c, fog: 0x0a0f1c, road: 0x121a2c, roadEdge: 0x2a3a5e,
      ground: 0x0b1424, work: 0xf2b33d, cert: 0x5fd4c4, edu: 0x7aa2ff, research: 0xff6b82,
      sign: 0x1a2438, signInk: 0xeef2fb, lamp: 0xffe2b0, avatar: 0xdce6f5
    };
  }

  function hex(n) { return "#" + n.toString(16).padStart(6, "0"); }
  function roundRect(x, X, Y, w, h, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r);
    x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r);
    x.arcTo(X, Y, X + w, Y, r); x.closePath();
  }
  function wrapText(ctx, text, x, y, maxW, lh, font, maxLines) {
    ctx.font = font;
    const words = String(text).split(/\s+/);
    let line = "", lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y); y += lh; line = words[i]; lines++;
        if (lines >= maxLines - 1) {
          let rest = words.slice(i).join(" ");
          const full = rest;
          while (ctx.measureText(rest + "…").width > maxW && rest.length) rest = rest.slice(0, -1);
          ctx.fillText(rest + (full.length > rest.length ? "…" : ""), x, y);
          return;
        }
      } else line = test;
    }
    if (line) ctx.fillText(line, x, y);
  }
  const UI_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'Hanken Grotesk', system-ui, sans-serif";
  function spaced(ctx, px) { if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px"; }
  function lineCount(ctx, text, maxW) {
    const words = String(text).split(/\s+/); let line = "", n = 1;
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { n++; line = w; } else line = t; }
    return n;
  }
  function makeSignTexture(info, accentHex) {
    const W = 1024, H = 512, c = document.createElement("canvas");
    c.width = W; c.height = H; const x = c.getContext("2d");
    const acc = hex(accentHex);
    const g = x.createLinearGradient(0, 0, 0, H);
    if (true) { g.addColorStop(0, "rgba(22,32,54,0.97)"); g.addColorStop(1, "rgba(10,16,30,0.97)"); }
    else { g.addColorStop(0, "rgba(255,255,255,0.99)"); g.addColorStop(1, "rgba(244,246,250,0.99)"); }
    x.fillStyle = g; roundRect(x, 4, 4, W - 8, H - 8, 30); x.fill();
    x.lineWidth = 3; x.strokeStyle = true ? "rgba(255,255,255,0.10)" : "rgba(20,27,43,0.12)";
    roundRect(x, 5.5, 5.5, W - 11, H - 11, 29); x.stroke();
    x.save(); roundRect(x, 4, 4, W - 8, H - 8, 30); x.clip();
    x.fillStyle = acc; x.fillRect(4, 4, 12, H - 8); x.restore();

    const L = 64, maxW = W - L - 56;
    x.fillStyle = acc; x.beginPath(); x.arc(L + 8, 70, 9, 0, 7); x.fill();
    x.font = "600 30px " + UI_FONT; spaced(x, 4); x.textBaseline = "middle"; x.textAlign = "left";
    x.fillText(String(info.tag || "").toUpperCase(), L + 30, 71); spaced(x, 0);

    let size = 64;
    for (; size > 38; size -= 4) { x.font = "700 " + size + "px " + UI_FONT; if (lineCount(x, info.title || "", maxW) <= 3) break; }
    const lh = Math.round(size * 1.16);
    x.fillStyle = true ? "#f3f6fc" : "#141b2b"; x.textBaseline = "top";
    wrapText(x, info.title || "", L, 112, maxW, lh, "700 " + size + "px " + UI_FONT, 3);

    x.textBaseline = "alphabetic";
    x.fillStyle = true ? "#c9d2e3" : "#2a3350"; x.font = "500 34px " + UI_FONT;
    let org = info.org || ""; while (x.measureText(org).width > maxW && org.length) org = org.slice(0, -1);
    if (org !== (info.org || "")) org += "…";
    x.fillText(org, L, H - 92);
    x.fillStyle = true ? "#8792ab" : "#56607a"; x.font = "400 30px " + UI_FONT;
    x.fillText(info.sub || "", L, H - 46);
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; tex.needsUpdate = true; return tex;
  }
  function textPlaque(text, colorHex) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 160;
    const x = c.getContext("2d");
    let fontPx = 64;
    const setFont = () => { x.font = "600 " + fontPx + "px " + UI_FONT; spaced(x, 16); };
    setFont();
    const maxW = 952;
    while (fontPx > 26 && x.measureText(text).width > maxW) { fontPx -= 2; setFont(); }
    x.textAlign = "center"; x.textBaseline = "middle";
    x.shadowColor = colorsDark ? "rgba(0,0,0,0.65)" : "rgba(255,255,255,0.8)"; x.shadowBlur = 18;
    x.fillStyle = colorsDark ? "#eef2fb" : "#141b2b"; x.fillText(text, 512, 70);
    x.shadowBlur = 0; spaced(x, 0);
    const w = Math.min(860, x.measureText(text).width * 0.5 + 40);
    x.fillStyle = hex(colorHex); x.fillRect(512 - w / 2, 128, w, 5);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  }

  function makeGridTexture(P) {
    const s = 128, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d");
    x.fillStyle = colorsDark ? "#121722" : "#c4cad5"; x.fillRect(0, 0, s, s);
    x.strokeStyle = colorsDark ? "rgba(200,214,235,0.06)" : "rgba(30,40,60,0.08)";
    x.lineWidth = 3;
    x.strokeRect(0, 0, s, s);
    x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(s / 2, 0); x.lineTo(s / 2, s); x.moveTo(0, s / 2); x.lineTo(s, s / 2); x.stroke();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }

  function makeGroundTexture() {
    const s = 512, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d");

    const T = colorsDark
      ? { base: "#0e1828", lo: "#070d18", hi: "#17273f", rim: "#2a6f66", spk: "rgba(108,150,158,", dune: "rgba(26,46,76," }

      : { base: "#636d80", lo: "#474f61", hi: "#858da1", rim: "#4c8c85",  spk: "rgba(40,52,70,",    dune: "rgba(70,82,104," };
    const gr = x.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, T.lo); gr.addColorStop(0.5, T.base); gr.addColorStop(1, T.lo);
    x.fillStyle = gr; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      const y = Math.random() * s, h = 18 + Math.random() * 60;
      x.fillStyle = T.dune + (0.05 + Math.random() * 0.08) + ")";
      x.beginPath(); x.moveTo(0, y);
      for (let px = 0; px <= s; px += 32) x.lineTo(px, y + Math.sin(px / 60 + i) * 10);
      x.lineTo(s, y + h); x.lineTo(0, y + h); x.closePath(); x.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const px = Math.random() * s, py = Math.random() * s, r = Math.random() * 1.4;
      x.fillStyle = T.spk + (0.04 + Math.random() * 0.16) + ")";
      x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    }
    for (let i = 0; i < 9; i++) {
      const cx = Math.random() * s, cy = Math.random() * s, rad = 6 + Math.random() * 30;
      const rg = x.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad);
      rg.addColorStop(0, T.lo); rg.addColorStop(0.72, T.base); rg.addColorStop(0.9, T.base); rg.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
      x.save(); x.globalAlpha = colorsDark ? 0.5 : 0.35; x.fillStyle = T.lo;
      x.beginPath(); x.arc(cx + rad * 0.16, cy + rad * 0.16, rad * 0.82, 0, 7); x.fill(); x.restore();
      x.strokeStyle = T.rim; x.globalAlpha = colorsDark ? 0.22 : 0.18; x.lineWidth = 1.2;
      x.beginPath(); x.arc(cx, cy, rad * 0.92, Math.PI * 1.05, Math.PI * 1.75); x.stroke(); x.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }

  function buildBackdrop(P) {
    buildSkyPlane(P);
    buildEarth(P);
    buildCity(P);
    if (!colorsDark) return;

    const N = 1300, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const palettes = [[0.8, 0.86, 1.0], [0.75, 0.95, 0.95], [1.0, 0.93, 0.84], [1, 1, 1], [1, 1, 1]];
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 320;
      const y = 6 + Math.random() * 90;
      const z = SKY_Z - Math.random() * 90;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const cc = palettes[(Math.random() * palettes.length) | 0], b = 0.5 + Math.random() * 0.5;
      col[i * 3] = cc[0] * b; col[i * 3 + 1] = cc[1] * b; col[i * 3 + 2] = cc[2] * b;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.1, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, map: dotTexture(), blending: THREE.AdditiveBlending }));
    stars.renderOrder = -2; scene.add(stars);
    stars.userData.skyZ = SKY_Z;

    galaxy = new THREE.Group();
    const g1 = galaxySprite(0x6fd3c4, 0x7a8cff, 150);
    g1.position.set(-55, 42, SKY_Z + 10); g1.scale.set(70, 70, 1); g1.material.rotation = 0.4; galaxy.add(g1);
    const g2 = galaxySprite(0x7aa2ff, 0x6fd3c4, 120);
    g2.position.set(60, 30, SKY_Z - 20); g2.scale.set(55, 55, 1); g2.material.rotation = -0.6; galaxy.add(g2);
    const g3 = galaxySprite(0x8fa0ff, 0x6fd3c4, 130);
    g3.position.set(5, 58, SKY_Z - 40); g3.scale.set(90, 60, 1); g3.material.rotation = 1.1; galaxy.add(g3);
    galaxy.renderOrder = -3; galaxy.userData.skyZ = SKY_Z; scene.add(galaxy);
  }

  function skyGradient(dark) {
    const W = 8, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, H);
    if (dark) { g.addColorStop(0, "#04060d"); g.addColorStop(0.58, "#081020"); g.addColorStop(1, "#0b1c30"); }
    else { g.addColorStop(0, "#c6d3ee"); g.addColorStop(0.5, "#dfe7f4"); g.addColorStop(1, "#eef1ec"); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    return new THREE.CanvasTexture(c);
  }
  function buildSkyPlane(P) {
    const tex = skyGradient(colorsDark);
    skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(760, 380),
      new THREE.MeshBasicMaterial({ map: tex, depthWrite: false, depthTest: false, fog: false }));
    skyPlane.position.set(0, 60, SKY_Z - 60);
    skyPlane.renderOrder = -10;
    skyPlane.userData.baseZ = SKY_Z - 60;
    scene.add(skyPlane);
  }

  function earthTexture() {
    const W = 1024, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");

    const xOf = (lon) => (((((lon - 15) / 360) + 0.25) % 1) + 1) % 1 * W;
    const yOf = (lat) => (90 - lat) / 180 * H;
    const og = x.createLinearGradient(0, 0, 0, H);
    og.addColorStop(0, "#061322"); og.addColorStop(0.5, "#0a2038"); og.addColorStop(1, "#061322");
    x.fillStyle = og; x.fillRect(0, 0, W, H);
    x.strokeStyle = "rgba(111,211,196,0.10)"; x.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 30) { const px = xOf(lon); x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke(); }
    for (let lat = -60; lat <= 60; lat += 30) { const py = yOf(lat); x.beginPath(); x.moveTo(0, py); x.lineTo(W, py); x.stroke(); }
    const AFRICA = [[-17,21],[-16,14],[-11,6],[-4,5],[4,6],[9,2],[9,-1],[13,-6],[12,-16],[17,-29],[20,-35],[27,-34],[33,-27],[40,-16],[41,-3],[51,12],[44,10],[43,13],[44,16],[37,21],[33,27],[32,31],[25,32],[12,34],[10,37],[0,36],[-7,34],[-12,25],[-17,21]];
    const EURASIA = [[-10,36],[-9,43],[-1,44],[-2,49],[2,51],[8,54],[8,58],[5,58],[9,63],[14,68],[22,70],[28,71],[34,70],[30,66],[40,67],[55,70],[70,73],[100,77],[135,73],[160,69],[170,66],[180,62],[160,60],[145,45],[140,34],[130,34],[122,40],[122,30],[108,21],[105,9],[100,5],[92,21],[88,22],[80,8],[77,8],[73,20],[66,25],[57,26],[48,30],[48,13],[43,12],[44,25],[36,37],[26,40],[28,41],[18,40],[16,38],[12,44],[8,44],[0,43],[-10,36]];
    const NAMERICA = [[-168,66],[-150,70],[-125,70],[-95,73],[-82,73],[-62,60],[-55,52],[-66,46],[-70,41],[-75,35],[-81,25],[-97,26],[-106,30],[-117,32],[-124,40],[-126,48],[-131,54],[-150,60],[-168,66]];
    const SAMERICA = [[-80,9],[-60,11],[-50,0],[-35,-7],[-40,-23],[-58,-35],[-67,-46],[-74,-53],[-71,-40],[-70,-20],[-79,-4],[-80,9]];
    const AUS = [[114,-22],[130,-12],[142,-11],[150,-25],[146,-38],[135,-35],[123,-34],[114,-22]];
    const GREENLAND = [[-45,60],[-30,70],[-18,76],[-45,83],[-60,76],[-50,66],[-45,60]];
    const draw = (poly) => {
      x.beginPath();
      poly.forEach((p, i) => { const px = xOf(p[0]), py = yOf(p[1]); i ? x.lineTo(px, py) : x.moveTo(px, py); });
      x.closePath();
      x.save(); x.shadowColor = "rgba(120,235,190,0.9)"; x.shadowBlur = 16;
      x.fillStyle = "rgba(26,120,96,0.55)"; x.fill(); x.restore();
      x.strokeStyle = "rgba(130,240,200,0.95)"; x.lineWidth = 2; x.stroke();
    };
    [AFRICA, EURASIA, NAMERICA, SAMERICA, AUS, GREENLAND].forEach(draw);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function haloTexture(dark) {
    const s = 256, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d"), g = x.createRadialGradient(s / 2, s / 2, s * 0.30, s / 2, s / 2, s * 0.5);
    const col = dark ? "111,211,196" : "96,150,225";
    g.addColorStop(0, "rgba(" + col + ",0)");
    g.addColorStop(0.56, "rgba(" + col + ",0.55)");
    g.addColorStop(0.74, "rgba(" + col + ",0.16)");
    g.addColorStop(1, "rgba(" + col + ",0)");
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(c);
  }
  function buildEarth(P) {
    const R = 12, tex = earthTexture();
    const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 48),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex,
        emissiveIntensity: colorsDark ? 0.72 : 0.42, roughness: 1, metalness: 0, fog: false }));
    globe.position.set(0, 46, SKY_Z + 18);
    globe.rotation.x = -0.28;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(colorsDark),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: colorsDark ? 0.7 : 0.45, fog: false }));
    halo.scale.set(R * 3.0, R * 3.0, 1); halo.position.set(0, 46, SKY_Z + 16);
    earth = new THREE.Group();
    earth.add(halo); earth.add(globe); earth.renderOrder = -4;
    earth.userData.globe = globe;
    scene.add(earth);
  }

  function windowTexture(dark, accent) {
    const W = 64, H = 128, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = dark ? "#060c17" : "#2a3550"; x.fillRect(0, 0, W, H);
    const acc = "#" + (accent || 0x6fd3c4).toString(16).padStart(6, "0");
    const cols = [acc, "#ffe2b0", "#ffe2b0", "#dfe9ff", "#dfe9ff", "#ffffff"];
    for (let gy = 6; gy < H - 4; gy += 9) {
      for (let gx = 5; gx < W - 4; gx += 9) {
        if (Math.random() < 0.62) continue;
        x.globalAlpha = dark ? (0.45 + Math.random() * 0.5) : (0.3 + Math.random() * 0.35);
        x.fillStyle = cols[(Math.random() * cols.length) | 0];
        x.fillRect(gx, gy, 4, 3);
      }
    }
    x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function buildCity(P) {
    city = new THREE.Group();
    const accents = [0x6fd3c4, 0x6fd3c4, 0x7aa2ff, 0x7aa2ff, 0xf2b33d];

    const tones = colorsDark ? [0x0b1322, 0x0e1a31, 0x121d36] : [0x58637f, 0x646f8b, 0x4e586f];
    const N = 110;
    const antMat = new THREE.MeshStandardMaterial({ color: colorsDark ? 0x4a5468 : 0x6a7486, roughness: 0.6, metalness: 0.4, fog: false });
    for (let i = 0; i < N; i++) {
      const bx = (Math.random() - 0.5) * 230;
      if (Math.abs(bx) < 9) continue;
      const back = i % 2 === 1;
      const w = 2.0 + Math.random() * 3.6;
      const h = back ? 10 + Math.random() * 22 : 4 + Math.random() * 14;
      const d = 2.0 + Math.random() * 3.2;
      const bz = back ? SKY_Z - 26 + Math.random() * 10 : SKY_Z - 10 + Math.random() * 22;
      const accent = accents[(Math.random() * accents.length) | 0];
      const tone = tones[(Math.random() * tones.length) | 0];
      const b = new THREE.Group(); b.position.set(bx, 0, bz);
      const mat = new THREE.MeshStandardMaterial({ color: tone, roughness: 1, metalness: 0.15,
        emissive: accent, emissiveIntensity: colorsDark ? (back ? 0.05 : 0.08) : 0.04, fog: false });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); body.position.y = h / 2 - 1; b.add(body);

      const wt = windowTexture(colorsDark, accent);
      wt.repeat.set(Math.max(1, Math.round(w / 2)), Math.max(2, Math.round(h / 3)));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.9),
        new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false,
          blending: colorsDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          opacity: colorsDark ? (back ? 0.55 : 0.85) : 0.55, fog: false }));
      face.position.set(0, h / 2 - 1, d / 2 + 0.02); b.add(face);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.16, d * 1.02),
        new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: colorsDark ? 0.6 : 0.3, roughness: 0.4, fog: false }));
      crown.position.y = h - 1; b.add(crown);

      if (h > 13 && Math.random() < 0.6) {
        const w2 = w * 0.6, h2 = 2 + Math.random() * 4;
        const top = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d * 0.6), mat); top.position.y = h - 1 + h2 / 2; b.add(top);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), antMat); mast.position.y = h - 1 + h2 + 1.1; b.add(mast);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xff5a5a, emissive: 0xff5a5a, emissiveIntensity: colorsDark ? 1.1 : 0.4, fog: false }));
        beacon.position.y = h - 1 + h2 + 2.3; b.add(beacon);
      }
      city.add(b);
    }
    if (colorsDark) {
      const hz = document.createElement("canvas"); hz.width = 8; hz.height = 128;
      const hx = hz.getContext("2d"), hg = hx.createLinearGradient(0, 0, 0, 128);
      hg.addColorStop(0, "rgba(60,120,170,0)"); hg.addColorStop(0.7, "rgba(70,140,180,0.16)"); hg.addColorStop(1, "rgba(111,211,196,0.28)");
      hx.fillStyle = hg; hx.fillRect(0, 0, 8, 128);
      const haze = new THREE.Mesh(new THREE.PlaneGeometry(420, 30),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hz), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      haze.position.set(0, 12, SKY_Z - 30); city.add(haze);
    }
    city.renderOrder = -3; scene.add(city);
  }

  function dotTexture() {
    const s = 32, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d"), grd = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.5, "rgba(255,255,255,0.6)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = grd; x.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(c);
  }
  function galaxySprite(c1, c2, size) {
    const s = 256, cv = document.createElement("canvas"); cv.width = cv.height = s;
    const x = cv.getContext("2d");
    const col = (h) => "#" + h.toString(16).padStart(6, "0");

    const grd = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, "rgba(255,255,255,0.9)");
    grd.addColorStop(0.25, col(c1) + "cc");
    grd.addColorStop(0.55, col(c2) + "66");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = grd; x.beginPath(); x.ellipse(s / 2, s / 2, s / 2, s / 3.2, 0, 0, 7); x.fill();

    x.globalCompositeOperation = "lighter";
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * 7, rr = Math.random() * (s / 2.4);
      const px = s / 2 + Math.cos(a) * rr, py = s / 2 + Math.sin(a) * rr * 0.6;
      x.fillStyle = "rgba(255,255,255," + (Math.random() * 0.8) + ")";
      x.fillRect(px, py, Math.random() < 0.15 ? 2 : 1, 1);
    }
    const tex = new THREE.CanvasTexture(cv);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  function digitTexture(ch, colorHex) {
    const s = 48, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d");
    x.font = "700 40px 'Martian Mono', monospace"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillStyle = "#" + colorHex.toString(16).padStart(6, "0");
    x.fillText(ch, s / 2, s / 2 + 2);
    const t = new THREE.CanvasTexture(c); return t;
  }
  let _digitCache = {}, _emberTex = null;
  function emberTex() { if (!_emberTex) _emberTex = dotTexture(); return _emberTex; }
  function digitSprite(ch, colorHex) {
    const k = ch + colorHex;
    if (!_digitCache[k]) _digitCache[k] = digitTexture(ch, colorHex);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: _digitCache[k], transparent: true, opacity: 1, depthWrite: false, blending: colorsDark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    return sp;
  }
  function spawnMeteor() {

    const colorHex = colorsDark
      ? (Math.random() < 0.7 ? 0x6fd3c4 : 0x9fc0ff)
      : (Math.random() < 0.5 ? 0x0f766e : 0xb9741a);
    const group = new THREE.Group();
    const fromLeft = Math.random() < 0.5;
    const startX = (fromLeft ? -1 : 1) * (40 + Math.random() * 18);
    const startY = 28 + Math.random() * 26;
    const startZ = camera.position.z - 70 - Math.random() * 40;
    group.position.set(startX, startY, startZ);
    const vx = (fromLeft ? 1 : -1) * (26 + Math.random() * 16);
    const vy = -(5 + Math.random() * 5);
    const vz = (Math.random() - 0.5) * 8;

    const size = 0.55 + Math.random() * 1.0;

    const headColor = colorsDark ? 0x9fe6dc : 0xb9741a;
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTex(), color: headColor, transparent: true, depthWrite: false, blending: colorsDark ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: colorsDark ? 1 : 0.9 }));
    const hs = 3.4 * size; head.scale.set(hs, hs, 1); group.add(head);
    if (colorsDark) {
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 }));
      const cs = 1.7 * size; core.scale.set(cs, cs, 1); group.add(core);
    }
    scene.add(group);
    meteors.push({ group, head, colorHex, vx, vy, vz, size, trail: [], emitAcc: 0, life: 0, maxLife: 3.6, dir: new THREE.Vector3(vx, vy, vz).normalize() });
  }
  function updateMeteors(dt) {
    if (!colorsDark) { if (meteors.length) clearMeteors(); return; }
    meteorTimer -= dt;
    if (meteorTimer <= 0 && meteors.length < 3) { spawnMeteor(); meteorTimer = 2.6 + Math.random() * 2.4; }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life += dt;
      m.group.position.x += m.vx * dt;
      m.group.position.y += m.vy * dt;
      m.group.position.z += m.vz * dt;

      m.emitAcc += dt;
      const step = 0.06;
      while (m.emitAcc >= step) {
        m.emitAcc -= step;
        const d = digitSprite(Math.random() < 0.5 ? "0" : "1", m.colorHex);
        d.position.copy(m.group.position);
        const ds = 2.0 * m.size; d.scale.set(ds, ds, 1);
        d.userData.age = 0; d.userData.fire = false;
        scene.add(d); m.trail.push(d);
        while (m.trail.length > 16) { const o = m.trail.shift(); scene.remove(o); o.material.dispose(); }
      }
      for (let j = m.trail.length - 1; j >= 0; j--) {
        const d = m.trail[j]; d.userData.age += dt;
        const fromHead = (m.trail.length - 1) - j;
        const k = 1 - d.userData.age / 1.5;
        if (k <= 0) { scene.remove(d); d.material.dispose(); m.trail.splice(j, 1); continue; }
        if (fromHead >= 6 && !d.userData.fire) {
          d.userData.fire = true;
          d.material.map = emberTex();
          d.material.color = new THREE.Color(colorsDark ? 0x2f6f6a : 0x6b3a14);
          d.material.needsUpdate = true;
        }
        if (d.userData.fire) {
          d.material.opacity = (colorsDark ? 0.5 : 0.42) * k;
          const sc = 2.6 * m.size * (0.5 + k * 0.6); d.scale.set(sc, sc, 1);
        } else {
          d.material.opacity = (colorsDark ? 1 : 0.85) * Math.min(1, k + 0.25);
          const sc = 2.0 * m.size * (0.75 + k * 0.25); d.scale.set(sc, sc, 1);
        }
      }
      m.head.material.opacity = clamp(1 - (m.life - m.maxLife + 1), 0, 1);
      if (m.life > m.maxLife && m.trail.length === 0) {
        scene.remove(m.group); m.head.material.dispose(); meteors.splice(i, 1);
      }
    }
  }
  function clearMeteors() {
    meteors.forEach((m) => { m.trail.forEach((d) => { scene.remove(d); d.material.dispose(); }); scene.remove(m.group); });
    meteors = []; meteorTimer = 1.5;
  }

  function build() {
    const P = palette();
    scene = new THREE.Scene();
    scene.background = new THREE.Color(P.bg);

    scene.fog = new THREE.Fog(P.fog, colorsDark ? 26 : 32, colorsDark ? 90 : 92);
    camera = new THREE.PerspectiveCamera(58, viewW / viewH || 1.6, 0.1, 400);
    camera.position.set(0, 4.2, avatar ? avatar.position.z + 7.5 : WALK_MAX + 7.5);

    scene.add(new THREE.AmbientLight(0xffffff, colorsDark ? 0.5 : 0.85));
    const key = new THREE.DirectionalLight(0xffffff, colorsDark ? 0.85 : 0.9); key.position.set(-6, 14, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(colorsDark ? 0x6fd3c4 : 0xffffff, colorsDark ? 0.55 : 0.25); rim.position.set(8, 6, -10); scene.add(rim);

    buildBackdrop(P);

    const groundTex = makeGroundTexture();
    groundTex.repeat.set(10, (Math.abs(ROAD_END) + 120) / 24);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, Math.abs(ROAD_END) + 120),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, map: groundTex }));
    ground.rotation.x = -Math.PI / 2; ground.position.z = ROAD_END / 2; scene.add(ground);

    const roadLen = Math.abs(ROAD_END) + 60;
    const roadTex = makeGridTexture(P);
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(3, roadLen / 2);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(6.2, roadLen),
      new THREE.MeshStandardMaterial({ color: colorsDark ? 0xffffff : 0x8d96a6, roughness: 0.6, metalness: 0.3, map: roadTex,
        emissive: 0x000000, emissiveIntensity: 0 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, ROAD_END / 2); scene.add(road);
    scene.userData.roadTex = roadTex;

    const dashMat = new THREE.MeshBasicMaterial({ color: colorsDark ? 0xdfe6f0 : 0x5a6476, transparent: true, opacity: colorsDark ? 0.28 : 0.45 });
    const dashGeo = new THREE.PlaneGeometry(0.1, 1.2);
    for (let z = WALK_MAX; z > ROAD_END; z -= 3.2) {
      const d = new THREE.Mesh(dashGeo, dashMat); d.rotation.x = -Math.PI / 2; d.position.set(0, 0.04, z); scene.add(d);
    }

    const edgeC = colorsDark ? 0xdfe6f0 : 0x5a6476;
    const edgeMat = new THREE.MeshBasicMaterial({ color: edgeC, transparent: true, opacity: colorsDark ? 0.6 : 0.7 });
    [-3.18, 3.18].forEach((x) => {
      const e = new THREE.Mesh(new THREE.PlaneGeometry(0.05, roadLen), edgeMat);
      e.rotation.x = -Math.PI / 2; e.position.set(x, 0.05, ROAD_END / 2); scene.add(e);

      const g2 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, roadLen),
        new THREE.MeshBasicMaterial({ color: colorsDark ? 0x8fb4ff : edgeC, transparent: true, opacity: colorsDark ? 0.05 : 0.04 }));
      g2.rotation.x = -Math.PI / 2; g2.position.set(x, 0.035, ROAD_END / 2); scene.add(g2);
    });

    addSideHeader("WORK · STUDY · RESEARCH", -1, P.work);
    addSideHeader("CERTIFICATIONS", 1, P.cert);

    leftStops.forEach((s) => addMarker(s, P));
    rightStops.forEach((s) => addMarker(s, P));

    for (let i = 0; i <= maxIndex; i++) { addLamp(-3.8, laneZ(i) + SEG / 2, P); addLamp(3.8, laneZ(i) + SEG / 2, P); }

    avatar = buildAvatar(P); avatar.position.z = player.z; scene.add(avatar);
    buildUfo(); if (player.z <= WALK_MIN + 2) ufo.done = true; showUfoUI(null);

    try {
      if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloom = new THREE.UnrealBloomPass(new THREE.Vector2(viewW, viewH), colorsDark ? 0.26 : 0.08, 0.5, 0.82);
        composer.addPass(bloom);
      }
    } catch (e) { composer = null; }

    built = true;
    selectStop(selected || leftStops[0] || rightStops[0], true);
  }

  function addSideHeader(text, side, colorHex) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.8),
      new THREE.MeshBasicMaterial({ map: textPlaque(text, colorHex), transparent: true, depthWrite: false }));
    // Sit the banner inward from the lane so it stays fully inside the canvas
    // (the side panel narrows the view on the right).
    m.position.set(side * (SIDE_X - 1.7), 4.5, START_Z + 1);
    m.rotation.y = side < 0 ? Math.PI * 0.1 : -Math.PI * 0.1;
    scene.add(m);
  }

  function addMarker(s, P) {
    const accent = s.kind === "work" ? P.work : s.kind === "edu" ? P.edu : s.kind === "research" ? P.research : P.cert;
    const group = new THREE.Group();
    group.position.set(s.side * SIDE_X, 0, s.z);
    group.rotation.y = s.side * -0.95;

    const SW = 4.4, SH = 2.4, CY = 2.75;
    const alu = new THREE.MeshStandardMaterial({ color: colorsDark ? 0x9aa1ad : 0xc3c8d1, roughness: 0.32, metalness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.18, metalness: 0.6 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.07, 64), alu);
    base.scale.z = 0.55; base.position.y = 0.035; group.add(base);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, CY - SH / 2 + 0.1, 0.07), alu);
    stand.position.set(0, (CY - SH / 2) / 2 + 0.05, -0.08); group.add(stand);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.14, SH + 0.14, 0.09), glass);
    bezel.position.set(0, CY, 0); group.add(bezel);
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(bezel.geometry),
      new THREE.LineBasicMaterial({ color: colorsDark ? 0x3a4252 : 0x8d95a3, transparent: true, opacity: 0.8 }));
    frame.position.copy(bezel.position); group.add(frame);

    const tag = s.kind === "cert" ? "Certification" + (s.short ? " · " + s.short : "") : (s.kind === "edu" ? "Education" : s.kind === "research" ? "Research" : (s.present ? "Experience · Now" : "Experience"));
    const sub = s.kind === "cert" ? ((s.issued || "") + (s.expires ? " – " + s.expires : "")) : s.kind === "research" ? (s.from || "") : ((s.from || "") + (s.to ? " – " + s.to : ""));
    const org = s.kind === "cert" ? (s.org || "") : s.kind === "research" ? (s.org || "") : [s.org, s.place].filter(Boolean).join(" · ");
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH),
      new THREE.MeshBasicMaterial({ map: makeSignTexture({ tag, title: s.title, org, sub }, accent), transparent: true }));
    screen.position.set(0, CY, 0.047); group.add(screen);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH),
      new THREE.MeshBasicMaterial({ map: sheenTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
    sheen.position.set(0, CY, 0.05); group.add(sheen);

    const beacon = new THREE.Mesh(new THREE.BoxGeometry(SW * 0.36, 0.025, 0.02),
      new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.9, roughness: 0.3 }));
    beacon.position.set(0, CY - SH / 2 - 0.02, 0.05); group.add(beacon);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(SW * 1.9, SH * 2.1),
      new THREE.MeshBasicMaterial({ map: softGlowTexture(), color: accent, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    glow.position.set(0, CY, -0.12); group.add(glow);

    const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ map: softGlowTexture(), color: accent, transparent: true, depthWrite: false, opacity: 0, blending: colorsDark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; group.add(ring);

    scene.add(group);
    markers.push({ stop: s, group, beacon, ring, glow, accent });
  }

  let _sheen = null, _softGlow = null;
  function sheenTexture() {
    if (_sheen) return _sheen;
    const c = document.createElement("canvas"); c.width = 256; c.height = 128;
    const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 256, 128);
    g.addColorStop(0, "rgba(255,255,255,0.10)"); g.addColorStop(0.38, "rgba(255,255,255,0.03)");
    g.addColorStop(0.39, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    return (_sheen = new THREE.CanvasTexture(c));
  }
  function softGlowTexture() {
    if (_softGlow) return _softGlow;
    const s = 128, c = document.createElement("canvas"); c.width = c.height = s;
    const x = c.getContext("2d"), g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,0.55)"); g.addColorStop(0.45, "rgba(255,255,255,0.18)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    return (_softGlow = new THREE.CanvasTexture(c));
  }

  function addLamp(x, z, P) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorsDark ? 0x2b313c : 0x9aa1ad, roughness: 0.35, metalness: 0.8 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 3.6, 16), mat);
    pole.position.y = 1.8; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.12), mat);
    arm.position.set(x < 0 ? 0.22 : -0.22, 3.6, 0); g.add(arm);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.09),
      new THREE.MeshStandardMaterial({ color: P.lamp, emissive: colorsDark ? P.lamp : 0x000000, emissiveIntensity: colorsDark ? 1.2 : 0, roughness: 0.4 }));
    lens.position.set(x < 0 ? 0.24 : -0.24, 3.57, 0); g.add(lens);
    g.position.set(x, 0, z); scene.add(g);
  }

  function buildAvatar(P) {
    const g = new THREE.Group();

    const chassis = new THREE.MeshStandardMaterial({ color: colorsDark ? 0xe4e8ef : 0xf2f4f7, roughness: 0.32, metalness: 0.25 });
    const plate = new THREE.MeshStandardMaterial({ color: colorsDark ? 0x262b34 : 0x3a404c, roughness: 0.45, metalness: 0.55 });
    const glowC = colorsDark ? 0x8fb4ff : 0x2f6fd6;
    const glow = new THREE.MeshStandardMaterial({ color: glowC, emissive: glowC, emissiveIntensity: colorsDark ? 0.7 : 0.45, roughness: 0.25 });
    const glowA = glow;

    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    const cap = (r, l, m) => new THREE.Mesh(THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(r, l, 6, 16) : new THREE.CylinderGeometry(r, r, l + r * 2, 16), m);

    const pelvis = cap(0.15, 0.12, chassis); pelvis.rotation.z = Math.PI / 2; pelvis.scale.set(1, 1, 0.8); pelvis.position.y = 0.98; g.add(pelvis);
    [-1, 1].forEach((sd) => { const hip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 16), plate); hip.position.set(sd * 0.16, 0.92, 0); g.add(hip); });
    const torso = cap(0.33, 0.3, chassis); torso.scale.z = 0.66; torso.position.y = 1.44; g.add(torso);
    const chestPlate = box(0.42, 0.34, 0.04, plate); chestPlate.position.set(0, 1.5, 0.21); g.add(chestPlate);

    avatarCore = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 20), glow);
    avatarCore.position.set(0, 1.5, 0.24); g.add(avatarCore);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 10, 32), glow); collar.rotation.x = Math.PI / 2; collar.position.y = 1.86; g.add(collar);

    const neck = box(0.16, 0.12, 0.16, plate); neck.position.y = 1.94; g.add(neck);
    const head = cap(0.22, 0.12, chassis); head.position.y = 2.2; g.add(head);
    avatarVisor = box(0.36, 0.11, 0.06, plate); avatarVisor.position.set(0, 2.22, 0.19); g.add(avatarVisor);
    const visorLine = box(0.3, 0.025, 0.065, glow); visorLine.position.set(0, 2.22, 0.195); g.add(visorLine);

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), plate); ant.position.set(0.12, 2.52, -0.02); g.add(ant);
    const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), glowA); antTip.position.set(0.12, 2.66, -0.02); g.add(antTip);

    const pack = cap(0.17, 0.16, chassis); pack.scale.z = 0.55; pack.position.set(0, 1.46, -0.24); g.add(pack);
    const packLine = box(0.03, 0.26, 0.02, glow); packLine.position.set(0, 1.46, -0.33); g.add(packLine);

    const makeArm = (side) => {
      const arm = new THREE.Group();
      const upper = cap(0.085, 0.3, chassis); upper.position.y = -0.22; arm.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), plate); elbow.position.y = -0.44; arm.add(elbow);
      const fore = cap(0.075, 0.28, chassis); fore.position.y = -0.66; arm.add(fore);
      arm.position.set(side * 0.42, 1.68, 0);
      g.add(arm);
      return arm;
    };
    avatarArmL = makeArm(-1); avatarArmR = makeArm(1);

    const makeLeg = (side) => {
      const leg = new THREE.Group();
      const thigh = cap(0.1, 0.34, chassis); thigh.position.y = -0.28; leg.add(thigh);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), plate); knee.position.y = -0.54; leg.add(knee);
      const shin = cap(0.09, 0.32, chassis); shin.position.y = -0.78; leg.add(shin);
      const foot = box(0.17, 0.09, 0.3, plate); foot.position.set(0, -1.0, 0.06); leg.add(foot);
      leg.position.set(side * 0.16, 0.92, 0);
      g.add(leg);
      return leg;
    };
    avatarLegL = makeLeg(-1); avatarLegR = makeLeg(1);

    return g;
  }

  // ---------- timeline HUD ----------
  let hud = null, hudYear = null;
  const allStops = leftStops.concat(rightStops);
  const firstYear = Math.floor(Math.min.apply(null, allStops.map((s) => s.t)));
  const lastYear = Math.floor(NOW);
  function ensureHud() {
    if (hud || !canvasHolder) return;
    hud = document.createElement("div"); hud.className = "cv-hud"; hud.setAttribute("aria-hidden", "true");
    hud.innerHTML = `<span class="cv-hud__year">${firstYear}</span>
      <span class="cv-hud__range">${firstYear}</span>
      <span class="cv-hud__track"><span class="cv-hud__fill"></span></span>
      <span class="cv-hud__range">${lastYear}</span>
      <span class="cv-hud__stats"><b>${new Set(works.map((w) => String(w.title || "").trim().toLowerCase())).size}</b> ${new Set(works.map((w) => String(w.title || "").trim().toLowerCase())).size === 1 ? "role" : "roles"} · <b>${certs.length}</b> certs</span>`;
    canvasHolder.appendChild(hud);
    hud._year = hud.querySelector(".cv-hud__year"); hud._fill = hud.querySelector(".cv-hud__fill");
  }
  function updateHud() {
    ensureHud(); if (!hud) return;
    const k = clamp((WALK_MAX - player.z) / (WALK_MAX - WALK_MIN), 0, 1);
    hud._fill.style.transform = "scaleX(" + k.toFixed(3) + ")";
    let best = null, bd = Infinity;
    for (const s of allStops) { const d = Math.abs(s.z - player.z); if (d < bd) { bd = d; best = s; } }
    const y = best ? Math.floor(best.t) : firstYear;
    if (y !== hudYear) {
      hudYear = y; hud._year.textContent = y;
      hud._year.classList.remove("is-tick"); void hud._year.offsetWidth; hud._year.classList.add("is-tick");
    }
  }

  // ---------- UFO finale ----------
  const UFO_HOVER = () => new THREE.Vector3(0, 3.1, WALK_MIN - 5.5);
  const ufo = { group: null, lights: [], beam: null, state: "hidden", t: 0, done: false, from: null, to: null };
  let ufoUI = null;

  function buildUfo() {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: colorsDark ? 0xc4cad4 : 0xd9dde4, roughness: 0.22, metalness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.3, metalness: 0.7 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(1.7, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), hullMat);
    top.scale.y = 0.26; g.add(top);
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(1.7, 64, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), darkMat);
    bottom.scale.y = 0.2; g.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.05, 16, 128), hullMat);
    rim.rotation.x = Math.PI / 2; g.add(rim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.38, emissive: 0x6fb8ff, emissiveIntensity: 0.25 }));
    dome.position.y = 0.3; g.add(dome);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xdff3ff, emissive: 0x9fd8ff, emissiveIntensity: 1.2 }));
    core.position.y = 0.42; g.add(core);
    ufo.lights = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xe8f3ff, emissive: 0x9fd0ff, emissiveIntensity: 0.4 }));
      l.position.set(Math.cos(a) * 1.5, -0.12, Math.sin(a) * 1.5); g.add(l); ufo.lights.push(l);
    }
    const under = new THREE.Mesh(new THREE.CircleGeometry(0.7, 48),
      new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.85 }));
    under.rotation.x = Math.PI / 2; under.position.y = -0.33; g.add(under);

    const bc = document.createElement("canvas"); bc.width = 4; bc.height = 128;
    const bx = bc.getContext("2d"), bg = bx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, "rgba(160,215,255,0.55)"); bg.addColorStop(1, "rgba(160,215,255,0)");
    bx.fillStyle = bg; bx.fillRect(0, 0, 4, 128);
    ufo.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.9, 3.0, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    ufo.beam.position.y = -1.85; g.add(ufo.beam);

    g.visible = false;
    ufo.group = g; ufo.state = "hidden"; ufo.t = 0;
    scene.add(g);
  }

  const ease = { out: (k) => 1 - Math.pow(1 - k, 3), in: (k) => k * k * k, inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2) };

  function ufoArrive() {
    const H = UFO_HOVER();
    // Start just above the hover spot (not far away) so it is prominent at once and
    // drops straight in, instead of taking seconds to travel in from the horizon.
    ufo.from = new THREE.Vector3(H.x + 2.5, H.y + 12, H.z - 3); ufo.to = H;
    ufo.group.position.copy(ufo.from); ufo.group.visible = true;
    ufo.state = "arrive"; ufo.t = 0;
  }
  function ufoLeave() {
    if (!ufo.group || ufo.state === "hidden" || ufo.state === "leave") return;
    ufo.from = ufo.group.position.clone(); ufo.to = new THREE.Vector3(38, 34, ufo.from.z - 60);
    ufo.state = "leave"; ufo.t = 0; ufo.done = true;
    showUfoUI(null);
  }
  function updateUfo(dt, t) {
    if (!ufo.group || ufo.state === "hidden") return;
    const g = ufo.group;
    g.rotation.y += dt * (ufo.state === "leave" ? 2.2 : 0.7);
    ufo.lights.forEach((l, i) => { l.material.emissiveIntensity = 0.35 + 1.3 * Math.max(0, Math.sin(t * 5 - i * 0.6)); });
    if (ufo.state === "arrive") {
      ufo.t = Math.min(1, ufo.t + dt / 0.85);
      const k = ease.out(ufo.t);
      g.position.lerpVectors(ufo.from, ufo.to, k);
      g.position.y = ufo.from.y + (ufo.to.y - ufo.from.y) * ease.inOut(ufo.t);
      g.rotation.z = (1 - k) * 0.35;
      if (ufo.t >= 1) { ufo.state = "hover"; ufo.t = 0; showUfoUI("ask"); }
    } else if (ufo.state === "hover") {
      ufo.t += dt;
      g.position.y = ufo.to.y + Math.sin(ufo.t * 1.6) * 0.12;
      g.rotation.z = Math.sin(ufo.t * 1.1) * 0.04;
      ufo.beam.material.opacity = Math.min(0.9, ufo.beam.material.opacity + dt * 0.8);
    } else if (ufo.state === "leave") {
      ufo.t = Math.min(1, ufo.t + dt / 2.2);
      ufo.beam.material.opacity = Math.max(0, ufo.beam.material.opacity - dt * 2);
      g.position.lerpVectors(ufo.from, ufo.to, ease.in(ufo.t));
      g.rotation.z = -ease.in(ufo.t) * 0.4;
      if (ufo.t >= 1) { ufo.state = "hidden"; g.visible = false; }
    }
  }

  function ensureUfoUI() {
    if (ufoUI || !canvasHolder) return;
    ufoUI = document.createElement("div");
    ufoUI.className = "cv-ufo"; ufoUI.setAttribute("role", "dialog"); ufoUI.setAttribute("aria-live", "polite");
    canvasHolder.appendChild(ufoUI);
    ufoUI.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ufo]"); if (!b) return;
      answerUfo(b.getAttribute("data-ufo"));
    });
  }
  function showUfoUI(mode) {
    ensureUfoUI(); if (!ufoUI) return;
    if (!mode) { ufoUI.classList.remove("is-on"); return; }
    if (mode === "ask") {
      ufoUI.innerHTML = `<div class="cv-ufo__card">
        <div class="cv-ufo__eyebrow"><span class="cv-ufo__pulse"></span>Incoming transmission</div>
        <p class="cv-ufo__q">You've reached the end of the road. Are you interested in what I'm working on right now?</p>
        <div class="cv-ufo__actions">
          <button type="button" class="cv-ufo__btn" data-ufo="n">No <kbd>N</kbd></button>
          <button type="button" class="cv-ufo__btn is-primary" data-ufo="y">Yes <kbd>Y</kbd></button>
        </div></div>`;
    } else {
      ufoUI.innerHTML = `<div class="cv-ufo__card">
        <div class="cv-ufo__eyebrow"><span class="cv-ufo__pulse"></span>Currently</div>
        <p class="cv-ufo__q">What I'm working on now</p>
        <ul class="cv-ufo__list">
          <li><strong>Security research</strong> on multiple products used in OT and industrial control environments.</li>
          <li><strong>Red teaming:</strong> working toward CRTO and CRTL.</li>
          <li><strong>Malware development:</strong> training with Maldev Academy.</li>
        </ul>
        <div class="cv-ufo__actions">
          ${S.links && S.links.linkedin ? `<a class="cv-ufo__btn" href="${esc(S.links.linkedin)}" target="_blank" rel="noopener">LinkedIn ↗</a>` : ""}
          ${S.links && S.links.email ? `<a class="cv-ufo__btn" href="${esc(S.links.email)}">Get in touch</a>` : ""}
          <button type="button" class="cv-ufo__btn is-primary" data-ufo="close">Continue exploring</button>
        </div></div>`;
    }
    ufoUI.classList.remove("is-on"); void ufoUI.offsetWidth; ufoUI.classList.add("is-on");
    const first = ufoUI.querySelector(".is-primary"); if (first) first.focus({ preventScroll: true });
  }
  function answerUfo(a) {
    if (ufo.state !== "hover") return;
    if (a === "y") { showUfoUI("info"); return; }
    if (a === "n") { player.turn = Math.PI; player.auto = 1.3; }
    ufoLeave();
  }
  function ufoDialogOpen() { return ufo.state === "hover"; }

  function selectStop(stop, instant) {
    if (!stop) { renderPanel(null); return; }
    selected = stop;
    markers.forEach((m) => {
      const on = m.stop === stop;
      m.ring.material.opacity = on ? (colorsDark ? 0.55 : 0.35) : 0;
      m.glow.material.opacity = on ? (colorsDark ? 0.32 : 0.12) : 0;
      m.beacon.material.emissiveIntensity = on ? 2.2 : 0.7;
    });
    renderPanel(stop);
  }
  function nearestOnSide(side) {
    let best = null, bestD = Infinity;
    for (const m of markers) {
      if (m.stop.side !== side) continue;
      const d = Math.abs(m.stop.z - player.z);
      if (d < bestD) { bestD = d; best = m.stop; }
    }
    return best;
  }
  function renderPanel(stop) {
    if (!panelEl) return;
    if (!stop) {
      panelEl.innerHTML = `<div class="cvp-empty"><span class="cvp-kind">// career road</span>
        <p>Walk with <kbd>↑</kbd>/<kbd>↓</kbd>. Turn <kbd>←</kbd> toward work, study &amp; research, <kbd>→</kbd> toward certifications. Details appear here.</p></div>`;
      return;
    }
    const kindLabel = stop.kind === "work" ? "Experience" : stop.kind === "edu" ? "Education" : stop.kind === "research" ? "Research" : "Certification";
    const kc = stop.kind;
    let h = `<div class="cvp-card cvp-${kc}">`;
    h += `<span class="cvp-kind cvp-kind--${kc}">${esc(kindLabel)}</span>`;
    if (kc === "research") {
      h += `<h3>${esc(stop.title)}</h3>`;
      h += `<div class="cvp-meta">${esc(stop.org || "")}${stop.from ? " · " + esc(stop.from) : ""}</div>`;
      if (stop.blurb) h += `<p>${esc(stop.blurb)}</p>`;
      if (stop.slug) h += `<a href="#research/${esc(stop.slug)}">Read the full write-up →</a>`;
    } else if (kc === "cert") {
      h += `<h3>${esc(stop.title)}</h3>`;
      h += `<div class="cvp-meta">${esc(stop.org || "")}${stop.issued ? " · " + esc(stop.issued) : ""}${stop.expires ? " – " + esc(stop.expires) : ""}</div>`;
      if (stop.learned) h += `<p>${esc(stop.learned)}</p>`;
      if (stop.url) h += `<a href="${esc(stop.url)}" target="_blank" rel="noopener">Verify credential ↗</a>`;
    } else {
      h += `<h3>${esc(stop.title)}</h3>`;
      h += `<div class="cvp-meta">${esc(stop.org || "")}${stop.place ? " · " + esc(stop.place) : ""}</div>`;
      h += `<div class="cvp-dates">${esc(stop.from || "")}${stop.to ? " – " + esc(stop.to) : ""}</div>`;
      if (stop.note) h += `<div class="cvp-note">${esc(stop.note)}</div>`;
      if (stop.blurb) h += `<p>${esc(stop.blurb)}</p>`;
      if (stop.tags && stop.tags.length) h += `<div class="cvp-tags">${stop.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`;
    }
    h += `</div>`;
    panelEl.innerHTML = h;
  }

  const WATCH = ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"];
  function norm(k) { return k.toLowerCase().replace("arrow", ""); }
  function onKeyDown(e) {
    if (!running) return;
    const kl = e.key.toLowerCase();
    if (ufoDialogOpen()) {
      if (kl === "y" || kl === "n") { e.preventDefault(); answerUfo(kl); return; }
      if (kl === "escape") { answerUfo("n"); return; }
    }
    if (!WATCH.includes(kl)) return;
    keys.add(norm(e.key)); e.preventDefault();
  }
  function onKeyUp(e) { keys.delete(norm(e.key)); }
  function steer(side) { player.targetFacing = side * 0.5; const s = nearestOnSide(side); if (s) selectStop(s); }

  let lastTS = 0;
  function frameLoop(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frameLoop);
    const dt = Math.min(0.05, (ts - lastTS) / 1000 || 0.016);
    lastTS = ts;

    let move = 0;
    if (keys.has("up") || keys.has("w")) move -= 1;
    if (keys.has("down") || keys.has("s")) move += 1;
    const turnL = keys.has("left") || keys.has("a");
    const turnR = keys.has("right") || keys.has("d");
    if (ufoDialogOpen()) move = 0;
    if (player.auto > 0) { player.auto -= dt; move = 1; player.turn = Math.PI; if (player.auto <= 0) player.turn = 0; }
    else if (move > 0) player.turn = Math.PI;
    else if (move < 0) player.turn = 0;
    if (turnL) player.targetFacing = -0.5;
    else if (turnR) player.targetFacing = 0.5;
    else if (move) player.targetFacing = 0;

    const SPEED = player.auto > 0 ? 7 : 9;
    const prevZ = player.z;
    player.z = clamp(player.z + move * SPEED * dt, WALK_MIN, WALK_MAX);
    // Only count as moving if the clamp actually let us move. At either end of the
    // road, holding the key no longer changes z, so the walk animation (and the
    // apparent scrolling it causes) stops instead of marching in place.
    const movedReal = Math.abs(player.z - prevZ) > 1e-4;
    if (ufo.done && ufo.state === "hidden" && player.z > WALK_MIN + 18) ufo.done = false;
    if (movedReal) player.bob += dt * 10;

    player.facing += (player.targetFacing - player.facing) * Math.min(1, dt * 8);
    if (player.facing < -0.25) { const s = nearestOnSide(-1); if (s && s !== selected) selectStop(s); }
    else if (player.facing > 0.25) { const s = nearestOnSide(1); if (s && s !== selected) selectStop(s); }

    avatar.position.z += (player.z - avatar.position.z) * Math.min(1, dt * 10);
    // Fire the moment the end of the road is reached (player.z is clamped there at
    // once), rather than waiting for the avatar to visually catch up, so the UFO
    // starts arriving with no standing-around delay.
    if (ufo.group && ufo.state === "hidden" && !ufo.done && player.z <= WALK_MIN + 0.001) ufoArrive();
    player.turnCur += (player.turn - player.turnCur) * Math.min(1, dt * 7);
    updateHud();
    // Multiply the look-turn by cos(turnCur) so left/right stay consistent from the
    // viewer's side: cos(0)=1 facing forward, cos(PI)=-1 facing backward (mirrors the
    // 180 deg body flip back), interpolating smoothly through the turn.
    avatar.rotation.y = Math.PI + player.facing * -1.3 * Math.cos(player.turnCur) + player.turnCur;
    const moving = movedReal;
    const t = ts / 1000;

    avatar.position.y = reduceMotion ? 0 : (Math.sin(t * 2) * 0.03 + Math.sin(player.bob) * 0.05 * (moving ? 1 : 0));
    if (avatarLegL && avatarLegR) {
      const sw = reduceMotion ? 0 : Math.sin(player.bob) * 0.5 * (moving ? 1 : 0);
      avatarLegL.rotation.x = sw; avatarLegR.rotation.x = -sw;
      if (avatarArmL && avatarArmR) { avatarArmL.rotation.x = -sw * 0.8; avatarArmR.rotation.x = sw * 0.8; }
    }

    if (avatarCore && !reduceMotion) {
      const pulse = 0.55 + Math.sin(t * 4) * 0.25;
      avatarCore.material.emissiveIntensity = colorsDark ? pulse + 0.2 : pulse * 0.4;
      if (avatarVisor) avatarVisor.material.emissiveIntensity = colorsDark ? 0.8 + Math.sin(t * 6) * 0.2 : 0.42;
    }

    const camBackZ = avatar.position.z + 7.5, camX = player.facing * 5.5;
    camera.position.x += (camX - camera.position.x) * Math.min(1, dt * 6);
    camera.position.y += (4.2 - camera.position.y) * Math.min(1, dt * 6);
    camera.position.z += (camBackZ - camera.position.z) * Math.min(1, dt * 6);
    camera.lookAt(avatar.position.x + player.facing * 7, 1.6, avatar.position.z - 2);

    if (stars) { stars.position.z = camera.position.z; }
    if (galaxy) { galaxy.position.z = camera.position.z; galaxy.children.forEach((g, i) => { g.material.rotation += dt * (0.008 + i * 0.003); }); }
    if (skyPlane) skyPlane.position.z = camera.position.z + skyPlane.userData.baseZ;
    if (earth) earth.position.z = camera.position.z;
    if (city) city.position.z = camera.position.z;

    const roadTex = scene.userData && scene.userData.roadTex;
    if (roadTex && !reduceMotion && moving) roadTex.offset.y = (roadTex.offset.y + move * dt * 0.25 + 1) % 1;

    if (!reduceMotion) updateMeteors(dt);

    updateUfo(dt, t);

    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  function resize() {
    if (!canvasHolder || !renderer) return;
    const r = canvasHolder.getBoundingClientRect();
    viewW = Math.max(1, r.width); viewH = Math.max(1, r.height || 420);
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH; camera.updateProjectionMatrix();
    if (composer) composer.setSize(viewW, viewH);
  }
  function start() { if (running) return; running = true; lastTS = performance.now(); raf = requestAnimationFrame(frameLoop); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  function disposeScene() {
    if (!scene) return;
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose && o.geometry.dispose();
      if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose && m.map.dispose(); m.dispose && m.dispose(); }); }
    });
    clearMeteors();
    markers.length = 0; composer = null; bloom = null; built = false;
    avatar = null; avatarArmL = avatarArmR = avatarLegL = avatarLegR = avatarVisor = avatarCore = null;
    stars = null; galaxy = null; earth = null; city = null; skyPlane = null;
  }
  function themeChanged() {
    if (!built) return;
    const keepZ = player.z, keepSel = selected;
    disposeScene(); build();
    player.z = keepZ; if (avatar) avatar.position.z = keepZ;
    if (keepSel) selectStop(keepSel, true);
    resize();
  }

  window.CV = {
    mount(stageEl) {
      if (!stageEl) return;
      stage = stageEl;
      if (mounted) { resize(); start(); return; }
      THREE = window.THREE;
      if (!THREE) return;

      canvasHolder = stage.querySelector("#cvCanvasWrap") || stage;
      panelEl = document.getElementById("cvPanel");

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.domElement.id = "cvCanvas";
      canvasHolder.appendChild(renderer.domElement);

      const r = canvasHolder.getBoundingClientRect();
      viewW = Math.max(1, r.width); viewH = Math.max(1, r.height || 440);
      build(); resize();

      window.addEventListener("keydown", onKeyDown, { passive: false });
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("resize", resize);

      stage.querySelectorAll("[data-cv]").forEach((btn) => {
        const dir = btn.getAttribute("data-cv");
        const press = (e) => { e.preventDefault(); if (dir === "up" || dir === "down") keys.add(dir); else steer(dir === "left" ? -1 : 1); };
        const release = () => { keys.delete("up"); keys.delete("down"); if (dir === "left" || dir === "right") player.targetFacing = 0; };
        btn.addEventListener("pointerdown", press);
        btn.addEventListener("pointerup", release);
        btn.addEventListener("pointerleave", release);
        btn.addEventListener("pointercancel", release);
      });

      const themeBtn = document.getElementById("themeBtn");
      if (themeBtn) themeBtn.addEventListener("click", () => setTimeout(themeChanged, 40));

      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) start(); else stop(); }), { threshold: 0.08 });
        io.observe(stage);
      }
      mounted = true; start();
    },
    pause() { stop(); },
    resume() { start(); }
  };
})();
