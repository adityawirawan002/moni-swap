# Telegram Directory Submission Package — `moni-swap`

Ready-to-paste multilingual (**EN / ES / RU / ZH**) directory submission copy for **`moni-swap`** (`https://swap.monis.dpdns.org` · `@freshbot37123_bot`), verified against the live form fields of **`https://www.findmini.app/submit/`** (HTTP GET inspected `2026-12-25`) and **`https://tapps.center/`**.

> **Optional 60-second upgrade before submitting:** If you mint a cleaner `@BotFather` handle (for example `@MoniRugSwapBot` or `@SolRugSwapBot`) pointing to the same live Cloudflare Worker webhook, substitute that handle in `bot_link` below so group admins immediately recognize it.

---

## 1. FindMiniApp Submission (`https://www.findmini.app/submit/`)

### Exact Form Field Mapping

| Form Field (`name` / `id`) | Required | Exact Value to Enter |
|---|---|---|
| **Bot/App Start link** (`bot_link`) | Yes (`*`) | `https://t.me/freshbot37123_bot` (or `@freshbot37123_bot`) |
| **Select interface languages** (`languages`) | Yes (`*`) | Check: `EN` (`en`), `RU` (`ru`), `ES` (`es`), `ZH` (`zh`) |
| **Screenshots** (`shots`) | Yes (`*`) | Upload 3–4 matching-dimension `.png` / `.webp` screenshots (up to 10 allowed; all must have the same dimensions). See Screenshot Checklist below. |
| **App short description in English** (`shortdesc_en`) | Yes (`*`, max 10 words) | Copy EN Short Description below (**9 words**) |
| **App full description in English** (`fulldesc_en`) | Yes (`*`) | Copy EN Full Description below |
| **App short description in Russian** (`shortdesc_ru`) | Optional (max 10 words) | Copy RU Short Description below (**9 words**) |
| **App full description in Russian** (`fulldesc_ru`) | Optional | Copy RU Full Description below |
| **App short description in Spanish** (`shortdesc_es`) | Optional (max 10 words) | Copy ES Short Description below (**9 words**) |
| **App full description in Spanish** (`fulldesc_es`) | Optional | Copy ES Full Description below |
| **App short description in Chinese** (`shortdesc_zh`) | Optional (max 10 words) | Copy ZH Short Description below |
| **App full description in Chinese** (`fulldesc_zh`) | Optional | Copy ZH Full Description below |
| **Additional links** (`otherlinks`) | Optional | Copy Additional Links block below |
| **We use the TON blockchain** (`iston`) | Optional | **Leave UNCHECKED** (`moni-swap` is Solana-native via Jupiter Ultra V2) |
| **Contact me about running ads in my app** (`runads`) | Optional | Leave unchecked (or check if you want ad inquiries) |
| **Terms & Privacy** (`agree`) | Yes (`*`) | **Check** to confirm rights & accept ToS/Privacy Policy |

---

### English (`EN`)

#### `shortdesc_en` *(9 words — within 10-word limit)*
```text
Rug-safe Solana token scanner and non-custodial Jupiter instant swap.
```

#### `fulldesc_en`
```text
moni-swap combines a live pre-sign Solana SPL token safety shield with an instant non-custodial Jupiter Ultra V2 swap terminal.

Key features:
• Instant Solana token safety check (SAFE / CAUTION / HIGH RISK score out of 100): inspects on-chain mint authority, freeze authority, deepest DexScreener liquidity pool, pair age, and 24-hour buy/sell order flow before you sign.
• Works in DMs, group chats, and inline mode: paste any Solana contract address (mint) in a group or DM, use /check <mint> or /swap <mint>, or call @freshbot37123_bot <mint> inline in any chat. Built-in group anti-spam cooldown prevents duplicate alerts.
• 100% non-custodial execution: opens the web swap surface at https://swap.monis.dpdns.org pre-filled with the token you inspected. Never asks for private keys or seed phrases — every swap is signed directly in your own Solana wallet.
• Transparent fee structure: token safety scans and quotes are free. Swaps carry a transparent 0.50% (50 bps) Jupiter Ultra referral fee collected on-chain only when you execute a trade.

Note: Automated safety checks are on-chain and market heuristics, not a formal smart-contract audit.
```

---

### Spanish (`ES`)

#### `shortdesc_es` *(9 words — within 10-word limit)*
```text
Escáner anti-rug de tokens Solana y swap instantáneo Jupiter.
```

#### `fulldesc_es`
```text
moni-swap combina un escudo de seguridad en vivo para tokens SPL de Solana con un terminal de intercambio instantáneo no custodial impulsado por Jupiter Ultra V2.

Funciones principales:
• Análisis instantáneo de seguridad (SAFE / CAUTION / HIGH RISK sobre 100): verifica en cadena la autoridad de emisión (mint), la autoridad de congelación (freeze), la liquidez en DexScreener, la antigüedad del par y el balance de compras/ventas de 24 horas antes de firmar.
• Funciona en mensajes directos, grupos y modo inline: pega cualquier dirección de token (mint) de Solana en un grupo o chat privado, usa /check <mint> o /swap <mint>, o escribe @freshbot37123_bot <mint> en cualquier chat. Incluye límite anti-spam en grupos.
• 100% no custodial: abre https://swap.monis.dpdns.org con el token precargado. Nunca solicita claves privadas ni frases semilla; firmas cada operación directamente desde tu propia billetera Solana.
• Comisiones transparentes: los escaneos y cotizaciones son gratuitos. Los intercambios incluyen una comisión de referido transparente del 0.50% (50 bps) en Jupiter Ultra, cobrada en cadena solo al ejecutar el swap.

Nota: Las verificaciones son heurísticas automáticas y no sustituyen una auditoría formal.
```

---

### Russian (`RU`)

#### `shortdesc_ru` *(9 words — within 10-word limit)*
```text
Проверка токенов Solana на риски и мгновенный обмен Jupiter.
```

#### `fulldesc_ru`
```text
moni-swap объединяет мгновенную проверку безопасности SPL-токенов Solana перед подписью и некастодиальный обмен через Jupiter Ultra V2.

Основные возможности:
• Живая проверка токена (оценка SAFE / CAUTION / HIGH RISK из 100): проверяет права на доэмиссию (mint authority), заморозку (freeze authority), глубину ликвидности на DexScreener, возраст пары и баланс покупок/продаж за 24 часа до подписания транзакции.
• Работает в личке, группах и inline-режиме: просто отправьте адрес минта Solana в чат или группу, используйте /check <mint> или /swap <mint>, либо вызовите @freshbot37123_bot <mint> в любом чате. Встроенная защита от спама исключает повторные ответы в группах.
• 100% некастодиально: открывает терминал https://swap.monis.dpdns.org с уже подставленным токеном. Бот никогда не запрашивает сид-фразы или приватные ключи — транзакции подписываются только в вашем Solana-кошельке.
• Прозрачная комиссия: проверки безопасности и котировки бесплатны. При исполнении обмена взимается прозрачная реферальная комиссия Jupiter Ultra 0.50% (50 bps) ончейн.

Примечание: Проверка основана на автоматических эвристиках и не является формальным аудитом контракта.
```

---

### Chinese (`ZH`)

#### `shortdesc_zh` *(concise — within 10-word limit)*
```text
Solana 代币安全扫描与非托管 Jupiter 闪兑工具
```

#### `fulldesc_zh`
```text
moni-swap 将 Solana SPL 代币签名前实时安全检测与非托管 Jupiter Ultra V2 即时兑换整合在同一界面。

核心功能：
• 实时安全评估（SAFE / CAUTION / HIGH RISK，满分 100）：签名前自动检查链上增发权限（Mint Authority）、冻结权限（Freeze Authority）、DexScreener 深度流动性、交易对创建时长及 24 小时买卖盘失衡情况。
• 支持私聊、群组自动扫描与内联模式：在群组或私聊中粘贴任意 Solana 代币合约地址（Mint），或使用 /check <mint>、/swap <mint>，也可在任意聊天输入 @freshbot37123_bot <mint> 内联查询。群组内置防刷屏冷却机制。
• 100% 非托管：一键打开预填该代币的 https://swap.monis.dpdns.org 页面，从不索取私钥或助记词，所有交易仅由您自己的 Solana 钱包直接签名。
• 费用完全透明：代币安全扫描与报价永久免费；仅在您签名完成兑换时，按链上标准收取 0.50%（50 bps）Jupiter Ultra 推荐费。

提示：安全检测基于链上与行情启发式指标，不构成正式智能合约审计。
```

---

### `otherlinks` (Additional Links)
```text
Web Terminal: https://swap.monis.dpdns.org
Cross-Chain Router & API: https://route.monis.dpdns.org
Open-Source Swap Widget & CLI: https://github.com/adityawirawan002/cross-chain-swap-widget
```

---

## 2. Telegram Apps Center (`https://tapps.center/`) Submission Notes & Copy

> **Platform Fit Note (`2026-12-25` live check):** `https://tapps.center/` is curated around the TON / Telegram Mini Apps ecosystem (`https://t.me/trendingapps`, categories including `Wallets`, `Developer Infrastructure`, `Exchanges` / `DeFi`). Submissions are reviewed manually via Telegram Apps Center's submission flow (`@trendingapps` / official catalog portal). Because `moni-swap` is Solana-native (not TON Connect), state clearly that it is a non-custodial Solana token safety & Jupiter swap companion Mini App/bot — do **not** claim TON integration.

### Ready-to-Paste `tapps.center` Metadata

| Field | Value |
|---|---|
| **App Name** | `moni-swap` |
| **Tagline / Short Description** | `Rug-safe Solana token scanner & non-custodial Jupiter Ultra swap.` |
| **Bot / Mini App Link** | `https://t.me/freshbot37123_bot` |
| **Web App URL** | `https://swap.monis.dpdns.org` |
| **Suggested Category** | `DeFi` / `Exchanges` (or `Utilities` / `Crypto Tools`) |
| **Supported Languages** | `English`, `Spanish`, `Russian`, `Chinese` |
| **Custody Model** | `Non-custodial (no private keys, no seed phrases, no KYC)` |
| **Full Description** | Use `fulldesc_en` above |

---

## 3. Visual Assets & Pre-Submission Checklist

- **Existing OpenGraph banner (1200×630):** `/home/kkali/Pictures/moni/work/passive/moni-swap/assets/og.png`
- **Required for `findmini.app/submit/` (`shots`):** Upload **3–4 uniform-size mobile screenshots** (recommended `1080×1920` or `750×1334` PNG/WebP — all screenshots **must** have identical dimensions):
  1. **Web Terminal Safety Shield (`https://swap.monis.dpdns.org`):** showing a live `SAFE` / `CAUTION` score card with Mint Authority, Freeze Authority, Liquidity, Pair Age, and 24h Buy/Sell flow.
  2. **Instant Jupiter Ultra Quote:** showing live SOL → USDC quote and transparent `0.50%` fee disclosure.
  3. **Telegram Group Auto-Scan Card:** screenshot of `@freshbot37123_bot` replying to a pasted Solana mint address with the compact safety verdict + `[Safe Swap]` button.
  4. **Inline Mode (`@freshbot37123_bot <mint>`):** screenshot showing instant inline safety preview inside a chat.
- **Final Verification Before Clicking Submit:**
  - Confirm `https://swap.monis.dpdns.org` loads cleanly (`HTTP 200`).
  - Confirm `@freshbot37123_bot` responds to `/start` and a test mint address (e.g., `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`).
  - Confirm `iston` ("We use the TON blockchain") remains **unchecked** on FindMiniApp.
