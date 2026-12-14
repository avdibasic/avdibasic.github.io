#!/usr/bin/env node
// Generates per-post share pages under /p/<slug>.html with correct Open Graph
// metadata, so LinkedIn/Twitter/Slack previews show the POST title instead of
// the site header. Each page instantly redirects a human to the SPA hash route.
//
// Run from the repo root whenever you add or rename a post:
//   node tools/build-share-pages.mjs
//
// Then share  https://avdibasic.github.io/p/<slug>.html  on social media.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE_ORIGIN = "https://avdibasic.github.io";

// folder -> hash prefix used by the SPA router (see app.js)
const SECTIONS = [
  { dir: "content/blog", hash: "blog" },
  { dir: "content/research", hash: "research" },
];

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function parseFrontMatter(text) {
  const m = text.match(/^﻿?---\s*\n([\s\S]*?)\n---/);
  const meta = {};
  if (!m) return meta;
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i === -1) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
      val = val.slice(1, -1);
    meta[key] = val;
  }
  return meta;
}

function stub({ title, description, slug, hash }) {
  const deep = `${SITE_ORIGIN}/#${hash}/${slug}`;
  const self = `${SITE_ORIGIN}/p/${slug}.html`;
  const t = esc(title);
  const d = esc(description);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t} · Tarik Avdibašić</title>
<meta name="description" content="${d}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Tarik Avdibašić">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${esc(self)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<link rel="canonical" href="${esc(deep)}">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<script>location.replace(${JSON.stringify(deep)});</script>
</head>
<body>
<p>Redirecting to <a href="${esc(deep)}">${t}</a>&hellip;</p>
</body>
</html>
`;
}

mkdirSync(join(ROOT, "p"), { recursive: true });

let count = 0;
for (const { dir, hash } of SECTIONS) {
  let files = [];
  try {
    files = readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".md"));
  } catch {
    continue;
  }
  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const meta = parseFrontMatter(readFileSync(join(ROOT, dir, file), "utf8"));
    const title = meta.title || slug;
    const description = meta.summary || meta.description || "Offensive security research, notes and tools.";
    writeFileSync(join(ROOT, "p", `${slug}.html`), stub({ title, description, slug, hash }), "utf8");
    console.log(`  p/${slug}.html  ->  #${hash}/${slug}`);
    count++;
  }
}
console.log(`\nGenerated ${count} share page(s) in /p/.`);
