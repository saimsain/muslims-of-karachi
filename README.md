# Muslims of Karachi

A free directory of the mosques of Karachi: find one near you, see when jamaat stands, and get there. Mosques keep their own pages, and mosques vouch for one another. Works on phones and computers, in English and Urdu, and keeps the list available offline after the first visit.

The original brief is in [docs/product-concept.md](docs/product-concept.md). What was decided and why is in [docs/DECISIONS.md](docs/DECISIONS.md). Where the listings come from is in [docs/DATA.md](docs/DATA.md).

## Run it on this computer

Needs Node 22 or 24 (newer ones usually work too, but hosts do not offer them). No database to install: one is created in `.data/` and filled with the mosques on first start.

```
npm install
npm run dev
```

Then open http://localhost:3000. The first page takes about half a minute because the database is being filled.

**Make yourself a moderator:** make an account at `/sign-in`, stop the server, run `npm run moderator -- 03001234567 --embedded` (the number or email you used), and start the server again. "Moderation" then appears in the menu.

## Check it

| Command | What it does |
|---|---|
| `npm test` | Rules for times, search, trust and accounts, against a real Postgres engine |
| `npm run build && npm run test:e2e` | Drives the finished site in a browser. Add `PLAYWRIGHT_CHANNEL=chrome` to use the Chrome you already have, or run `npx playwright install chromium` once |
| `npm run typecheck`, `npm run lint` | Type and style checks |

## Put it online

Any host that runs Node, plus any Postgres database. Suggested, both free to start: Vercel for the site and Supabase or Neon for the database, each from your own account. Vercel's free plan only builds commits made by the account's owner.

1. Set the variables below on the host.
2. On Vercel each live deploy prepares the database by itself. Elsewhere, with `DATABASE_URL` set on your own computer, run `npm run db:setup`. It only adds mosques that are missing, so it never overwrites edits.
3. Build with `npm run build` and start with `npm start`.
4. Make your account on the live site, then run `npm run moderator -- <your number>` once.

| Variable | Needed | Use |
|---|---|---|
| `DATABASE_URL` | yes | Postgres address. `POSTGRES_URL`, which Vercel sets when you connect Supabase to it, works too |
| `DATABASE_SSL` | if the database requires it | `require` |
| `DATABASE_CA` | if the database signs its own certificate | The certificate to trust, as text. Supabase's is built in |
| `DATABASE_POOL` | no | Connections per copy of the site: 10, or 3 on Vercel. On such hosts use it with the database's transaction pooler address |
| `TRUSTED_IP_HEADER` | behind Cloudflare | `cf-connecting-ip` |
| `APP_SECRET` | no | Long random text. Without it one is worked out from the database address |
| `NEXT_PUBLIC_SITE_URL` | yes, at build time | Public address, used in invite links |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | Shows a link for sending a photo of a mosque's times board, for contact, and for asking for a password reset. Redeploy after setting it |
| `GEMINI_API_KEY` | no | Lets signed-in people fill in the times from a photo of the board. Free key from aistudio.google.com/apikey, in a project **without billing** so it can never cost anything. Redeploy after setting it |
| `SMTP_USER`, `SMTP_PASSWORD` | no | The mailbox that sends password reset links. Redeploy after setting them |

The site must sit behind a proxy that sets `X-Forwarded-For` (Vercel, Nginx, Caddy, Traefik and Cloudflare all do). Without one, visitors can pretend to come from many addresses and get past the limits on repeated tries. The server refuses to start when a required setting is missing.

There are more notes for the person deploying it in [.env.example](.env.example).

## Before opening it to the public

- **Urdu needs a fluent reader.** The Urdu in `src/i18n/ur.ts`, and the place names in `src/lib/urdu-places.ts`, are a draft nobody has checked.
- **Somebody must watch the moderation page.** Claims, new mosques and corrections wait there.
- **Forgotten passwords:** people with an email account get a link by email once `SMTP_USER` and `SMTP_PASSWORD` are set. Those with only a mobile number write on WhatsApp, and a moderator sends them a link: the site does not send SMS.
