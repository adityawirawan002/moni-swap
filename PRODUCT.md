# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Cloudflare Workers, one ES module with zero runtime dependencies. Node 24's built-in test runner and `@solana/web3.js` / `@jup-ag/referral-sdk` are development-only dependencies for tests and the one-time referral initializer.

## Users

Solana traders who already have a browser wallet and a mint address, and who want to check a token before signing rather than after. They are comfortable with slippage and wallet prompts, but they do not want to open a separate explorer, liquidity dashboard and swap tab to answer "is this token safe enough to touch?" They arrive from a search, a Telegram link or a shared quote, usually on mobile, and often with a token they have never traded before.

## Product Purpose

A non-custodial Solana swap terminal that puts the safety check before the signature. It reads the mint account and the deepest DexScreener market, turns them into a small set of exact flags, and only then lets the user request a Jupiter Ultra order. Success means a user can decide in under a minute whether to swap, and a repeat user trusts the page enough to make it their default Solana swap surface. Revenue is the Jupiter referral fee on settled volume, not listings or spread markup.

## Positioning

The safety verdict is computed before the quote is actionable, and the fee is disclosed as an exact split: 0.50% paid, 0.40% to moni, 0.10% to Jupiter. A generic swap frontend cannot truthfully copy that because it either hides the fee inside the route or shows a safety badge that is not tied to the same pre-sign gate. The page also degrades honestly: if the referral account is not initialized, it runs fee-free and says so instead of pretending the fee applied.

## Operating Context

- The user picks or pastes any Solana SPL mint on either side of the swap.
- The safety panel always checks the token being received, because that is the asset the user is taking on.
- Quotes are requested only after an amount exists and the mint decimals are known.
- A wallet is connected through Wallet Standard or an injected provider; the quote is refreshed with `taker` so Jupiter returns a signable transaction.
- A high-risk verdict requires an explicit acknowledgement before the swap button enables.
- The fee is charged only when a swap settles through the Jupiter referral program.

## Capabilities and Constraints

- Live mint reads: `getAccountInfo` with `jsonParsed` for mint authority, freeze authority, supply, decimals, initialization and Token-2022 extensions (permanent delegate, transfer fee, default frozen state).
- Live market reads: DexScreener's deepest Solana pair plus total liquidity across pairs for liquidity, pair age, 24h buys/sells, FDV, market cap and volume.
- Verdicts: `SAFE`, `CAUTION`, `HIGH RISK`, with a 0-100 score and per-check flags. `info` flags disclose issuer-held authorities on known large caps without turning USDC into a false alarm.
- Jupiter Ultra proxy: `/order` injects `referralAccount` and `referralFee=50`; `/execute` forwards a signed base64 transaction and `requestId`.
- Graceful referral fallback: if Jupiter rejects an uninitialized referral account, the proxy retries once without referral parameters and labels the quote fee-free.
- Keyless operation: the order API is used at its 0.5 RPS keyless budget by default, with an optional `JUP_API_KEY` for 1 RPS and an `x-api-key` header.
- No custody, no accounts, no analytics, no external client scripts, no runtime npm imports.
- The 0.50% fee is hard-coded for this surface; the referral account is the only deployment variable that changes revenue behavior.
- Safety checks are heuristics, not an audit; the page says so in the footer.

## Brand Commitments

- Name: **moni**, presented as a small uppercase wordmark with a shield mark.
- Voice: precise, calm, non-promotional. Short declarative sentences. No hype, no "to the moon", no emoji, no fake urgency.
- The fee is always stated in the open, including the 80/20 split.
- The page is a dark studio instrument, not a casino: near-black ink, warm bone text, acid-lime safety accent, amber caution, coral risk.
- The product never claims to guarantee safety or returns.

## Evidence on Hand

- Live program `REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3` and Jupiter Ultra project `DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc` verified on Solana mainnet.
- On-chain project account decoded: name `"Jupiter Ultra"`, `default_share_bps = 8000`, discriminator `cda8bdcab5f78e13`.
- Referral account PDA for partner `AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA` and name `moni-swap`: `6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV` (bump 254).
- Exact rent from live RPC: 0.00103515 SOL for the 274-byte referral account, 0.000754475 SOL per 165-byte token account; three-signature setup total 0.0025591 SOL.
- Keyless Jupiter order API verified live (SOL → USDC, HTTP 200, route returned); referral fee bounds verified live (49 and 256 rejected, 50 and 255 accepted).
- 35 automated tests pass, including a live read-only Jupiter smoke test and a live on-chain project/rent check.
- No testimonials, customer counts, volume claims or benchmarks exist and none may be invented.

## Product Principles

1. **Check before sign.** The safety verdict is part of the swap flow, not a sidebar afterthought. A high-risk token cannot be swapped without an explicit acknowledgement.
2. **Disclose the exact economics.** The user sees the fee rate, the fee mint and the 80/20 split before signing. A fee-free fallback is labelled, never hidden.
3. **Degrade honestly.** If RPC, DexScreener or the referral account fails, the page says which source failed and what it could not verify. It never converts missing data into a green badge.
4. **Keep custody with the user.** The worker never sees a private key, never signs, and never holds funds. It only proxies public order and execute calls.
5. **Respect the budget.** The page is a single small worker, uses free public data sources, and stays inside the keyless rate limits unless an operator adds a key.

## Accessibility & Inclusion

- Keyboard reachable controls with visible `:focus-visible` rings; the token menu closes on Escape.
- The safety verdict and quote updates use `aria-live="polite"`; the badge is not color-only (it has a text label).
- Body text and controls meet 4.5:1 contrast on the dark ground; large display text meets 3:1.
- Motion is limited to a single scan line, a number transition and a button spinner, and all of it is disabled under `prefers-reduced-motion`.
- The layout is tested at 1440 px and 390 px with no horizontal overflow.
