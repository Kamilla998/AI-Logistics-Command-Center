/*
 * Live AI employees for the Northstar dashboard.
 * Each employee is a role prompt that runs on Claude (the page's "sample" capability)
 * against the dashboard's current loads and drivers. Employees only DRAFT: they never
 * send, post, book, pay or change a load. The person reviews and acts.
 */
(function () {
  const LOG_KEY = "northstar_agent_runs_v1";
  const RULES = `You are an AI employee inside the Northstar Logistics dashboard (a US freight brokerage/dispatch demo). Work only from the data provided; if something is missing, say so and make one clearly labelled assumption instead of inventing facts, prices, names or contacts. You only DRAFT and recommend: you never send, post, book, pay or change anything, and every outbound item ends as "DRAFT: held for your approval". Be concrete and short: headings, bullets, numbers from the data. Reply in the language of the task text.`;

  const EMP = {
    "chief-of-staff": { role: "Chief of Staff, coordinating seven specialist employees and reporting to the owner.",
      task: "Prepare today's operations brief: what is happening, what needs my decision, risks, and which employee should do what next." },
    "gtm-engineer": { role: "GTM Engineer for a freight brokerage: positioning, launch plans and growth experiments.",
      task: "Propose 3 growth experiments for the next two weeks to win more shippers on our busiest lanes. Give hypothesis, steps and success metric for each." },
    "seo-employee": { role: "SEO/AEO specialist for a freight brokerage.",
      task: "Pick the 3 best lanes from our loads and outline one search-optimised landing page for each (title, H1, key sections, FAQ questions an AI assistant would answer)." },
    "web-dev-employee": { role: "Web developer who maintains this dashboard and the company website.",
      task: "Review the load and driver data for data-quality problems (inconsistent dates, missing fields, status conflicts) and list the bugs or improvements to make to this dashboard, by priority." },
    "social-media-employee": { role: "Social media manager for a freight brokerage brand.",
      task: "Draft a week of LinkedIn posts (5 posts) based on real activity in our loads, without naming drivers or customers." },
    "ad-manager-employee": { role: "Paid acquisition manager for a freight brokerage.",
      task: "Draft a small Google Ads test plan for our top lanes: keywords, 2 ad texts each, daily budget suggestion with reasoning, and what to watch before spending more." },
    "sales-employee": { role: "Sales development rep for a freight brokerage, researching shippers and drafting outreach.",
      task: "Based on our lanes and rates, describe the ideal shipper profile and draft a first-touch email and a follow-up for it. Use placeholders for names and contacts." },
    "customer-satisfaction-employee": { role: "Customer support and retention lead for a freight brokerage.",
      task: "Find shipments at risk of a bad customer experience (delayed or pending) and draft a proactive status message for each, plus a short internal escalation note." }
  };

  const $ = s => document.querySelector(s);
  let sample = null, busy = false, ctl = null, selected = null;

  function snapshot() {
    try {
      return JSON.stringify({
        today: new Date().toISOString().slice(0, 10),
        loads: (typeof loads !== "undefined" ? loads : []).map(l => ({ id: l.id, origin: l.origin, destination: l.destination, driver: l.driver, pickup: l.pickup, delivery: l.delivery, status: l.status, rate_usd: Number(l.rate) })),
        drivers: (typeof drivers !== "undefined" ? drivers : []).map(d => ({ name: d[0], truck: d[1], location: d[2], load: d[3], hours_left: d[4], status: d[5] }))
      });
    } catch { return "{}"; }
  }

  function readLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || "{}"); } catch { return {}; } }
  function writeLog(slug, text) {
    try { const l = readLog(); l[slug] = { at: new Date().toISOString(), text }; localStorage.setItem(LOG_KEY, JSON.stringify(l)); } catch {}
  }

  function panel() {
    let p = $("#liveAgentPanel");
    if (p) return p;
    const grid = $("#agentGrid");
    if (!grid) return null;
    p = document.createElement("article");
    p.id = "liveAgentPanel";
    p.className = "panel live-panel";
    grid.after(p);
    return p;
  }

  function open(slug) {
    const e = EMP[slug], p = panel();
    if (!e || !p) return;
    selected = slug;
    const name = (typeof agentData !== "undefined" && agentData ? agentData.employees : agentFallback()).find(x => x.slug === slug)?.name || slug;
    p.hidden = false;
    p.innerHTML = `
      <div class="panel-header"><div><h2>${escapeHTML(name)}</h2><p>Give it a task. It works from your current loads and drivers and returns a draft.</p></div>
        <span class="status-pill status-pending">DRAFTS ONLY</span></div>
      <textarea id="liveTask" class="live-task" rows="3" maxlength="1500"></textarea>
      <div class="live-actions"><button class="btn btn-primary" id="liveRun">▶ Run employee</button><button class="btn" id="liveStop" hidden>Stop</button><small id="liveNote">Nothing is sent or changed. You review every draft.</small></div>
      <div id="liveOut" class="live-out brief-md"></div>`;
    $("#liveTask").value = e.task;
    const prev = readLog()[slug];
    if (prev) { $("#liveOut").innerHTML = briefToHTML(prev.text); $("#liveNote").textContent = "Showing the last run, " + timeAgo(prev.at) + "."; }
    $("#liveRun").onclick = () => run(slug, name);
    $("#liveStop").onclick = () => ctl && ctl.abort();
    p.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function ask(slug, task, onText) {
    const e = EMP[slug];
    ctl = new AbortController();
    const prompt = `${RULES}\n\nYour role: ${e.role}\n\nTask from the owner:\n${task}\n\nCurrent dashboard data (JSON):\n${snapshot()}`;
    return sample(prompt, { onText, signal: ctl.signal, cache: false, modelTier: "default" });
  }

  async function run(slug, name) {
    if (busy || !sample) return;
    const task = $("#liveTask").value.trim();
    if (task.length < 3) return;
    busy = true; $("#liveRun").disabled = true; $("#liveStop").hidden = false; $("#liveNote").textContent = "Working…";
    const out = $("#liveOut");
    try {
      const r = await ask(slug, task, ({ text }) => { out.innerHTML = briefToHTML(text); });
      out.innerHTML = briefToHTML(r.text);
      writeLog(slug, r.text);
      $("#liveNote").textContent = r.truncated ? "Finished (shortened). Nothing was sent." : "Done. Draft only: nothing was sent or changed.";
      toast(name + " finished a task.");
    } catch (err) {
      $("#liveNote").textContent = err && err.code === "rate_limited" ? "Too many requests, try again in a minute." : err && err.name === "AbortError" ? "Stopped." : "The employee could not finish. Try again.";
    } finally { busy = false; ctl = null; $("#liveRun").disabled = false; $("#liveStop").hidden = true; }
  }

  async function aiReport() {
    if (busy || !sample) return;
    const box = $("#reportHistory"), btn = $("#aiReport");
    busy = true; btn.disabled = true;
    box.className = "brief-body";
    box.innerHTML = `<div class="queue-item"><b>Chief of Staff is writing today's report…</b><div class="brief-md" id="aiReportText"></div></div>`;
    try {
      const r = await ask("chief-of-staff", "Write the daily operations report: KPIs from the data (active, delivered, delayed, revenue), exceptions, driver availability, a section per relevant employee with the one thing they should do today, and decisions waiting for me.", ({ text }) => { $("#aiReportText").innerHTML = briefToHTML(text); });
      writeLog("chief-of-staff", r.text);
      box.innerHTML = `<div class="queue-item"><b>Chief of Staff · daily report · ${escapeHTML(new Date().toLocaleDateString("en-US"))}</b><div class="brief-md">${briefToHTML(r.text)}</div><span class="status-pill status-delivered">AI GENERATED · DRAFT</span></div>`;
      setPill("#reportsPill", "LIVE", "status-delivered");
    } catch (err) {
      box.innerHTML = `<div class="queue-item"><b>The report could not be generated.</b><p>${err && err.code === "rate_limited" ? "Too many requests, try again in a minute." : "Please try again."}</p></div>`;
    } finally { busy = false; btn.disabled = false; }
  }

  function enable() {
    document.body.classList.add("has-live-agents");
    window.__liveAgents = true;
    if (typeof renderAgents === "function") { renderAgents(); }
    const head = document.querySelector("#page-reports .page-heading");
    if (head && !$("#aiReport")) {
      const b = document.createElement("button");
      b.className = "btn btn-primary"; b.id = "aiReport"; b.textContent = "✧ AI daily report";
      b.style.marginRight = "8px"; b.onclick = aiReport;
      $("#generateReport").before(b);
    }
  }

  document.addEventListener("click", ev => {
    const b = ev.target.closest("[data-run-agent]");
    if (b) open(b.dataset.runAgent);
  });

  (async function init() {
    try {
      if (!window.claude || !window.claude.use) return;
      sample = await window.claude.use("sample");
      if (sample) enable();
    } catch {}
  })();
})();
