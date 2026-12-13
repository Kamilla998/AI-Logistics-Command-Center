#!/usr/bin/env node
/*
 * sync-agents.mjs — the bridge between your local AI Employees and this dashboard.
 *
 * The AI Employees (github.com/markfulton/ai-employees) run on YOUR computer through
 * Claude Code on a schedule. They write plain files: runlog.jsonl, PAUSED,
 * brief-latest.md, fleet/fleet.json. This script reads those files strictly read-only
 * and writes one sanitized status file, data/agents.json, which the dashboard shows.
 *
 * GitHub Pages is PUBLIC. So by default only safe facts are published:
 * routine ids, statuses, dates and counts. No file paths, notes, drafts, outputs or names.
 * The Chief of Staff brief text is published only with --include-brief.
 *
 * Requires Node 18+. No dependencies.
 *
 * USAGE
 *   node tools/sync-agents.mjs --root "D:\AgentOps"
 *   node tools/sync-agents.mjs --root ~/ai-employees --include-brief --push
 *   node tools/sync-agents.mjs --employee "D:\AgentOps\sales-employee" --employee "E:\x\chief-of-staff"
 *
 * OPTIONS
 *   --root <dir>       Folder whose subfolders are employee folders (each has employee.json). Repeatable.
 *   --employee <dir>   One employee folder. Repeatable.
 *   --out <file>       Output file. Default: <this repo>/data/agents.json
 *   --include-brief    Also publish the Chief of Staff brief-latest.md (paths are redacted). PUBLIC!
 *   --push             git add + commit + push the output file in this repo.
 *   --dry-run          Print the JSON, write nothing.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const KNOWN = [
  { slug: "chief-of-staff", name: "Chief of Staff", role: "Oversight and strategy" },
  { slug: "gtm-engineer", name: "GTM Engineer", role: "Go to market and launch" },
  { slug: "seo-employee", name: "SEO/AEO Employee", role: "Search, content and answer visibility" },
  { slug: "web-dev-employee", name: "Web Dev Employee", role: "Engineering and maintenance" },
  { slug: "social-media-employee", name: "Social Media Employee", role: "Audience and distribution" },
  { slug: "ad-manager-employee", name: "Ad Manager Employee", role: "Paid acquisition" },
  { slug: "sales-employee", name: "Sales Employee", role: "Pipeline and outreach" },
  { slug: "customer-satisfaction-employee", name: "Customer Satisfaction Employee", role: "Support and retention" }
];

const SAFE_STATUS = new Set([
  "ok", "partial", "failed", "skipped-out-of-window", "skipped-already-ran",
  "skipped-paused", "blocked-login", "blocked-browser-busy"
]);
const SAFE_STATE = new Set(["running", "stopped-loudly", "stopped-silently", "paused", "unknown-schedule"]);
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;
const DAY = 24 * 3600 * 1000;

/* ---------- args ---------- */

function parseArgs(argv) {
  const a = { roots: [], employees: [], out: path.join(REPO, "data", "agents.json"), brief: false, push: false, dry: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => { if (i + 1 >= argv.length) die(`${k} needs a value`); return argv[++i]; };
    if (k === "--root") a.roots.push(expand(next()));
    else if (k === "--employee") a.employees.push(expand(next()));
    else if (k === "--out") a.out = path.resolve(expand(next()));
    else if (k === "--include-brief") a.brief = true;
    else if (k === "--push") a.push = true;
    else if (k === "--dry-run") a.dry = true;
    else if (k === "--help" || k === "-h") { console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]); process.exit(0); }
    else die(`unknown option ${k}`);
  }
  if (!a.roots.length && !a.employees.length) die("give --root <folder with employees> or --employee <folder>");
  return a;
}

function expand(p) { return p.startsWith("~") ? path.join(os.homedir(), p.slice(1)) : p; }
function die(msg) { console.error(`sync-agents: ${msg}`); process.exit(2); }

/* ---------- reading ---------- */

function readText(file) {
  try { return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch { return null; }
}
function readJson(file) {
  const t = readText(file);
  if (t == null) return null;
  try { return JSON.parse(t); } catch { return null; }
}

function findEmployeeFolders(args) {
  const found = new Set(args.employees.map(p => path.resolve(p)));
  for (const root of args.roots) {
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); }
    catch { console.warn(`warning: cannot read ${root}`); continue; }
    if (fs.existsSync(path.join(root, "employee.json"))) found.add(path.resolve(root));
    for (const e of entries) {
      if (e.isDirectory() && fs.existsSync(path.join(root, e.name, "employee.json"))) found.add(path.resolve(root, e.name));
    }
  }
  return [...found];
}

function readRunlog(dir) {
  const t = readText(path.join(dir, "runlog.jsonl"));
  if (!t) return [];
  const lines = t.split(/\r?\n/).filter(Boolean).slice(-3000);
  const out = [];
  for (const line of lines) {
    try {
      const r = JSON.parse(line);
      if (r && typeof r.routine === "string" && SAFE_ID.test(r.routine)) out.push(r);
    } catch { /* a torn line is skipped, never repaired here */ }
  }
  return out;
}

function readPaused(dir) {
  const t = readText(path.join(dir, "PAUSED"));
  if (t == null) return { all: false, routines: [] };
  const ids = t.split(/\r?\n/).map(s => s.trim()).filter(s => SAFE_ID.test(s));
  return { all: ids.length === 0, routines: ids };
}

function isoOrNull(s) {
  const d = new Date(s);
  return isNaN(d) ? null : d.toISOString();
}

/* ---------- one employee ---------- */

function summarize(dir, now) {
  const manifest = readJson(path.join(dir, "employee.json")) || {};
  const slug = SAFE_ID.test(manifest.slug || "") ? manifest.slug : path.basename(dir).toLowerCase();
  const routineIds = (manifest.routines || []).map(r => r.id).filter(id => SAFE_ID.test(id));
  const runs = readRunlog(dir);
  const paused = readPaused(dir);
  const installed = fs.existsSync(path.join(dir, ".installed.json")) || runs.length > 0;

  const last = {};
  for (const r of runs) {
    const end = isoOrNull(r.end || r.start);
    if (!end) continue;
    if (!last[r.routine] || end >= last[r.routine].end) {
      last[r.routine] = { end, status: SAFE_STATUS.has(r.status) ? r.status : "unknown", period: String(r.period || "").slice(0, 10) };
    }
  }

  const week = runs.filter(r => { const e = isoOrNull(r.end || r.start); return e && now - new Date(e) < 7 * DAY; });
  const counts = {};
  for (const r of week) { const s = SAFE_STATUS.has(r.status) ? r.status : "unknown"; counts[s] = (counts[s] || 0) + 1; }

  const ids = [...new Set([...routineIds, ...Object.keys(last)])].sort();
  const routines = ids.map(id => ({
    id,
    paused: paused.all || paused.routines.includes(id),
    last_run: last[id]?.end || null,
    last_status: last[id]?.status || null
  }));

  const realRuns = runs.filter(r => !String(r.status).startsWith("skipped"));
  const lastReal = realRuns.length ? isoOrNull(realRuns.at(-1).end || realRuns.at(-1).start) : null;
  const attention = routines.some(r => ["failed", "blocked-login", "blocked-browser-busy"].includes(r.last_status));

  let state;
  if (!installed) state = "not-installed";
  else if (paused.all) state = "paused";
  else if (attention) state = "attention";
  else if (lastReal && now - new Date(lastReal) < 3 * DAY) state = "active";
  else if (!lastReal) state = "installed";
  else state = "idle";

  return {
    slug,
    name: String(manifest.name || slug).slice(0, 60),
    role: String(manifest.role || "").slice(0, 80),
    version: /^[0-9.]+$/.test(manifest.version || "") ? manifest.version : null,
    state,
    last_activity: lastReal,
    runs_7d: week.length,
    status_7d: counts,
    routines
  };
}

/* ---------- Chief of Staff extras ---------- */

function chiefExtras(dir, includeBrief) {
  const extras = { faults: [], fleet_states: {}, fleet_generated_on: null, brief: null };
  const fleet = readJson(path.join(dir, "fleet", "fleet.json"));
  if (fleet) {
    extras.fleet_generated_on = String(fleet.generated_on || "").slice(0, 10) || null;
    for (const e of fleet.employees || []) {
      if (!SAFE_ID.test(e.slug || "")) continue;
      for (const r of e.routines || []) {
        if (SAFE_ID.test(r.id || "") && SAFE_STATE.has(r.state)) extras.fleet_states[`${e.slug}/${r.id}`] = r.state;
      }
    }
    extras.faults = (fleet.faults || [])
      .filter(f => !f.closed_on && SAFE_ID.test(f.employee || "") && SAFE_ID.test(f.routine || ""))
      .map(f => ({
        employee: f.employee,
        routine: f.routine,
        class: SAFE_ID.test(f.class || "") ? f.class : "fault",
        first_seen: String(f.first_seen || "").slice(0, 10),
        periods_open: Number.isFinite(f.periods_open) ? f.periods_open : null
      }));
  }
  if (includeBrief) {
    const t = readText(path.join(dir, "brief-latest.md"));
    if (t) extras.brief = redact(t).slice(0, 6000);
  }
  return extras;
}

function redact(text) {
  return text
    .replace(/[A-Za-z]:\\[^\s,;)]+/g, "[local path]")
    .replace(/(?:~|\/Users|\/home|\/mnt|\/Volumes)\/[^\s,;)]+/g, "[local path]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\b(sk|pk|rk|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{8,}\b/g, "[secret]")
    .replace(/(?<![\w-])\+?1?[\s.-]?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, "[phone]")
    .replace(/\+\d[\d\s-]{8,}\d/g, "[phone]")
    .replace(/^Guided version.*$/m, "")
    .trim();
}

/* ---------- main ---------- */

function main() {
  const args = parseArgs(process.argv.slice(2));
  const now = new Date();
  const folders = findEmployeeFolders(args);
  const bySlug = new Map();
  let extras = { faults: [], fleet_states: {}, fleet_generated_on: null, brief: null };

  for (const dir of folders) {
    const s = summarize(dir, now);
    bySlug.set(s.slug, s);
    if (s.slug === "chief-of-staff") extras = chiefExtras(dir, args.brief);
  }

  // The Chief of Staff's own classification wins where it exists.
  for (const s of bySlug.values()) {
    for (const r of s.routines) {
      const st = extras.fleet_states[`${s.slug}/${r.id}`];
      if (st) r.state = st;
    }
    if (s.state !== "not-installed" && s.routines.some(r => r.state === "stopped-loudly" || r.state === "stopped-silently")) s.state = "attention";
  }

  const employees = KNOWN.map(k => bySlug.get(k.slug) || { ...k, version: null, state: "not-installed", last_activity: null, runs_7d: 0, status_7d: {}, routines: [] });
  for (const s of bySlug.values()) if (!KNOWN.some(k => k.slug === s.slug)) employees.push(s);

  const out = {
    schema: "northstar-agents/1",
    generated_at: now.toISOString(),
    source: "markfulton/ai-employees",
    connected: employees.filter(e => e.state !== "not-installed").length,
    total: employees.length,
    employees,
    faults: extras.faults,
    fleet_generated_on: extras.fleet_generated_on,
    brief: extras.brief ? { generated_on: extras.fleet_generated_on || now.toISOString().slice(0, 10), markdown: extras.brief } : null
  };

  const json = JSON.stringify(out, null, 2) + "\n";
  if (args.dry) { process.stdout.write(json); return; }

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, json, "utf8");
  console.log(`sync-agents: ${out.connected}/${out.total} employees connected, ${out.faults.length} open faults -> ${args.out}`);

  if (args.push) {
    const git = (...a) => execFileSync("git", a, { cwd: REPO, stdio: "pipe" }).toString().trim();
    try {
      git("add", path.relative(REPO, args.out));
      if (!git("status", "--porcelain", "--", path.relative(REPO, args.out))) { console.log("sync-agents: nothing changed, no commit"); return; }
      git("commit", "-m", `agents: status sync ${now.toISOString().slice(0, 16)}`);
      git("push");
      console.log("sync-agents: pushed to GitHub");
    } catch (e) {
      console.error(`sync-agents: git failed: ${String(e.stderr || e.message).trim()}`);
      process.exit(1);
    }
  }
}

main();
