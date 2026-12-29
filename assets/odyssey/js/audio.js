// All sound is synthesised in the browser: rain, room tone, server fans, the
// production hall, footsteps, doors, a slow pad underneath and interface tones.
import { clamp } from "./shared.js?v=50";
export class Sound {
  constructor() { this.on = true; this.c = null; }
  start() {
    if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), m = this.master = c.createGain(); m.gain.value = 0; const comp = c.createDynamicsCompressor(); m.connect(comp).connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = w * 0.35 + b * 3; } const noise = () => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.start(0, Math.random() * 2); return s; };
    const G = (v) => { const g = c.createGain(); g.gain.value = v; return g; }, F = (t, f, q = 0.7) => { const x = c.createBiquadFilter(); x.type = t; x.frequency.value = f; x.Q.value = q; return x; };
    this.rainG = G(0); this.rainF = F("lowpass", 9000); noise().connect(F("highpass", 900)).connect(this.rainF).connect(this.rainG).connect(m);
    this.bed = {}; const bed = (id, nodes) => { const g = this.bed[id] = G(0); nodes.forEach((n) => n.connect(g)); g.connect(m); }, osc = (type, f, v) => { const o = c.createOscillator(), g = G(v); o.type = type; o.frequency.value = f; o.connect(g); o.start(); return g; };
    const air = F("lowpass", 240); noise().connect(air); bed("room", [air]); const fan = F("bandpass", 620, 0.6), fan2 = F("bandpass", 1750, 1.2); noise().connect(fan); noise().connect(fan2); bed("server", [fan, fan2, osc("sine", 118, 0.16), osc("sine", 236.7, 0.07)]);
    const mill = F("lowpass", 160); noise().connect(mill); bed("ot", [mill, osc("triangle", 49.8, 0.3), osc("sine", 99.6, 0.16)]); bed("core", [osc("sine", 41, 0.42), osc("sine", 61.7, 0.24), osc("sine", 82.4, 0.12)]);
    // pad: four chords, very quiet
    const pad = G(0.05), pf = F("lowpass", 700, 0.4); pf.connect(pad).connect(m); const dl = c.createDelay(1), fb = G(0.42); dl.delayTime.value = 0.46; pf.connect(dl); dl.connect(fb).connect(dl); dl.connect(pad); const CH = [[110, 164.8, 220, 261.6, 329.6], [87.3, 130.8, 220, 261.6, 349.2], [130.8, 196, 246.9, 329.6, 392], [98, 146.8, 196, 246.9, 293.7]]; this.pads = CH[0].map((f, i) => { const o = c.createOscillator(), p = c.createOscillator(), g = G(0.16 / (1 + i * 0.3)); o.type = "sawtooth"; p.type = "triangle"; o.detune.value = -7; p.detune.value = 6; o.frequency.value = p.frequency.value = f; o.connect(g); p.connect(g); g.connect(pf); o.start(); p.start(); return [o, p]; }); let k = 0; this.timer = setInterval(() => { if (c.state !== "running") return; k = (k + 1) % 4; this.pads.forEach((q, i) => q.forEach((o) => o.frequency.setTargetAtTime(CH[k][i], c.currentTime, 0.9))); }, 7800);
    this.G = G; this.F = F; m.gain.setTargetAtTime(this.on ? 0.75 : 0, c.currentTime, 0.6);
  }
  mute(v) { this.on = !v; if (this.c) this.master.gain.setTargetAtTime(this.on ? 0.75 : 0, this.c.currentTime, 0.1); }
  hush(v) { if (this.c) this.master.gain.setTargetAtTime(!this.on ? 0 : v ? 0.16 : 0.75, this.c.currentTime, 0.25); }
  stop() { if (this.c) { this.master.gain.setTargetAtTime(0, this.c.currentTime, 0.1); setTimeout(() => this.c && this.c.suspend(), 500); } }
  zone(id, door = 0) { if (!this.c) return; const t = this.c.currentTime, out = id === "outside", set = (g, v) => g.gain.setTargetAtTime(v, t, 0.5); set(this.rainG, out ? 0.11 : id === "lobby" ? 0.014 + door * 0.05 : 0); this.rainF.frequency.setTargetAtTime(out ? 9000 : 700, t, 0.4); for (const k in this.bed) set(this.bed[k], k === "room" ? (out ? 0.02 : 0.1) : k === id ? { server: 0.2, ot: 0.2, core: 0.17 }[k] : k === "server" && id === "hall" ? 0.02 : 0); }
  burst(len, decay, type, f, q, vol, f2) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), n = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / 60) * Math.exp(-i / (c.sampleRate * decay)); s.buffer = n; const x = this.F(type, f, q), g = this.G(vol); if (f2) x.frequency.exponentialRampToValueAtTime(f2, c.currentTime + len); s.connect(x).connect(g).connect(this.master); s.start(); }
  step(k, zone) { const wet = zone === "outside", metal = zone === "ot" || zone === "server"; this.burst(0.13, 0.022, "lowpass", (wet ? 900 : metal ? 1300 : 700) * (0.85 + Math.random() * 0.3), 0.8, 0.34 * k); if (wet) this.burst(0.2, 0.05, "bandpass", 2600, 0.8, 0.07 * k); if (metal) this.burst(0.12, 0.03, "bandpass", 2100 + Math.random() * 500, 7, 0.1 * k); }
  door(kind) { if (kind === "swing") { this.burst(0.25, 0.04, "lowpass", 500, 1, 0.6); return; } const h = kind === "heavy"; this.burst(h ? 1 : 0.6, h ? 0.4 : 0.22, "bandpass", h ? 260 : 900, 0.9, h ? 0.5 : 0.16, h ? 120 : 420); if (h) this.burst(0.3, 0.05, "lowpass", 300, 1, 0.7); }
  tone(list, type = "sine", vol = 0.12) { if (!this.c || !this.on) return; const c = this.c; let t = c.currentTime + 0.01; for (const [f, d] of list) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + d * 2.4); o.connect(g).connect(this.master); o.start(t); o.stop(t + d * 2.5); t += d; } }
  lock(n) { this.tone([[660 * Math.pow(1.122, n * 2), 0.06]], "triangle", 0.12); }
  miss() { this.tone([[196, 0.1], [165, 0.14]], "square", 0.05); }
  granted() { this.tone([[523.3, 0.08], [659.3, 0.08], [784, 0.16]], "sine", 0.13); }
  alarm() { this.tone([[740, 0.12], [554, 0.12], [740, 0.12], [554, 0.12]], "square", 0.045); }
  click() { this.tone([[1250, 0.03]], "sine", 0.05); }
}
