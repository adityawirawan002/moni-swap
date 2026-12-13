# Design

<!-- impeccable:design-schema 1 -->

## Visual World

A dark studio instrument for a single high-stakes action. The page should feel like a calibrated bench device: matte ink surfaces, hairline rules, warm bone type, and one acid-lime signal color that means "verified". It is deliberately not a crypto casino: no neon gradients, no glass cards, no token mascots, no confetti.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--ink` | `#07080a` | page ground |
| `--ink-2` | `#0a0c10` | input wells |
| `--panel` | `#0e1116` | panel base |
| `--line` | `rgba(236,233,226,.10)` | hairlines |
| `--line-2` | `rgba(236,233,226,.17)` | control borders |
| `--text` | `#ece9e2` | primary text |
| `--muted` | `#a5a29a` | secondary text |
| `--dim` | `#7c7a73` | tertiary text |
| `--lime` | `#c9f26d` | verified / primary action |
| `--amber` | `#f3b45f` | caution |
| `--coral` | `#ff7a6b` | high risk |
| `--info` | `#9fc6e8` | disclosed issuer authority |

Radii: 16 px panels, 12 px fields and primary action, 999 px small pills. Elevation is declared once: panels use a border, not a border plus shadow. Menus are the only elements that use a shadow because they float above the page.

## Type

- Display and UI: **Space Grotesk** variable (300–700), self-hosted WOFF2 subset. H1 at `clamp(2.55rem, 5.2vw, 4.55rem)`, line-height `.97`, tracking `-.035em`, weight 500.
- Data and addresses: **IBM Plex Mono** 400/500, tabular numerals. Used for amounts, mint addresses, fee values, scores, timestamps and the safety ledger values.
- Body measure is capped at 62ch; the intro paragraph is 16 px with 1.62 line-height.
- Headings are balanced by hand; no gradient text, no kicker above the H1.

## Layout

- Max width 1180 px, 28 px gutters (16 px on mobile).
- Sticky top bar: shield wordmark, network pill, fee pill, wallet control.
- Intro: H1 left, a three-step operating note in a hairline column on the right. The note collapses to a stacked list under 1000 px.
- Main grid: swap terminal 1.16fr, safety shield 0.84fr, 20 px gap. Under 1000 px it becomes one column with `minmax(0,1fr)` so no child can force horizontal overflow.
- Swap panel: pay field, flip control, receive field, quote ledger, risk gate, primary action, transaction status.
- Safety panel: verdict badge, 0-100 score with a segmented meter, a vertical flag ledger, source health and timestamp.
- Fee disclosure strip: a single horizontal line showing `0.50% you pay → 0.40% moni + 0.10% Jupiter`, with the operational note on the right.
- Footer: custody and heuristic disclaimer, links to Jupiter, Solscan and API health.

## Signature Interaction

The safety shield scans while it checks: a one-pixel lime line travels down the panel and the flag rows are skeletons until the verdict lands. The verdict then snaps the score meter and the badge color. The swap button is a state machine: `Enter an amount` → `Checking token safety…` → `Connect wallet to swap` → `Acknowledge high risk to continue` → `Swap X for Y` → `Working` → `Settled on Solana` with a Solscan link. Motion is one authored moment, not an entrance on every section.

## States

- Empty quote: a small route glyph and "Enter an amount to see a live Jupiter Ultra route."
- Quote loading: four shimmer bars, no spinner.
- Quote error: the exact upstream message, including "Insufficient balance to fund the swap".
- Safety checking: badge `CHECKING`, skeletons, scan line.
- Safety data gap: `CAUTION` with an explicit "Solana RPC did not answer" or "DexScreener has no pair" flag.
- High risk: coral badge, 0-100 score, a coral-tinted acknowledgement gate; the primary action stays disabled until checked.
- Wallet missing: a menu that names Phantom, Solflare and Backpack with install links.
- Wallet connected: truncated address in the top bar plus a separate Disconnect control.
- Success: lime-tinted status box with the signature and a Solscan link.
- Failure: coral-tinted status box with the upstream error.

## Browser Surfaces

Text selection is lime on ink. The caret is lime. Scrollbars are thin, ink-tracked and graphite-thumbed. Focus rings are 2 px lime with a 3 px offset. Numerals are tabular in every data surface.

## Responsive

- 1440 px and 1280 px: two-column instrument layout, full fee strip.
- 1000 px: single column; the intro note becomes a three-column row.
- 680 px: 16 px gutters, 27 px amount type, brand sub-label and network/fee pills hidden, token menu becomes a bottom sheet, flag values stay on the right and never wrap mid-word.
- The first viewport at 390 px contains the H1, the value proposition, the swap panel start and the safety verdict; no horizontal overflow.

## Accessibility

Contrast: `--muted` on ink is ~7.5:1, `--dim` on ink is ~4.8:1, lime on ink is >12:1. Badges carry text, not only color. All controls are native buttons/inputs with labels. `prefers-reduced-motion` disables the scan, shimmer and spinner. The skip link targets the swap panel.
