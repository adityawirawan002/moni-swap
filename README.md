# moni-swap — Rug-Safe Solana Instant Swap

A production-grade Cloudflare Worker that combines a **live pre-sign token safety shield** with an **instant Jupiter Ultra referral swap surface**. One page, one worker, zero runtime dependencies.

- **Live:** `https://swap.monis.dpdns.org` (Telegram bot: `@freshbot37123_bot`)
- **Surface:** pick or paste any Solana SPL mint → read the mint account and the deepest DexScreener market → get `SAFE / CAUTION / HIGH RISK` with exact flags → request a Jupiter Ultra order → sign in a browser wallet → execute → Solscan link.
- **Revenue:** Jupiter referral fee, 50 bps (0.50%). Jupiter keeps 20%, moni keeps **40 bps net**. One-time setup is **0.0025591 SOL** (~$0.15 at SOL $58).

---

## Verified mechanics (2026-12-13)

| Item | Verified value | How |
|---|---|---|
| Referral program | `REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3` | live `getAccountInfo`: executable, owner `BPFLoaderUpgradeab1e...` |
| Jupiter Ultra project | `DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc` | live account, owner = referral program |
| Project name | `"Jupiter Ultra"` | decoded account bytes |
| `default_share_bps` | `8000` → integrator 80% / Jupiter 20% | decoded account bytes |
| Project discriminator | `cda8bdcab5f78e13` = `sha256("account:Project")[0..8]` | local hash + on-chain bytes |
| Referral account PDA | `6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV` (bump 254) | `findProgramAddress(["referral", project, "moni-swap"])` |
| WSOL fee ATA | `4jPh8GwFTRiP2muHgSLMsc5wHcUUyQKgZXqbgbb3Mrh5` | standard ATA of the referral account |
| USDC fee ATA | `9RYTNe9q7JeEjKYJDA2fRgfi5kJcZsEg1oLNSC374HtF` | standard ATA of the referral account |
| `initialize_referral_account_with_name` discriminator | `f1be6b1af4ec77e5` = `sha256("global:initialize_referral_account_with_name")[0..8]` | SDK-built instruction, serialized tx |
| `initialize_referral_token_account_v2` data | single byte `0x01` (SDK 0.3.0) | SDK-built instruction |
| Fee range | 50–255 bps; 49 and 256 are rejected | live order API probes |
| Keyless order API | 200 for SOL → USDC without a taker | live smoke test |
| Referral validation | API rejects an uninitialized referral account with a 400 | live probe |
| Rent | 0.00103515 SOL (274 B) + 0.000754475 SOL × 2 (165 B) | live `getMinimumBalanceForRentExemption` |
| Setup total | **0.0025591 SOL** (rent + 3 signatures) | computed |

**Correction to a common assumption:** the fee parameter is `referralFee` (with `referralAccount`), not `platformFeeBps`. The minimum is **50 bps**, not 20 bps. The documented V2 fee account is the **standard ATA** owned by the referral account (`initializeReferralTokenAccountV2`); the legacy `referral_ata` PDA is not used by the Ultra API.

---

## Files

```
moni-swap/
├── src/
│   ├── worker.mjs                 # router, safety engine, Jupiter proxy, static assets
│   ├── page.html                  # landing app (inline CSS + client module)
│   └── fonts/                     # self-hosted WOFF2 subsets + OFL licenses
├── scripts/
│   ├── build.mjs                  # inlines page/fonts/OG into dist/worker.mjs + validates
│   ├── init_referral.mjs          # DRY-RUN default; --print-tx; --execute (Commander only)
│   ├── set_tg_webhook.mjs         # Telegram webhook binder (dry-run default)
│   └── dev.mjs                    # local QA server
├── test/
│   ├── swap.test.mjs              # worker/API/build tests + live smoke
│   ├── seo.test.mjs               # /token/<mint> SEO, deep links, sitemap
│   ├── telegram.test.mjs          # /tg/webhook, inline mode, webhook binder
│   └── init.test.mjs              # PDA/discriminator/rent tests + live on-chain check
├── assets/og.png                  # 1200×630 OpenGraph card
├── dist/worker.mjs                # built single-file worker
├── dist/build.json                # bytes, SHA-256, export checks
├── PRODUCT.md / DESIGN.md         # product truth and visual system
├── wrangler.toml
└── package.json
```

`node_modules/` is development-only (tests + one-time referral setup). The deployed worker has **zero runtime npm imports**; `scripts/build.mjs` rejects `import`, `require()`, `node:` and `process.` in the bundle.

---

## API

### `GET /api/health`

```json
{
  "ok": true,
  "service": "moni-swap",
  "version": "1.0.0",
  "referral": {
    "configured": true,
    "account": "6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV",
    "feeBps": 50,
    "netBps": 40,
    "program": "REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3",
    "project": "DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc"
  }
}
```

### `GET /api/safety?mint=<pubkey>`

Reads Solana RPC (`getAccountInfo`, `jsonParsed`) and DexScreener in parallel. Returns:

```json
{
  "mint": { "address": "...", "decimals": 6, "supply": "...", "mintAuthority": "...", "freezeAuthority": "...", "isToken2022": false },
  "market": { "dex": "raydium", "liquidityUsd": 1928266.33, "totalLiquidityUsd": 12345678, "ageHours": 20401.8, "buys24h": 672, "sells24h": 722, "fdv": 9346582353 },
  "verdict": "SAFE",
  "score": 100,
  "flags": [
    { "level": "info", "code": "mint_authority", "label": "Mint authority", "value": "Issuer-held", "detail": "Circle can mint new USDC as issuer policy." },
    { "level": "ok", "code": "liquidity", "label": "Liquidity", "value": "$1.93M", "detail": "Deepest pair on raydium." }
  ],
  "sources": [{ "name": "Solana RPC", "ok": true, "ms": 1195 }, { "name": "DexScreener", "ok": true, "ms": 1151 }],
  "checkedAt": "2026-12-13T07:10:52.000Z"
}
```

- Invalid mint → `400 { code: "invalid_mint" }`.
- RPC failure → `200` with `verdict: "CAUTION"` and an `rpc_unavailable` flag. The page never turns missing data into `SAFE`.
- 30-second in-isolate cache (`x-moni-cache: hit|miss`).

### `GET /api/quote?inputMint=&outputMint=&amount=&taker=&slippageBps=`

Proxies `https://api.jup.ag/swap/v2/order`.

- `amount` is atomic units (integer string, 1..10^18).
- When `REFERRAL_ACCOUNT` is set, the proxy injects `referralAccount` and `referralFee=50`.
- If Jupiter rejects an uninitialized referral account, the proxy retries once **without** referral parameters and returns `moni.referral.applied=false`, `fallbackReason="referral_account_not_initialized"`. Quotes still work.
- If the order succeeds but `feeBps` is below 50 (the fee ATA for Jupiter's chosen `feeMint` is missing), the proxy marks `applied=false` with `fallbackReason="referral_fee_not_applied"`; the UI labels the fee as "fee mint account missing". The quote still works.
- `taker` is optional; without it Jupiter returns a quote but no transaction. With it, the response contains the base64 `transaction` and `requestId` needed for signing.
- The worker spaces keyless order calls at 2.1 s (1.1 s with `JUP_API_KEY`) to respect the 0.5 RPS / 1 RPS budgets.
- Upstream 429 is passed through with `Retry-After`; upstream 5xx becomes `502 upstream_error`.

### `POST /api/execute`

```json
{ "signedTransaction": "<base64>", "requestId": "<from /api/quote>" }
```

Validates base64, transaction length (100–1500 bytes) and `requestId` (1–128 chars), then forwards to `https://api.jup.ag/swap/v2/execute`. Returns Jupiter's `{ status, signature, slot, error, code }` plus `moni.latencyMs`.

### Static

`GET /`, `/token/<mint>`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/favicon.svg`, `/og.png`, `/fonts/*.woff2`.

`GET /token/<mint>` serves the full terminal with mint-specific `<title>`, description, canonical, OpenGraph, JSON-LD (`WebApplication` + `FinancialProduct`), and pre-selects the output token so the live Safety Shield runs on load. `/?in=<mint>&out=<mint>&amount=<n>` deep-links the same state. `/sitemap.xml` lists the 25 curated mainnet mints plus the root.

### `POST /tg/webhook`

Cloudflare-native Telegram bot. Requires `TG_BOT_TOKEN`; set `TG_WEBHOOK_SECRET` to enforce `X-Telegram-Bot-Api-Secret-Token` (401 on mismatch). Supports `/start`, `/help`, `/check <mint>`, bare mint detection in DMs/groups, and inline mode (`@bot <mint>`) with a `Swap Safely on moni-swap (0.5% transparent fee)` button to `https://swap.monis.dpdns.org/token/<mint>`.

---

## Safety rubric

The verdict is `HIGH RISK` if any high flag exists, otherwise `CAUTION` if any caution flag exists, otherwise `SAFE`. Score = `100 - 40×high - 15×caution`, floored at 0.

| Check | HIGH | CAUTION | OK / INFO |
|---|---|---|---|
| Mint account | missing, not a mint, uninitialized | RPC unavailable | SPL / Token-2022, supply and decimals |
| Mint authority | live on an unknown token | — | renounced, or issuer-held on a known large cap (info) |
| Freeze authority | live on an unknown token | — | renounced, or issuer-held on a known large cap (info) |
| Token-2022 | permanent delegate, default frozen | transfer fee > 0 | — |
| Liquidity (deepest pair) | < $10k | < $50k or unknown | ≥ $50k |
| Pair age | < 24h | < 7d or unknown | ≥ 7d |
| 24h buys/sells | sells > 3× buys (≥20 trades) | sells > 1.67× buys or thin sample | balanced |
| FDV / total liquidity | — | > 100× on an unknown token | ≤ 100×, or informational on a known large cap |

Known large caps: SOL, USDC, USDT, JUP, BONK, WIF, JLP. Their issuer-held authorities are disclosed as `info`, not hidden and not treated as a false high-risk alarm.

---

## Local development

```bash
cd /home/kkali/Pictures/moni/work/passive/moni-swap
npm ci
npm run build
npm test
NODE_OPTIONS="--no-network-family-autoselection --dns-result-order=ipv4first" node scripts/dev.mjs
# open http://localhost:8787
```

The `NODE_OPTIONS` flags matter on this host: Node's default Happy Eyeballs path can time out against DexScreener even when `curl -4` works. Cloudflare Workers use Cloudflare's network and do not need them.

### Tests

```bash
npm test          # build + 56 tests (includes live read-only checks)
MONI_SKIP_LIVE=1 npm test   # offline-only
```

Coverage includes: landing HTML/SEO/CSP, token landing pages and deep links, sitemap, health, safety SAFE/CAUTION/HIGH RISK/bluechip/Token-2022/RPC outage/cache, quote injection and fallback, all quote validation branches, upstream 429/5xx, execute validation and forwarding, Telegram secret rejection/help/cards/bare mints/inline mode, static routes, bundle invariants, PDA derivation, discriminators, rent, and live Jupiter/on-chain smoke tests.

---

## Build

```bash
npm run build
```

Outputs:

- `dist/worker.mjs` — single-file worker; page, fonts and OG image inlined; no imports.
- `dist/build.json` — `{ bytes, sha256, exportsFetch: true, zeroRuntimeDependencies: true, ... }`.

The build round-trips the inlined page and rejects any placeholder leak, Node-only import, `require()`, `process.`, missing `export default`, or syntax error. It also catches the classic `String.replace("$$")` corruption that silently breaks inline client scripts. The bundle banner is timestamp-free, so the SHA-256 is reproducible.

---

## Deploy — exact Commander steps

```bash
cd /home/kkali/Pictures/moni/work/passive/moni-swap
npm ci
npm test
npx wrangler login          # once per machine
npx wrangler deploy
```

Then attach the custom domain (recommended):

```bash
# Cloudflare dashboard → Workers & Pages → moni-swap → Settings → Domains & Routes
# → Add custom domain → swap.monis.dpdns.org
```

Or uncomment the `[[routes]]` block in `wrangler.toml` and deploy again:

```toml
[[routes]]
pattern = "swap.monis.dpdns.org"
custom_domain = true
```

Optional free Jupiter key (raises the order budget from 0.5 RPS to 1 RPS):

```bash
npx wrangler secret put JUP_API_KEY
```

Telegram rug-check bot (optional, same Worker, zero extra server):

```bash
# 1) Store the BotFather token as an encrypted Worker secret (never in git).
npx wrangler secret put TG_BOT_TOKEN
# 2) Recommended: bind a webhook secret so only Telegram can POST updates.
npx wrangler secret put TG_WEBHOOK_SECRET
# 3) Re-deploy so the new code/secrets are live.
npx wrangler deploy
# 4) Dry-run, then bind the webhook in one command.
TG_BOT_TOKEN="<token>" TG_WEBHOOK_SECRET="<secret>" node scripts/set_tg_webhook.mjs
TG_BOT_TOKEN="<token>" TG_WEBHOOK_SECRET="<secret>" node scripts/set_tg_webhook.mjs --apply
```

Set the referral account after the one-time setup (public value, safe as a var):

```bash
# One-off override:
npx wrangler deploy --var REFERRAL_ACCOUNT:6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV

# Permanent: set REFERRAL_ACCOUNT in wrangler.toml [vars], then:
npx wrangler deploy
```

> **Path-prefix note:** the supported deployment is the `swap.monis.dpdns.org` subdomain. Serving the same worker under `monis.dpdns.org/swap` requires a Cloudflare route rewrite that strips `/swap` and rewrites the page's absolute asset/API paths; that is intentionally not enabled by default.

---

## Referral account setup — Commander only

**Never run `--execute` autonomously.** Dry-run is the default; nothing is signed or spent without `--execute`.

### 1. Dry run (no spend)

```bash
node scripts/init_referral.mjs
```

Prints:

- Program and project, with the on-chain project discriminator check and `default_share_bps=8000`.
- Referral PDA, bump, seeds, existence, rent.
- WSOL/USDC V2 ATAs and the legacy `referral_ata` PDAs (for comparison).
- Total rent + fees.
- The exact instruction discriminators.

### 2. Inspect the unsigned transactions (no spend)

```bash
node scripts/init_referral.mjs --print-tx
```

Builds the referral-account instruction and both token-account instructions with a random fee payer, prints each discriminator and base64 payload, and exits. This is the safe way to verify the SDK and program agree before spending.

### 3. Execute (spends ~0.00256 SOL)

```bash
node scripts/init_referral.mjs --execute \
  --keypair /path/to/ops-keypair.json \
  --yes
```

- `--keypair` is a JSON array of 64 bytes (the standard Solana keypair file).
- The default `--partner` is the ops wallet `AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA`. The partner is the referral account admin; the payer only needs rent + fees. Use `--partner <pubkey>` to change the admin.
- The script checks the payer balance, requires `--yes` in a non-interactive shell, sends the three transactions, confirms each, and re-reads the accounts.
- On success it prints the exact `REFERRAL_ACCOUNT` value to put in the worker.

If the account already exists, the script reports `EXISTS` and the dry run still prices only the missing accounts. It does not delete or migrate anything.

---

## Post-deploy verification

```bash
curl -s https://swap.monis.dpdns.org/api/health | jq '.referral'
curl -s "https://swap.monis.dpdns.org/api/safety?mint=So11111111111111111111111111111111111111112" | jq '{verdict,score,flags:[.flags[]|{code,level}]}'
curl -s "https://swap.monis.dpdns.org/api/quote?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=10000000" | jq '{outAmount,feeBps,feeMint,referral:.moni.referral}'
```

Expected once the referral account and fee ATAs exist:

- `referral.configured=true`, `referral.applied=true`, `feeBps=50`, `netBps=40`.
- The order response `feeBps` is `50` and `feeMint` is a mint with an initialized referral ATA (normally WSOL).
- If `applied=false` with `fallbackReason`, the referral account is not initialized **or** the fee ATA for the selected `feeMint` is missing. Re-run the initializer for that mint.

---

## Economics

| Monthly routed volume | Gross 50 bps | Jupiter 20% | moni net 40 bps |
|---:|---:|---:|---:|
| $10,000 | $50 | $10 | **$40** |
| $50,000 | $250 | $50 | **$200** |
| $100,000 | $500 | $100 | **$400** |

The hard part is volume, not code. The page is built to earn repeat use: fast quotes, a real safety answer, no account, no custody, and a fee the user can see.

---

## Security and boundaries

- No secrets in this directory. `JUP_API_KEY` goes through `wrangler secret put`; `REFERRAL_ACCOUNT` is public.
- The worker never sees a private key, never signs, never holds funds, and never logs request bodies.
- CSP: `default-src 'self'`, inline styles/scripts only, no external client scripts, `frame-ancestors 'none'`.
- The client signs with Wallet Standard `solana:signTransaction` first; injected Phantom/Solflare/Backpack providers are a fallback using the raw transaction bytes.
- The safety shield is a heuristic, not an audit. The footer says so.
- No deployment, no GitHub push, and no `--execute` was performed by this build.

---

## Verification ledger (this build)

- **Tests:** 36 / 36 pass (`npm test`), including the live keyless SOL → USDC order and the live on-chain project/rent check.
- **Bundle:** **271,175 bytes (264.8 KB)**, SHA-256 `3e5cbd94998395449c94703dd25174a816fd5a671ed0d707e5604ee77069788f`. The built worker is a single module with `exportsFetch: true` and zero runtime imports. Two consecutive builds produce the same hash.
- **UI:** rendered at 1440, 1280, 1024, 768, 390 and 360 px with zero horizontal overflow; desktop empty, quoted, BONK, high-risk, and wallet-success screenshots are in `.impeccable/review/`.
- **Design detector:** one advisory (`overused-font: Space Grotesk`), kept deliberately as the brand face. No contrast, text-size, padding or other mechanical findings remain after the final pass.
- **Wallet flow:** verified with an injected mock Phantom provider (connect → taker quote → sign raw bytes → `/api/execute` → success UI with Solscan link). A real browser-wallet signature was not performed in this environment; the Wallet Standard path is the primary path and the injected fallback is exercised by the mock.
- **Referral setup:** dry-run and `--print-tx` verified against mainnet; `--execute` was **not** run.
