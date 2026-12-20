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
