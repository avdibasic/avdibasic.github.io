// Turns the site's data (assets/js/data.js and the markdown posts) into the
// stops of the game. Add a job, certificate or write-up there and it gets its
// own television in the matching room.
import { esc } from "./shared.js?v=51";

const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const when = (v) => { const m = String(v || "").match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/); return m ? +m[2] + (MON[m[1].toLowerCase()] ?? 0) / 12 : 0; };
const link = (u, t, x = "") => `<a class="oy-btn" href="${esc(u)}" target="_blank" rel="noopener"${x}>${esc(t)}</a>`;
const md = (s) => esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, l, u) => `<a href="${u}" target="_blank" rel="noopener">${l}</a>`);
const chips = (a) => (a && a.length ? `<ul class="oy-chips">${a.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "");

export const ZONES = {
  outside: { name: "The building", line: "One door, two cameras, a lot of rain" },
  lobby: { name: "Reception", line: "Who this is and what they work on" },
  hall: { name: "Corridor", line: "Four rooms, then the IT office" },
  school: { name: "Education", line: "Where it started" },
  jobs: { name: "Experience", line: "From writing software to breaking it" },
  certs: { name: "Certifications", line: "Every exam, on the wall" },
  lab: { name: "The lab", line: "Tools, method, field notes and research" },
  office: { name: "IT office", line: "Office networks and web applications" },
  server: { name: "Server room", line: "Research on container platforms" },
  ot: { name: "OT production", line: "Research on industrial control software" },
  core: { name: "AI core", line: "It knew you were coming" }
};
export const KINDS = { about: ["Profile", "#e9edf3"], work: ["Experience", "#f0b35a"], edu: ["Education", "#8fb4ff"], cert: ["Certification", "#74d3bd"], duty: ["What I do", "#8fd8ff"], research: ["Research", "#ff8f86"], advisory: ["Security advisory", "#ff8f86"], notes: ["Writing", "#c9b8ff"], tools: ["Toolkit", "#e9edf3"] };

const ORDER = ["about", "duty_lobby", "edu", "work", "cert", "tools", "duty_office", "duty_server", "research_it", "duty_ot", "research_ot", "duty_core", "research_ai"], AI = /\bAI\b|\bLLM\b|prompt injection/i, INDUSTRIAL = /SCADA|HMI|PLC|flow runtime|industrial|\bI?I?oT\b|\bOT\b/i;
export function buildStops(S) {
  const out = [];
  (S.experience || []).forEach((e) => out.push({ kind: "work", t: when(e.from), title: e.role, sub: e.org, meta: `${e.from} to ${e.to}`, place: e.place, short: e.org.split(" ")[0], html: () => `<p>${esc(e.blurb)}</p>${chips(e.tags)}` }));
  (S.education || []).forEach((e) => out.push({ kind: "edu", t: when(e.from), title: e.degree, sub: e.org, meta: `${e.from} to ${e.to}`, place: e.place, short: e.degree.split(" ")[0], html: () => `${e.note ? `<p class="oy-note">${esc(e.note)}</p>` : ""}<p>${esc(e.detail)}</p>` }));
  (S.certs || []).forEach((c) => out.push({ kind: "cert", t: when(c.issued), title: c.name, sub: c.issuer, meta: `Issued ${c.issued}${c.expires ? `, valid to ${c.expires}` : ""}`, short: c.short, html: () => `<p>${esc(c.learned)}</p>${c.id ? `<p class="oy-note">Credential ID ${esc(c.id)}</p>` : ""}${c.url ? `<div class="oy-row">${link(c.url, "Verify credential")}</div>` : ""}` }));
  (S.research_stops || []).forEach((r) => out.push({ kind: "research", slug: r.slug, advisory: r.advisory, t: when(r.from), title: r.title, sub: r.org, meta: r.from, short: r.title.match(/FUXA|Portainer|Rusty Teams/)?.[0] || r.title.split(" ").pop(), html: () => `<p>${esc(r.blurb)}</p>${r.slug ? `<div class="oy-row"><button class="oy-btn" type="button" data-read="research/${esc(r.slug)}">Read the full write-up</button></div>` : ""}` }));
  out.forEach((s) => { s.room = s.kind === "research" ? (AI.test(`${s.title} ${s.sub}`) ? "research_ai" : INDUSTRIAL.test(`${s.title} ${s.sub}`) ? "research_ot" : "research_it") : s.kind; });

  // boards that say what the work in each room is, from "duties" in data.js
  (S.duties || []).forEach((d) => out.push({ kind: "duty", room: `duty_${d.room}`, title: d.title, sub: d.sub, meta: "On the job", short: "", points: d.points.map((p) => p[0]), html: () => `<ul class="oy-points">${d.points.map((p) => `<li><b>${esc(p[0])}</b><span>${esc(p[1])}</span></li>`).join("")}</ul>${chips(d.tools)}${d.read ? `<div class="oy-row"><button class="oy-btn" type="button" data-read="research/${esc(d.read)}">${esc(d.readLabel)}</button></div>` : ""}` }));

  // stops that are not tied to a date
  const L = S.links || {};
  const contact = () => `<div class="oy-row">${L.github ? link(L.github, "GitHub") : ""}${L.linkedin ? link(L.linkedin, "LinkedIn") : ""}${L.email ? `<a class="oy-btn" href="${esc(L.email)}">Email</a>` : ""}</div>`;
  const about = { kind: "about", room: "about", title: S.name, sub: S.role, meta: S.location, short: "whoami", html: () => `${(S.bio || []).map((p) => `<p>${md(p)}</p>`).join("")}${contact()}` };
  const focus = { kind: "about", room: "about", title: "What I work on", sub: "Focus areas", meta: `${(S.focus || []).length} areas`, short: "scope", html: () => chips(S.focus) };
  const tools = { kind: "tools", room: "tools", title: "The arsenal", sub: "What I reach for on engagements", meta: `${(S.arsenal || []).length} toolsets`, short: "tools", html: () => (S.arsenal || []).map((g) => `<h4>${esc(g.area)}</h4>${chips(g.tools)}`).join("") };
  const how = { kind: "tools", room: "tools", title: "How an engagement runs", sub: "From scope to retest", meta: "Six phases", short: "method", html: () => `<ol class="oy-phases">${[...document.querySelectorAll("#view-approach .pa-phase")].map((p) => `<li><b>${esc(p.querySelector(".pa-title")?.textContent)}</b><span>${esc(p.querySelector(".pa-desc")?.textContent)}</span></li>`).join("")}</ol>` };
  const notes = { kind: "notes", room: "tools", title: "Field notes", sub: "The blog", meta: "Technical deep dives", short: "blog", html: () => `<ul class="oy-list">${(S.posts || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map((p) => `<li><button type="button" data-read="blog/${esc(p.slug)}"><b>${esc(p.title)}</b><span>${esc(p.date)}</span></button></li>`).join("") || "<li>Posts are still loading. Open this again in a moment.</li>"}</ul>` };
  const papers = { kind: "research", room: "tools", title: "Vulnerability research", sub: "Flaws I found, reported and wrote up", meta: "Full write-ups", short: "research", html: () => `<ul class="oy-list">${(S.research || []).filter((r) => r.body).sort((a, b) => String(b.date).localeCompare(String(a.date))).map((r) => `<li><button type="button" data-read="research/${esc(r.slug)}"><b>${esc(r.title)}</b><span>${esc(r.date)}</span></button></li>`).join("") || "<li>Write-ups are still loading. Open this again in a moment.</li>"}</ul>` };
  const all = [about, focus, ...out, tools, how, notes, papers].sort((a, b) => ORDER.indexOf(a.room) - ORDER.indexOf(b.room) || (a.t || 0) - (b.t || 0)); // oldest first in every room
  all.forEach((s, i) => { s.i = i; s.id = `${s.kind}:${i}`; });
  return all;
}
export const contactLinks = (S) => S.links || {};

// the advisory on the server room wall: opens like a record, but does not count as one
export const advisory = (a) => ({ wall: true, kind: "advisory", title: a.title, sub: a.org, meta: a.id, html: () => `<p>${esc(a.blurb)}</p><div class="oy-row">${link(a.repo, "Open the repository")}${link(a.official, "Official advisory")}</div><dl class="oy-facts">${a.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` });
