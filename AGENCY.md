# Agency flow: Lead Generator -> Lead Closer -> Boss -> Client -> Project Manager

Where to see it: open `index.html`, sidebar section **SALES & CLIENTS**.

1. **Lead pipeline**: the Lead Generator finds shippers that match our lanes (fit score). The Boss can add a real lead by hand.
2. **Proposals**: the Lead Closer writes a complete proposal: company profile, work details, agreement terms, pricing. The Boss can **View**, **Edit** or **Send** it. Send opens the Boss's email app with the full proposal; nothing leaves until the Boss presses Send there.
3. **Client inbox**: the client's answer appears here. A reply from the proposal page (`proposal.html?id=...`) appears by itself; a reply received by email is pasted into "Log a reply received by email" and the decision (accept / changes / decline) is detected.
4. **Clients**: on ACCEPT the Project Manager creates one client login, a contract and a work plan automatically. The client opens `client.html`, logs in with email + access code and sees their profile, contract and every task the AI team is doing. The plan updates itself (1 real minute = 1 project day in the demo; "+7 days" fast-forwards).

## Demo limits (honest)
- Data is stored in the browser (`localStorage`), not on a server. The client page and the Boss's browser must be the same browser for the portal reply and login to work.
- The client login only protects the page in this browser. It is not real security.
- Generated leads are fictional companies with `.example` emails.

## Going to production
All storage is in `agency.js` (`NS.load`, `NS.save`, and the functions that call them). Replace those with a backend (Supabase tables + Supabase Auth for client login, and an email service such as Resend for sending and receiving replies). The pages do not need to change.

## Cross-device flow (portable links)

No server is needed: each step travels as a compressed link.

1. **Boss sends** a proposal. The email holds a short summary and a personal link `proposal.html#d=...`. It opens on any device.
2. **Client answers** on that page. The page opens an email to the Boss with the decision and a reply link `index.html#reply=...`.
3. **Boss opens the reply link** in the dashboard. The answer is recorded in the inbox. On ACCEPT the Project Manager creates the client login and dashboard.
4. **Boss clicks "Email login"** (or "Copy portal link"). The client gets `client.html#c=...`, the login email and an access code, and sees their profile, contract and all agent work on any device.

Honest limits of this demo:
- Anyone holding a link can read what is inside it. The access code only gates the page. A production version needs a real backend with authentication (for example Supabase Auth and Resend for email).
- The Boss's data (leads, proposals, clients) lives in the Boss's browser, so the reply link must be opened in that browser.
- The Boss reads the client's reply from the email; the dashboard does not read the mailbox by itself.
- The agents are scripted templates, not LLM calls, and are not in the daily GitHub Actions run yet.
