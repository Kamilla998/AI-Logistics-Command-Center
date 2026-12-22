/* Boss-side pages: Lead pipeline, Proposals, Inbox, Clients. Depends on agency.js (NS). */
(function () {
  "use strict";
  const e = NS.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

  function toast(msg) {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* ---------- modal ---------- */
  function openModal(title, eyebrow, html, wide) {
    closeModal();
    const el = document.createElement("div");
    el.className = "ag-backdrop"; el.id = "agModal";
    el.innerHTML = `<div class="ag-modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${e(title)}">
      <div class="modal-head"><div><div class="eyebrow">${e(eyebrow)}</div><h2>${e(title)}</h2></div><button class="close-modal" data-ag-close aria-label="Close">×</button></div>
      <div class="ag-body">${html}</div></div>`;
    el.addEventListener("click", ev => { if (ev.target === el || ev.target.closest("[data-ag-close]")) closeModal(); });
    document.body.appendChild(el);
    return el;
  }
  function closeModal() { $("#agModal")?.remove(); }
  document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeModal(); });

  /* ---------- renderers ---------- */
  function lastAction(agent) { const x = NS.state().log.find(l => l.agent === agent); return x ? `${x.text}` : "Waiting for work"; }

  function renderTeam() {
    const s = NS.state();
    const cards = [
      ["⌕", "Lead Generator", "Finds shippers that match our lanes and scores the fit.", `${s.leads.length} leads found`, "Lead Generator"],
      ["✎", "Lead Closer", "Writes the full proposal: profile, work, terms, pricing. Boss approves and sends.", `${s.proposals.length} proposals written`, "Lead Closer"],
      ["▦", "Project Manager", "After a YES: creates the client login, contract and work plan, then keeps it updated.", `${s.clients.length} clients managed`, "Project Manager"]
    ];
    $("#agencyTeam").innerHTML = cards.map(c => `
      <article class="agent-card agent-active"><div class="agent-card-top"><span class="agent-avatar">${c[0]}</span><span class="status-pill status-delivered">ACTIVE</span></div>
      <h3>${c[1]}</h3><p>${c[2]}</p><div class="agent-card-foot"><span>${e(c[3])}</span><b title="${e(lastAction(c[4]))}">${e(lastAction(c[4])).slice(0, 70)}</b></div></article>`).join("");
  }

  function renderKpis() {
    const s = NS.state();
    const sent = s.proposals.filter(p => p.status !== "Pending approval").length;
    const won = s.clients.length;
    const pipeline = s.proposals.filter(p => ["Sent", "Changes requested"].includes(p.status)).reduce((a, p) => a + p.totalMonthly, 0);
    const k = (label, val, icon, cls) => `<article class="kpi-card"><div class="kpi-top"><span>${label}</span><span class="kpi-icon ${cls}">${icon}</span></div><div class="kpi-value">${val}</div></article>`;
    $("#agencyKpis").innerHTML = k("Leads", s.leads.length, "⌕", "purple") + k("Proposals sent", sent, "✎", "blue") + k("Clients won", won, "✓", "green") + k("Open pipeline / month", NS.money(pipeline), "$", "orange");
  }

  function renderLeads() {
    const s = NS.state();
    const rows = s.leads.map(l => {
      const prop = s.proposals.find(p => p.leadId === l.id);
      const action = prop
        ? `<button class="btn btn-secondary btn-sm" data-act="view" data-id="${e(prop.id)}">View proposal</button>`
        : `<button class="btn btn-primary btn-sm" data-act="draft" data-id="${e(l.id)}">Create proposal</button>`;
      return `<tr>
        <td><b>${e(l.company)}</b><br><small class="muted">${e(l.industry)} · ${e(l.city)}</small></td>
        <td>${e(l.contact)}<br><small class="muted">${e(l.title)}</small></td>
        <td>${e(l.email)}${l.emailIsPlaceholder ? `<br><small class="warn-text">placeholder: edit before sending</small>` : ""}</td>
        <td>${l.lanes.map(x => `${e(x.o.split(",")[0])} → ${e(x.d.split(",")[0])} (${e(x.perMonth)}/mo)`).join("<br>")}</td>
        <td><b>${e(l.fit)}</b>/100</td>
        <td><span class="status-pill ${l.status === "Won" ? "status-delivered" : l.status === "Lost" ? "status-delayed" : l.status === "New" ? "status-transit" : "status-pending"}">${e(l.status.toUpperCase())}</span></td>
        <td class="ag-actions"><button class="btn btn-secondary btn-sm" data-act="editlead" data-id="${e(l.id)}">Edit</button>${action}</td></tr>`;
    }).join("");
    $("#leadRows").innerHTML = rows || `<tr><td colspan="7" class="empty">No leads yet. Press “Generate leads” and the Lead Generator will find some.</td></tr>`;
  }

  function renderProposals() {
    const s = NS.state();
    const rows = s.proposals.map(p => {
      const done = ["Accepted", "Declined"].includes(p.status);
      return `<tr>
        <td><b>${e(p.id)}</b><br><small class="muted">${e(NS.date(p.createdAt))}</small></td>
        <td>${e(p.to.company)}<br><small class="muted">${e(p.to.contact)} · ${e(p.to.email)}</small></td>
        <td>${NS.money(p.totalMonthly)}<br><small class="muted">${NS.money(p.totalTerm)} / ${e(p.termMonths)} mo</small></td>
        <td><span class="status-pill ${NS.statusClass(p.status)}">${e(p.status.toUpperCase())}</span></td>
        <td class="ag-actions">
          <button class="btn btn-secondary btn-sm" data-act="view" data-id="${e(p.id)}">View</button>
          <button class="btn btn-secondary btn-sm" data-act="edit" data-id="${e(p.id)}"${done ? " disabled" : ""}>Edit</button>
          <button class="btn btn-primary btn-sm" data-act="send" data-id="${e(p.id)}"${done ? " disabled" : ""}>${p.status === "Pending approval" ? "Send" : "Resend"}</button>
        </td></tr>`;
    }).join("");
    $("#proposalRows").innerHTML = rows || `<tr><td colspan="5" class="empty">No proposals yet. Create one from a lead in the Lead pipeline.</td></tr>`;
  }

  function renderInbox() {
    const s = NS.state();
    const dec = { accept: ["ACCEPTED", "status-delivered"], decline: ["DECLINED", "status-delayed"], changes: ["CHANGES", "status-pending"] };
    $("#inboxList").innerHTML = s.inbox.length ? s.inbox.map(m => {
      const p = NS.getProposal(m.proposalId); const d = dec[m.decision] || dec.changes;
      return `<article class="ag-mail"><div class="ag-mail-top"><b>${e(m.from)}</b><span class="status-pill ${d[1]}">${d[0]}</span></div>
        <small class="muted">${e(m.subject)} · ${e(NS.dateTime(m.at))} · via ${e(m.via)}${p ? " · " + e(p.id) : ""}</small>
        <p>${e(m.body || "(no message)").replace(/\n/g, "<br>")}</p></article>`;
    }).join("") : `<p class="empty">No client replies yet. When a client answers by email, log it on the right; if they answer in the proposal page, it appears here by itself.</p>`;
    $("#outboxList").innerHTML = s.outbox.length ? s.outbox.map(o => `<div class="ag-line"><b>${e(o.to)}</b><span>${e(o.subject)}</span><small class="muted">${e(NS.dateTime(o.at))}</small></div>`).join("") : `<p class="empty">Nothing sent yet.</p>`;
    const open = s.proposals.filter(p => ["Sent", "Changes requested", "Pending approval"].includes(p.status));
    $("#replyProposal").innerHTML = open.map(p => `<option value="${e(p.id)}">${e(p.id)} · ${e(p.to.company)}</option>`).join("") || `<option value="">No open proposals</option>`;
  }

  function renderClients() {
    const s = NS.state();
    $("#clientRows").innerHTML = s.clients.length ? s.clients.map(c => `<tr>
      <td><b>${e(c.company)}</b><br><small class="muted">${e(c.contact)} · ${e(c.id)}</small></td>
      <td>${e(c.email)}<br><small class="muted">Access code: <b class="mono">${e(c.accessCode)}</b></small></td>
      <td>${e(c.contract.number)}<br><small class="muted">${NS.money(c.contract.monthly)} / month</small></td>
      <td><div class="ag-bar"><span style="width:${NS.progress(c)}%"></span></div><small class="muted">${NS.progress(c)}% of ${c.tasks.length} tasks</small></td>
      <td class="ag-actions"><button class="btn btn-primary btn-sm" data-act="maillogin" data-id="${e(c.id)}">Email login</button>
        <button class="btn btn-secondary btn-sm" data-act="copylink" data-id="${e(c.id)}">Copy portal link</button>
        <button class="btn btn-secondary btn-sm" data-act="ff" data-id="${e(c.id)}">+7 days</button></td></tr>`).join("")
      : `<tr><td colspan="5" class="empty">No clients yet. A client appears here automatically when a proposal is accepted.</td></tr>`;
    const log = s.log.slice(0, 14);
    $("#agencyLog").innerHTML = log.length ? log.map(l => `<div class="ag-line"><b>${e(l.agent)}</b><span>${e(l.text)}</span><small class="muted">${e(NS.dateTime(l.at))}</small></div>`).join("") : `<p class="empty">Agent activity will appear here.</p>`;
  }

  function renderSettings() {
    const f = $("#agencySettings"); if (!f) return;
    if (document.activeElement && f.contains(document.activeElement)) return;
    f.bossEmail.value = NS.state().settings.bossEmail || "";
    f.bossName.value = NS.state().settings.bossName || "";
  }

  function renderAll() { renderTeam(); renderKpis(); renderLeads(); renderProposals(); renderInbox(); renderClients(); renderSettings(); updateBadges(); }
  function updateBadges() {
    const s = NS.state();
    const set = (id, n) => { const el = $(id); if (el) { el.textContent = n; el.style.display = n ? "" : "none"; } };
    set("#navLeadCount", s.leads.filter(l => l.status === "New").length);
    set("#navPropCount", s.proposals.filter(p => p.status === "Pending approval").length);
    set("#navInboxCount", s.inbox.filter(m => !m.read).length);
  }

  /* ---------- proposal view / edit ---------- */
  function viewProposal(id) {
    const p = NS.getProposal(id); if (!p) return;
    const done = ["Accepted", "Declined"].includes(p.status);
    const hist = p.history.slice().reverse().map(h => `<div class="ag-line"><b>${e(h.who)}</b><span>${e(h.text)}</span><small class="muted">${e(NS.dateTime(h.at))}</small></div>`).join("");
    const m = openModal(p.id, "PROPOSAL / VIEW", `${NS.proposalHTML(p)}<h3 class="ag-h3">History</h3>${hist}
      <div class="ag-foot"><button class="btn btn-secondary" data-act="openprop" data-id="${e(p.id)}">Open client page</button><button class="btn btn-secondary" data-act="edit" data-id="${e(p.id)}"${done ? " disabled" : ""}>Edit</button>
      <button class="btn btn-primary" data-act="send" data-id="${e(p.id)}"${done ? " disabled" : ""}>${p.status === "Pending approval" ? "Approve and send" : "Resend"}</button></div>`, true);
    wireModalActions(m);
  }

  function editProposal(id) {
    const p = NS.getProposal(id); if (!p) return;
    const m = openModal("Edit " + p.id, "PROPOSAL / EDIT", `
      <form id="editProposalForm" class="ag-form">
        <label>Email subject<input name="subject" value="${e(p.subject)}" required></label>
        <label>Opening message<textarea name="intro" rows="4" required>${e(p.intro)}</textarea></label>
        <label>Recipient email<input name="email" type="email" value="${e(p.to.email)}" required></label>
        <h3 class="ag-h3">Pricing</h3>
        ${p.lines.map((l, i) => `<div class="form-row"><label>${e(l.o)} → ${e(l.d)}: rate per load ($)<input name="rate${i}" type="number" min="1" value="${e(l.rate)}" required></label><label>Loads per month<input name="vol${i}" type="number" min="1" value="${e(l.perMonth)}" required></label></div>`).join("")}
        <div class="form-row"><label>Management fee per month ($)<input name="fee" type="number" min="0" value="${e(p.feeMonthly)}" required></label><label>Term (months)<input name="term" type="number" min="1" max="36" value="${e(p.termMonths)}" required></label></div>
        <div class="form-row"><label>Payment days<input name="pay" type="number" min="1" max="90" value="${e(p.paymentDays)}" required></label><label>Cargo cover per load ($)<input name="cargo" type="number" min="0" value="${e(p.cargoLimit)}" required></label></div>
        <label>Valid until<input name="valid" type="date" value="${e(p.validUntil)}" required></label>
        <h3 class="ag-h3">Work details (one item per line)</h3>
        <textarea name="scope" rows="5">${e(p.scope.join("\n"))}</textarea>
        <h3 class="ag-h3">Agreement terms</h3>
        ${p.terms.map((t, i) => `<label>${e(t.title)}<textarea name="term_${i}" rows="3">${e(t.text)}</textarea></label>`).join("")}
        <label class="ag-check"><input type="checkbox" name="regen" checked> Refresh the standard terms from the numbers above (replaces edits to the term and payment sentences)</label>
        <div class="ag-foot"><button type="button" class="btn btn-secondary" data-ag-close>Cancel</button><button class="btn btn-primary" type="submit">Save changes</button></div>
      </form>`, true);
    $("#editProposalForm", m).addEventListener("submit", ev => {
      ev.preventDefault();
      const f = ev.target, v = n => f[n].value;
      const lines = p.lines.map((l, i) => Object.assign({}, l, { rate: Number(v("rate" + i)), perMonth: Number(v("vol" + i)) }));
      const patch = {
        subject: v("subject"), intro: v("intro"), to: Object.assign({}, p.to, { email: v("email") }), lines,
        feeMonthly: Number(v("fee")), termMonths: Number(v("term")), paymentDays: Number(v("pay")), cargoLimit: Number(v("cargo")),
        validUntil: v("valid"), scope: v("scope").split("\n").map(x => x.trim()).filter(Boolean),
        terms: p.terms.map((t, i) => ({ title: t.title, text: v("term_" + i) }))
      };
      if (f.regen.checked) { const fresh = NS.defaultTerms(Object.assign({}, p, patch)); patch.terms = patch.terms.map((t, i) => ["Term and renewal", "Rates and payment", "Cargo liability and insurance"].includes(t.title) ? fresh[i] : t); }
      NS.updateProposal(id, patch);
      NS.updateLead(p.leadId, { email: patch.to.email });
      closeModal(); toast("Proposal saved"); viewProposal(id);
    });
  }

  function sendProposal(id) {
    const p = NS.getProposal(id); if (!p) return;
    if (/\.example$/.test(p.to.email)) {
      toast("This email is a placeholder. Edit the proposal and enter the client's real address first.");
      editProposal(id); return;
    }
    const m = openModal("Send " + p.id, "PROPOSAL / SEND", `
      <p>This opens your email app with a short email to <b>${e(p.to.email)}</b> and a personal link to the full proposal: company profile, work details, agreement terms and pricing. The link opens on any device. Nothing leaves until you press Send there.</p>
      ${NS.state().settings.bossEmail ? "" : `<p class="warn-text">Add your email under Settings first, so the client's answer is addressed to you.</p>`}
      <p class="muted">When the client answers, their email contains a link. Open it in this dashboard and the answer is recorded for you; an ACCEPT creates the client login and dashboard.</p>
      <div class="ag-foot"><button class="btn btn-secondary" id="copyFull">Copy full proposal text</button><button class="btn btn-secondary" data-ag-close>Cancel</button><button class="btn btn-primary" id="confirmSend">Open email and mark as sent</button></div>`);
    $("#copyFull", m).addEventListener("click", () => copyText(NS.proposalText(p), "Full proposal text copied"));
    $("#confirmSend", m).addEventListener("click", async () => {
      const href = await NS.sendProposal(id); closeModal(); toast("Marked as sent. Your email app should open now.");
      window.location.href = href;
    });
  }

  function wireModalActions(root) { $$("[data-act]", root).forEach(b => b.addEventListener("click", () => act(b.dataset.act, b.dataset.id))); }

  function editLead(id) {
    const l = NS.state().leads.find(x => x.id === id); if (!l) return;
    const m = openModal("Edit lead", "LEAD / " + l.id, `<form id="leadEditForm" class="ag-form">
      <label>Company<input name="company" value="${e(l.company)}" required></label>
      <div class="form-row"><label>Contact<input name="contact" value="${e(l.contact)}" required></label><label>Title<input name="title" value="${e(l.title)}"></label></div>
      <label>Email (use the client's real address before sending)<input name="email" type="email" value="${e(l.email)}" required></label>
      <div class="ag-foot"><button type="button" class="btn btn-secondary" data-ag-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div></form>`);
    $("#leadEditForm", m).addEventListener("submit", ev => { ev.preventDefault(); const f = ev.target; NS.updateLead(id, { company: f.company.value, contact: f.contact.value, title: f.title.value, email: f.email.value }); closeModal(); toast("Lead saved"); });
  }

  function addLead() {
    const m = openModal("Add a lead", "LEAD / NEW", `<form id="leadAddForm" class="ag-form">
      <label>Company<input name="company" required></label>
      <div class="form-row"><label>Contact name<input name="contact" required></label><label>Title<input name="title"></label></div>
      <label>Email<input name="email" type="email" required></label>
      <div class="form-row"><label>City<input name="city" placeholder="Dallas, TX"></label><label>Industry<input name="industry"></label></div>
      <div class="form-row"><label>Main lane<select name="lane0">${NS.lanes.map(l => `<option value="${e(l.o)}">${e(l.o)} → ${e(l.d)}</option>`).join("")}</select></label><label>Loads per month<input name="perMonth" type="number" min="1" value="6"></label></div>
      <div class="ag-foot"><button type="button" class="btn btn-secondary" data-ag-close>Cancel</button><button class="btn btn-primary" type="submit">Add lead</button></div></form>`);
    $("#leadAddForm", m).addEventListener("submit", ev => {
      ev.preventDefault(); const f = ev.target;
      NS.addLead({ company: f.company.value, contact: f.contact.value, title: f.title.value, email: f.email.value, city: f.city.value, industry: f.industry.value, lane0: f.lane0.value, perMonth: f.perMonth.value });
      closeModal(); toast("Lead added");
    });
  }

  async function copyText(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (err) { window.prompt("Copy this text:", text); }
  }
  async function actAsync(a, id) {
    if (a === "openprop") { const p = NS.getProposal(id); if (p) window.open(await NS.proposalLink(p), "_blank", "noopener"); }
    else if (a === "copylink") { const c = NS.state().clients.find(x => x.id === id); if (c) copyText(await NS.clientPortalLink(c), "Client portal link copied. Send it with the access code."); }
    else if (a === "maillogin") { const c = NS.state().clients.find(x => x.id === id); if (c) { toast("Your email app should open now."); window.location.href = await NS.loginEmailHref(c); } }
  }
  /* a client answer arrives as a link in the email: opening it here records it */
  async function handleReplyHash() {
    const m = location.hash.match(/^#reply=(.+)$/); if (!m) return;
    history.replaceState(null, "", location.pathname + location.search + "#inbox");
    if (typeof showPage === "function") showPage("inbox");
    try {
      const r = await NS.applyReplyLink(m[1]);
      if (r.missing) toast(`This answer is for proposal ${r.missing}, which is not in this browser. Open the link in the browser where you created the proposal.`);
      else if (r.duplicate) toast("This answer was already recorded.");
      else if (r.client) { toast(`Accepted. Project Manager created ${r.client.company}'s login and dashboard.`); }
      else toast("Client answer recorded in the inbox.");
    } catch (err) { toast("Could not read this reply link. Ask the client to send it again."); }
  }

  function act(a, id) {
    if (["openprop", "copylink", "maillogin"].includes(a)) { actAsync(a, id); return; }
    if (a === "draft") { const p = NS.buildProposal(id); if (p) { toast("Lead Closer wrote " + p.id + ". Review it, then send."); location.hash = "#proposals"; viewProposal(p.id); } }
    else if (a === "view") viewProposal(id);
    else if (a === "edit") editProposal(id);
    else if (a === "send") sendProposal(id);
    else if (a === "editlead") editLead(id);
    else if (a === "ff") { NS.fastForward(id, 7); toast("Project Manager moved the plan forward 7 days (demo)"); }
  }

  /* ---------- wiring ---------- */
  function init() {
    if (!$("#page-sales")) return;
    document.addEventListener("click", ev => {
      const b = ev.target.closest("[data-act]"); if (!b || b.closest("#agModal")) return;
      act(b.dataset.act, b.dataset.id);
    });
    $("#genLeads").addEventListener("click", () => { const n = NS.generateLeads(3); toast(n.length ? `Lead Generator found ${n.length} leads` : "No new leads left in the demo pool. Add one by hand."); });
    $("#addLeadBtn").addEventListener("click", addLead);
    $("#agencySettings").addEventListener("submit", ev => { ev.preventDefault(); const f = ev.target; const s = NS.state().settings; s.bossEmail = f.bossEmail.value.trim(); s.bossName = f.bossName.value.trim() || "Boss"; NS.save(); toast("Saved"); });
    $("#resetAgency").addEventListener("click", () => { if (confirm("Delete all leads, proposals, replies and clients from this browser?")) { NS.reset(); toast("Agency demo data cleared"); } });
    $("#replyForm").addEventListener("submit", ev => {
      ev.preventDefault(); const f = ev.target;
      if (!f.proposal.value) { toast("Create and send a proposal first"); return; }
      const res = NS.recordReply({ proposalId: f.proposal.value, decision: f.decision.value, body: f.body.value, via: "email", from: f.from.value || undefined });
      f.body.value = ""; f.from.value = "";
      toast(res.client ? `Accepted. Project Manager created ${res.client.company}'s login and dashboard.` : "Reply saved");
      if (res.client) location.hash = "#clients";
    });
    $("#replyBody").addEventListener("input", ev => { $("#replyDecision").value = NS.detectDecision(ev.target.value); });
    $("#markRead").addEventListener("click", () => { NS.state().inbox.forEach(m => m.read = true); NS.save(); });
    NS.subscribe(renderAll);
    NS.loadLanes().then(renderAll);
    handleReplyHash();
    window.addEventListener("hashchange", handleReplyHash);
    renderAll();
    setInterval(() => { renderClients(); }, 30000);
    window.addEventListener("hashchange", () => { if (location.hash === "#inbox") { setTimeout(() => { NS.state().inbox.forEach(m => m.read = true); NS.save(); }, 1500); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
