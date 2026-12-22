/* =========================================================
   NORTHSTAR AGENCY CORE
   Lead Generator -> Lead Closer -> Boss approval -> Client reply
   -> Project Manager (client login, contract, dashboard).

   DEMO MODE: the Boss's data lives in this browser (localStorage).
   What the CLIENT receives is portable: the proposal link, the client's reply
   link and the client-portal link carry their data inside the URL, so they
   open on any device with no server. See "portable links" below.
   Every function that touches storage is in this file only, so a real
   backend (Supabase / FastAPI + an email service) can replace it later
   without changing the pages.
   ========================================================= */
(function () {
  "use strict";
  const KEY = "northstar_agency_v1";
  const SESSION_KEY = "northstar_client_session_v1";
  const NS = (window.NS = {});

  /* ---------- helpers ---------- */
  NS.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  NS.money = n => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
  NS.date = iso => { if (!iso) return "—"; const d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); };
  NS.dateTime = iso => { if (!iso) return "—"; const d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const pad = (n, w) => String(n).padStart(w, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  /* ---------- state ---------- */
  const blank = () => ({
    v: 1,
    settings: { bossName: "Kamilla M.", bossEmail: "", company: "Northstar Logistics Intelligence" },
    seq: { lead: 0, proposal: 0, client: 0 },
    leads: [], proposals: [], inbox: [], outbox: [], clients: [], log: []
  });
  let state = blank();
  NS.load = function () {
    try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) state = Object.assign(blank(), s); } } catch (e) { state = blank(); }
    return state;
  };
  NS.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    (NS._subs || []).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  };
  NS.subscribe = fn => { (NS._subs = NS._subs || []).push(fn); };
  window.addEventListener("storage", e => { if (e.key === KEY) { NS.load(); (NS._subs || []).forEach(fn => fn()); } });
  NS.state = () => state;
  NS.reset = () => { state = blank(); NS.save(); };
  NS.log = function (agent, text) { state.log.unshift({ at: new Date().toISOString(), agent, text }); state.log = state.log.slice(0, 200); };

  /* ---------- the company (Northstar) ---------- */
  NS.company = {
    name: "Northstar Logistics Intelligence",
    tagline: "US freight brokerage and dispatch, run by an AI-assisted operations team",
    founded: "2026 (demo company)",
    hq: "New York, NY",
    mode: "Truckload (dry van, reefer, flatbed), regional and long-haul",
    network: "Carrier network across the continental US; coverage on the lanes in this proposal",
    team: "Human account owner plus AI employees: Lead Closer, Dispatch and Operations, Customer Support, Project Manager",
    licence: "MC / DOT numbers: [to be inserted before real use]",
    insurance: "Cargo cover per load as stated in the agreement terms; certificate on request"
  };

  /* ---------- lanes (from the dispatch data) ---------- */
  const FALLBACK_LANES = [
    { o: "Los Angeles, CA", d: "Dallas, TX", rate: 2850 }, { o: "Chicago, IL", d: "Atlanta, GA", rate: 1940 },
    { o: "Houston, TX", d: "Phoenix, AZ", rate: 3120 }, { o: "New York, NY", d: "Boston, MA", rate: 980 },
    { o: "Miami, FL", d: "Orlando, FL", rate: 760 }, { o: "Denver, CO", d: "Kansas City, MO", rate: 1680 },
    { o: "Seattle, WA", d: "Portland, OR", rate: 890 }, { o: "Nashville, TN", d: "Charlotte, NC", rate: 1320 }
  ];
  NS.lanes = FALLBACK_LANES.slice();
  NS.loadLanes = async function () {
    try {
      const r = await fetch("data/operations.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return NS.lanes;
      const ops = await r.json();
      const map = new Map();
      (ops.loads || []).forEach(l => {
        const k = l.origin + "|" + l.destination;
        const rate = Number(l.rate_usd || l.rate) || 0;
        const e = map.get(k) || { o: l.origin, d: l.destination, sum: 0, n: 0 };
        e.sum += rate; e.n++; map.set(k, e);
      });
      const lanes = [...map.values()].map(e => ({ o: e.o, d: e.d, rate: Math.round(e.sum / e.n / 10) * 10, n: e.n })).filter(l => l.rate > 0);
      if (lanes.length >= 4) NS.lanes = lanes;
    } catch (e) { /* keep fallback */ }
    return NS.lanes;
  };

  /* ---------- LEAD GENERATOR ---------- */
  // Fictional companies on purpose: the agent must not invent real people.
  // Addresses use the reserved ".example" domain; the Boss replaces them with a real address before sending.
  const POOL = [
    ["Redline Foods", "Food and beverage", "Dallas, TX", "Maria Alvarez", "Logistics Manager"],
    ["Summit Building Supply", "Building materials", "Denver, CO", "Tom Becker", "Transportation Director"],
    ["BrightCell Electronics", "Consumer electronics", "Los Angeles, CA", "Priya Nair", "Supply Chain Lead"],
    ["Harbor & Pine Furniture", "Furniture", "Charlotte, NC", "Daniel Ortiz", "Operations Manager"],
    ["GreenLeaf Produce Co.", "Fresh produce", "Phoenix, AZ", "Ellen Park", "Shipping Coordinator"],
    ["Ironwood Auto Parts", "Automotive parts", "Chicago, IL", "Marcus Hale", "Procurement Lead"],
    ["Pacific Rim Paper", "Paper and packaging", "Seattle, WA", "Linda Cho", "Logistics Director"],
    ["Lone Star Beverages", "Beverages", "Houston, TX", "Carlos Mendez", "Distribution Manager"],
    ["Atlas Medical Supply", "Medical supplies", "Atlanta, GA", "Rachel Stein", "Supply Chain Manager"],
    ["Northway Appliances", "Home appliances", "Kansas City, MO", "Greg Foster", "Transport Planner"],
    ["Bluebird Organics", "Packaged organic food", "Portland, OR", "Hannah Lee", "Operations Lead"],
    ["Cedar Ridge Lumber", "Lumber", "Nashville, TN", "Walt Dixon", "Shipping Manager"],
    ["Metro Fresh Markets", "Grocery distribution", "New York, NY", "Sofia Rossi", "Logistics Manager"],
    ["Sunbelt Pool Supply", "Pool and garden", "Miami, FL", "Andre Silva", "Fleet and Freight Manager"],
    ["Copperfield Tools", "Hardware and tools", "Boston, MA", "Nina Walsh", "Supply Chain Analyst"],
    ["Prairie Wind Equipment", "Agricultural equipment", "Kansas City, MO", "Jim Holloway", "Dispatch Supervisor"]
  ];
  NS.generateLeads = function (count) {
    count = Math.max(1, Math.min(count || 3, 6));
    const have = new Set(state.leads.map(l => l.company.toLowerCase()));
    const fresh = POOL.filter(p => !have.has(p[0].toLowerCase()));
    const picks = fresh.sort(() => Math.random() - .5).slice(0, count);
    const out = picks.map(p => {
      const nLanes = 1 + Math.floor(Math.random() * 3);
      const lanes = [...NS.lanes].sort(() => Math.random() - .5).slice(0, nLanes)
        .map(l => ({ o: l.o, d: l.d, perMonth: [4, 6, 8, 10, 12, 16][Math.floor(Math.random() * 6)] }));
      const monthly = lanes.reduce((s, l) => s + l.perMonth * (NS.lanes.find(x => x.o === l.o && x.d === l.d)?.rate || 1500), 0);
      const fit = Math.max(55, Math.min(98, Math.round(52 + lanes.length * 8 + Math.min(monthly / 1500, 24))));
      const first = p[3].split(" ")[0].toLowerCase(), last = p[3].split(" ")[1].toLowerCase();
      state.seq.lead++;
      return {
        id: "L-" + pad(state.seq.lead, 3), company: p[0], industry: p[1], city: p[2], contact: p[3], title: p[4],
        email: `${first}.${last}@${slug(p[0])}.example`, emailIsPlaceholder: true,
        lanes, fit, source: "Lead Generator (demo pool)", status: "New", created: new Date().toISOString()
      };
    });
    state.leads.unshift(...out);
    NS.log("Lead Generator", out.length ? `Found ${out.length} new lead${out.length > 1 ? "s" : ""}: ${out.map(l => l.company).join(", ")}` : "No new leads left in the demo pool");
    NS.save();
    return out;
  };
  NS.addLead = function (f) {
    state.seq.lead++;
    const lane = NS.lanes.find(l => l.o === f.lane0) || NS.lanes[0];
    const lead = {
      id: "L-" + pad(state.seq.lead, 3), company: f.company, industry: f.industry || "—", city: f.city || "—",
      contact: f.contact, title: f.title || "—", email: f.email, emailIsPlaceholder: false,
      lanes: [{ o: lane.o, d: lane.d, perMonth: Number(f.perMonth) || 6 }], fit: 70,
      source: "Added by Boss", status: "New", created: new Date().toISOString()
    };
    state.leads.unshift(lead);
    NS.log("Boss", `Added lead ${lead.company}`);
    NS.save();
    return lead;
  };
  NS.updateLead = function (id, patch) { const l = state.leads.find(x => x.id === id); if (l) { Object.assign(l, patch); if (patch.email) l.emailIsPlaceholder = /\.example$/.test(patch.email); NS.save(); } return l; };

  /* ---------- LEAD CLOSER: builds the complete proposal ---------- */
  const laneRate = (o, d) => (NS.lanes.find(l => l.o === o && l.d === d) || {}).rate || 1500;
  NS.defaultTerms = function (p) {
    return [
      { title: "Term and renewal", text: `This agreement runs for ${p.termMonths} months from the start date and renews month to month unless either party gives 30 days' written notice.` },
      { title: "Services", text: "Northstar arranges truckload transportation on the lanes listed in the work details, including carrier selection, dispatch, live tracking, proof of delivery and exception handling." },
      { title: "Rates and payment", text: `Rates are per load, in US dollars, and fixed for the term. Invoices are issued after proof of delivery and are payable within ${p.paymentDays} days. Late balances carry 1.5% per month.` },
      { title: "Accessorials", text: "Detention after 2 free hours at $75 per hour, and layover at $250 per day, are billed only with prior written approval from the client." },
      { title: "Cargo liability and insurance", text: `Cargo cover of ${NS.money(p.cargoLimit)} per load applies. Claims must be reported within 9 months of delivery with the bill of lading and proof of loss.` },
      { title: "Service levels", text: "Pickup and delivery windows are confirmed per load. Northstar reports delays to the client as soon as they are known, with a new estimate." },
      { title: "Confidentiality and data", text: "Both parties keep the other's rates, customers and shipment data confidential. Client data is used only to perform this agreement." },
      { title: "Cancellation", text: "Either party may end the agreement with 30 days' written notice. Loads already tendered are completed on the agreed terms." },
      { title: "Governing law", text: "This agreement is governed by the laws of the State of New York. Demo document: not legal advice and not a binding contract until reviewed by counsel." }
    ];
  };
  NS.recalc = function (p) {
    p.lines.forEach(l => { l.monthly = Math.round((Number(l.rate) || 0) * (Number(l.perMonth) || 0)); });
    p.freightMonthly = p.lines.reduce((s, l) => s + l.monthly, 0);
    p.feeMonthly = Number(p.feeMonthly) || 0;
    p.totalMonthly = p.freightMonthly + p.feeMonthly;
    p.totalTerm = p.totalMonthly * p.termMonths;
    return p;
  };
  NS.buildProposal = function (leadId) {
    const lead = state.leads.find(l => l.id === leadId);
    if (!lead) return null;
    state.seq.proposal++;
    const now = new Date();
    const valid = new Date(now.getTime() + 14 * 864e5);
    const p = {
      id: "NSP-2026-" + pad(state.seq.proposal, 3), leadId: lead.id, status: "Pending approval",
      createdAt: now.toISOString(), sentAt: null, validUntil: ymd(valid),
      to: { company: lead.company, contact: lead.contact, title: lead.title, email: lead.email, city: lead.city, industry: lead.industry },
      subject: `Freight partnership proposal for ${lead.company}`,
      intro: `Hello ${lead.contact.split(" ")[0]}, thank you for your time. Based on the lanes ${lead.company} ships on, we prepared a complete proposal: who we are, the work we will do, the terms, and the pricing. Please review it and reply with ACCEPT, DECLINE or the changes you would like.`,
      termMonths: 3, paymentDays: 30, cargoLimit: 100000, feeMonthly: 350,
      lines: lead.lanes.map(l => ({ o: l.o, d: l.d, perMonth: l.perMonth, rate: laneRate(l.o, l.d), monthly: 0 })),
      scope: [
        "Quote, book and dispatch each load on the lanes above with vetted carriers.",
        "Live tracking and status updates in your client dashboard, from pickup to proof of delivery.",
        "Proactive delay alerts with a new estimated delivery time.",
        "Weekly performance report: on-time rate, loads moved, spend per lane.",
        "One named account owner and a Customer Support AI employee for day-to-day requests."
      ],
      history: [{ at: now.toISOString(), who: "Lead Closer", text: "Proposal drafted from the lead profile and current lane rates." }]
    };
    p.terms = NS.defaultTerms(p);
    NS.recalc(p);
    state.proposals.unshift(p);
    lead.status = "Proposal drafted";
    NS.log("Lead Closer", `Drafted proposal ${p.id} for ${lead.company} (${NS.money(p.totalMonthly)}/month). Waiting for Boss approval.`);
    NS.save();
    return p;
  };
  NS.getProposal = id => state.proposals.find(p => p.id === id);
  NS.updateProposal = function (id, patch) {
    const p = NS.getProposal(id); if (!p) return null;
    Object.assign(p, patch); NS.recalc(p);
    p.history.push({ at: new Date().toISOString(), who: "Boss", text: "Edited the proposal." });
    NS.log("Boss", `Edited proposal ${p.id}`);
    NS.save(); return p;
  };

  /* ---------- proposal as text (for the email) and as HTML ---------- */
  NS.proposalText = function (p) {
    const c = NS.company, L = [];
    L.push(p.intro, "", `PROPOSAL ${p.id}  |  valid until ${NS.date(p.validUntil)}`, "");
    L.push("1. ABOUT US", `${c.name}: ${c.tagline}.`, `Headquarters: ${c.hq}`, `Service: ${c.mode}`, `Network: ${c.network}`, `Team: ${c.team}`, `${c.licence}`, "");
    L.push("2. WORK DETAILS");
    p.lines.forEach(l => L.push(`- ${l.o} to ${l.d}: about ${l.perMonth} loads per month`));
    p.scope.forEach(s => L.push(`- ${s}`));
    L.push("", "3. AGREEMENT TERMS");
    p.terms.forEach((t, i) => L.push(`${i + 1}) ${t.title}: ${t.text}`));
    L.push("", "4. PRICING (USD)");
    p.lines.forEach(l => L.push(`- ${l.o} to ${l.d}: ${NS.money(l.rate)} per load x ${l.perMonth} = ${NS.money(l.monthly)} per month`));
    L.push(`- Account management and tracking fee: ${NS.money(p.feeMonthly)} per month`, `TOTAL: ${NS.money(p.totalMonthly)} per month, ${NS.money(p.totalTerm)} for ${p.termMonths} months`, "");
    L.push("HOW TO REPLY", "Reply to this email with ACCEPT, DECLINE, or the changes you want. If you accept, we create your client login and dashboard right away.", "", `${state.settings.bossName}, ${c.name}`);
    return L.join("\n");
  };
  NS.proposalHTML = function (p) {
    const c = NS.company, e = NS.esc;
    return `
    <div class="prop-doc">
      <div class="prop-head"><div><div class="eyebrow">PROPOSAL ${e(p.id)}</div><h1>${e(p.subject)}</h1><p>Prepared for ${e(p.to.contact)}, ${e(p.to.title)} at ${e(p.to.company)} · Valid until ${e(NS.date(p.validUntil))}</p></div><span class="status-pill ${NS.statusClass(p.status)}">${e(p.status.toUpperCase())}</span></div>
      <p class="prop-intro">${e(p.intro)}</p>
      <h2>1. Company profile</h2>
      <div class="prop-grid">
        <div><span>Company</span><b>${e(c.name)}</b></div><div><span>What we do</span><b>${e(c.tagline)}</b></div>
        <div><span>Headquarters</span><b>${e(c.hq)}</b></div><div><span>Equipment and service</span><b>${e(c.mode)}</b></div>
        <div><span>Network</span><b>${e(c.network)}</b></div><div><span>Team</span><b>${e(c.team)}</b></div>
        <div><span>Licences</span><b>${e(c.licence)}</b></div><div><span>Insurance</span><b>${e(c.insurance)}</b></div>
      </div>
      <h2>2. Work details</h2>
      <table><thead><tr><th>LANE</th><th>VOLUME</th></tr></thead><tbody>${p.lines.map(l => `<tr><td>${e(l.o)} → ${e(l.d)}</td><td>about ${e(l.perMonth)} loads per month</td></tr>`).join("")}</tbody></table>
      <ul class="prop-list">${p.scope.map(s => `<li>${e(s)}</li>`).join("")}</ul>
      <h2>3. Agreement terms</h2>
      <ol class="prop-terms">${p.terms.map(t => `<li><b>${e(t.title)}.</b> ${e(t.text)}</li>`).join("")}</ol>
      <h2>4. Pricing</h2>
      <table><thead><tr><th>ITEM</th><th>RATE PER LOAD</th><th>LOADS / MONTH</th><th>PER MONTH</th></tr></thead><tbody>
        ${p.lines.map(l => `<tr><td>${e(l.o)} → ${e(l.d)}</td><td>${NS.money(l.rate)}</td><td>${e(l.perMonth)}</td><td>${NS.money(l.monthly)}</td></tr>`).join("")}
        <tr><td colspan="3">Account management and live-tracking fee</td><td>${NS.money(p.feeMonthly)}</td></tr>
        <tr class="prop-total"><td colspan="3">Total per month</td><td>${NS.money(p.totalMonthly)}</td></tr>
        <tr class="prop-total"><td colspan="3">Total for ${e(p.termMonths)} months</td><td>${NS.money(p.totalTerm)}</td></tr>
      </tbody></table>
      <p class="prop-note">Rates are based on the lane averages in Northstar's dispatch data and are illustrative in this demo.</p>
    </div>`;
  };
  NS.statusClass = s => ({ "Pending approval": "status-pending", "Sent": "status-transit", "Accepted": "status-delivered", "Declined": "status-delayed", "Changes requested": "status-pending" }[s] || "status-pending");

  /* ---------- SEND (the Boss clicks Send) ---------- */
  // The email is short and carries a personal link to the full proposal (profile, work, terms, pricing).
  // The link works on any device. The full text is also available with NS.proposalText(p).
  NS.emailBody = function (p, link) {
    const c = NS.company;
    return [p.intro, "",
      `PROPOSAL ${p.id} for ${p.to.company}  |  valid until ${NS.date(p.validUntil)}`,
      `Total: ${NS.money(p.totalMonthly)} per month, ${NS.money(p.totalTerm)} for ${p.termMonths} months.`, "",
      "The full proposal (our company profile, the work details, the agreement terms and the pricing) is here:", link, "",
      "HOW TO REPLY: open the link and press Accept, I want changes or Decline. You can also reply to this email with ACCEPT, DECLINE or the changes you want.",
      "If you accept, we create your client login and dashboard right away.", "", `${state.settings.bossName}, ${c.name}`].join("\n");
  };
  NS.sendProposal = async function (id) {
    const p = NS.getProposal(id); if (!p) return null;
    const link = await NS.proposalLink(p);
    const body = NS.emailBody(p, link);
    const href = `mailto:${encodeURIComponent(p.to.email)}?subject=${encodeURIComponent(p.subject)}&body=${encodeURIComponent(body)}`;
    p.status = "Sent"; p.sentAt = new Date().toISOString();
    p.history.push({ at: p.sentAt, who: "Boss", text: `Sent to ${p.to.email} (email opened in the Boss's mail app).` });
    state.outbox.unshift({ id: "O-" + Date.now(), proposalId: p.id, to: p.to.email, subject: p.subject, body, at: p.sentAt });
    const lead = state.leads.find(l => l.id === p.leadId); if (lead) lead.status = "Proposal sent";
    NS.log("Boss", `Sent proposal ${p.id} to ${p.to.company}`);
    NS.save();
    return href;
  };

  /* ---------- CLIENT REPLY ---------- */
  NS.detectDecision = function (text) {
    const t = (text || "").toLowerCase();
    if (/\b(decline|not interested|no thanks|pass on|reject|cancel)\b/.test(t)) return "decline";
    if (/\b(accept|accepted|agree|agreed|yes|approve|approved|go ahead|let'?s proceed|sounds good)\b/.test(t)) return "accept";
    return "changes";
  };
  NS.recordReply = function ({ proposalId, decision, body, via, from, rid }) {
    const p = NS.getProposal(proposalId); if (!p) return null;
    if (rid && state.inbox.some(m => m.rid === rid)) return { proposal: p, client: state.clients.find(c => c.proposalId === p.id) || null, duplicate: true };
    const label = { accept: "Accepted", decline: "Declined", changes: "Changes requested" }[decision] || "Changes requested";
    state.inbox.unshift({ id: "M-" + Date.now(), rid: rid || null, proposalId, from: from || p.to.email, at: new Date().toISOString(), decision, body: body || "", via: via || "email", subject: "Re: " + p.subject, read: false });
    p.status = label;
    p.history.push({ at: new Date().toISOString(), who: p.to.contact, text: `Replied (${via || "email"}): ${label}.` });
    const lead = state.leads.find(l => l.id === p.leadId);
    if (lead) lead.status = decision === "accept" ? "Won" : decision === "decline" ? "Lost" : "Negotiating";
    NS.log("Lead Closer", `${p.to.company} replied to ${p.id}: ${label}`);
    let client = null;
    if (decision === "accept") client = NS.onboardClient(p);
    NS.save();
    return { proposal: p, client };
  };

  /* ---------- PROJECT MANAGER: client login, contract, work plan ---------- */
  NS.onboardClient = function (p) {
    let client = state.clients.find(c => c.proposalId === p.id);
    if (client) return client;
    state.seq.client++;
    const start = new Date();
    const end = new Date(start); end.setMonth(end.getMonth() + p.termMonths);
    const arr = new Uint32Array(2); (window.crypto || { getRandomValues: a => { a[0] = Math.random() * 4e9; a[1] = Math.random() * 4e9; } }).getRandomValues(arr);
    const code = (arr[0].toString(36) + arr[1].toString(36)).replace(/[^a-z0-9]/g, "").toUpperCase().slice(0, 8).padEnd(8, "7");
    const tasks = [];
    let t = 0; const T = (agent, title, start, dur) => tasks.push({ id: "T" + (tasks.length + 1), agent, title, start, dur });
    T("Project Manager", "Kick-off: confirm contract, contacts and shipping requirements", 0, 1);
    T("Customer Support", "Account setup and client dashboard access", 0, 1);
    p.lines.forEach((l, i) => {
      T("Lead Closer", `Confirm rate card for ${l.o} → ${l.d}`, 1, 1);
      T("Dispatch and Operations", `Select and vet carriers for ${l.o} → ${l.d}`, 1 + i, 2);
      T("Dispatch and Operations", `First load tendered and tracked: ${l.o} → ${l.d}`, 3 + i, 3);
    });
    const n = p.lines.length;
    T("Web Dev", "Enable live tracking links in your dashboard", 2, 2);
    T("Customer Support", "Day-7 check-in call and feedback", 7 + n, 1);
    T("Project Manager", "First weekly performance report", 8 + n, 1);
    T("Project Manager", "Month-1 review of on-time rate, spend and next steps", 30, 2);
    client = {
      id: "C-" + pad(state.seq.client, 3), proposalId: p.id, leadId: p.leadId, company: p.to.company, contact: p.to.contact, title: p.to.title,
      email: p.to.email, city: p.to.city, industry: p.to.industry, accessCode: code, createdAt: start.toISOString(), skewDays: 0,
      accountOwner: state.settings.bossName,
      contract: {
        number: "CTR-" + p.id.replace("NSP-", ""), status: "Active", start: ymd(start), end: ymd(end),
        monthly: p.totalMonthly, total: p.totalTerm, paymentDays: p.paymentDays, termMonths: p.termMonths,
        lines: JSON.parse(JSON.stringify(p.lines)), terms: JSON.parse(JSON.stringify(p.terms)), scope: p.scope.slice(), fee: p.feeMonthly
      },
      tasks, notes: []
    };
    state.clients.unshift(client);
    NS.log("Project Manager", `Created client account ${client.id} for ${client.company}: login, contract ${client.contract.number} and a ${tasks.length}-task work plan.`);
    return client;
  };
  // 1 real minute = 1 project day in this demo; the Boss can also fast-forward.
  NS.daysElapsed = c => Math.max(0, (Date.now() - new Date(c.createdAt).getTime()) / 60000 + (c.skewDays || 0));
  NS.taskInfo = function (c, t) {
    const d = NS.daysElapsed(c);
    if (d >= t.start + t.dur) return { status: "Done", pct: 100 };
    if (d >= t.start) return { status: "In progress", pct: Math.max(5, Math.round((d - t.start) / t.dur * 100)) };
    return { status: "Scheduled", pct: 0 };
  };
  NS.progress = c => { if (!c.tasks.length) return 0; return Math.round(c.tasks.reduce((s, t) => s + NS.taskInfo(c, t).pct, 0) / c.tasks.length); };
  NS.fastForward = function (clientId, days) {
    const c = state.clients.find(x => x.id === clientId); if (!c) return;
    c.skewDays = (c.skewDays || 0) + days;
    NS.log("Project Manager", `Moved ${c.company}'s project plan forward ${days} days (demo).`); NS.save();
  };
  NS.activityFor = function (c) {
    const out = [{ at: c.createdAt, text: "Contract signed and account created by the Project Manager." }];
    c.tasks.forEach(t => { const i = NS.taskInfo(c, t); if (i.status === "Done") out.push({ at: new Date(new Date(c.createdAt).getTime() + (t.start + t.dur - (c.skewDays || 0)) * 60000).toISOString(), text: `Completed: ${t.title}` }); });
    return out.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12);
  };

  /* ---------- client session ---------- */
  NS.clientLogin = function (email, code) {
    const c = state.clients.find(x => x.email.toLowerCase() === String(email || "").trim().toLowerCase() && x.accessCode === String(code || "").trim().toUpperCase());
    if (!c) return null;
    try { sessionStorage.setItem(SESSION_KEY, c.id); } catch (e) { /* ignore */ }
    return c;
  };
  NS.clientSession = function () {
    if (NS._portable) return NS._portable;
    try { const id = sessionStorage.getItem(SESSION_KEY); return state.clients.find(c => c.id === id) || null; } catch (e) { return null; }
  };
  NS.clientLogout = function () { NS._portable = null; try { sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(PORT_KEY); } catch (e) { /* ignore */ } };

  /* ---------- portable links: open on any device, no server ----------
     The data travels inside the URL (compressed, base64url). This is what lets a real
     client on another phone or laptop open the proposal, answer it, and log in to the
     dashboard. Honest limit: anyone who holds a link can read what is in it; the access
     code only gates the dashboard view. A production system needs a server and real auth. */
  const PORT_KEY = "northstar_portal_session_v1";
  const b64u = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = t => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; const bin = atob(t); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  async function stream(kind, bytes) {
    const cs = kind === "c" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw");
    const w = cs.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
  }
  NS.pack = async function (obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === "function") { try { return "z" + b64u(await stream("c", raw)); } catch (e) { /* fall through */ } }
    return "p" + b64u(raw);
  };
  NS.unpack = async function (str) {
    const bytes = unb64u(String(str).slice(1));
    const raw = str[0] === "z" ? await stream("d", bytes) : bytes;
    return JSON.parse(new TextDecoder().decode(raw));
  };
  NS.sha = async function (text) {
    if (window.crypto && crypto.subtle) { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join(""); }
    let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; return "d" + h.toString(16);
  };
  const here = file => new URL(file, location.href).href;
  const rand = () => { const a = new Uint32Array(2); (window.crypto || { getRandomValues: x => { x[0] = Math.random() * 4e9; x[1] = Math.random() * 4e9; } }).getRandomValues(a); return a[0].toString(36) + a[1].toString(36); };

  // 1) proposal link (Boss -> client)
  NS.proposalPayload = p => ({
    id: p.id, subject: p.subject, intro: p.intro, validUntil: p.validUntil, to: p.to,
    termMonths: p.termMonths, paymentDays: p.paymentDays, cargoLimit: p.cargoLimit, feeMonthly: p.feeMonthly,
    lines: p.lines.map(l => ({ o: l.o, d: l.d, perMonth: l.perMonth, rate: l.rate })), scope: p.scope, terms: p.terms,
    boss: { name: state.settings.bossName, email: state.settings.bossEmail }
  });
  NS.proposalLink = async p => here("proposal.html") + "#d=" + await NS.pack(NS.proposalPayload(p));
  NS.proposalFromPayload = function (o) { const p = Object.assign({ status: "Sent", history: [] }, o); return NS.recalc(p); };

  // 2) reply link (client -> Boss): opening it in the Boss's dashboard records the answer by itself
  NS.replyLink = async function ({ proposalId, decision, body, from }) {
    return here("index.html") + "#reply=" + await NS.pack({ pid: proposalId, d: decision, b: body || "", f: from || "", r: rand(), t: new Date().toISOString() });
  };
  NS.applyReplyLink = async function (str) {
    const o = await NS.unpack(str);
    if (!NS.getProposal(o.pid)) return { missing: o.pid };
    const res = NS.recordReply({ proposalId: o.pid, decision: o.d, body: o.b, via: "reply link", from: o.f || undefined, rid: o.r });
    return Object.assign({ missing: null }, res);
  };

  // 3) client portal link (Boss -> client, after YES): profile + contract + work plan, behind email + access code
  NS.clientPayload = async c => ({
    id: c.id, proposalId: c.proposalId, company: c.company, contact: c.contact, title: c.title, email: c.email, city: c.city, industry: c.industry,
    accountOwner: c.accountOwner, createdAt: c.createdAt, skewDays: c.skewDays || 0, contract: c.contract, tasks: c.tasks,
    h: await NS.sha(c.email.trim().toLowerCase() + "|" + c.accessCode)
  });
  NS.clientPortalLink = async c => here("client.html") + "#c=" + await NS.pack(await NS.clientPayload(c));
  NS.portableLogin = async function (packed, email, code) {
    const o = await NS.unpack(packed);
    if (o.h !== await NS.sha(String(email || "").trim().toLowerCase() + "|" + String(code || "").trim().toUpperCase())) return null;
    NS._portable = o; try { sessionStorage.setItem(PORT_KEY, packed); } catch (e) { /* ignore */ }
    return o;
  };
  NS.portableRestore = async function (packed) {
    try { if (sessionStorage.getItem(PORT_KEY) === packed) { NS._portable = await NS.unpack(packed); return true; } } catch (e) { /* ignore */ }
    return false;
  };
  NS.loginEmailHref = async function (c) {
    const url = await NS.clientPortalLink(c);
    const body = `Hello ${c.contact.split(" ")[0]},\n\nWelcome to Northstar. Your client dashboard is ready.\n\nOpen it here (works on any device): ${url}\nLogin: ${c.email}\nAccess code: ${c.accessCode}\n\nYou will see your company profile, your contract and every task our team is working on for you.\n\n${state.settings.bossName}, Northstar Logistics Intelligence`;
    return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent("Your Northstar client dashboard login")}&body=${encodeURIComponent(body)}`;
  };

  NS.load();
})();
