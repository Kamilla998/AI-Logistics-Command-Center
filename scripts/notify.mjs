#!/usr/bin/env node
/*
 * Sends the day's results out of GitHub, after scripts/run-agents.mjs:
 *   1. Telegram  - the Chief of Staff report to your phone.
 *      Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 *   2. Google Sheets - one row per employee: Date | Agent | Tasks completed | Status.
 *      Secrets: SHEETS_WEBHOOK_URL (and optionally SHEETS_TOKEN, same value as in the Apps Script)
 * Each part is skipped if its secrets are not set. Node 18+, no dependencies.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "agents-run.json"), "utf8"));
const date = new Date(run.generated_at).toISOString().slice(0, 10);
const entries = Object.entries(run.employees);
const ok = entries.filter(([, e]) => e.status === "ok").length;
let failed = 0;

/* ---------- Telegram ---------- */
const tgToken = process.env.TELEGRAM_BOT_TOKEN, tgChat = process.env.TELEGRAM_CHAT_ID;
if (tgToken && tgChat) {
  const report = run.reports?.find(r => r.date === date)?.markdown || "(no Chief of Staff report today)";
  const plain = report.replace(/^#{1,6}\s*/gm, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/`/g, "");
  const text = `Northstar AI employees, ${date}\n${ok}/${entries.length} employees finished\n\n${plain}`.slice(0, 4000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: tgChat, text, disable_web_page_preview: true })
    });
    let why = "";
    if (!res.ok) { try { why = " - " + String((await res.json()).description || "").slice(0, 160); } catch {} }
    console.log(`telegram: ${res.ok ? "sent" : "failed " + res.status}${why}`);
    if (!res.ok) failed++;
  } catch { console.error("telegram: network error"); failed++; }
} else console.log("telegram: skipped (no secrets)");

/* ---------- Google Sheets ---------- */
const hook = process.env.SHEETS_WEBHOOK_URL;
if (hook) {
  const rows = entries.map(([slug, e]) => [date, e.name || slug, e.task || "", e.status === "ok" ? "Completed" : "Failed"]);
  try {
    const res = await fetch(hook, {
      method: "POST", headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token: process.env.SHEETS_TOKEN || "", rows })
    });
    const body = (await res.text()).slice(0, 200);
    const good = res.ok && /"ok"\s*:\s*true/.test(body);
    console.log(`sheets: ${good ? rows.length + " rows added" : "failed " + res.status}`);
    if (!good) failed++;
  } catch { console.error("sheets: network error"); failed++; }
} else console.log("sheets: skipped (no secrets)");

if (failed) process.exit(1);
