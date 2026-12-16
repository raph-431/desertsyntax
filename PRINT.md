# Print on demand: Stripe Checkout → Lulu

A holder of a Desert Syntax edition orders a printed copy at `/print/?token=N`: they sign a message with the wallet that holds the token (no transaction), pay on Stripe Checkout, and the server renders that edition's PDFs, stores them in Vercel Blob and creates the Lulu print job.

```
/print/?token=N ── GET /api/print/quote ─────────────── Lulu price for paper × country × shipping
       │          GET /api/print/message ─────────────── text the wallet signs
       └────────▶ POST /api/print/checkout ───────────── signature + ownerOf on chain → Stripe Checkout URL
Stripe ─────────▶ POST /api/stripe-webhook ───────────── paid → render (headless Chromium) → Blob → Lulu job
Lulu ───────────▶ POST /api/lulu-webhook ─────────────── status + tracking on the order
/print/thanks.html ─ GET /api/print/status ───────────── where the order is
admin ──────────▶ GET  /api/print/orders[?status=failed] ─ every order and its status, newest first (Bearer ADMIN_TOKEN)
admin ──────────▶ POST /api/print/retry?s=… ──────────── re-run a failed fulfilment (Bearer ADMIN_TOKEN)
admin ──────────▶ GET  /api/print/preview?seed=…&variant=…&part=interior|cover ─ the exact print PDF, no payment (&key=ADMIN_TOKEN when deployed)
                  …&part=book ──────────────────────── the digital edition as one PDF (the reader's format and colours, cover to back cover), for saving; nothing is ordered
```

## Files

- `lib/config.js` — **the one place to edit**: contract + RPC (Base mainnet since 2026-12-08, same as `editionsDesSyn/index.html`), `PRINT_OPENS` (print orders closed until Thursday 2026-12-10 12 pm Eastern, the same moment as the mint: the quote answers `closed`, the checkout answers 503, the editions page greys its two print buttons from `CONFIG.opens`; set it to 0 to open at once), papers (Lulu product codes + print mode: `cream` = full color cover, black on cream paper inside, the only paper offered since 2026-12-08; `color` = the edition's background printed to the edge on white paper, 0.125 in bleed, kept with `offered: false` so the page shows no choice and the quote and checkout refuse it), countries offered, shipping levels, pricing (a flat book price plus Lulu's postage), Lulu environment.
- The interior PDF carries no transparency and no raster images (checked over whole documents on 2026-12-01): Lulu flattens transparency, and on tinted (bleed) paper the flattened regions printed as darker boxes around the chapter figures, the footers and the plant. In print mode the renderer draws the figures as vector SVG, pre-mixes every opacity with the paper colour and uses solid motif tints (`flattenForPrint`, `svgCtx`, `motifCSS(..., flat)` in `book/src/book-renderer.js`; `flat` shadow in `plant2d.js`; `.print .bigw` in `book.css`). Keep it that way: no `opacity`, `rgba()`, gradients to transparent, CSS transforms on text or canvases in anything that prints.
- `lib/render.js` — interior + cover PDFs from `editionsDesSyn/src` (the GENERATED copy of `book/`; run `node scripts/build.mjs --site ../website/editionsDesSyn` in `book/` after changing the book). Cover width comes from Lulu's cover-dimensions for the real page count. Page boxes fixed to the exact size with pdf-lib.
- `lib/fulfill.js` — the steps after payment, each recorded on the order (`paid → rendering → rendered → placed → shipped`, or `failed` with the error).
- `lib/orders.js` — order records (`orders/<session>.json`, written only by the fulfilment run, which carries the record forward in memory because Blob serves an overwritten file stale for a moment), job files (`lulu/<job>.json`: the order's session id plus Lulu's latest status and tracking links, written by `api/lulu-webhook.js`; `withLulu()` merges them for the admin list and the status page, and a placed order whose job is `SHIPPED` shows as shipped) and PDFs (`prints/<seed>/<paper>-<renderer version>/…`, random-suffixed URLs; `RENDERER_VERSION` in `lib/fulfill.js`, bumped when the print layout changes) in Vercel Blob.
- `lib/chain.js`, `lib/lulu.js`, `lib/price.js` — contract reads + signature check, Lulu API, buyer price.
- `print/index.html`, `print/thanks.html` — the order page and the after-payment page.
- `scripts/dev.mjs` — local server for everything; `scripts/lulu-webhook.mjs` — registers the Lulu webhook.

## Environment variables (Vercel → Project → Settings → Environment Variables)

| name | value |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_…` (test) / `sk_live_…` (live) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` from the webhook endpoint (or from `stripe listen` locally) |
| `LULU_KEY`, `LULU_SECRET` | sandbox keys while testing |
| `LULU_ENV` | unset = sandbox; `production` for real prints |
| `BLOB_READ_WRITE_TOKEN` | added automatically when a Blob store is connected to the project (Storage → Create → Blob) |
| `SITE_URL` | `https://desertsyntax.com` (where Stripe sends people back) |
| `ADMIN_TOKEN` | any long random string, for `/api/print/orders`, `/api/print/retry` and the deployed `/api/print/preview` |
| `PRINT_CONTACT_EMAIL` | the studio address buyers see on the order and thanks pages (refunds, questions); Lulu also sends its job emails there instead of to the buyer |
| optional | `PRINT_STUDIO_CODE` (the studio code, see "Studio orders" below), `PRINT_BOOK_USD` (the flat book price, default 15; the buyer pays it plus Lulu's postage), `STRIPE_TAX=1` (Stripe Tax on, books tax code; off by decision of 2026-12-02), `RPC_URL` |

`VERCEL` (set by Vercel itself) is what tells the code it is deployed: the preview route then demands the key and error details stay out of responses. `scripts/dev.mjs` never sets it.

## Test locally (Stripe test mode + Lulu sandbox: no money, no prints)

1. `npm install` in `website/`.
2. `.env` in `website/` (already git-ignored) with the variables above, plus `CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` and `SITE_URL=http://localhost:3000`.
3. `brew install stripe/stripe-cli/stripe`, `stripe login`, then `stripe listen --forward-to localhost:3000/api/stripe-webhook` and copy its `whsec_…` into `.env`.
4. `node --env-file=.env scripts/dev.mjs`, open `http://localhost:3000/print/?token=0` with the wallet that holds token 0 on Base (the contract in `lib/config.js`), pay with card `4242 4242 4242 4242`, any future date, any CVC.
5. The thanks page follows the order; the job appears in the Lulu sandbox dashboard.

## Go live (plan of 2026-12-02; state then: functions deployed but unconfigured, no webhooks registered anywhere, Stripe account not activated)

**Phase 2 — configure the test deployment (Vercel → Project → Settings → Environment Variables, then redeploy)**

1. `SITE_URL=https://desertsyntax.com`, `ADMIN_TOKEN`, `PRINT_CONTACT_EMAIL`, `STRIPE_SECRET_KEY` (`sk_test_…`), `LULU_KEY` + `LULU_SECRET` (sandbox), `LULU_ENV` unset. Blob is already connected.
2. Stripe (test mode) → Developers → Webhooks → Add endpoint `https://desertsyntax.com/api/stripe-webhook`, events `checkout.session.completed` and `checkout.session.async_payment_succeeded`; its signing secret → `STRIPE_WEBHOOK_SECRET`; redeploy.
3. `node --env-file=.env scripts/lulu-webhook.mjs https://desertsyntax.com/api/lulu-webhook` (sandbox keys).
4. Vercel plan: Pro. Hobby is for non-commercial use, and the render routes need 2 GB and up to 300 s (`vercel.json`).

**Phase 3 — rehearsal on the deployed site**: one test-card order per paper for an unminted seed; watch `GET /api/print/orders` go `paid → rendering → rendered → placed`, the job appear in the Lulu sandbox, and check the Blob PDFs (no transparency, no raster). Then force a failure (for example a wrong `LULU_KEY` for a minute) and `POST /api/print/retry?s=…`.

Done 2026-12-02 (Hobby plan, Stripe sandbox, Lulu sandbox): two cream orders went paid → placed in eight seconds each (jobs 373967 and 373970, 46 and 54 pages, interiors transparency-free), Lulu's status webhook moved the second to `UNPAID` on its own. Found and fixed on the way: the Lulu signature check crashed on every signed request, and Blob's stale reads after an overwrite lost a step of the record (see `lib/orders.js`). The forced failure and retry were skipped by decision; `api/print/retry.js` has only run locally.

**Phase 4 — live**

1. Stripe: activate the account; live webhook endpoint with the same two events; `STRIPE_SECRET_KEY=sk_live_…` and the live `STRIPE_WEBHOOK_SECRET`.
2. Lulu: production API keys (developers.lulu.com), a payment method on the Lulu account (Lulu bills each job to you), `LULU_KEY`/`LULU_SECRET` (production), `LULU_ENV=production`, then the webhook script once more with those keys.
3. One real order to your own address as the final proof (it also confirms the renderer v3 transparency fix on paper).

Done 2026-12-03 (Vercel Pro, Lulu production webhook `2646051f-…`, Stripe live endpoint): two real cream orders by the author (jobs 3253945 and 3253952, $11.69 each with the book at `PRINT_BOOK_USD=6` for the trial; Lulu charges about $10.47 a copy) went paid → placed in about ten seconds and Lulu moved them UNPAID → PRODUCTION_DELAYED within a minute, all four status webhooks delivered (production answers `GET /webhook-submissions/?webhook_id=…`, the sandbox did not). Found and fixed: the Blob CDN caches a file for a month and ignores query strings, so the admin list and the thanks page kept the first status a function's region had read; files are now written with `cacheControlMaxAge: 60`. The mint page moved to `/editionsDesSyn/` the same day (and became the home page on 2026-12-10, served at `/` by a rewrite in `vercel.json`; the folder did not move). Still to see: the printed copies (renderer v5).
4. Independently: the editions contract on Base mainnet in both `lib/config.js` and `editionsDesSyn/index.html` (Step 9 of the chain plan). Seed orders do not depend on it; token orders read whatever chain `config.js` names.

## If something fails after payment

`curl -H "Authorization: Bearer $ADMIN_TOKEN" "https://desertsyntax.com/api/print/orders?status=failed"` lists them with the error (no email is sent: decided 2026-12-02; check after a sale). Fix the cause, then `curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" "https://desertsyntax.com/api/print/retry?s=cs_…"`. A retry is refused while a run is in progress (rendering/rendered, touched in the last ten minutes) and once a Lulu job exists, so a duplicate webhook delivery or an eager retry never places a second job. If it cannot be printed, refund from the Stripe dashboard and write to the buyer (the address is on the Stripe session). Refund rule shown to buyers: made to order, no returns for a change of mind; reprint or full refund if Lulu cannot print it or the book arrives damaged or misprinted.

## Studio orders (2026-12-12)

The author's and ae/ra's own copies: a print link carrying the studio code, `/print/?token=N&studio=<PRINT_STUDIO_CODE>`, prices the book at $6 on cream and $7 on the full-bleed paper (`STUDIO.bookUsd` in `lib/config.js`) instead of $15, and shows the paper choice with the `color` variant (full bleed on white), which is offered to nobody else: the quote and the checkout check the code (`isStudio`, `paperFor`, `bookUsdFor`) and the Stripe session carries `metadata.studio = 1` and "· studio" in the payment description, so the orders stand out in Stripe. Fulfilment is unchanged. The code is a Vercel secret; with it unset no link is a studio link; change it if a link leaks. The code is only ever typed into the link by hand (the editions page's print buttons do not carry it).
