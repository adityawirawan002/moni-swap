/**
 * moni-swap — Rug-Safe Solana Instant Swap
 * Cloudflare Worker. Zero runtime dependencies.
 *
 * Routes
 *   GET  /                      landing app
 *   GET  /api/health            service + referral config
 *   GET  /api/safety?mint=      live mint + market safety shield
 *   GET  /api/quote?...         Jupiter Ultra order proxy (referral injected)
 *   POST /api/execute           Jupiter Ultra execute proxy
 *   GET  /token/<mint>          token-specific SEO landing + pre-filled swap
 *   POST /tg/webhook            Cloudflare-native Telegram rug-check bot
 *   POST /mcp                   Remote Streamable HTTP MCP (JSON-RPC 2.0)
 *   GET  /.well-known/mcp.json  MCP discovery metadata
 *   GET  /robots.txt /sitemap.xml /favicon.svg /favicon.ico /og.png /manifest.webmanifest
 *   GET  /og/default.svg /og/token/<mint>.svg  dynamic 1200x630 SVG OpenGraph cards
 *   GET  /feed.xml /feed.json     RSS 2.0 & JSON Feed 1.1 of 50 curated verified Solana tokens
 */

const VERSION = "1.0.0";
const PROGRAM_ID = "REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3";
const ULTRA_PROJECT = "DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc";
const REFERRAL_FEE_BPS = 50;
const JUP_BASE = "https://api.jup.ag/swap/v2";
const DEXSCREENER = "https://api.dexscreener.com/latest/dex/tokens";
const DEFAULT_RPC = "https://solana-rpc.publicnode.com";
const FALLBACK_RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://solana.api.pocket.network",
  "https://solana-mainnet.gateway.tatum.io",
  "https://api.mainnet-beta.solana.com",
];
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SWAP_ORIGIN = "https://swap.monis.dpdns.org";
const TOOLS_TMA_URL = "https://tools.monis.dpdns.org/tma";
const TG_API = "https://api.telegram.org";

/*
 * Curated mainnet mints for the /token/<mint> landing pages and sitemap.
 * Every entry was live-verified against Jupiter Tokens V2, Solana Mainnet RPC
 * (getMultipleAccounts jsonParsed decimals), and DexScreener liquidity
 * (initial 25 on 2026-12-13, expanded to 50 on 2026-12-25). The Worker is the
 * single source of truth for SEO metadata, sitemap, and MCP discovery.
 */
const CURATED_TOKENS = [
  { symbol: "SOL", name: "Solana", mint: WSOL, decimals: 9 },
  { symbol: "USDC", name: "USD Coin", mint: USDC, decimals: 6 },
  { symbol: "USDT", name: "Tether", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 },
  { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", decimals: 6 },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5 },
  { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", decimals: 6 },
  { symbol: "RAY", name: "Raydium", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", decimals: 6 },
  { symbol: "JTO", name: "Jito", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", decimals: 9 },
  { symbol: "PYTH", name: "Pyth Network", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", decimals: 6 },
  { symbol: "JLP", name: "Jupiter Perps LP", mint: "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", decimals: 6 },
  { symbol: "ORCA", name: "Orca", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", decimals: 6 },
  { symbol: "POPCAT", name: "Popcat", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", decimals: 9 },
  { symbol: "FARTCOIN", name: "Fartcoin", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", decimals: 6 },
  { symbol: "PENGU", name: "Pudgy Penguins", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", decimals: 6 },
  { symbol: "TRUMP", name: "Official Trump", mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", decimals: 6 },
  { symbol: "MEW", name: "cat in a dogs world", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", decimals: 5 },
  { symbol: "BOME", name: "Book of Meme", mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82", decimals: 6 },
  { symbol: "RENDER", name: "Render", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", decimals: 8 },
  { symbol: "HNT", name: "Helium", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", decimals: 8 },
  { symbol: "KMNO", name: "Kamino", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", decimals: 6 },
  { symbol: "DRIFT", name: "Drift", mint: "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7", decimals: 6 },
  { symbol: "TNSR", name: "Tensor", mint: "TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6", decimals: 9 },
  { symbol: "W", name: "Wormhole", mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", decimals: 6 },
  { symbol: "MSOL", name: "Marinade staked SOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", decimals: 9 },
  { symbol: "JITOSOL", name: "Jito Staked SOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", decimals: 9 },
  { symbol: "PNUT", name: "Peanut the Squirrel", mint: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", decimals: 6 },
  { symbol: "GRASS", name: "Grass", mint: "Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs", decimals: 9 },
  { symbol: "ME", name: "Magic Eden", mint: "MEFNBXixkEbait3xn9bkm8WsJzXtVsaJEn4c8Sam21u", decimals: 6 },
  { symbol: "GOAT", name: "Goatseus Maximus", mint: "CzLSujWBLFsSjncfkh59rUFqvafWcY5tzedWJSuypump", decimals: 6 },
  { symbol: "MOODENG", name: "Moo Deng", mint: "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY", decimals: 6 },
  { symbol: "SPX", name: "SPX6900", mint: "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr", decimals: 8 },
  { symbol: "GIGA", name: "GIGACHAD", mint: "63LfDmNb3MQ8mw9MtZ2To9bEA2M71kZUUGq5tiJxcqj9", decimals: 5 },
  { symbol: "MELANIA", name: "Melania Meme", mint: "FUAfBo2jgks6gB4Z4LfZkqSZgzNucisEHqnNebaRxM1P", decimals: 6 },
  { symbol: "INF", name: "Sanctum Infinity", mint: "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm", decimals: 9 },
  { symbol: "BSOL", name: "BlazeStake Staked SOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", decimals: 9 },
  { symbol: "NOS", name: "Nosana", mint: "nosXBVoaCTtYdLvKY6Csb4AC8JCdQKKAaWYtx2ZMoo7", decimals: 6 },
  { symbol: "PUMP", name: "Pump", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", decimals: 6 },
  { symbol: "CBBTC", name: "Coinbase Wrapped BTC", mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", decimals: 8 },
  { symbol: "WBTC", name: "Wrapped BTC (Portal)", mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", decimals: 8 },
  { symbol: "PYUSD", name: "PayPal USD", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", decimals: 6 },
  { symbol: "USDG", name: "Global Dollar", mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", decimals: 6 },
  { symbol: "JUPSOL", name: "Jupiter Staked SOL", mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", decimals: 9 },
  { symbol: "MET", name: "Meteora", mint: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL", decimals: 6 },
  { symbol: "VIRTUAL", name: "Virtual Protocol", mint: "3iQL8BFS2vE7mww4ehAqQHAsbmRNCrPxizWAT2Zfyr9y", decimals: 9 },
  { symbol: "ZEREBRO", name: "zerebro", mint: "8x5VqbHA8D7NkD52uNuS5nnt3PwA8pLD34ymskeSo2Wn", decimals: 6 },
  { symbol: "ACT", name: "Act I : The AI Prophecy", mint: "GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump", decimals: 6 },
  { symbol: "CHILLGUY", name: "Just a chill guy", mint: "Df6yfrKC8kZE3KNkrHERKzAetSxbrWeniQfyJY4Jpump", decimals: 6 },
  { symbol: "FWOG", name: "FWOG", mint: "A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump", decimals: 6 },
  { symbol: "PONKE", name: "PONKE", mint: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC", decimals: 9 },
  { symbol: "ORE", name: "ORE", mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp", decimals: 11 },
];

const QUICK_CHECK_SYMBOLS = ["SOL", "JUP", "BONK", "WIF", "PENGU", "TRUMP", "FARTCOIN", "PUMP", "PNUT", "CBBTC"];

const CURATED_BY_MINT = new Map(CURATED_TOKENS.map((token) => [token.mint, token]));

/* Build injects these two string literals. */
const PAGE_HTML = "__PAGE_HTML__";
const OG_PNG_B64 = "__OG_PNG_B64__";
const FONT_SPACE_B64 = "__FONT_SPACE_B64__";
const FONT_MONO_REG_B64 = "__FONT_MONO_REG_B64__";
const FONT_MONO_MED_B64 = "__FONT_MONO_MED_B64__";

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#07080a"/><path d="M32 11.5 48.5 18v12.2c0 10.4-7 18.1-16.5 22.3-9.5-4.2-16.5-11.9-16.5-22.3V18Z" fill="none" stroke="#c9f26d" stroke-width="3"/><path d="m22.8 32.7 6.2 6.2 12.4-13.4" fill="none" stroke="#c9f26d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const SECURITY_HEADERS = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
};

const OG_SVG_HEADERS = {
  "content-type": "image/svg+xml; charset=utf-8",
  "cache-control": "public, max-age=300",
  "content-security-policy": "default-src 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
};

const MCP_CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-session-id, mcp-protocol-version",
};

const API_CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Accept",
};

const CURATED_BY_SYMBOL = new Map([
  ...CURATED_TOKENS.map((t) => [t.symbol.toUpperCase(), t]),
  ["WSOL", CURATED_TOKENS[0]],
]);

const BLUE_CHIPS = new Map([
  [WSOL, { symbol: "SOL", mintNote: "Wrapped SOL has no mint authority.", freezeNote: "Wrapped SOL has no freeze authority." }],
  [USDC, { symbol: "USDC", mintNote: "Circle can mint new USDC as issuer policy.", freezeNote: "Circle can freeze regulated accounts; standard for USDC." }],
  ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", { symbol: "USDT", mintNote: "Tether can mint new USDT as issuer policy.", freezeNote: "Tether can freeze accounts; standard for USDT." }],
  ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", { symbol: "JUP", mintNote: "Established Jupiter governance token.", freezeNote: "Established Jupiter governance token." }],
  ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", { symbol: "BONK", mintNote: "Established community token.", freezeNote: "Established community token." }],
  ["EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", { symbol: "WIF", mintNote: "Established community token.", freezeNote: "Established community token." }],
  ["27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", { symbol: "JLP", mintNote: "Jupiter Perps LP token.", freezeNote: "Jupiter Perps LP token." }],
  ["mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", { symbol: "mSOL", mintNote: "Marinade staking program mints mSOL on SOL deposits; standard for liquid staking.", freezeNote: "Marinade staked SOL has no freeze authority." }],
  ["J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", { symbol: "JitoSOL", mintNote: "Jito stake pool program mints JitoSOL on SOL deposits; standard for liquid staking.", freezeNote: "Jito staked SOL has no freeze authority." }],
]);

const B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const B58_MAP = new Map(Array.from(B58_ALPHABET, (c, i) => [c, BigInt(i)]));

function b58decode(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) return null;
  let zeros = 0;
  while (zeros < value.length && value[zeros] === "1") zeros += 1;
  let n = 0n;
  for (const ch of value) {
    const digit = B58_MAP.get(ch);
    if (digit === undefined) return null;
    n = n * 58n + digit;
  }
  const tail = [];
  while (n > 0n) {
    tail.push(Number(n & 255n));
    n >>= 8n;
  }
  tail.reverse();
  const out = new Uint8Array(zeros + tail.length);
  out.set(tail, zeros);
  return out.length === 32 ? out : null;
}

function isPubkey(value) {
  return b58decode(value) !== null;
}

function resolveMintInput(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (isPubkey(s)) {
    return { mint: s, curated: CURATED_BY_MINT.get(s) || null };
  }
  const bySym = CURATED_BY_SYMBOL.get(s.toUpperCase());
  if (bySym) return { mint: bySym.mint, curated: bySym };
  return null;
}

function uiToAtomic(amountUi, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  if (amountUi === null || amountUi === undefined || amountUi === "") return null;
  let str = typeof amountUi === "number" ? String(amountUi) : String(amountUi).trim();
  if (!str) return null;
  if (/[eE]/.test(str)) {
    const n = Number(str);
    if (!Number.isFinite(n) || n <= 0) return null;
    str = n.toFixed(decimals);
  }
  if (!/^\d+(?:\.\d+)?$/.test(str)) return null;
  const [whole, frac = ""] = str.split(".");
  const paddedFrac = frac.slice(0, decimals).padEnd(decimals, "0");
  const combined = `${whole}${paddedFrac}`.replace(/^0+/, "") || "0";
  let atomic;
  try {
    atomic = BigInt(combined);
  } catch {
    return null;
  }
  if (atomic <= 0n || atomic > 10n ** 18n) return null;
  return atomic.toString();
}

function atomicToUi(atomicRaw, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  const s = String(atomicRaw || "").trim();
  if (!/^\d+$/.test(s)) return null;
  if (decimals === 0) return s;
  const padded = s.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  const frac = padded.slice(padded.length - decimals).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

async function resolveDecimals(mint, cfg) {
  const curated = CURATED_BY_MINT.get(mint);
  if (curated && Number.isInteger(curated.decimals)) return curated.decimals;
  const cached = cacheGet(`${cfg.rpc}|${mint}`);
  if (cached && cached.mint && Number.isInteger(cached.mint.decimals)) {
    return cached.mint.decimals;
  }
  try {
    const info = await readMint(mint, cfg);
    if (info && info.isMint && Number.isInteger(info.decimals)) return info.decimals;
  } catch {
    /* fall through */
  }
  return null;
}

function bytesToB64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function b64ToBytes(value) {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function num(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function compact(value) {
  const n = num(value);
  if (n === null) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(abs >= 1e11 ? 0 : 2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(abs >= 1e8 ? 0 : 2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(abs >= 1e5 ? 0 : 1)}k`;
  const fixed = n.toFixed(abs >= 10 ? 2 : 4);
  return fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
}

function usd(value) {
  const n = num(value);
  if (n === null) return "—";
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}k`;
  if (Math.abs(n) >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

function fail(status, code, message, extra = {}) {
  return json({ error: message, code, ...extra }, status);
}

function withCors(response, cors = API_CORS_HEADERS) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function cfgFrom(env) {
  const rawReferral = (env && env.REFERRAL_ACCOUNT ? String(env.REFERRAL_ACCOUNT) : "").trim();
  const referralAccount = isPubkey(rawReferral) ? rawReferral : "";
  return {
    referralAccount,
    referralConfigError: rawReferral && !referralAccount ? "REFERRAL_ACCOUNT is not a valid Solana public key" : null,
    jupKey: (env && env.JUP_API_KEY ? String(env.JUP_API_KEY) : "").trim(),
    jupBase: ((env && env.JUP_BASE_URL ? String(env.JUP_BASE_URL) : JUP_BASE) || JUP_BASE).replace(/\/+$/, ""),
    rpc: ((env && env.SOLANA_RPC_URL ? String(env.SOLANA_RPC_URL) : DEFAULT_RPC) || DEFAULT_RPC).replace(/\/+$/, ""),
    dsBase: ((env && env.DEXSCREENER_BASE_URL ? String(env.DEXSCREENER_BASE_URL) : DEXSCREENER) || DEXSCREENER).replace(/\/+$/, ""),
    throttle: !(env && String(env.MONI_THROTTLE) === "0"),
  };
}

function originFrom(request, env) {
  const configured = env && env.PUBLIC_ORIGIN ? String(env.PUBLIC_ORIGIN).trim() : "";
  if (configured) return configured.replace(/\/+$/, "");
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    return {
      ok: response.ok,
      status: response.status,
      data,
      text,
      ms: Date.now() - started,
      retryAfter: response.headers.get("retry-after"),
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Rate control                                                        */
/* ------------------------------------------------------------------ */

const orderGate = { last: 0 };
const ipBuckets = new Map();

async function waitForOrderSlot(cfg) {
  if (!cfg.throttle) return;
  const minGap = cfg.jupKey ? 1100 : 2100;
  const now = Date.now();
  const scheduled = Math.max(now, orderGate.last + minGap);
  const wait = scheduled - now;
  if (wait > 7000) {
    const error = new Error("Jupiter quote budget is busy. Try again in a few seconds.");
    error.code = "quote_busy";
    throw error;
  }
  orderGate.last = scheduled;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for") ||
    "local"
  );
}

function allowIp(request, cfg, bucket, max, windowMs) {
  if (!cfg.throttle) return true;
  const key = `${bucket}:${clientIp(request)}`;
  const now = Date.now();
  const entry = ipBuckets.get(key);
  if (!entry || entry.reset <= now) {
    ipBuckets.set(key, { count: 1, reset: now + windowMs });
    if (ipBuckets.size > 5000) ipBuckets.clear();
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

/* ------------------------------------------------------------------ */
/* Safety shield                                                       */
/* ------------------------------------------------------------------ */

const safetyCache = new Map();

function cacheGet(key) {
  const entry = safetyCache.get(key);
  if (entry && entry.expires > Date.now()) return entry.value;
  if (entry) safetyCache.delete(key);
  return null;
}

function cacheSet(key, value, ttlMs = 30000) {
  if (safetyCache.size > 250) safetyCache.clear();
  safetyCache.set(key, { value, expires: Date.now() + ttlMs });
}

async function readMint(mint, cfg) {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "getAccountInfo",
    params: [mint, { encoding: "jsonParsed" }],
  });
  const endpoints = cfg.rpc === DEFAULT_RPC ? FALLBACK_RPCS : [cfg.rpc];
  let lastError = null;
  let result = null;
  for (const rpcUrl of endpoints) {
    try {
      const res = await fetchJson(
        rpcUrl,
        { method: "POST", headers: { "content-type": "application/json" }, body },
        4500
      );
      if (res.ok && !(res.data && res.data.error)) {
        result = res;
        break;
      }
      lastError = new Error(
        (res.data && res.data.error && res.data.error.message) ||
          `Solana RPC returned HTTP ${res.status}`
      );
    } catch (err) {
      lastError = err;
    }
  }
  if (!result) throw lastError || new Error("Solana RPC unavailable");
  const value = result.data && result.data.result && result.data.result.value;
  if (!value) {
    return { exists: false, isMint: false, isToken2022: false, ms: result.ms };
  }
  const parsed = value.data && value.data.parsed;
  const info = parsed && parsed.info;
  const isToken2022 = value.owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
  if (!parsed || parsed.type !== "mint" || !info) {
    return {
      exists: true,
      isMint: false,
      isToken2022,
      owner: value.owner,
      ms: result.ms,
    };
  }
  const extensions = Array.isArray(info.extensions) ? info.extensions : [];
  const ext = (name) => {
    const found = extensions.find((item) => item && item.extension === name);
    return found ? found.state : null;
  };
  const permanent = ext("permanentDelegate");
  const transfer = ext("transferFeeConfig");
  const defaultState = ext("defaultAccountState");
  const newer = transfer && (transfer.newerTransferFee || transfer.olderTransferFee);
  return {
    exists: true,
    isMint: true,
    isToken2022,
    owner: value.owner,
    decimals: Number.isInteger(info.decimals) ? info.decimals : null,
    supply: info.supply || null,
    mintAuthority: info.mintAuthority || null,
    freezeAuthority: info.freezeAuthority || null,
    isInitialized: info.isInitialized !== false,
    permanentDelegate: (permanent && permanent.delegate) || null,
    transferFeeBps: newer ? Number(newer.transferFeeBasisPoints) || 0 : 0,
    defaultFrozen: Boolean(defaultState && defaultState.accountState === "frozen"),
    ms: result.ms,
  };
}

async function readMarket(mint, cfg) {
  let result = null;
  let dsErr = null;
  try {
    result = await fetchJson(
      `${cfg.dsBase}/${mint}`,
      { headers: { accept: "application/json", "user-agent": "MoniSwap/1.0 (+https://swap.monis.dpdns.org)" } },
      5000
    );
  } catch (err) {
    dsErr = err;
  }
  const pairs = (result && result.ok && result.data && result.data.pairs) || [];
  const solanaAll = pairs.filter((pair) => pair && pair.chainId === "solana" && pair.baseToken);
  const baseMatches = solanaAll.filter((pair) => pair.baseToken.address === mint);
  const quoteOnly =
    solanaAll.length > 0 &&
    baseMatches.length === 0 &&
    solanaAll.every((pair) => pair.quoteToken && pair.quoteToken.address === mint);
  const solana = baseMatches.length > 0 ? baseMatches : solanaAll;
  if (!solanaAll.length && cfg.dsBase === DEXSCREENER) {
    try {
      const gt = await fetchJson(
        `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/pools?page=1`,
        { headers: { accept: "application/json", "user-agent": "MoniSwap/1.0 (+https://swap.monis.dpdns.org)" } },
        5000
      );
      const pools = (gt.ok && gt.data && Array.isArray(gt.data.data) ? gt.data.data : []).filter((p) => p && p.attributes);
      if (pools.length) {
        pools.sort((a, b) => (num(b.attributes.reserve_in_usd) || 0) - (num(a.attributes.reserve_in_usd) || 0));
        const top = pools[0];
        const a = top.attributes;
        const totalLiquidityUsd = pools.reduce((s, p) => s + (num(p.attributes.reserve_in_usd) || 0), 0);
        const created = a.pool_created_at ? Date.parse(a.pool_created_at) : null;
        const t24 = a.transactions && a.transactions.h24 ? a.transactions.h24 : {};
        const dexId = top.relationships && top.relationships.dex && top.relationships.dex.data ? top.relationships.dex.data.id : null;
        return {
          ms: gt.ms,
          market: {
            dex: dexId,
            pairAddress: a.address || null,
            url: a.address ? `https://www.geckoterminal.com/solana/pools/${a.address}` : null,
            symbol: null,
            name: a.name || null,
            priceUsd: num(a.base_token_price_usd),
            liquidityUsd: num(a.reserve_in_usd),
            totalLiquidityUsd,
            fdv: num(a.fdv_usd) ?? num(a.market_cap_usd),
            marketCap: num(a.market_cap_usd),
            volume24h: num(a.volume_usd && a.volume_usd.h24),
            priceChange24h: num(a.price_change_percentage && a.price_change_percentage.h24),
            buys24h: num(t24.buys),
            sells24h: num(t24.sells),
            pairCreatedAt: Number.isFinite(created) ? created : null,
            ageHours: Number.isFinite(created) ? Math.max(0, (Date.now() - created) / 3600000) : null,
            socials: 0,
            websites: 0,
            imageUrl: null,
            pairCount: pools.length,
          },
        };
      }
    } catch {
      /* fall through to original DexScreener error/null */
    }
  }
  if (dsErr) throw dsErr;
  if (!result || !result.ok) {
    throw new Error(`DexScreener returned HTTP ${result ? result.status : "error"}`);
  }
  if (!solana.length) return { market: null, ms: result.ms };
  solana.sort((a, b) => (num(b.liquidity && b.liquidity.usd) || 0) - (num(a.liquidity && a.liquidity.usd) || 0));
  const pair = solana[0];
  const created = num(pair.pairCreatedAt);
  const now = Date.now();
  const buys = pair.txns && pair.txns.h24 ? num(pair.txns.h24.buys) : null;
  const sells = pair.txns && pair.txns.h24 ? num(pair.txns.h24.sells) : null;
  const totalLiquidityUsd = solana.reduce((sum, item) => sum + (num(item.liquidity && item.liquidity.usd) || 0), 0);
  return {
    ms: result.ms,
    market: {
      dex: pair.dexId || null,
      pairAddress: pair.pairAddress || null,
      url: pair.url || null,
      symbol: pair.baseToken.symbol || null,
      name: pair.baseToken.name || null,
      priceUsd: num(pair.priceUsd),
      liquidityUsd: num(pair.liquidity && pair.liquidity.usd),
      totalLiquidityUsd,
      fdv: num(pair.fdv) ?? num(pair.marketCap),
      marketCap: num(pair.marketCap),
      volume24h: num(pair.volume && pair.volume.h24),
      priceChange24h: num(pair.priceChange && pair.priceChange.h24),
      buys24h: buys,
      sells24h: sells,
      pairCreatedAt: created,
      ageHours: created ? Math.max(0, (now - created) / 3600000) : null,
      socials: pair.info && Array.isArray(pair.info.socials) ? pair.info.socials.length : 0,
      websites: pair.info && Array.isArray(pair.info.websites) ? pair.info.websites.length : 0,
      imageUrl: (pair.info && pair.info.imageUrl) || null,
      pairCount: solana.length,
      quoteOnly,
    },
  };
}

function assess(mintAddress, mint, market, sources) {
  const flags = [];
  const add = (level, code, label, value, detail) => {
    flags.push({ level, code, label, value, detail });
  };
  const blue = BLUE_CHIPS.get(mintAddress);
  const curated = CURATED_BY_MINT.get(mintAddress);
  const verifiedBlue = Boolean(blue && mint && mint.exists && mint.isMint);

  if (!mint) {
    add("caution", "rpc_unavailable", "Mint account", "Unreadable", "Solana RPC did not answer. Authority checks are unavailable.");
  } else if (!mint.exists) {
    add("high", "mint_not_found", "Mint account", "Missing", "No account exists at this address on Solana mainnet.");
  } else if (!mint.isMint) {
    add("high", "not_a_mint", "Mint account", "Not an SPL mint", "This address is not a token mint account.");
  } else {
    const supplyUnits = mint.supply !== null && mint.decimals !== null ? Number(mint.supply) / 10 ** mint.decimals : null;
    const displaySymbol =
      (blue && blue.symbol) ||
      (market && !market.quoteOnly && market.symbol) ||
      (curated && curated.symbol) ||
      (market && market.symbol) ||
      "token";
    const supplyLabel = supplyUnits !== null ? `${compact(supplyUnits)} ${displaySymbol} supply` : "Supply unavailable";
    add(
      "ok",
      "mint_account",
      "Mint account",
      mint.isToken2022 ? "Token-2022" : "SPL Token",
      `${supplyLabel} · ${mint.decimals ?? "?"} decimals`
    );

    if (mint.mintAuthority) {
      if (blue) {
        add("info", "mint_authority", "Mint authority", "Issuer-held", blue.mintNote);
      } else {
        add("high", "mint_authority", "Mint authority", "Live", "The issuer can mint unlimited new supply at any time.");
      }
    } else {
      add("ok", "mint_authority", "Mint authority", "Renounced", "No account can mint new supply.");
    }

    if (mint.freezeAuthority) {
      if (blue) {
        add("info", "freeze_authority", "Freeze authority", "Issuer-held", blue.freezeNote);
      } else {
        add("high", "freeze_authority", "Freeze authority", "Live", "The issuer can freeze your token account and block transfers.");
      }
    } else {
      add("ok", "freeze_authority", "Freeze authority", "Renounced", "No account can freeze your token account.");
    }

    if (mint.permanentDelegate) {
      add("high", "permanent_delegate", "Permanent delegate", "Live", "A Token-2022 delegate can move tokens out of any holder account.");
    }
    if (mint.defaultFrozen) {
      add("high", "default_frozen", "Default account state", "Frozen", "New token accounts start frozen and need the issuer to unfreeze them.");
    }
    if (mint.transferFeeBps > 0) {
      add(
        "caution",
        "transfer_fee",
        "Transfer fee",
        `${(mint.transferFeeBps / 100).toFixed(2)}%`,
        "Token-2022 takes this fee on every transfer, including swaps."
      );
    }
    if (!mint.isInitialized) {
      add("high", "not_initialized", "Mint state", "Uninitialized", "The mint account is not initialized.");
    }
  }

  if (!market || (verifiedBlue && market.quoteOnly)) {
    if (verifiedBlue) {
      add(
        "info",
        "blue_chip_liquidity",
        "Liquidity",
        "Multi-venue",
        "Major Solana blue-chip asset — deep multi-venue liquidity on Jupiter Ultra."
      );
    } else {
      add("caution", "no_market", "Liquidity", "No pair found", "DexScreener has no Solana pair for this mint. Liquidity is unverified.");
      add("caution", "pair_age", "Pair age", "Unknown", "No pair creation date is available.");
      add("caution", "trade_balance", "24h buys / sells", "No trades", "No 24-hour trade data is available.");
    }
  } else {
    const liquidity = market.liquidityUsd;
    if (liquidity === null) {
      add("caution", "liquidity", "Liquidity", "Unknown", "DexScreener did not report liquidity.");
    } else if (liquidity < 10000) {
      add("high", "thin_liquidity", "Liquidity", usd(liquidity), "Under $10k: a small sell can move the price sharply.");
    } else if (liquidity < 50000) {
      add("caution", "low_liquidity", "Liquidity", usd(liquidity), "Under $50k: expect meaningful slippage on size.");
    } else {
      add("ok", "liquidity", "Liquidity", usd(liquidity), `Deepest pair on ${market.dex || "DexScreener"}.`);
    }

    const deepBluePool = verifiedBlue && liquidity !== null && liquidity >= 50000;
    if (market.ageHours === null) {
      if (deepBluePool) {
        add("info", "pair_age", "Pair age", "Established", "Established Solana blue-chip asset across multiple DEX pools.");
      } else {
        add("caution", "pair_age", "Pair age", "Unknown", "No pair creation date is available.");
      }
    } else if (market.ageHours < 24) {
      if (deepBluePool) {
        add("info", "pair_age", "Pair age", `${market.ageHours.toFixed(1)}h`, "Recently launched deep pool for an established Solana blue-chip asset.");
      } else {
        add("high", "new_pair", "Pair age", `${market.ageHours.toFixed(1)}h`, "Under 24 hours old: extremely young for a live market.");
      }
    } else if (market.ageHours < 168) {
      if (deepBluePool) {
        add("info", "pair_age", "Pair age", `${(market.ageHours / 24).toFixed(1)}d`, "Recently launched deep pool for an established Solana blue-chip asset.");
      } else {
        add("caution", "young_pair", "Pair age", `${(market.ageHours / 24).toFixed(1)}d`, "Under 7 days old: still in the high-attrition window.");
      }
    } else {
      add("ok", "pair_age", "Pair age", `${(market.ageHours / 24).toFixed(1)}d`, "Past the first-week washout window.");
    }

    const buys = market.buys24h;
    const sells = market.sells24h;
    if (buys === null || sells === null || buys + sells < 20) {
      if (verifiedBlue) {
        add("info", "trade_balance", "24h buys / sells", "Multi-venue", "Single-pool sample is small; Jupiter Ultra routes across deep multi-venue liquidity.");
      } else {
        add("caution", "trade_balance", "24h buys / sells", "Thin sample", "Too few trades to judge order flow.");
      }
    } else {
      const ratio = buys / Math.max(1, sells);
      const label = `${buys} / ${sells}`;
      if (ratio < 0.33) {
        if (verifiedBlue) {
          add("info", "trade_balance", "24h buys / sells", label, "Single-pool order flow on a major blue-chip asset; Jupiter Ultra routes across deep multi-venue liquidity.");
        } else {
          add("high", "sell_pressure", "24h buys / sells", label, "Sells outnumber buys more than 3:1. Exit liquidity is thin.");
        }
      } else if (ratio < 0.6) {
        if (verifiedBlue) {
          add("info", "trade_balance", "24h buys / sells", label, "Single-pool order flow on a major blue-chip asset; Jupiter Ultra routes across deep multi-venue liquidity.");
        } else {
          add("caution", "sell_skew", "24h buys / sells", label, "Sell pressure is elevated.");
        }
      } else {
        add("ok", "trade_balance", "24h buys / sells", label, `Buy/sell ratio ${ratio.toFixed(2)}.`);
      }
    }

    const effectiveLiquidity = market.totalLiquidityUsd || market.liquidityUsd;
    if (market.fdv && effectiveLiquidity) {
      const ratio = market.fdv / effectiveLiquidity;
      if (ratio > 100 && blue) {
        add(
          "info",
          "fdv_liquidity",
          "FDV / liquidity",
          `${ratio.toFixed(0)}×`,
          `Large-cap asset: FDV ${usd(market.fdv)} against ${usd(effectiveLiquidity)} across ${market.pairCount} pairs. Informational, not an exit-liquidity warning.`
        );
      } else if (ratio > 100) {
        add("caution", "fdv_liquidity", "FDV / liquidity", `${ratio.toFixed(0)}×`, "Valuation is over 100× the available liquidity.");
      } else {
        add("ok", "fdv_liquidity", "FDV / liquidity", `${ratio.toFixed(1)}×`, `FDV ${usd(market.fdv)} against ${usd(effectiveLiquidity)} liquidity.`);
      }
    } else if (verifiedBlue) {
      add("info", "fdv_liquidity", "FDV / liquidity", "Multi-venue", "Major Solana blue-chip asset — FDV omitted by DexScreener pair feed.");
    } else {
      add("caution", "fdv_liquidity", "FDV / liquidity", "Unknown", "FDV or liquidity is missing from the pair data.");
    }
  }

  const high = flags.filter((flag) => flag.level === "high").length;
  const caution = flags.filter((flag) => flag.level === "caution").length;
  const score = Math.max(0, Math.min(100, 100 - high * 40 - caution * 15));
  const verdict = high > 0 ? "HIGH RISK" : caution > 0 ? "CAUTION" : "SAFE";
  const order = { high: 0, caution: 1, info: 2, ok: 3 };
  flags.sort((a, b) => order[a.level] - order[b.level]);

  return { verdict, score, flags, counts: { high, caution, info: flags.filter((f) => f.level === "info").length } };
}

async function safetyFor(mint, cfg) {
  const cacheKey = `${cfg.rpc}|${mint}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cache: "hit" };

  const started = Date.now();
  const [mintResult, marketResult] = await Promise.allSettled([readMint(mint, cfg), readMarket(mint, cfg)]);
  const mintData = mintResult.status === "fulfilled" ? mintResult.value : null;
  const marketData = marketResult.status === "fulfilled" ? marketResult.value : null;
  const market = marketData ? marketData.market : null;

  const sources = [
    {
      name: "Solana RPC",
      ok: mintResult.status === "fulfilled",
      ms: mintData ? mintData.ms : null,
      error: mintResult.status === "rejected" ? String(mintResult.reason && mintResult.reason.message) : null,
    },
    {
      name: "DexScreener",
      ok: marketResult.status === "fulfilled",
      ms: marketData ? marketData.ms : null,
      error: marketResult.status === "rejected" ? String(marketResult.reason && marketResult.reason.message) : null,
    },
  ];

  const verdict = assess(mint, mintData, market, sources);
  const blue = BLUE_CHIPS.get(mint);
  const curated = CURATED_BY_MINT.get(mint);
  const payload = {
    mint: {
      address: mint,
      symbol:
        (blue && blue.symbol) ||
        (market && !market.quoteOnly && market.symbol) ||
        (curated && curated.symbol) ||
        (market && market.symbol) ||
        (mintData && mintData.symbol) ||
        null,
      name:
        (curated && curated.name) ||
        (market && !market.quoteOnly && market.name) ||
        (market && market.name) ||
        null,
      decimals: mintData ? mintData.decimals ?? null : null,
      supply: mintData ? mintData.supply ?? null : null,
      mintAuthority: mintData ? mintData.mintAuthority ?? null : null,
      freezeAuthority: mintData ? mintData.freezeAuthority ?? null : null,
      isToken2022: mintData ? Boolean(mintData.isToken2022) : null,
      isMint: mintData ? Boolean(mintData.isMint) : null,
    },
    market,
    verdict: verdict.verdict,
    score: verdict.score,
    flags: verdict.flags,
    counts: verdict.counts,
    sources,
    checkedAt: new Date().toISOString(),
    elapsedMs: Date.now() - started,
    cache: "miss",
  };
  cacheSet(cacheKey, payload, 30000);
  return payload;
}

/* ------------------------------------------------------------------ */
/* Jupiter order + execute                                             */
/* ------------------------------------------------------------------ */

function orderUrl(cfg, inputMint, outputMint, amount, taker, slippageBps, withReferral) {
  const params = new URLSearchParams();
  params.set("inputMint", inputMint);
  params.set("outputMint", outputMint);
  params.set("amount", amount);
  if (taker) params.set("taker", taker);
  if (slippageBps !== null) params.set("slippageBps", String(slippageBps));
  if (withReferral) {
    params.set("referralAccount", cfg.referralAccount);
    params.set("referralFee", String(REFERRAL_FEE_BPS));
  }
  return `${cfg.jupBase}/order?${params.toString()}`;
}

async function jupFetch(cfg, url, init = {}) {
  const headers = { accept: "application/json", ...(init.headers || {}) };
  if (cfg.jupKey) headers["x-api-key"] = cfg.jupKey;
  return fetchJson(url, { ...init, headers }, 15000);
}

async function handleQuote(url, request, cfg) {
  if (!allowIp(request, cfg, "quote", 30, 60000)) {
    return fail(429, "rate_limited", "Too many quote requests. Try again in a minute.", {
      retryAfter: "60",
    });
  }
  const inputMint = url.searchParams.get("inputMint");
  const outputMint = url.searchParams.get("outputMint");
  const amountRaw = url.searchParams.get("amount");
  const taker = url.searchParams.get("taker");
  const slippageRaw = url.searchParams.get("slippageBps");

  if (!inputMint || !isPubkey(inputMint)) {
    return fail(400, "invalid_input_mint", "inputMint must be a valid Solana mint address.");
  }
  if (!outputMint || !isPubkey(outputMint)) {
    return fail(400, "invalid_output_mint", "outputMint must be a valid Solana mint address.");
  }
  if (inputMint === outputMint) {
    return fail(400, "same_mint", "inputMint and outputMint must differ.");
  }
  if (!amountRaw || !/^\d{1,18}$/.test(amountRaw)) {
    return fail(400, "invalid_amount", "amount must be a positive integer in atomic units (no decimals).");
  }
  const amount = BigInt(amountRaw);
  if (amount <= 0n || amount > 10n ** 18n) {
    return fail(400, "invalid_amount", "amount must be between 1 and 10^18 atomic units.");
  }
  if (taker && !isPubkey(taker)) {
    return fail(400, "invalid_taker", "taker must be a valid Solana public key.");
  }
  let slippageBps = null;
  if (slippageRaw !== null) {
    if (!/^\d{1,4}$/.test(slippageRaw)) {
      return fail(400, "invalid_slippage", "slippageBps must be an integer between 0 and 10000.");
    }
    slippageBps = Number(slippageRaw);
    if (slippageBps > 10000) {
      return fail(400, "invalid_slippage", "slippageBps must be an integer between 0 and 10000.");
    }
  }

  const result = await executeQuoteOrder({
    inputMint,
    outputMint,
    amount: amount.toString(),
    taker: taker || null,
    slippageBps,
  }, cfg);
  if (!result.ok) {
    return fail(result.status, result.code, result.message, result.extra || {});
  }
  return json(result.payload);
}

async function executeQuoteOrder({ inputMint, outputMint, amount, taker = null, slippageBps = null }, cfg) {
  const started = Date.now();
  try {
    await waitForOrderSlot(cfg);
  } catch (error) {
    return { ok: false, status: 429, code: "quote_busy", message: error.message, extra: { retryAfter: "5" } };
  }

  const referralConfigured = Boolean(cfg.referralAccount);
  let upstream = await jupFetch(
    cfg,
    orderUrl(cfg, inputMint, outputMint, String(amount), taker, slippageBps, referralConfigured)
  );
  let referralApplied = referralConfigured;
  let fallbackReason = null;

  if (
    referralConfigured &&
    upstream.status === 400 &&
    upstream.data &&
    typeof upstream.data.error === "string" &&
    /referralAccount/i.test(upstream.data.error)
  ) {
    const firstError = upstream.data.error;
    upstream = await jupFetch(
      cfg,
      orderUrl(cfg, inputMint, outputMint, String(amount), taker, slippageBps, false)
    );
    referralApplied = false;
    fallbackReason = "referral_account_not_initialized";
    if (upstream.ok) {
      fallbackReason = "referral_account_not_initialized";
    } else {
      return {
        ok: false,
        status: 502,
        code: "upstream_error",
        message: upstream.data && upstream.data.error ? upstream.data.error : `Jupiter returned HTTP ${upstream.status}`,
        extra: {
          upstreamStatus: upstream.status,
          referral: { configured: true, applied: false, firstError },
        },
      };
    }
  }

  if (!upstream.ok) {
    return {
      ok: false,
      status: upstream.status === 429 ? 429 : 502,
      code: upstream.status === 429 ? "upstream_rate_limited" : "upstream_error",
      message: (upstream.data && upstream.data.error) || `Jupiter returned HTTP ${upstream.status}`,
      extra: { upstreamStatus: upstream.status, retryAfter: upstream.retryAfter || undefined },
    };
  }

  const data = upstream.data;
  if (!data || typeof data !== "object") {
    return { ok: false, status: 502, code: "upstream_invalid", message: "Jupiter returned a non-JSON order response." };
  }

  // A referral account can exist while the fee ATA for Jupiter's chosen feeMint
  // is missing. In that case the order still succeeds but pays us nothing.
  // Trust the response's feeBps over our request parameters.
  if (
    referralApplied &&
    !data.error &&
    Number.isFinite(Number(data.feeBps)) &&
    Number(data.feeBps) < REFERRAL_FEE_BPS
  ) {
    referralApplied = false;
    fallbackReason = "referral_fee_not_applied";
  }

  return {
    ok: true,
    payload: {
      ...data,
      moni: {
        referral: {
          configured: referralConfigured,
          applied: referralApplied,
          feeBps: REFERRAL_FEE_BPS,
          netBps: 40,
          fallbackReason,
        },
        latencyMs: Date.now() - started,
        upstreamStatus: upstream.status,
        version: VERSION,
        orderError: typeof data.error === "string" ? data.error : null,
      },
    },
  };
}

async function handleExecute(request, cfg) {
  if (!allowIp(request, cfg, "execute", 20, 60000)) {
    return fail(429, "rate_limited", "Too many execute requests. Try again in a minute.", { retryAfter: "60" });
  }
  const raw = await request.text();
  if (raw.length > 12000) {
    return fail(413, "payload_too_large", "Request body is too large for a Solana transaction.");
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "invalid_json", "Body must be JSON.");
  }
  if (!body || typeof body !== "object") {
    return fail(400, "invalid_body", "Body must be a JSON object.");
  }
  const signedTransaction = body.signedTransaction;
  const requestId = body.requestId;
  if (typeof signedTransaction !== "string" || signedTransaction.length < 100 || signedTransaction.length > 4000) {
    return fail(400, "invalid_signed_transaction", "signedTransaction must be a base64-encoded signed Solana transaction.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(signedTransaction)) {
    return fail(400, "invalid_signed_transaction", "signedTransaction is not valid base64.");
  }
  let bytes;
  try {
    bytes = b64ToBytes(signedTransaction);
  } catch {
    return fail(400, "invalid_signed_transaction", "signedTransaction is not valid base64.");
  }
  if (bytes.length < 100 || bytes.length > 1500) {
    return fail(400, "invalid_signed_transaction", "Signed transaction length is outside the Solana transaction range.");
  }
  if (typeof requestId !== "string" || requestId.length < 1 || requestId.length > 128) {
    return fail(400, "invalid_request_id", "requestId from the /api/quote response is required.");
  }
  if (body.lastValidBlockHeight !== undefined && typeof body.lastValidBlockHeight !== "string") {
    return fail(400, "invalid_last_valid_block_height", "lastValidBlockHeight must be a string when provided.");
  }

  const started = Date.now();
  const upstream = await jupFetch(cfg, `${cfg.jupBase}/execute`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      signedTransaction,
      requestId,
      ...(body.lastValidBlockHeight ? { lastValidBlockHeight: body.lastValidBlockHeight } : {}),
    }),
  });

  if (!upstream.ok) {
    return fail(
      upstream.status === 429 ? 429 : 502,
      upstream.status === 429 ? "upstream_rate_limited" : "upstream_error",
      (upstream.data && upstream.data.error) || `Jupiter returned HTTP ${upstream.status}`,
      { upstreamStatus: upstream.status, retryAfter: upstream.retryAfter || undefined }
    );
  }
  const data = upstream.data;
  if (!data || typeof data !== "object") {
    return fail(502, "upstream_invalid", "Jupiter returned a non-JSON execute response.");
  }
  return json({
    ...data,
    moni: {
      latencyMs: Date.now() - started,
      upstreamStatus: upstream.status,
      version: VERSION,
    },
  });
}

/* ------------------------------------------------------------------ */
/* Telegram rug-check bot (runs inside this Worker)                    */
/* ------------------------------------------------------------------ */

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function escHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function escXml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  }[ch]));
}

function shortMint(mint, head = 4, tail = 4) {
  if (!mint) return "";
  return mint.length <= head + tail + 1 ? mint : `${mint.slice(0, head)}…${mint.slice(-tail)}`;
}

function tgOrigin(env) {
  const configured = env && (env.TG_SWAP_ORIGIN || env.SWAP_ORIGIN);
  const value = configured ? String(configured).trim() : "";
  return value ? value.replace(/\/+$/, "") : SWAP_ORIGIN;
}

function tgToolsTmaUrl(env) {
  const configured = env && env.TG_TOOLS_TMA_URL;
  const value = configured ? String(configured).trim() : "";
  return value ? value.replace(/\/+$/, "") : TOOLS_TMA_URL;
}

function tgExtractMint(text) {
  const words = String(text || "").split(/\s+/);
  for (const word of words) {
    const cleaned = word.replace(/^[^1-9A-HJ-NP-Za-km-z]+|[^1-9A-HJ-NP-Za-km-z]+$/g, "");
    if (isPubkey(cleaned)) return cleaned;
  }
  return null;
}

function tgSymbol(payload) {
  if (payload && payload.mint && payload.mint.symbol) return payload.mint.symbol;
  const curated = payload && payload.mint ? CURATED_BY_MINT.get(payload.mint.address) : null;
  return curated ? curated.symbol : shortMint(payload && payload.mint ? payload.mint.address : "", 4, 4);
}

function tgFlagValue(payload, codes) {
  const flags = (payload && payload.flags) || [];
  for (const code of codes) {
    const found = flags.find((flag) => flag.code === code);
    if (found && found.value) return found.value;
  }
  return "—";
}

function tgVerdictBadge(verdict) {
  if (verdict === "SAFE") return "✅ SAFE";
  if (verdict === "CAUTION") return "⚠️ CAUTION";
  return "🚨 HIGH RISK";
}

const TG_GROUP_COOLDOWN_MS = 60_000;
const tgGroupCooldown = new Map();
const TG_GROUP_NOISE_PROGRAMS = new Set([
  "11111111111111111111111111111111",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  "ComputeBudget111111111111111111111111111111",
]);

function tgBotUsername(env) {
  const configured = env && env.TG_BOT_USERNAME;
  const value = configured ? String(configured).trim().replace(/^@+/, "") : "";
  return value || "freshbot37123_bot";
}

function tgGroupShouldSkip(chatId, mint, now = Date.now()) {
  if (TG_GROUP_NOISE_PROGRAMS.has(mint)) return true;
  const key = `${chatId}:${mint}`;
  const last = tgGroupCooldown.get(key);
  if (last && now - last < TG_GROUP_COOLDOWN_MS) return true;
  if (tgGroupCooldown.size > 512) {
    for (const [k, ts] of tgGroupCooldown.entries()) {
      if (now - ts >= TG_GROUP_COOLDOWN_MS) tgGroupCooldown.delete(k);
    }
  }
  tgGroupCooldown.set(key, now);
  return false;
}

function tgFmtPrice(priceUsd) {
  const n = Number(priceUsd);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toExponential(2)}`;
}

function tgKeyboard(origin, mint, env = null) {
  const botUser = tgBotUsername(env);
  return {
    inline_keyboard: [
      [{ text: "Swap Safely on moni-swap (0.5% transparent fee)", url: `${origin}/token/${mint}` }],
      [
        { text: "📊 DexScreener", url: `https://dexscreener.com/solana/${mint}` },
        { text: "➕ Add RugShield to Group", url: `https://t.me/${botUser}?startgroup=true` },
      ],
    ],
  };
}

function tgToolsButton(env, chatType = "private") {
  const url = tgToolsTmaUrl(env);
  const text = "Open Global Tools & 197-Coin Swap";
  if (chatType === "group" || chatType === "supergroup") {
    return { text, url };
  }
  return { text, web_app: { url } };
}

function tgToolsKeyboard(env, chatType = "private", { includeSolanaSwap = false } = {}) {
  const rows = [[tgToolsButton(env, chatType)]];
  if (includeSolanaSwap) {
    rows.push([{ text: "Open Solana Safety Swap Terminal", url: tgOrigin(env) }]);
  }
  rows.push([{ text: "➕ Add RugShield to Group", url: `https://t.me/${tgBotUsername(env)}?startgroup=true` }]);
  return { inline_keyboard: rows };
}

function tgCard(payload, origin) {
  const mint = payload.mint.address;
  const symbol = tgSymbol(payload);
  const mkt = payload && payload.market;
  const priceBits = [];
  if (mkt) {
    const p = tgFmtPrice(mkt.priceUsd);
    if (p) priceBits.push(`Price <b>${escHtml(p)}</b>`);
    if (Number.isFinite(Number(mkt.priceChange24h))) {
      const chg = Number(mkt.priceChange24h);
      priceBits.push(`24h <b>${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</b>`);
    }
    if (Number.isFinite(Number(mkt.fdv)) && Number(mkt.fdv) > 0) {
      priceBits.push(`FDV <b>${escHtml(usd(mkt.fdv))}</b>`);
    }
    if (Number.isFinite(Number(mkt.volume24h)) && Number(mkt.volume24h) > 0) {
      priceBits.push(`Vol <b>${escHtml(usd(mkt.volume24h))}</b>`);
    }
  }
  const lines = [
    `<b>🛡 ${escHtml(symbol)} — ${tgVerdictBadge(payload.verdict)}</b> · <b>${payload.score}/100</b>`,
    `<code>${escHtml(mint)}</code>`,
    ...(priceBits.length ? [priceBits.join(" · ")] : []),
    `Mint authority: <b>${escHtml(tgFlagValue(payload, ["mint_authority"]))}</b>`,
    `Freeze authority: <b>${escHtml(tgFlagValue(payload, ["freeze_authority"]))}</b>`,
    `Liquidity: <b>${escHtml(tgFlagValue(payload, ["liquidity", "thin_liquidity", "low_liquidity", "no_market"]))}</b>`,
    `Pair age: <b>${escHtml(tgFlagValue(payload, ["pair_age", "new_pair", "young_pair"]))}</b>`,
    `24h buys / sells: <b>${escHtml(tgFlagValue(payload, ["trade_balance", "sell_pressure", "sell_skew"]))}</b>`,
    `<a href="${origin}/token/${mint}">Open the live safety terminal →</a>`,
  ];
  return lines.join("\n");
}

const TG_HELP = [
  "<b>moni — Rug-Safe Solana Swap &amp; Global Tools</b>",
  "Paste any Solana token mint to get an instant rug-safety check + Jupiter swap link, or launch our Global Mini App for 197-coin BTC/ETH/USDT/TON swaps, AI &amp; Polymarket tools.",
  "",
  "<b>/check &lt;mint&gt;</b> — full Solana safety card",
  "<b>/tools</b> — open Global Tools &amp; 197-Coin Swap Mini App",
  "<b>/swap [mint]</b> — 197-coin cross-chain swap or Solana mint swap",
  "<b>Inline:</b> type <code>@freshbot37123_bot &lt;mint&gt;</code> in any group",
  "",
  "Checks mint/freeze authority, liquidity, pair age and 24h buy/sell flow. 0.50% transparent fee (0.40% moni + 0.10% Jupiter). Non-custodial.",
].join("\n");

const TG_TOOLS_TEXT = [
  "<b>MoniTools — Global Mini App &amp; 197-Coin Swap</b>",
  "Launch the non-custodial Mini App right inside Telegram:",
  "",
  "• <b>197-Coin Swap</b> — BTC, ETH, USDT, TON, XMR, LTC &amp; more",
  "• <b>Polymarket Calc</b> — implied odds, EV, Kelly &amp; Dutch-book arb",
  "• <b>LLM Cost</b> — 15-model prompt token &amp; cache/batch pricing",
  "• <b>EVM Decoder &amp; Dev Utils</b> — calldata, Keccak-256, JWT, cron",
].join("\n");

const TG_SWAP_TEXT = [
  "<b>moni — Multi-Chain &amp; Solana Non-Custodial Swap</b>",
  "• <b>Global 197-Coin Swap (BTC/ETH/USDT/TON/XMR):</b> launch the Mini App below",
  "• <b>Solana Safety Shield + Jupiter Swap:</b> paste any Solana mint or run <code>/swap &lt;mint&gt;</code>",
].join("\n");

async function tgCall(env, method, payload) {
  const token = String((env && env.TG_BOT_TOKEN) || "").trim();
  if (!token) throw new Error("Telegram bot token is not configured");
  const result = await fetchJson(
    `${TG_API}/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    },
    12000
  );
  if (!result.ok || !result.data || result.data.ok !== true) {
    const description = result.data && result.data.description ? String(result.data.description).slice(0, 200) : `HTTP ${result.status}`;
    throw new Error(`Telegram ${method} failed: ${description}`);
  }
  return result.data.result;
}

async function tgSendMessage(env, chatId, text, extra = {}) {
  return tgCall(env, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...extra,
  });
}

async function tgSendCard(env, chatId, mint, replyToMessageId = null) {
  const payload = await safetyFor(mint, cfgFrom(env));
  const origin = tgOrigin(env);
  const extra = { reply_markup: tgKeyboard(origin, mint, env) };
  if (replyToMessageId) extra.reply_to_message_id = replyToMessageId;
  return tgSendMessage(env, chatId, tgCard(payload, origin), extra);
}

async function handleTgMessage(env, message) {
  const chat = message && message.chat;
  const chatId = chat && chat.id;
  if (chatId === undefined || chatId === null) return;
  const text = String(message.text || "").trim();
  const command = text.match(/^\/([a-zA-Z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);

  if (command) {
    const name = command[1].toLowerCase();
    if (name === "start" || name === "help") {
      await tgSendMessage(env, chatId, TG_HELP, { reply_markup: tgToolsKeyboard(env, chat.type) });
      return;
    }
    if (name === "tools") {
      await tgSendMessage(env, chatId, TG_TOOLS_TEXT, { reply_markup: tgToolsKeyboard(env, chat.type) });
      return;
    }
    if (name === "swap") {
      const mint = tgExtractMint(command[2] || "");
      if (mint) {
        await tgSendCard(env, chatId, mint);
        return;
      }
      await tgSendMessage(env, chatId, TG_SWAP_TEXT, {
        reply_markup: tgToolsKeyboard(env, chat.type, { includeSolanaSwap: true }),
      });
      return;
    }
    if (name === "check") {
      const mint = tgExtractMint(command[2] || "");
      if (!mint) {
        await tgSendMessage(env, chatId, "Usage: <code>/check &lt;Solana mint&gt;</code>");
        return;
      }
      await tgSendCard(env, chatId, mint);
      return;
    }
    await tgSendMessage(env, chatId, TG_HELP, { reply_markup: tgToolsKeyboard(env, chat.type) });
    return;
  }

  const mint = tgExtractMint(text);
  if (mint) {
    const isGroup = chat.type === "group" || chat.type === "supergroup";
    if (isGroup && tgGroupShouldSkip(chatId, mint)) return;
    await tgSendCard(env, chatId, mint, isGroup ? message.message_id : null);
    return;
  }
  // Unknown chatter in a group is ignored; a private DM gets the short guide.
  if (chat.type === "private") {
    await tgSendMessage(env, chatId, TG_HELP, { reply_markup: tgToolsKeyboard(env, chat.type) });
  }
}

async function handleTgInlineQuery(env, query) {
  const origin = tgOrigin(env);
  const mint = tgExtractMint(query && query.query);
  if (!mint) {
    await tgCall(env, "answerInlineQuery", {
      inline_query_id: query.id,
      results: [],
      cache_time: 5,
      switch_pm_text: "Paste a Solana mint to check",
      switch_pm_parameter: "help",
    });
    return;
  }
  const payload = await safetyFor(mint, cfgFrom(env));
  const symbol = tgSymbol(payload);
  const description = `Liquidity ${tgFlagValue(payload, ["liquidity", "thin_liquidity", "low_liquidity", "no_market"])} · Age ${tgFlagValue(payload, ["pair_age", "new_pair", "young_pair"])} · 24h ${tgFlagValue(payload, ["trade_balance", "sell_pressure", "sell_skew"])}`;
  await tgCall(env, "answerInlineQuery", {
    inline_query_id: query.id,
    results: [
      {
        type: "article",
        id: `moni-${mint}`.slice(0, 64),
        title: `${symbol} — ${payload.verdict} · ${payload.score}/100`,
        description: description.slice(0, 120),
        input_message_content: {
          message_text: tgCard(payload, origin),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        },
        reply_markup: tgKeyboard(origin, mint, env),
      },
    ],
    cache_time: 30,
    is_personal: false,
  });
}

async function handleTgWebhook(request, env) {
  if (!env || !String(env.TG_BOT_TOKEN || "").trim()) {
    return fail(503, "tg_not_configured", "Telegram bot is not configured. Set TG_BOT_TOKEN on the Worker.");
  }
  const secret = env.TG_WEBHOOK_SECRET ? String(env.TG_WEBHOOK_SECRET) : "";
  if (secret) {
    const supplied = request.headers.get("x-telegram-bot-api-secret-token") || "";
    if (!safeEqual(supplied, secret)) {
      return fail(401, "tg_unauthorized", "Invalid X-Telegram-Bot-Api-Secret-Token.");
    }
  }
  let update;
  try {
    update = await request.json();
  } catch {
    return fail(400, "invalid_update", "Body must be a Telegram update JSON object.");
  }
  if (!update || typeof update !== "object") {
    return fail(400, "invalid_update", "Body must be a Telegram update JSON object.");
  }
  try {
    if (update.inline_query) {
      await handleTgInlineQuery(env, update.inline_query);
    } else if (update.message) {
      await handleTgMessage(env, update.message);
    }
  } catch {
    // Acknowledge with 200 so Telegram does not retry a deterministic failure
    // in a tight loop. The failure is visible in Worker logs.
    return json({ ok: false, error: "tg_handler_error" }, 200);
  }
  return json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

function tokenMeta(mint) {
  const curated = CURATED_BY_MINT.get(mint);
  if (curated) return { ...curated };
  return { mint, symbol: "MINT", name: "Custom SPL token", decimals: null };
}

function seoFor(mint, origin) {
  if (!mint) {
    return {
      title: "Rug-Safe Solana Swap – Live Token Safety + Instant Jupiter Ultra Quotes | moni",
      description:
        "Swap any Solana SPL token with a live pre-sign safety shield: mint and freeze authority, liquidity, pair age and 24h order flow. Jupiter Ultra routing, a transparent 0.50% integrator fee, non-custodial.",
      canonical: `${origin}/`,
      ogTitle: "Rug-Safe Solana Swap – check the token before you sign",
      ogDescription:
        "Live mint authority, freeze authority, liquidity, pair age and order-flow checks. Instant Jupiter Ultra quotes. 0.50% transparent fee. Non-custodial.",
      ogImage: `${origin}/og/default.svg`,
      extraJsonLd: "",
    };
  }
  const meta = tokenMeta(mint);
  const symbol = meta.symbol;
  const canonical = `${origin}/token/${mint}`;
  const title = `${symbol} Rug Check & Instant Swap — Live Safety Shield | moni`;
  const description = `Check ${symbol} (${mint}) before you swap: live mint and freeze authority, liquidity, pair age and 24h buy/sell flow, then route through Jupiter Ultra. 0.50% transparent fee. Non-custodial.`;
  const ogTitle = `${symbol} rug check — SAFE, CAUTION or HIGH RISK before you swap`;
  const ogDescription = `Live safety terminal for ${symbol}: authority, liquidity, pair age and order flow. One-click Jupiter Ultra swap with a transparent 0.50% fee.`;
  const safeSymbol = escHtml(symbol);
  const safeName = escHtml(meta.name);
  const safeMint = escHtml(mint);
  const safeOrigin = escHtml(origin);
  const safeCanonical = `${safeOrigin}/token/${safeMint}`;
  const safeDescription = escHtml(description);
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: `moni — ${safeSymbol} Rug Check & Swap`,
        url: safeCanonical,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        description: safeDescription,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: [
          `Live ${safeSymbol} mint and freeze authority checks`,
          "DexScreener liquidity, pair age and 24h order-flow checks",
          "Jupiter Ultra swap routing with a transparent 0.50% fee",
        ],
      },
      {
        "@type": "FinancialProduct",
        name: `${safeSymbol} (${safeName})`,
        identifier: safeMint,
        url: safeCanonical,
        description: `Pre-swap safety report and instant swap terminal for the Solana token ${safeSymbol}.`,
        provider: { "@type": "Organization", name: "moni", url: safeOrigin },
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `How does MoniSwap check if ${safeSymbol} is a rug pull?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `MoniSwap reads the ${safeSymbol} (${safeMint}) mint account directly from Solana RPC to verify mint authority, freeze authority, supply, decimals, and Token-2022 hazards, then checks DexScreener for the deepest Solana pool's liquidity, pair age, FDV, and 24h buy/sell order flow before returning a live SAFE, CAUTION, or HIGH RISK verdict.`,
            },
          },
          {
            "@type": "Question",
            name: "Is MoniSwap non-custodial?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. MoniSwap never holds your tokens or private keys. Quotes are built via Jupiter Ultra, signed directly inside your Solana wallet, and submitted straight to Jupiter's execute endpoint.",
            },
          },
          {
            "@type": "Question",
            name: "What is the swap fee?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "MoniSwap charges a transparent 0.50% Jupiter Ultra referral fee only when a swap settles (0.40% net to MoniSwap and 0.10% to Jupiter). There are no listing fees, hidden spread markups, or token gates.",
            },
          },
        ],
      },
    ],
  };
  return {
    title,
    description,
    canonical,
    ogTitle,
    ogDescription,
    ogImage: `${origin}/og/token/${mint}.svg`,
    extraJsonLd: `<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, "\\u003c").replace(/>/g, "\\u003e")}</script>`,
  };
}

function shortMintLabel(raw) {
  const cleaned = String(raw || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 44);
  if (!cleaned) return "SPL";
  if (cleaned.length <= 14) return cleaned;
  return `${cleaned.slice(0, 6)}…${cleaned.slice(-6)}`;
}

function renderOgDefaultSvg() {
  const headline1 = escHtml("Swap Solana Tokens");
  const headline2Prefix = escHtml("Without Stepping on a ");
  const headline2Accent = escHtml("Rug");
  const subhead = escHtml("Live Mint/Freeze & Liquidity Shield · Jupiter Ultra V2");
  const domain = escHtml("swap.monis.dpdns.org");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="MoniSwap Rug-Shield Solana Swap">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07080a"/>
      <stop offset="60%" stop-color="#0b0f14"/>
      <stop offset="100%" stop-color="#0f1512"/>
    </linearGradient>
    <radialGradient id="glow" cx="84%" cy="16%" r="52%">
      <stop offset="0%" stop-color="#c9f26d" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#c9f26d" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#1b222c" stroke-width="1" opacity="0.55"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="36" y="36" width="1128" height="558" rx="22" fill="#0c1015" fill-opacity="0.9" stroke="#222c38" stroke-width="1.5"/>

  <!-- Header bar -->
  <g transform="translate(76, 72)">
    <rect width="54" height="54" rx="14" fill="#10161d" stroke="#293645" stroke-width="1.5"/>
    <path d="M27 10 41 15.5v10.2c0 8.6-5.8 15-14 18.5-8.2-3.5-14-9.9-14-18.5V15.5Z" fill="none" stroke="#c9f26d" stroke-width="2.6"/>
    <path d="m19.5 27.8 5.1 5.1 10.4-11.2" fill="none" stroke="#c9f26d" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="72" y="25" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="26" font-weight="700" letter-spacing="-0.02em">MoniSwap</text>
    <text x="72" y="47" fill="#8b9aab" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" letter-spacing="0.08em">RUG-SHIELD SOLANA TERMINAL</text>
  </g>
  <g transform="translate(866, 80)">
    <rect width="258" height="38" rx="19" fill="#131c14" stroke="#c9f26d" stroke-opacity="0.55" stroke-width="1.5"/>
    <circle cx="22" cy="19" r="5" fill="#c9f26d"/>
    <text x="38" y="24" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" font-weight="600" letter-spacing="0.06em">JUPITER ULTRA V2</text>
  </g>

  <!-- Hero -->
  <text x="76" y="226" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="60" font-weight="800" letter-spacing="-0.03em">${headline1}</text>
  <text x="76" y="298" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="60" font-weight="800" letter-spacing="-0.03em">${headline2Prefix}<tspan fill="#c9f26d">${headline2Accent}</tspan></text>
  <text x="76" y="352" fill="#9fb0c3" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="25" font-weight="500">${subhead}</text>

  <!-- Metric cards -->
  <g transform="translate(76, 396)">
    <rect width="330" height="106" rx="14" fill="#10151d" stroke="#222d3a" stroke-width="1.5"/>
    <text x="22" y="34" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="13" font-weight="600" letter-spacing="0.1em">AUTHORITY AUDIT</text>
    <text x="22" y="66" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="21" font-weight="700">Mint &amp; Freeze Shield</text>
    <text x="22" y="90" fill="#8b9aab" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="14">Live Solana RPC &amp; Token-2022 checks</text>
  </g>
  <g transform="translate(435, 396)">
    <rect width="330" height="106" rx="14" fill="#10151d" stroke="#222d3a" stroke-width="1.5"/>
    <text x="22" y="34" fill="#69e6b4" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="13" font-weight="600" letter-spacing="0.1em">MARKET TELEMETRY</text>
    <text x="22" y="66" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="21" font-weight="700">Liquidity &amp; Order Flow</text>
    <text x="22" y="90" fill="#8b9aab" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="14">Pool depth, pair age &amp; 24h buy/sell skew</text>
  </g>
  <g transform="translate(794, 396)">
    <rect width="330" height="106" rx="14" fill="#10151d" stroke="#222d3a" stroke-width="1.5"/>
    <text x="22" y="34" fill="#8fb4ff" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="13" font-weight="600" letter-spacing="0.1em">EXECUTION</text>
    <text x="22" y="66" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="21" font-weight="700">Non-Custodial · 0.50%</text>
    <text x="22" y="90" fill="#8b9aab" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="14">Sign in your own wallet · Zero KYC</text>
  </g>

  <!-- Footer -->
  <line x1="76" y1="532" x2="1124" y2="532" stroke="#1e2733" stroke-width="1"/>
  <text x="76" y="566" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="20" font-weight="600">${domain}</text>
  <text x="1124" y="566" text-anchor="end" fill="#8b9aab" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="15" letter-spacing="0.08em">SAFE · CAUTION · HIGH RISK</text>
</svg>`;
}

function renderOgTokenSvg(rawMint) {
  const cleaned = String(rawMint || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 44);
  const validPubkey = isPubkey(cleaned);
  const curated = validPubkey ? CURATED_BY_MINT.get(cleaned) : null;
  const isBlueChip = validPubkey && BLUE_CHIPS.has(cleaned);
  const shortMint = shortMintLabel(cleaned);

  const symbolText = curated ? curated.symbol : (validPubkey ? shortMint : "SPL");
  const nameText = curated ? curated.name : (validPubkey ? "Custom Solana SPL Token" : "Solana SPL Token");
  const badgeLabel = isBlueChip ? "BLUE-CHIP VERIFIED SHIELD" : "LIVE RUG-CHECK SHIELD";
  const badgeAccent = isBlueChip ? "#c9f26d" : "#f2b45c";
  const badgeBg = isBlueChip ? "#131e14" : "#21190e";
  const subtitle = "Pre-Swap Mint, Freeze & Liquidity Verification · Jupiter Ultra V2";
  const footerUrl = cleaned ? `swap.monis.dpdns.org/token/${cleaned}` : "swap.monis.dpdns.org";
  const footerUrlDisplay = footerUrl.length > 74 ? `${footerUrl.slice(0, 71)}…` : footerUrl;

  const symbolSize = symbolText.length > 10 ? 52 : 68;
  const safeSymbol = escHtml(symbolText);
  const safeName = escHtml(nameText);
  const safeShortMint = escHtml(shortMint);
  const safeBadge = escHtml(badgeLabel);
  const safeSubtitle = escHtml(subtitle);
  const safeFooterUrl = escHtml(footerUrlDisplay);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${safeSymbol} Rug Check &amp; Swap — MoniSwap">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07080a"/>
      <stop offset="58%" stop-color="#0b1016"/>
      <stop offset="100%" stop-color="#0e1412"/>
    </linearGradient>
    <radialGradient id="glow" cx="82%" cy="18%" r="50%">
      <stop offset="0%" stop-color="${badgeAccent}" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="${badgeAccent}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#1b222c" stroke-width="1" opacity="0.55"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="36" y="36" width="1128" height="558" rx="22" fill="#0c1015" fill-opacity="0.92" stroke="#222c38" stroke-width="1.5"/>

  <!-- Header bar -->
  <g transform="translate(76, 72)">
    <rect width="52" height="52" rx="13" fill="#10161d" stroke="#293645" stroke-width="1.5"/>
    <path d="M26 9.5 39.5 14.8v9.9c0 8.4-5.6 14.7-13.5 18.1-7.9-3.4-13.5-9.7-13.5-18.1v-9.9Z" fill="none" stroke="#c9f26d" stroke-width="2.5"/>
    <path d="m18.8 26.8 4.9 4.9 10-10.8" fill="none" stroke="#c9f26d" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="68" y="24" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="25" font-weight="700" letter-spacing="-0.02em">MoniSwap</text>
    <text x="68" y="45" fill="#8b9aab" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="13" letter-spacing="0.08em">SOLANA RUG-CHECK &amp; SWAP</text>
  </g>

  <!-- Shield Badge -->
  <g transform="translate(778, 78)">
    <rect width="346" height="40" rx="20" fill="${badgeBg}" stroke="${badgeAccent}" stroke-opacity="0.7" stroke-width="1.5"/>
    <circle cx="24" cy="20" r="5.5" fill="${badgeAccent}"/>
    <text x="42" y="25" fill="${badgeAccent}" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" font-weight="700" letter-spacing="0.07em">${safeBadge}</text>
  </g>

  <!-- Token Identity -->
  <text x="76" y="230" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="${symbolSize}" font-weight="800" letter-spacing="-0.03em">${safeSymbol}</text>
  <text x="76" y="282" fill="#b7c6d8" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="30" font-weight="600">${safeName}</text>

  <!-- Shortened Mint Pill -->
  <g transform="translate(76, 304)">
    <rect width="356" height="40" rx="10" fill="#111821" stroke="#273444" stroke-width="1.2"/>
    <text x="16" y="25" fill="#8b9aab" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" font-weight="600">MINT</text>
    <text x="74" y="25" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="16" font-weight="600">${safeShortMint}</text>
  </g>

  <!-- Subtitle -->
  <text x="76" y="388" fill="#9fb0c3" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="23" font-weight="500">${safeSubtitle}</text>

  <!-- Verification Strip -->
  <g transform="translate(76, 418)">
    <rect width="330" height="84" rx="12" fill="#10151d" stroke="#222d3a" stroke-width="1.3"/>
    <text x="20" y="32" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12.5" font-weight="600" letter-spacing="0.09em">01 · MINT AUTHORITY</text>
    <text x="20" y="61" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="18" font-weight="600">Live On-Chain Check</text>
  </g>
  <g transform="translate(435, 418)">
    <rect width="330" height="84" rx="12" fill="#10151d" stroke="#222d3a" stroke-width="1.3"/>
    <text x="20" y="32" fill="#69e6b4" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12.5" font-weight="600" letter-spacing="0.09em">02 · FREEZE &amp; TOKEN-2022</text>
    <text x="20" y="61" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="18" font-weight="600">Honeypot &amp; Extension Scan</text>
  </g>
  <g transform="translate(794, 418)">
    <rect width="330" height="84" rx="12" fill="#10151d" stroke="#222d3a" stroke-width="1.3"/>
    <text x="20" y="32" fill="#8fb4ff" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12.5" font-weight="600" letter-spacing="0.09em">03 · POOL &amp; ROUTING</text>
    <text x="20" y="61" fill="#e8eef6" font-family="ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif" font-size="18" font-weight="600">Liquidity · Jupiter Ultra V2</text>
  </g>

  <!-- Footer -->
  <line x1="76" y1="532" x2="1124" y2="532" stroke="#1e2733" stroke-width="1"/>
  <text x="76" y="566" fill="#c9f26d" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="17" font-weight="600">${safeFooterUrl}</text>
  <text x="1124" y="566" text-anchor="end" fill="#8b9aab" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" letter-spacing="0.06em">NON-CUSTODIAL · 0.50% FEE</text>
</svg>`;
}

function quickCheckLinks(activeMint = "") {
  return QUICK_CHECK_SYMBOLS.map((sym) => CURATED_BY_SYMBOL.get(sym))
    .filter(Boolean)
    .map((token) => {
      const current = token.mint === activeMint ? ' aria-current="page"' : "";
      return `<a href="/token/${escHtml(token.mint)}"${current} title="Rug-check ${escHtml(token.name)} (${escHtml(token.symbol)})">${escHtml(token.symbol)}</a>`;
    })
    .join("");
}

function popularLinks(activeMint = "") {
  return CURATED_TOKENS.map((token) => {
    const current = token.mint === activeMint ? ' aria-current="page"' : "";
    return `<a href="/token/${escHtml(token.mint)}"${current} title="Check ${escHtml(token.name)} (${escHtml(token.symbol)}) before you swap">${escHtml(token.symbol)}</a>`;
  }).join("");
}

function renderPage(request, env, options = {}) {
  const cfg = cfgFrom(env);
  const origin = originFrom(request, env);
  const url = new URL(request.url);
  const outRaw = options.out || url.searchParams.get("out") || "";
  const inRaw = url.searchParams.get("in") || "";
  const amountRaw = (url.searchParams.get("amount") || "").trim();
  const out = isPubkey(outRaw) ? outRaw : "";
  const input = isPubkey(inRaw) ? inRaw : "";
  const amount = /^\d{1,12}(\.\d{1,12})?$/.test(amountRaw) && Number(amountRaw) > 0 ? amountRaw : "";
  const initial = {
    out: out || null,
    in: input || null,
    amount: amount || null,
    outMeta: out ? tokenMeta(out) : null,
    inMeta: input ? tokenMeta(input) : null,
  };
  const config = {
    origin,
    version: VERSION,
    feeBps: REFERRAL_FEE_BPS,
    netBps: 40,
    referralConfigured: Boolean(cfg.referralAccount),
    referralAccount: cfg.referralAccount || null,
    program: PROGRAM_ID,
    project: ULTRA_PROJECT,
    initial,
  };
  const safe = JSON.stringify(config).replace(/</g, "\\u003c");
  const seo = seoFor(out, origin);
  const replacements = [
    ["__MONI_CONFIG__", safe],
    ["__ORIGIN__", escHtml(origin)],
    ["__SEO_TITLE__", escHtml(seo.title)],
    ["__SEO_DESC__", escHtml(seo.description)],
    ["__SEO_CANONICAL__", escHtml(seo.canonical)],
    ["__SEO_OG_TITLE__", escHtml(seo.ogTitle)],
    ["__SEO_OG_DESC__", escHtml(seo.ogDescription)],
    ["__SEO_OG_IMAGE__", escHtml(seo.ogImage)],
    ["<!--__SEO_JSONLD__-->", seo.extraJsonLd],
    ["__QUICK_LINKS__", quickCheckLinks(out)],
    ["__POPULAR_LINKS__", popularLinks(out)],
  ];
  let html = PAGE_HTML;
  for (const [placeholder, value] of replacements) html = html.replaceAll(placeholder, () => value);
  return html;
}

function robots(origin) {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}

function sitemap(origin) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    `<url><loc>${origin}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
    ...CURATED_TOKENS.map(
      (token) =>
        `<url><loc>${origin}/token/${token.mint}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${urls.join("\n  ")}\n</urlset>\n`;
}

function curatedTokenFeedRecord(token, baseOrigin, pubDateIso) {
  const tokenUrl = `${baseOrigin}/token/${token.mint}`;
  const isBlueChip = BLUE_CHIPS.has(token.mint);
  const shieldTier = isBlueChip ? "Blue-Chip Verified Shield" : "Live Rug-Check Shield";
  const title = `${token.symbol} (${token.name}) — Solana Pre-Swap Rug-Shield & Jupiter Ultra V2`;
  const summary = `${token.symbol} (${token.name}, mint ${token.mint}, ${token.decimals} decimals) — ${shieldTier}. Non-custodial Jupiter Ultra V2 Solana swap with pre-sign mint authority, freeze authority, and DexScreener liquidity checks. Transparent 0.50% referral fee; keys never leave your wallet.`;
  const tags = ["solana", "rug-shield", "jupiter-ultra-v2", String(token.symbol).toLowerCase()];
  if (isBlueChip) tags.push("blue-chip");
  return {
    id: tokenUrl,
    url: tokenUrl,
    title,
    summary,
    content_text: summary,
    date_published: pubDateIso,
    tags,
    symbol: token.symbol,
    name: token.name,
    mint: token.mint,
    decimals: token.decimals,
    isBlueChip,
  };
}

function renderRssFeed(origin, tokens = CURATED_TOKENS, now = new Date()) {
  const baseOrigin = String(origin || SWAP_ORIGIN).replace(/\/+$/, "");
  const pubDate = now.toUTCString();
  const pubDateIso = now.toISOString();
  const itemsXml = tokens
    .map((token) => {
      const item = curatedTokenFeedRecord(token, baseOrigin, pubDateIso);
      const categories = [
        "<category>Solana</category>",
        "<category>Rug-Shield</category>",
        `<category>${escXml(item.symbol)}</category>`,
        ...(item.isBlueChip ? ["<category>Blue-Chip</category>"] : []),
      ].join("\n      ");
      return [
        "    <item>",
        `      <title>${escXml(item.title)}</title>`,
        `      <link>${escXml(item.url)}</link>`,
        `      <guid isPermaLink="true">${escXml(item.url)}</guid>`,
        `      <description>${escXml(item.summary)}</description>`,
        `      <pubDate>${escXml(pubDate)}</pubDate>`,
        `      ${categories}`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>moni swap — Curated Verified Solana SPL Tokens &amp; Pre-Swap Rug-Shield</title>",
    `    <link>${escXml(`${baseOrigin}/`)}</link>`,
    "    <description>50 curated verified Solana mainnet SPL tokens with non-custodial Jupiter Ultra V2 pre-swap Rug-Shield verification (mint authority, freeze authority, and liquidity checks).</description>",
    "    <language>en-us</language>",
    `    <lastBuildDate>${escXml(pubDate)}</lastBuildDate>`,
    "    <ttl>5</ttl>",
    `    <atom:link href="${escXml(`${baseOrigin}/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
    itemsXml,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

function renderJsonFeed(origin, tokens = CURATED_TOKENS, now = new Date()) {
  const baseOrigin = String(origin || SWAP_ORIGIN).replace(/\/+$/, "");
  const pubDateIso = now.toISOString();
  return {
    version: "https://jsonfeed.org/version/1.1",
    title: "moni swap — Curated Verified Solana SPL Tokens & Pre-Swap Rug-Shield",
    home_page_url: `${baseOrigin}/`,
    feed_url: `${baseOrigin}/feed.json`,
    description:
      "50 curated verified Solana mainnet SPL tokens with non-custodial Jupiter Ultra V2 pre-swap Rug-Shield verification (mint authority, freeze authority, and liquidity checks).",
    icon: `${baseOrigin}/favicon.svg`,
    favicon: `${baseOrigin}/favicon.svg`,
    language: "en-US",
    authors: [{ name: "moni", url: `${baseOrigin}/` }],
    items: tokens.map((token) => {
      const item = curatedTokenFeedRecord(token, baseOrigin, pubDateIso);
      return {
        id: item.id,
        url: item.url,
        title: item.title,
        summary: item.summary,
        content_text: item.content_text,
        date_published: item.date_published,
        tags: item.tags,
        _moni: {
          symbol: item.symbol,
          name: item.name,
          mint: item.mint,
          decimals: item.decimals,
          blueChip: item.isBlueChip,
          nonCustodial: true,
          feeBps: REFERRAL_FEE_BPS,
        },
      };
    }),
  };
}

function manifest(origin) {
  return {
    name: "moni — Rug-Safe Solana Swap",
    short_name: "moni swap",
    description: "Instant Solana swaps with a live pre-sign safety shield.",
    start_url: `${origin}/`,
    display: "standalone",
    background_color: "#07080a",
    theme_color: "#07080a",
    icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}

function notFound(request) {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) {
    return fail(404, "not_found", "No such API route.");
  }
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found — moni swap</title><style>body{background:#07080a;color:#ece9e2;font:16px/1.6 ui-sans-serif,system-ui;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#c9f26d}</style></head><body><div><p>404</p><h1>That route does not exist.</h1><p><a href="/">Back to the swap terminal</a></p></div></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", ...SECURITY_HEADERS } }
  );
}

function tokenNotFound(raw) {
  const shown = escHtml(String(raw || "").slice(0, 64));
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invalid Solana mint — moni swap</title><meta name="robots" content="noindex"><style>body{background:#07080a;color:#ece9e2;font:16px/1.6 ui-sans-serif,system-ui;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#c9f26d}code{color:#f3b45f}</style></head><body><div><p>404</p><h1>That is not a Solana mint.</h1><p><code>${shown}</code> is not a valid base58 Solana mint address.</p><p><a href="/">Back to the swap terminal</a></p></div></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SECURITY_HEADERS } }
  );
}

/* ------------------------------------------------------------------ */
/* MCP (JSON-RPC 2.0, Streamable HTTP)                                 */
/* ------------------------------------------------------------------ */

const MCP_SERVER_ID = "io.github.adityawirawan002/solana-rug-swap";
const MCP_NPM_PACKAGE = "@moni73/solana-rug-swap-mcp";
const MCP_REGISTRY_URL =
  "https://registry.modelcontextprotocol.io/v0.1/servers/io.github.adityawirawan002%2Fsolana-rug-swap/versions/latest";

const MCP_TOOLS = [
  {
    name: "solana_rug_check",
    description:
      "Live on-chain Solana RPC + DexScreener Rug Shield check for any SPL token mint (or curated symbol like SOL, USDC, BONK, WIF, JUP). Inspects mint authority, freeze authority, Token-2022 permanent delegate / transfer fee, liquidity, 24h volume, FDV, pair age, 24h buy/sell balance, and returns verdict (SAFE / CAUTION / HIGH_RISK) plus 0-100 score.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      required: ["mint"],
      properties: {
        mint: {
          type: "string",
          description: "Solana SPL token mint address (base58) or curated symbol (e.g. SOL, USDC, BONK, WIF, JUP).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "solana_swap_quote",
    description:
      "Live Jupiter Ultra V2 swap quote and unsigned transaction builder with transparent 0.50% (50 bps gross / 40 bps net) non-custodial referral routing. Supply either atomic `amount` or human-readable `amountUi`, plus optional `taker` Solana pubkey to receive an unsigned base64 `transaction` and `requestId` ready for local wallet signing and POST /api/execute.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      required: ["inputMint", "outputMint"],
      properties: {
        inputMint: {
          type: "string",
          description: "Input SPL mint address (base58) or curated symbol (e.g. SOL, USDC).",
        },
        outputMint: {
          type: "string",
          description: "Output SPL mint address (base58) or curated symbol (e.g. USDC, JUP, BONK).",
        },
        amount: {
          type: "string",
          description: "Input amount in atomic integer units (e.g. '100000000' for 0.1 SOL). Provide either amount or amountUi.",
        },
        amountUi: {
          type: "number",
          exclusiveMinimum: 0,
          description: "Human-readable input token amount (e.g. 0.1 for 0.1 SOL or 50 for 50 USDC). Provide either amountUi or amount.",
        },
        taker: {
          type: "string",
          description: "Optional Solana wallet public key. When provided, returns an unsigned base64 transaction and requestId for local signing.",
        },
        slippageBps: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          description: "Optional slippage tolerance in basis points (0-10000).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "solana_safe_swap_plan",
    description:
      "Atomic pre-trade Rug Shield audit on outputMint + Jupiter Ultra V2 swap quote in one call. Automatically flags HIGH_RISK / DANGER tokens before signing and returns an unsigned base64 transaction when `taker` is supplied.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      required: ["inputMint", "outputMint", "amountUi"],
      properties: {
        inputMint: {
          type: "string",
          description: "Input SPL mint address (base58) or curated symbol (e.g. SOL, USDC).",
        },
        outputMint: {
          type: "string",
          description: "Output SPL mint address (base58) or curated symbol to audit and quote.",
        },
        amountUi: {
          type: "number",
          exclusiveMinimum: 0,
          description: "Human-readable input token amount (e.g. 0.25 for 0.25 SOL).",
        },
        taker: {
          type: "string",
          description: "Optional Solana wallet public key to build an unsigned base64 transaction + requestId.",
        },
        slippageBps: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          description: "Optional slippage tolerance in basis points (0-10000).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "solana_popular_tokens",
    description:
      "Return verified Solana SPL token mints (SOL, USDC, USDT, JUP, BONK, WIF, PYTH, JTO, RAY, POPCAT and more) together with live swap.monis.dpdns.org referral fee and service health status.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional case-insensitive symbol, name, or mint substring filter.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Optional maximum number of curated tokens to return (default all 25).",
        },
      },
      additionalProperties: false,
    },
  },
];

function mcpOk(id, result) {
  return { jsonrpc: "2.0", id: id === undefined ? null : id, result };
}

function mcpErr(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: "2.0", id: id === undefined ? null : id, error };
}

function mcpToolResult(payload, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    isError: Boolean(isError),
  };
}

function summarizeRoutePlan(routePlan) {
  if (!Array.isArray(routePlan)) return [];
  return routePlan.map((hop) => {
    const info = (hop && hop.swapInfo) || {};
    return {
      label: info.label || null,
      ammKey: info.ammKey || null,
      percent: hop && hop.percent !== undefined ? hop.percent : null,
      inputMint: info.inputMint || null,
      outputMint: info.outputMint || null,
      inAmount: info.inAmount || null,
      outAmount: info.outAmount || null,
    };
  });
}

function formatMcpQuote(payload, { inputMint, outputMint, inDecimals, outDecimals, taker, origin, cfg }) {
  const inAmount = payload.inAmount ? String(payload.inAmount) : null;
  const outAmount = payload.outAmount ? String(payload.outAmount) : null;
  const inAmountUi = inAmount && Number.isInteger(inDecimals) ? atomicToUi(inAmount, inDecimals) : null;
  const outAmountUi = outAmount && Number.isInteger(outDecimals) ? atomicToUi(outAmount, outDecimals) : null;
  const ref = (payload.moni && payload.moni.referral) || {};
  const terminalParams = new URLSearchParams({ in: inputMint });
  if (inAmountUi) terminalParams.set("amount", inAmountUi);
  return {
    ok: true,
    nonCustodial: true,
    inputMint,
    outputMint,
    inAmount,
    outAmount,
    inAmountUi,
    outAmountUi,
    otherAmountThreshold: payload.otherAmountThreshold ? String(payload.otherAmountThreshold) : null,
    priceImpactPct: payload.priceImpactPct !== undefined ? payload.priceImpactPct : null,
    slippageBps: payload.slippageBps !== undefined ? payload.slippageBps : null,
    swapType: payload.swapType || null,
    router: payload.router || null,
    routePlan: summarizeRoutePlan(payload.routePlan),
    requestId: payload.requestId || null,
    transaction: payload.transaction || null,
    readyToSign: Boolean(taker && payload.transaction && payload.requestId && !payload.error),
    orderError: (payload.moni && payload.moni.orderError) || null,
    feeDisclosure: {
      feeBps: REFERRAL_FEE_BPS,
      netBps: 40,
      jupiterShareBps: 10,
      feePct: "0.50%",
      referralAccount: cfg.referralAccount || null,
      referralConfigured: Boolean(ref.configured),
      referralApplied: Boolean(ref.applied),
      fallbackReason: ref.fallbackReason || null,
      disclosure:
        "100% non-custodial Jupiter Ultra V2 swap. Transparent 0.50% referral fee (50 bps gross: 40 bps moni-swap + 10 bps Jupiter) embedded in the quote. Sign the returned unsigned base64 transaction locally with your wallet and submit to POST /api/execute.",
    },
    executeEndpoint: `${origin}/api/execute`,
    swapTerminalUrl: `${origin}/token/${outputMint}?${terminalParams.toString()}`,
    moni: payload.moni || null,
  };
}

function buildRiskGate(safety) {
  const highRiskFlags = Array.isArray(safety.flags)
    ? safety.flags.filter((f) => f && f.level === "high").map((f) => `${f.label}: ${f.value}`)
    : [];
  const cautionFlags = Array.isArray(safety.flags)
    ? safety.flags.filter((f) => f && f.level === "caution").map((f) => `${f.label}: ${f.value}`)
    : [];
  const verdictNorm = String(safety.verdict || "").toUpperCase().replace(/\s+/g, "_");
  const isDanger = verdictNorm === "HIGH_RISK" || (Number.isFinite(safety.score) && safety.score < 50);
  const isCaution = !isDanger && verdictNorm === "CAUTION";
  return {
    riskStatus: isDanger ? "DANGER" : isCaution ? "CAUTION" : "SAFE",
    verdict: safety.verdict,
    score: safety.score,
    safeToSign: !isDanger,
    recommendation: isDanger
      ? "DO_NOT_SIGN_WITHOUT_MANUAL_REVIEW"
      : isCaution
      ? "REVIEW_CAUTION_FLAGS_BEFORE_SIGNING"
      : "PROCEED_WITH_STANDARD_SLIPPAGE_CHECK",
    warning: isDanger
      ? `DANGER: Output token failed Rug Shield (${safety.verdict}, score ${safety.score}/100). Flags: ${highRiskFlags.join("; ") || "high-risk indicators detected"}. Do not sign without manual verification.`
      : isCaution
      ? `CAUTION: Output token has ${cautionFlags.length} caution flag(s) (score ${safety.score}/100): ${cautionFlags.join("; ")}.`
      : null,
    highRiskFlags,
    cautionFlags,
  };
}

async function resolveQuoteParamsFromMcp(args, cfg, { requireAmountUi = false } = {}) {
  const inRes = resolveMintInput(args.inputMint);
  if (!inRes) return { err: "inputMint must be a valid Solana mint address or curated symbol (e.g. SOL, USDC)." };
  const outRes = resolveMintInput(args.outputMint);
  if (!outRes) return { err: "outputMint must be a valid Solana mint address or curated symbol (e.g. USDC, BONK)." };
  if (inRes.mint === outRes.mint) return { err: "inputMint and outputMint must differ." };

  let taker = null;
  if (args.taker !== undefined && args.taker !== null && String(args.taker).trim() !== "") {
    taker = String(args.taker).trim();
    if (!isPubkey(taker)) return { err: "taker must be a valid Solana public key." };
  }

  let slippageBps = null;
  if (args.slippageBps !== undefined && args.slippageBps !== null) {
    const raw = String(args.slippageBps).trim();
    if (!/^\d{1,5}$/.test(raw) || Number(raw) > 10000) {
      return { err: "slippageBps must be an integer between 0 and 10000." };
    }
    slippageBps = Number(raw);
  }

  let amountStr = null;
  let inDecimals = inRes.curated ? inRes.curated.decimals : null;
  const outDecimals = outRes.curated ? outRes.curated.decimals : null;

  if (!requireAmountUi && args.amount !== undefined && args.amount !== null && String(args.amount).trim() !== "") {
    const raw = String(args.amount).trim();
    if (!/^\d{1,18}$/.test(raw)) {
      return { err: "amount must be a positive integer string in atomic units (no decimals)." };
    }
    const big = BigInt(raw);
    if (big <= 0n || big > 10n ** 18n) {
      return { err: "amount must be between 1 and 10^18 atomic units." };
    }
    amountStr = big.toString();
  } else if (args.amountUi !== undefined && args.amountUi !== null && String(args.amountUi).trim() !== "") {
    if (inDecimals === null) {
      inDecimals = await resolveDecimals(inRes.mint, cfg);
    }
    if (!Number.isInteger(inDecimals)) {
      return { err: "Could not resolve decimals for inputMint. Pass atomic integer `amount` instead." };
    }
    amountStr = uiToAtomic(args.amountUi, inDecimals);
    if (!amountStr) {
      return { err: "amountUi must be a positive finite number within 1..10^18 atomic units." };
    }
  } else {
    return {
      err: requireAmountUi
        ? "amountUi is required and must be a positive number."
        : "Provide either `amount` (atomic integer units) or `amountUi` (human-readable units).",
    };
  }

  return {
    inputMint: inRes.mint,
    outputMint: outRes.mint,
    amountStr,
    inDecimals,
    outDecimals,
    taker,
    slippageBps,
  };
}

async function mcpHandle(message, request, env, cfg) {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return mcpErr(null, -32600, "Invalid Request");
  }
  const { id, method, params = {} } = message;
  if (typeof method !== "string") {
    return mcpErr(id ?? null, -32600, "Invalid Request: method must be a string.");
  }

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    return mcpOk(id ?? null, {
      protocolVersion: "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "solana-rug-swap", version: VERSION },
      instructions:
        "Moni Swap provides live Solana Rug-Shield token safety audits (solana_rug_check), Jupiter Ultra V2 quotes & unsigned swap transactions with transparent 0.50% referral routing (solana_swap_quote), atomic safety+quote planning (solana_safe_swap_plan), and verified Solana token metadata + live status (solana_popular_tokens). All swaps are 100% non-custodial.",
    });
  }

  if (method === "ping") return mcpOk(id ?? null, {});
  if (method === "tools/list") return mcpOk(id ?? null, { tools: MCP_TOOLS });

  if (method === "tools/call") {
    const name = params && typeof params.name === "string" ? params.name : "";
    const args = params && params.arguments && typeof params.arguments === "object" ? params.arguments : {};
    const origin = originFrom(request, env);

    if (name === "solana_rug_check") {
      if (!allowIp(request, cfg, "safety", 60, 60000)) {
        return mcpOk(id ?? null, mcpToolResult({ ok: false, code: "rate_limited", error: "Too many safety checks. Try again in a minute." }, true));
      }
      const resolved = resolveMintInput(args.mint);
      if (!resolved) {
        return mcpErr(id ?? null, -32602, "mint must be a valid Solana SPL mint address or curated symbol.");
      }
      const payload = await safetyFor(resolved.mint, cfg);
      return mcpOk(
        id ?? null,
        mcpToolResult({
          ok: true,
          ...payload,
          swapTerminalUrl: `${origin}/token/${resolved.mint}`,
        })
      );
    }

    if (name === "solana_swap_quote") {
      if (!allowIp(request, cfg, "quote", 30, 60000)) {
        return mcpOk(id ?? null, mcpToolResult({ ok: false, code: "rate_limited", error: "Too many quote requests. Try again in a minute." }, true));
      }
      const parsed = await resolveQuoteParamsFromMcp(args, cfg, { requireAmountUi: false });
      if (parsed.err) return mcpErr(id ?? null, -32602, parsed.err);

      const res = await executeQuoteOrder(
        {
          inputMint: parsed.inputMint,
          outputMint: parsed.outputMint,
          amount: parsed.amountStr,
          taker: parsed.taker,
          slippageBps: parsed.slippageBps,
        },
        cfg
      );
      if (!res.ok) {
        return mcpOk(
          id ?? null,
          mcpToolResult({ ok: false, code: res.code, error: res.message, ...(res.extra || {}) }, true)
        );
      }
      const outDecimals = parsed.outDecimals ?? (await resolveDecimals(parsed.outputMint, cfg));
      return mcpOk(
        id ?? null,
        mcpToolResult(
          formatMcpQuote(res.payload, {
            inputMint: parsed.inputMint,
            outputMint: parsed.outputMint,
            inDecimals: parsed.inDecimals,
            outDecimals,
            taker: parsed.taker,
            origin,
            cfg,
          })
        )
      );
    }

    if (name === "solana_safe_swap_plan") {
      if (!allowIp(request, cfg, "quote", 30, 60000)) {
        return mcpOk(id ?? null, mcpToolResult({ ok: false, code: "rate_limited", error: "Too many quote requests. Try again in a minute." }, true));
      }
      const parsed = await resolveQuoteParamsFromMcp(args, cfg, { requireAmountUi: true });
      if (parsed.err) return mcpErr(id ?? null, -32602, parsed.err);

      const [safety, quoteRes] = await Promise.all([
        safetyFor(parsed.outputMint, cfg),
        executeQuoteOrder(
          {
            inputMint: parsed.inputMint,
            outputMint: parsed.outputMint,
            amount: parsed.amountStr,
            taker: parsed.taker,
            slippageBps: parsed.slippageBps,
          },
          cfg
        ),
      ]);

      const riskGate = buildRiskGate(safety);
      const outDecimals =
        parsed.outDecimals ??
        (safety && safety.mint && Number.isInteger(safety.mint.decimals) ? safety.mint.decimals : null);
      const quote = quoteRes.ok
        ? formatMcpQuote(quoteRes.payload, {
            inputMint: parsed.inputMint,
            outputMint: parsed.outputMint,
            inDecimals: parsed.inDecimals,
            outDecimals,
            taker: parsed.taker,
            origin,
            cfg,
          })
        : null;
      const quoteError = quoteRes.ok ? null : { code: quoteRes.code, error: quoteRes.message, ...(quoteRes.extra || {}) };

      return mcpOk(
        id ?? null,
        mcpToolResult({
          ok: true,
          nonCustodial: true,
          riskGate,
          rugCheck: safety,
          quote,
          quoteError,
          feeDisclosure: {
            feeBps: REFERRAL_FEE_BPS,
            netBps: 40,
            jupiterShareBps: 10,
            feePct: "0.50%",
            referralAccount: cfg.referralAccount || null,
            referralApplied: Boolean(quote && quote.feeDisclosure && quote.feeDisclosure.referralApplied),
            disclosure:
              "100% non-custodial Jupiter Ultra V2 swap with pre-trade Rug Shield audit. Transparent 0.50% referral fee (50 bps gross: 40 bps moni-swap + 10 bps Jupiter).",
          },
          executeEndpoint: `${origin}/api/execute`,
          swapTerminalUrl:
            (quote && quote.swapTerminalUrl) || `${origin}/token/${parsed.outputMint}?in=${parsed.inputMint}`,
        })
      );
    }

    if (name === "solana_popular_tokens") {
      const q = args.query ? String(args.query).trim().toLowerCase() : "";
      const limitRaw = args.limit !== undefined && args.limit !== null ? Number(args.limit) : CURATED_TOKENS.length;
      const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(CURATED_TOKENS.length, Math.floor(limitRaw))) : CURATED_TOKENS.length;
      const filtered = q
        ? CURATED_TOKENS.filter(
            (t) =>
              t.symbol.toLowerCase().includes(q) ||
              t.name.toLowerCase().includes(q) ||
              t.mint.toLowerCase().includes(q)
          )
        : CURATED_TOKENS;
      const tokens = filtered.slice(0, limit).map((t) => ({
        symbol: t.symbol,
        name: t.name,
        mint: t.mint,
        decimals: t.decimals,
        terminalUrl: `${origin}/token/${t.mint}`,
      }));
      return mcpOk(
        id ?? null,
        mcpToolResult({
          ok: true,
          count: tokens.length,
          totalCurated: CURATED_TOKENS.length,
          tokens,
          service: {
            name: "moni-swap",
            mcpServer: MCP_SERVER_ID,
            npmPackage: MCP_NPM_PACKAGE,
            version: VERSION,
            origin,
            mcpEndpoint: `${origin}/mcp`,
            healthEndpoint: `${origin}/api/health`,
            executeEndpoint: `${origin}/api/execute`,
            now: new Date().toISOString(),
          },
          referral: {
            configured: Boolean(cfg.referralAccount),
            account: cfg.referralAccount || null,
            feeBps: REFERRAL_FEE_BPS,
            netBps: 40,
            feePct: "0.50%",
            program: PROGRAM_ID,
            project: ULTRA_PROJECT,
            nonCustodial: true,
          },
          upstream: {
            jupiter: cfg.jupBase,
            rpc: cfg.rpc.replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
            dexscreener: cfg.dsBase.replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
          },
        })
      );
    }

    return mcpErr(id ?? null, -32602, `Unknown tool: ${name}`);
  }

  return mcpErr(id ?? null, -32601, `Method not found: ${method}`);
}

async function isRootJsonRpcPost(request) {
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("application/json")) return true;
  try {
    const raw = (await request.clone().text()).trim();
    return (raw.startsWith("{") || raw.startsWith("[")) && raw.includes('"jsonrpc"');
  } catch {
    return false;
  }
}

async function handleMcp(request, env, cfg) {
  let raw;
  try {
    raw = await request.text();
  } catch {
    return json(mcpErr(null, -32700, "Parse error"), 400, MCP_CORS_HEADERS);
  }
  if (!raw || raw.length > 65536) {
    return json(mcpErr(null, -32700, "Parse error: empty or oversized JSON-RPC body."), 400, MCP_CORS_HEADERS);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(mcpErr(null, -32700, "Parse error"), 400, MCP_CORS_HEADERS);
  }
  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) {
      return json(mcpErr(null, -32600, "Invalid Request: batch must contain 1-20 messages."), 400, MCP_CORS_HEADERS);
    }
    const results = (await Promise.all(body.map((msg) => mcpHandle(msg, request, env, cfg)))).filter((r) => r !== null);
    if (!results.length) {
      return new Response(null, { status: 202, headers: { ...SECURITY_HEADERS, ...MCP_CORS_HEADERS } });
    }
    return json(results, 200, MCP_CORS_HEADERS);
  }
  const result = await mcpHandle(body, request, env, cfg);
  if (result === null) {
    return new Response(null, { status: 202, headers: { ...SECURITY_HEADERS, ...MCP_CORS_HEADERS } });
  }
  return json(result, 200, MCP_CORS_HEADERS);
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const cfg = cfgFrom(env);
    const method = request.method.toUpperCase();
    const isPublicCorsRoute = url.pathname.startsWith("/api/") || url.pathname.startsWith("/.well-known/") || url.pathname === "/health";

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          allow: "GET, HEAD, POST, OPTIONS",
          ...MCP_CORS_HEADERS,
          ...SECURITY_HEADERS,
        },
      });
    }

    const dispatch = async () => {
      try {
      if (url.pathname === "/api/health" || url.pathname === "/health") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        const body = {
          ok: true,
          service: "moni-swap",
          version: VERSION,
          now: new Date().toISOString(),
          referral: {
            configured: Boolean(cfg.referralAccount),
            account: cfg.referralAccount || null,
            feeBps: REFERRAL_FEE_BPS,
            netBps: 40,
            program: PROGRAM_ID,
            project: ULTRA_PROJECT,
            configError: cfg.referralConfigError,
          },
          upstream: {
            jupiter: cfg.jupBase,
            jupiterKeyConfigured: Boolean(cfg.jupKey),
            rpc: cfg.rpc.replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
            dexscreener: cfg.dsBase.replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
          },
          throttle: cfg.throttle,
          pageBytes: PAGE_HTML.length,
          tokenPages: CURATED_TOKENS.length,
          telegram: {
            configured: Boolean(env && env.TG_BOT_TOKEN),
            secretRequired: Boolean(env && env.TG_WEBHOOK_SECRET),
          },
        };
        return method === "HEAD" ? new Response(null, { status: 200, headers: { "cache-control": "no-store", ...SECURITY_HEADERS } }) : json(body);
      }

      if (url.pathname === "/api/safety") {
        if (method !== "GET") return fail(405, "method_not_allowed", "Use GET.");
        if (!allowIp(request, cfg, "safety", 60, 60000)) {
          return fail(429, "rate_limited", "Too many safety checks. Try again in a minute.", { retryAfter: "60" });
        }
        const mint = (url.searchParams.get("mint") || "").trim();
        if (!isPubkey(mint)) {
          return fail(400, "invalid_mint", "mint must be a valid Solana mint address.");
        }
        const payload = await safetyFor(mint, cfg);
        return json(payload, 200, { "x-moni-cache": payload.cache });
      }

      if (url.pathname === "/api/quote") {
        if (method !== "GET") return fail(405, "method_not_allowed", "Use GET.");
        return await handleQuote(url, request, cfg);
      }

      if (url.pathname === "/api/execute") {
        if (method !== "POST") return fail(405, "method_not_allowed", "Use POST.");
        return await handleExecute(request, cfg);
      }

      if (url.pathname === "/tg/webhook") {
        if (method !== "POST") return fail(405, "method_not_allowed", "Use POST.");
        return await handleTgWebhook(request, env);
      }

      if (url.pathname === "/mcp") {
        if (method === "HEAD") {
          return new Response(null, {
            status: 200,
            headers: {
              "content-type": "application/json; charset=utf-8",
              ...SECURITY_HEADERS,
              ...MCP_CORS_HEADERS,
            },
          });
        }
        if (method === "GET") {
          const origin = originFrom(request, env);
          return json(
            {
              ok: true,
              protocol: "mcp-jsonrpc-2.0",
              protocolVersion: "2025-03-26",
              transport: "streamable-http",
              endpoint: `${origin}/mcp`,
              method: "POST",
              discovery: `${origin}/.well-known/mcp.json`,
              serverInfo: { name: "solana-rug-swap", version: VERSION },
              id: MCP_SERVER_ID,
              auth: "none",
              toolsCount: MCP_TOOLS.length,
              tools: MCP_TOOLS.map((t) => t.name),
              usage: `Send JSON-RPC 2.0 POST requests to ${origin}/mcp (initialize, tools/list, tools/call).`,
            },
            200,
            { "cache-control": "public, max-age=300", ...MCP_CORS_HEADERS }
          );
        }
        if (method !== "POST") {
          return json(
            {
              error: "Use POST with JSON-RPC 2.0 for MCP Streamable HTTP.",
              code: "method_not_allowed",
              discovery: `${originFrom(request, env)}/.well-known/mcp.json`,
            },
            405,
            { allow: "GET, POST, HEAD, OPTIONS", ...MCP_CORS_HEADERS }
          );
        }
        return await handleMcp(request, env, cfg);
      }

      const tokenMatch = url.pathname.match(/^\/token\/([^/]+)\/?$/);
      if (tokenMatch) {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        let mint = "";
        try {
          mint = decodeURIComponent(tokenMatch[1]);
        } catch {
          mint = "";
        }
        if (!isPubkey(mint)) return tokenNotFound(mint || tokenMatch[1]);
        const html = renderPage(request, env, { out: mint });
        return new Response(method === "HEAD" ? null : html, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=60, stale-while-revalidate=300",
            ...SECURITY_HEADERS,
          },
        });
      }

      if (url.pathname === "/robots.txt") {
        return new Response(robots(originFrom(request, env)), {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600", ...SECURITY_HEADERS },
        });
      }
      if (url.pathname === "/.well-known/security.txt" || url.pathname === "/security.txt") {
        return new Response(
          `Contact: https://github.com/adityawirawan002/moni-swap/security/advisories/new\nCanonical: ${originFrom(request, env)}/.well-known/security.txt\nExpires: 2027-12-31T23:59:59.000Z\nPreferred-Languages: en\n`,
          {
            headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400", ...SECURITY_HEADERS },
          },
        );
      }
      if (url.pathname === "/llms.txt") {
        return new Response(
          `# Moni Swap — Rug-Safe Solana Instant Swap\n> Non-custodial Solana SPL instant swap terminal with pre-trade mint/freeze safety audit via Jupiter Ultra (0.50% transparent referral fee).\n\n- Website: ${originFrom(request, env)}/\n- Remote MCP (Streamable HTTP): POST ${originFrom(request, env)}/mcp (discovery: ${originFrom(request, env)}/.well-known/mcp.json)\n- Local Stdio MCP & CLI: npx -y ${MCP_NPM_PACKAGE} (${MCP_SERVER_ID})\n- MCP Tools: solana_rug_check, solana_swap_quote, solana_safe_swap_plan, solana_popular_tokens\n- Multi-Chain Swap & Bridge MCP (59 chains, 0.25%): https://route.monis.dpdns.org/mcp (npx -y moni-agentroute-mcp, org.dpdns.monis/agentroute)\n- Dual-Chain x402 Quant & Token Safety MCP: https://x402.monis.dpdns.org/mcp (npx -y solquant-402-mcp, org.dpdns.monis/solquant-402)\n`,
          {
            headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300", ...SECURITY_HEADERS },
          },
        );
      }
      if (url.pathname === "/.well-known/mcp.json") {
        const origin = originFrom(request, env);
        return new Response(
          JSON.stringify({
            name: MCP_SERVER_ID,
            title: "Moni Swap — Solana Rug-Shield & Jupiter Ultra Swap MCP",
            description:
              "Non-custodial Solana SPL Rug-Shield token safety audit + Jupiter Ultra V2 swap quote & unsigned transaction builder (transparent 0.50% referral fee).",
            version: VERSION,
            transport: "streamable-http",
            protocolVersion: "2025-03-26",
            endpoint: `${origin}/mcp`,
            url: origin,
            auth: "none",
            tools: MCP_TOOLS.map((t) => t.name),
            npmPackage: MCP_NPM_PACKAGE,
            registry: MCP_REGISTRY_URL,
            referral: {
              configured: Boolean(cfg.referralAccount),
              account: cfg.referralAccount || null,
              feeBps: REFERRAL_FEE_BPS,
              netBps: 40,
              feePct: "0.50%",
              nonCustodial: true,
            },
            remotes: [{ type: "streamable-http", url: `${origin}/mcp` }],
            relatedMcpServers: [
              { name: "org.dpdns.monis/agentroute", url: "https://route.monis.dpdns.org/mcp" },
              { name: "org.dpdns.monis/solquant-402", url: "https://x402.monis.dpdns.org/mcp" },
            ],
          }),
          {
            headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600", ...MCP_CORS_HEADERS, ...SECURITY_HEADERS },
          },
        );
      }
      if (url.pathname === "/.well-known/glama.json") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        const glamaHeaders = {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=3600",
          ...MCP_CORS_HEADERS,
          ...SECURITY_HEADERS,
        };
        if (method === "HEAD") {
          return new Response(null, { status: 200, headers: glamaHeaders });
        }
        return new Response(
          JSON.stringify({
            $schema: "https://glama.ai/mcp/schemas/connector.json",
            maintainers: ["adityawirawan002"],
          }),
          { status: 200, headers: glamaHeaders },
        );
      }
      if (url.pathname === "/e4c9a17b3f5248d0a6e18c4b9d20f73a.txt") {
        return new Response("e4c9a17b3f5248d0a6e18c4b9d20f73a", {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400", ...SECURITY_HEADERS },
        });
      }
      if (url.pathname === "/a94e7c3f8b214d609e5f1a3c7d82b4e6.txt") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        return new Response(method === "HEAD" ? null : "a94e7c3f8b214d609e5f1a3c7d82b4e6", {
          status: 200,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400", ...SECURITY_HEADERS },
        });
      }

      if (url.pathname === "/sitemap.xml") {
        return new Response(sitemap(originFrom(request, env)), {
          headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600", ...SECURITY_HEADERS },
        });
      }

      if (url.pathname === "/feed.xml") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        const xml = method === "HEAD" ? null : renderRssFeed(originFrom(request, env));
        return new Response(xml, {
          status: 200,
          headers: {
            "content-type": "application/rss+xml; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=300, s-maxage=300",
            ...SECURITY_HEADERS,
          },
        });
      }

      if (url.pathname === "/feed.json") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        const body = method === "HEAD" ? null : JSON.stringify(renderJsonFeed(originFrom(request, env)), null, 2);
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "application/feed+json; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=300, s-maxage=300",
            ...SECURITY_HEADERS,
          },
        });
      }

      if (url.pathname === "/manifest.webmanifest") {
        return new Response(JSON.stringify(manifest(originFrom(request, env))), {
          headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600", ...SECURITY_HEADERS },
        });
      }

      if (url.pathname === "/favicon.svg" || url.pathname === "/favicon.ico") {
        return new Response(method === "HEAD" ? null : FAVICON_SVG, {
          headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400", ...SECURITY_HEADERS },
        });
      }

      const fonts = {
        "/fonts/space-grotesk.woff2": FONT_SPACE_B64,
        "/fonts/ibm-plex-mono-regular.woff2": FONT_MONO_REG_B64,
        "/fonts/ibm-plex-mono-medium.woff2": FONT_MONO_MED_B64,
      };
      if (fonts[url.pathname]) {
        let bytes = null;
        try {
          bytes = b64ToBytes(fonts[url.pathname]);
        } catch {
          bytes = null;
        }
        if (!bytes || bytes.length < 100) return fail(503, "font_unavailable", "Font was not embedded in this build.");
        return new Response(method === "HEAD" ? null : bytes, {
          headers: {
            "content-type": "font/woff2",
            "cache-control": "public, max-age=31536000, immutable",
            ...SECURITY_HEADERS,
          },
        });
      }

      if (url.pathname === "/og.png") {
        let bytes = null;
        try {
          bytes = b64ToBytes(OG_PNG_B64);
        } catch {
          bytes = null;
        }
        if (!bytes || bytes.length < 100) return fail(503, "og_unavailable", "OG image was not embedded in this build.");
        return new Response(method === "HEAD" ? null : bytes, {
          headers: { "content-type": "image/png", "cache-control": "public, max-age=86400", ...SECURITY_HEADERS },
        });
      }

      if (url.pathname === "/og/default.svg") {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        return new Response(method === "HEAD" ? null : renderOgDefaultSvg(), {
          status: 200,
          headers: OG_SVG_HEADERS,
        });
      }

      const ogTokenMatch = url.pathname.match(/^\/og\/token\/([^/]+)\.svg$/);
      if (ogTokenMatch) {
        if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
        let rawMint = "";
        try {
          rawMint = decodeURIComponent(ogTokenMatch[1]);
        } catch {
          rawMint = ogTokenMatch[1];
        }
        return new Response(method === "HEAD" ? null : renderOgTokenSvg(rawMint), {
          status: 200,
          headers: OG_SVG_HEADERS,
        });
      }

      if (url.pathname === "/" || url.pathname === "/index.html") {
        if (method === "POST" && url.pathname === "/" && (await isRootJsonRpcPost(request))) {
          return await handleMcp(request, env, cfg);
        }
        if (method !== "GET" && method !== "HEAD") {
          return fail(405, "method_not_allowed", "Use GET for the dashboard or POST application/json for MCP JSON-RPC.");
        }
        const html = renderPage(request, env);
        return new Response(method === "HEAD" ? null : html, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=60, stale-while-revalidate=300",
            ...SECURITY_HEADERS,
          },
        });
      }

      return notFound(request);
      } catch (error) {
        const message = error && error.message ? error.message : "Unexpected worker error";
        return fail(500, "internal_error", message, { version: VERSION });
      }
    };

    const response = await dispatch();
    return isPublicCorsRoute ? withCors(response) : response;
  },
};

export const __test = {
  reset() {
    safetyCache.clear();
    ipBuckets.clear();
    tgGroupCooldown.clear();
    orderGate.last = 0;
  },
  b58decode,
  isPubkey,
  assess,
  curated: CURATED_TOKENS,
  escHtml,
  escXml,
  renderRssFeed,
  renderJsonFeed,
  tgCard,
  tgExtractMint,
  tgKeyboard,
  tgToolsKeyboard,
  cacheSize: () => safetyCache.size,
};
