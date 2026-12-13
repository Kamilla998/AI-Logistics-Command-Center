#!/usr/bin/env node
/*
 * Runs the eight AI employees and writes data/agents-run.json, which the dashboard displays.
 * Runs on a schedule in GitHub Actions (.github/workflows/agents.yml). Node 18+, no dependencies.
 *
 * Secrets (GitHub: Settings > Secrets and variables > Actions), one of:
 *   GEMINI_API_KEY (free tier at aistudio.google.com/apikey), ANTHROPIC_API_KEY, or OPENAI_API_KEY
 * Optional variable: AGENT_MODEL (otherwise a sensible default for the provider).
 *
 * Employees only draft and recommend. Nothing is sent, posted, booked or paid.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OPS = path.join(ROOT, "data", "operations.json");
const OUT = path.join(ROOT, "data", "agents-run.json");
const KEEP_REPORTS = 14;

const RULES = `You are an AI employee of Northstar Logistics, a US freight brokerage and dispatch company. Work only from the data provided; if something is missing, say so and make one clearly labelled assumption instead of inventing facts, prices, names or contacts. You only DRAFT and recommend: never claim that you sent, posted, booked, paid or changed anything; every outbound item ends with "DRAFT: held for approval". Be concrete and short: markdown headings, bullets, numbers from the data. Never mention which AI model or vendor you are. Write in English.`;

const EMPLOYEES = [
  { slug: "gtm-engineer", name: "GTM Engineer", role: "Go-to-market engineer: positioning, launches and growth experiments.",
    task: "Propose 3 growth experiments for the next two weeks to win more shippers on our busiest lanes. For each: hypothesis, steps, success metric." },
  { slug: "seo-employee", name: "SEO / AEO Employee", role: "SEO and answer-engine specialist.",
    task: "Pick the 3 best lanes in the data and outline one search-optimised landing page for each: title, H1, key sections, 3 FAQ questions an AI assistant would answer." },
  { slug: "web-dev-employee", name: "Web Dev Employee", role: "Web developer maintaining the dashboard and the company website.",
    task: "Check the loads and drivers data for quality problems (inconsistent dates, missing fields, status conflicts) and list fixes by priority." },
  { slug: "social-media-employee", name: "Social Media Employee", role: "Social media manager for a freight brand.",
    task: "Draft 3 LinkedIn posts for this week based on real activity in the data. Do not name drivers or customers." },
  { slug: "ad-manager-employee", name: "Ad Manager Employee", role: "Paid acquisition manager.",
    task: "Draft a small Google Ads test plan for the top lanes: keywords, 2 ad texts per lane, daily budget suggestion with reasoning, and what to check before spending more." },
  { slug: "sales-employee", name: "Sales Employee", role: "Sales development rep researching shippers and drafting outreach.",
    task: "Describe the ideal shipper profile for our lanes and rates and draft a first-touch email and a follow-up. Use placeholders for names and contacts." },
  { slug: "customer-satisfaction-employee", name: "Customer Support", role: "Customer support and retention lead.",
    task: "Find shipments at risk of a bad customer experience (delayed or pending) and draft a proactive status message for each, plus a short internal escalation note." }
];

const CHIEF = { slug: "chief-of-staff", name: "Chief of Staff", role: "Chief of Staff coordinating the other seven employees and reporting to the owner.",
  task: "Write today's operations report. Sections: Summary (active, delivered, delayed, revenue from the data), Exceptions, Driver availability, one line per employee with the single most important thing from their work today, and Decisions waiting for the owner." };

/* ---------- model call ---------- */

const provider = process.env.GEMINI_API_KEY ? "gemini" : process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : null;
if (!provider) { console.error("Set GEMINI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY as a GitHub Actions secret."); process.exit(2); }
const DELAY = Number(process.env.AGENT_DELAY_MS || (provider === "gemini" ? 7000 : 0));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Gemini: if a model is unavailable (404) the next one is tried and remembered.
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-flash-lite", "gemini-3.6-flash"];
const models = process.env.AGENT_MODEL ? [process.env.AGENT_MODEL]
  : provider === "gemini" ? GEMINI_MODELS : [provider === "anthropic" ? "claude-sonnet-5-5" : "gpt-4o-mini"];
let modelIdx = 0;
let noReasoning = false;

let quotaDead = false;
async function ask(prompt) {
  let waited = false;
  for (;;) {
    try { return await askOnce(prompt, models[modelIdx]); }
    catch (err) {
      if (err.status === 429) {
        if (modelIdx < models.length - 1) { console.error(`model ${models[modelIdx]} over quota, trying ${models[modelIdx + 1]}`); modelIdx++; continue; }
        if (!waited) { waited = true; console.error("over quota on every model, waiting 65s once"); await sleep(Number(process.env.QUOTA_WAIT_MS||65000)); continue; }
        err.exhausted = true; throw err;
      }
      if (err.status === 400 && provider === "gemini" && !noReasoning) { console.error("retrying without reasoning_effort"); noReasoning = true; continue; }
      if (err.status === 404 && modelIdx < models.length - 1) { console.error(`model ${models[modelIdx]} unavailable, trying ${models[modelIdx + 1]}`); modelIdx++; continue; }
      throw err;
    }
  }
}

async function askOnce(prompt, model) {
  const chatUrl = provider === "gemini"
    ? `${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/openai/chat/completions`
    : `${process.env.OPENAI_BASE_URL || "https://api.openai.com"}/v1/chat/completions`;
  const key = provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
  const res = provider === "anthropic"
    ? await fetch(`${process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com"}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: 1800, messages: [{ role: "user", content: prompt }] })
      })
    : await fetch(chatUrl, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, max_tokens: 8000, ...(provider === "gemini" && !noReasoning ? { reasoning_effort: "low" } : {}), messages: [{ role: "user", content: prompt }] })
      });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    const e = new Error(`model API ${res.status} (${model}) ${body}`);
    e.status = res.status;
    throw e;
  }
  const j = await res.json();
  const text = provider === "anthropic" ? j.content?.map(b => b.text || "").join("") : j.choices?.[0]?.message?.content;
  if (!text) throw new Error("empty answer");
  return text.trim();
}

async function work(e, data, extra = "") {
  const prompt = `${RULES}\n\nYour role: ${e.role}\n\nTask:\n${e.task}\n${extra}\nCurrent operations data (JSON):\n${JSON.stringify(data)}`;
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try { const output = await ask(prompt); await sleep(DELAY); return { status: "ok", output }; }
    catch (err) { lastErr = err; if (err.exhausted) { quotaDead = true; break; } if ([400, 401, 403, 404].includes(err.status)) break; await sleep(20000 * (i + 1)); }
  }
  console.error(`${e.slug}: ${lastErr.message}`);
  return { status: "failed", output: "" };
}

/* ---------- main ---------- */

const ops = JSON.parse(fs.readFileSync(OPS, "utf8"));
const data = { today: new Date().toISOString().slice(0, 10), loads: ops.loads, drivers: ops.drivers };
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { reports: [] };

const results = {};
const prevToday = slug => { const p = prev.employees?.[slug]; return p && p.status === "ok" && String(p.at).slice(0, 10) === data.today ? p : null; };
async function runEmployee(e) {
  const r = quotaDead ? { status: "failed", output: "" } : await work(e, data);
  if (r.status !== "ok" && prevToday(e.slug)) { results[e.slug] = prevToday(e.slug); console.log(`${e.slug}: failed, kept earlier result from today`); return; }
  results[e.slug] = { name: e.name, task: e.task, ...r, at: new Date().toISOString() };
  console.log(`${e.slug}: ${r.status}`);
}
for (const e of EMPLOYEES) await runEmployee(e);
for (const e of EMPLOYEES.filter(e => results[e.slug].status !== "ok" && !quotaDead)) { console.log(`second try: ${e.slug}`); await sleep(30000); await runEmployee(e); }

const digest = EMPLOYEES.map(e => `## ${e.name}\n${(results[e.slug].output || "(no output today)").slice(0, 1200)}`).join("\n\n");
let chief = quotaDead ? { status: "failed", output: "" } : await work(CHIEF, data, `\nWhat the other employees produced today:\n${digest}\n`);
if (chief.status !== "ok" && !quotaDead) { await sleep(30000); chief = await work(CHIEF, data, `\nWhat the other employees produced today:\n${digest}\n`); }
results[CHIEF.slug] = { name: CHIEF.name, task: CHIEF.task, ...chief, at: new Date().toISOString() };
console.log(`${CHIEF.slug}: ${chief.status}`);

if (quotaDead) console.error("The free quota is used up for today. Results are kept from earlier runs; try again tomorrow.");
if (!Object.values(results).some(r => r.status === "ok")) { console.error("No employee produced output; keeping the previous file."); process.exit(1); }

const reports = [...(prev.reports || [])];
if (chief.status === "ok") {
  const date = data.today;
  const i = reports.findIndex(r => r.date === date);
  const entry = { date, markdown: chief.output };
  if (i >= 0) reports[i] = entry; else reports.unshift(entry);
}

const out = { schema: "northstar-agents-run/1", generated_at: new Date().toISOString(), employees: results, reports: reports.slice(0, KEEP_REPORTS) };
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
if (chief.status === "ok") fs.writeFileSync(path.join(ROOT, "data", "today.md"), `# Daily master report ${data.today}\n\n${chief.output}\n`);
console.log(`wrote ${path.relative(ROOT, OUT)}`);
