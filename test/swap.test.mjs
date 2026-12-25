import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import worker, { __test } from "../dist/worker.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const realFetch = globalThis.fetch;
const REFERRAL = "6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV";
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TAKER = "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA";
const ENV = { REFERRAL_ACCOUNT: REFERRAL, MONI_THROTTLE: "0", PUBLIC_ORIGIN: "https://swap.test" };

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

async function withFetch(handler, fn) {
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  try {
    const value = await fn(calls);
    return { value, calls };
  } finally {
    globalThis.fetch = realFetch;
  }
}

function call(path, init = {}, env = ENV) {
  return worker.fetch(new Request(`https://swap.test${path}`, init), env, {});
}

function rpcMint({ mintAuthority = null, freezeAuthority = null, supply = "1000000000", decimals = 9, owner = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", extensions = [] } = {}) {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      context: { slot: 480000000 },
      value: {
        data: {
          program: owner.startsWith("Tokenz") ? "spl-token-2022" : "spl-token",
          parsed: {
            info: {
              decimals,
              supply,
              mintAuthority,
              freezeAuthority,
              isInitialized: true,
              ...(extensions.length ? { extensions } : {}),
            },
            type: "mint",
          },
          space: 82,
        },
        executable: false,
        lamports: 1,
        owner,
        rentEpoch: 0,
      },
    },
  };
}

function dexscreener({ liquidity = 1_000_000, created = Date.now() - 1000 * 60 * 60 * 24 * 365, buys = 100, sells = 90, fdv = 5_000_000, volume = 250_000 } = {}) {
  return {
    schemaVersion: "1.0.0",
    pairs: [
      {
        chainId: "solana",
        dexId: "raydium",
        pairAddress: "Pair111111111111111111111111111111111111111",
        baseToken: { address: WSOL, name: "Wrapped SOL", symbol: "SOL" },
        quoteToken: { address: USDC, name: "USD Coin", symbol: "USDC" },
        priceUsd: "58.04",
        liquidity: { base: 1000, quote: 58000, usd: liquidity },
        fdv,
        marketCap: fdv,
        volume: { h24: volume },
        priceChange: { h24: 1.2 },
        pairCreatedAt: created,
        txns: { h24: { buys, sells } },
        info: { socials: [{ type: "twitter", url: "https://x.com/solana" }], websites: [{ url: "https://solana.com" }] },
      },
    ],
  };
}

function mockSafety({ rpc = rpcMint(), dex = dexscreener(), rpcStatus = 200, dexStatus = 200 } = {}) {
  return (url) => {
    if (url.includes("/latest/dex/tokens/")) return jsonResponse(dex, dexStatus);
    if (url.includes("mainnet") || url.includes("rpc")) return jsonResponse(rpc, rpcStatus);
    return jsonResponse({ error: "unexpected" }, 500);
  };
}

test.beforeEach(() => {
  __test.reset();
});

/* ------------------------------------------------------------------ */
/* landing + health                                                    */
/* ------------------------------------------------------------------ */

test("GET / renders the swap terminal with SEO, fee disclosure and no external scripts", async () => {
  const res = await call("/");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  const html = await res.text();
  assert.match(html, /<title>Rug-Safe Solana Swap/);
  assert.match(html, /0\.50% integrator fee/);
  assert.match(html, /id="swapBtn"/);
  assert.match(html, /id="shield"/);
  assert.match(html, /Live mint-authority and liquidity checks before you sign/);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /"referralConfigured":true/);
  assert.match(html, /https:\/\/swap\.test\/og\/default\.svg/);
  assert.doesNotMatch(html, /<script\s+src=/i);
  assert.doesNotMatch(html, /__MONI_CONFIG__/);
});

test("GET /api/health reports version, referral config and upstream hosts", async () => {
  const res = await call("/api/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "moni-swap");
  assert.equal(body.referral.feeBps, 50);
  assert.equal(body.referral.netBps, 40);
  assert.equal(body.referral.account, REFERRAL);
  assert.equal(body.referral.program, "REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3");
  assert.equal(body.referral.project, "DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc");
  assert.equal(body.upstream.jupiterKeyConfigured, false);
});

test("health flags an invalid REFERRAL_ACCOUNT instead of using it", async () => {
  const res = await call("/api/health", {}, { REFERRAL_ACCOUNT: "not-a-key", MONI_THROTTLE: "0" });
  const body = await res.json();
  assert.equal(body.referral.configured, false);
  assert.match(body.referral.configError, /valid Solana public key/);
});

/* ------------------------------------------------------------------ */
/* safety                                                              */
/* ------------------------------------------------------------------ */

test("safety: clean mint with deep liquidity is SAFE", async () => {
  const { value, calls } = await withFetch(mockSafety(), () => call(`/api/safety?mint=${WSOL}`));
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.verdict, "SAFE");
  assert.equal(body.score, 100);
  assert.equal(body.mint.address, WSOL);
  assert.equal(body.mint.mintAuthority, null);
  assert.equal(body.mint.freezeAuthority, null);
  assert.equal(body.market.liquidityUsd, 1_000_000);
  assert.equal(body.sources.length, 2);
  assert.ok(body.flags.some((f) => f.code === "mint_authority" && f.level === "ok"));
  assert.ok(body.flags.some((f) => f.code === "liquidity" && f.level === "ok"));
  assert.match(body.flags.find((f) => f.code === "mint_account").detail, /1 SOL supply/);
  assert.equal(calls.length, 2);
});

test("safety: live mint + freeze authority, thin new pair and sell pressure is HIGH RISK", async () => {
  const risky = "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E";
  const rpc = rpcMint({ mintAuthority: TAKER, freezeAuthority: TAKER });
  const dex = dexscreener({ liquidity: 5_000, created: Date.now() - 2 * 3600 * 1000, buys: 8, sells: 120, fdv: 2_000_000 });
  const { value } = await withFetch(mockSafety({ rpc, dex }), () => call(`/api/safety?mint=${risky}`));
  const body = await value.json();
  assert.equal(body.verdict, "HIGH RISK");
  assert.ok(body.score <= 20, `score should be near zero, got ${body.score}`);
  const codes = body.flags.map((f) => f.code);
  for (const code of ["mint_authority", "freeze_authority", "thin_liquidity", "new_pair", "sell_pressure"]) {
    assert.ok(codes.includes(code), `missing flag ${code}`);
  }
  const mintFlag = body.flags.find((f) => f.code === "mint_authority");
  assert.equal(mintFlag.level, "high");
  assert.match(mintFlag.detail, /unlimited new supply/);
});

test("safety: mid liquidity and a young pair is CAUTION", async () => {
  const dex = dexscreener({ liquidity: 30_000, created: Date.now() - 3 * 24 * 3600 * 1000, buys: 40, sells: 40 });
  const { value } = await withFetch(mockSafety({ dex }), () => call(`/api/safety?mint=${WSOL}`));
  const body = await value.json();
  assert.equal(body.verdict, "CAUTION");
  assert.ok(body.score > 0 && body.score < 100);
  assert.ok(body.flags.some((f) => f.code === "low_liquidity" && f.level === "caution"));
  assert.ok(body.flags.some((f) => f.code === "young_pair" && f.level === "caution"));
});

test("safety: USDC freeze authority is disclosed as info, not a high-risk flag", async () => {
  const rpc = rpcMint({ mintAuthority: TAKER, freezeAuthority: TAKER, decimals: 6 });
  const { value } = await withFetch(mockSafety({ rpc }), () => call(`/api/safety?mint=${USDC}`));
  const body = await value.json();
  assert.equal(body.verdict, "SAFE");
  assert.equal(body.score, 100);
  const freeze = body.flags.find((f) => f.code === "freeze_authority");
  assert.equal(freeze.level, "info");
  assert.match(freeze.detail, /Circle/);
});

test("safety: verified blue chips (USDC, WSOL, mSOL, jitoSOL) stay SAFE 100/100 when DexScreener omits pairs or only returns quote-side pairs", async () => {
  const MSOL = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
  const JITOSOL = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
  const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

  // USDC with empty DexScreener pairs + live Circle mint/freeze authorities
  const usdcRpc = rpcMint({ mintAuthority: TAKER, freezeAuthority: TAKER, decimals: 6, supply: "7750000000000000" });
  const { value: usdcEmpty } = await withFetch(
    (url) => (url.includes("dexscreener") || url.includes("geckoterminal") ? jsonResponse({ pairs: [], data: [] }) : jsonResponse(usdcRpc)),
    () => call(`/api/safety?mint=${USDC}`)
  );
  const usdcBody = await usdcEmpty.json();
  assert.equal(usdcBody.verdict, "SAFE");
  assert.equal(usdcBody.score, 100);
  assert.equal(usdcBody.mint.symbol, "USDC");
  assert.ok(usdcBody.flags.some((f) => f.code === "blue_chip_liquidity" && f.level === "info"));
  assert.ok(usdcBody.flags.some((f) => f.code === "mint_authority" && f.level === "info"));
  assert.ok(usdcBody.flags.some((f) => f.code === "freeze_authority" && f.level === "info"));
  assert.equal(usdcBody.flags.some((f) => f.level === "caution" || f.level === "high"), false);

  // WSOL with empty DexScreener pairs
  __test.reset();
  const { value: wsolEmpty } = await withFetch(
    (url) => (url.includes("dexscreener") || url.includes("geckoterminal") ? jsonResponse({ pairs: [], data: [] }) : jsonResponse(rpcMint())),
    () => call(`/api/safety?mint=${WSOL}`)
  );
  const wsolBody = await wsolEmpty.json();
  assert.equal(wsolBody.verdict, "SAFE");
  assert.equal(wsolBody.score, 100);
  assert.ok(wsolBody.flags.some((f) => f.code === "blue_chip_liquidity" && f.level === "info"));

  // WSOL with missing FDV on DexScreener pair
  __test.reset();
  const { value: wsolNoFdv } = await withFetch(
    mockSafety({ dex: dexscreener({ fdv: null }) }),
    () => call(`/api/safety?mint=${WSOL}`)
  );
  const wsolNoFdvBody = await wsolNoFdv.json();
  assert.equal(wsolNoFdvBody.verdict, "SAFE");
  assert.equal(wsolNoFdvBody.score, 100);
  assert.ok(wsolNoFdvBody.flags.some((f) => f.code === "fdv_liquidity" && f.level === "info"));

  // USDT with spam quote-only pair + real base pair: must prefer real base pair and keep symbol USDT
  __test.reset();
  const usdtDex = {
    schemaVersion: "1.0.0",
    pairs: [
      {
        chainId: "solana",
        dexId: "meteora",
        pairAddress: "SpamPair111111111111111111111111111111111111",
        baseToken: { address: "HK37DqSpam1111111111111111111111111111111111", name: "Spam", symbol: "$SPAM" },
        quoteToken: { address: USDT, name: "Tether", symbol: "USDT" },
        priceUsd: "1.00",
        liquidity: { usd: 3_000_000_000 },
        fdv: 99_000_000_000,
        pairCreatedAt: Date.now() - 1000 * 60 * 60 * 24 * 60,
        txns: { h24: { buys: 2, sells: 2 } },
      },
      {
        chainId: "solana",
        dexId: "raydium",
        pairAddress: "RealUsdt111111111111111111111111111111111111",
        baseToken: { address: USDT, name: "Tether", symbol: "USDT" },
        quoteToken: { address: USDC, name: "USD Coin", symbol: "USDC" },
        priceUsd: "1.00",
        liquidity: { usd: 2_200_000 },
        fdv: 3_800_000_000,
        pairCreatedAt: Date.now() - 1000 * 60 * 60 * 4,
        txns: { h24: { buys: 180, sells: 560 } },
      },
    ],
  };
  const { value: usdtRes } = await withFetch(
    mockSafety({ rpc: rpcMint({ mintAuthority: TAKER, freezeAuthority: TAKER, decimals: 6 }), dex: usdtDex }),
    () => call(`/api/safety?mint=${USDT}`)
  );
  const usdtBody = await usdtRes.json();
  assert.equal(usdtBody.verdict, "SAFE");
  assert.equal(usdtBody.score, 100);
  assert.equal(usdtBody.mint.symbol, "USDT");
  assert.equal(usdtBody.market.dex, "raydium");

  // mSOL and jitoSOL staking mint authorities are disclosed as info and stay SAFE 100/100
  for (const lst of [MSOL, JITOSOL]) {
    __test.reset();
    const { value: lstRes } = await withFetch(
      (url) => (url.includes("dexscreener") || url.includes("geckoterminal") ? jsonResponse({ pairs: [], data: [] }) : jsonResponse(rpcMint({ mintAuthority: TAKER, freezeAuthority: null, decimals: 9 }))),
      () => call(`/api/safety?mint=${lst}`)
    );
    const lstBody = await lstRes.json();
    assert.equal(lstBody.verdict, "SAFE");
    assert.equal(lstBody.score, 100);
    assert.ok(lstBody.flags.some((f) => f.code === "mint_authority" && f.level === "info"));
  }
});

test("safety: non-blue-chip SPL mint with empty DexScreener pairs still warns CAUTION / HIGH RISK", async () => {
  const unknownMint = "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E";
  const { value: cleanRpcRes } = await withFetch(
    (url) => (url.includes("dexscreener") || url.includes("geckoterminal") ? jsonResponse({ pairs: [], data: [] }) : jsonResponse(rpcMint())),
    () => call(`/api/safety?mint=${unknownMint}`)
  );
  const cleanBody = await cleanRpcRes.json();
  assert.equal(cleanBody.verdict, "CAUTION");
  assert.equal(cleanBody.score, 55);
  assert.ok(cleanBody.flags.some((f) => f.code === "no_market" && f.level === "caution"));

  __test.reset();
  const { value: riskyRpcRes } = await withFetch(
    (url) => (url.includes("dexscreener") || url.includes("geckoterminal") ? jsonResponse({ pairs: [], data: [] }) : jsonResponse(rpcMint({ mintAuthority: TAKER }))),
    () => call(`/api/safety?mint=${unknownMint}`)
  );
  const riskyBody = await riskyRpcRes.json();
  assert.equal(riskyBody.verdict, "HIGH RISK");
  assert.ok(riskyBody.score <= 20);
  assert.ok(riskyBody.flags.some((f) => f.code === "mint_authority" && f.level === "high"));
  assert.ok(riskyBody.flags.some((f) => f.code === "no_market" && f.level === "caution"));
});

test("safety: invalid mint is a 400", async () => {
  const res = await call("/api/safety?mint=nope");
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, "invalid_mint");
});

test("safety: RPC outage degrades to CAUTION with an explicit data gap", async () => {
  const { value } = await withFetch(mockSafety({ rpcStatus: 500 }), () => call(`/api/safety?mint=${WSOL}`));
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.verdict, "CAUTION");
  assert.ok(body.flags.some((f) => f.code === "rpc_unavailable" && f.level === "caution"));
  assert.equal(body.sources.find((s) => s.name === "Solana RPC").ok, false);
  assert.equal(body.sources.find((s) => s.name === "DexScreener").ok, true);
});

test("safety: unknown mint with no DexScreener pair is HIGH RISK", async () => {
  const rpc = { jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: null } };
  const { value } = await withFetch(mockSafety({ rpc, dex: { pairs: [] } }), () => call(`/api/safety?mint=${WSOL}`));
  const body = await value.json();
  assert.equal(body.verdict, "HIGH RISK");
  assert.ok(body.flags.some((f) => f.code === "mint_not_found" && f.level === "high"));
  assert.ok(body.flags.some((f) => f.code === "no_market" && f.level === "caution"));
});

test("safety: Token-2022 permanent delegate and transfer fee are flagged", async () => {
  const rpc = rpcMint({
    owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    extensions: [
      { extension: "permanentDelegate", state: { delegate: TAKER } },
      { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 250, maximumFee: "1000" } } },
    ],
  });
  const { value } = await withFetch(mockSafety({ rpc }), () => call(`/api/safety?mint=${WSOL}`));
  const body = await value.json();
  assert.equal(body.verdict, "HIGH RISK");
  assert.ok(body.flags.some((f) => f.code === "permanent_delegate" && f.level === "high"));
  assert.ok(body.flags.some((f) => f.code === "transfer_fee" && f.level === "caution"));
  assert.equal(body.mint.isToken2022, true);
});

test("safety: 30s cache returns a hit without new upstream calls", async () => {
  const { value: first, calls: firstCalls } = await withFetch(mockSafety(), () => call(`/api/safety?mint=${WSOL}`));
  assert.equal((await first.json()).cache, "miss");
  const { value: second, calls: secondCalls } = await withFetch(mockSafety(), () => call(`/api/safety?mint=${WSOL}`));
  assert.equal((await second.json()).cache, "hit");
  assert.equal(secondCalls.length, 0);
  assert.equal(firstCalls.length, 2);
});

/* ------------------------------------------------------------------ */
/* quote                                                               */
/* ------------------------------------------------------------------ */

function orderBody(overrides = {}) {
  return {
    swapType: "aggregator",
    inAmount: "10000000",
    outAmount: "577925",
    otherAmountThreshold: "577925",
    slippageBps: 0,
    priceImpactPct: "-0.000177",
    feeBps: 50,
    feeMint: WSOL,
    platformFee: { feeBps: 50, feeMint: WSOL },
    routePlan: [{ percent: 100, swapInfo: { label: "BisonFi" } }],
    router: "metis",
    requestId: "01a26e29-e63f-75df-a465-2972f1319738",
    transaction: null,
    ...overrides,
  };
}

test("quote injects referralAccount and referralFee=50 and forwards taker", async () => {
  const { value, calls } = await withFetch(
    () => jsonResponse(orderBody()),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000&taker=${TAKER}`)
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.moni.referral.configured, true);
  assert.equal(body.moni.referral.applied, true);
  assert.equal(body.moni.referral.feeBps, 50);
  assert.equal(body.moni.referral.netBps, 40);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get("referralAccount"), REFERRAL);
  assert.equal(url.searchParams.get("referralFee"), "50");
  assert.equal(url.searchParams.get("taker"), TAKER);
  assert.equal(url.searchParams.get("inputMint"), WSOL);
  assert.equal(url.searchParams.get("outputMint"), USDC);
  assert.equal(url.searchParams.get("amount"), "10000000");
});

test("quote marks the referral unapplied when the fee mint ATA is missing", async () => {
  const { value } = await withFetch(
    () => jsonResponse(orderBody({ feeBps: 2, platformFee: { feeBps: 2, feeMint: WSOL } })),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000`)
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.moni.referral.applied, false);
  assert.equal(body.moni.referral.fallbackReason, "referral_fee_not_applied");
  assert.equal(body.feeBps, 2);
});

test("quote works fee-free when REFERRAL_ACCOUNT is unset", async () => {
  const { value, calls } = await withFetch(
    () => jsonResponse(orderBody({ feeBps: 0, platformFee: { feeBps: 0, feeMint: WSOL } })),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000`, {}, { MONI_THROTTLE: "0" })
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.moni.referral.configured, false);
  assert.equal(body.moni.referral.applied, false);
  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get("referralAccount"), null);
  assert.equal(url.searchParams.get("referralFee"), null);
});

test("quote falls back to a fee-free order when the referral account is not initialized", async () => {
  const { value, calls } = await withFetch(
    (url) => {
      if (new URL(url).searchParams.get("referralAccount")) {
        return jsonResponse({ error: "Please check that referralAccount is initialized under REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3 for project DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc" }, 400);
      }
      return jsonResponse(orderBody({ feeBps: 0 }));
    },
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000`)
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.moni.referral.applied, false);
  assert.equal(body.moni.referral.fallbackReason, "referral_account_not_initialized");
  assert.equal(calls.length, 2);
  assert.ok(new URL(calls[0].url).searchParams.get("referralAccount"));
  assert.equal(new URL(calls[1].url).searchParams.get("referralAccount"), null);
});

test("quote validates every input", async () => {
  const cases = [
    ["/api/quote", "invalid_input_mint"],
    [`/api/quote?inputMint=nope&outputMint=${USDC}&amount=1`, "invalid_input_mint"],
    [`/api/quote?inputMint=${WSOL}&outputMint=nope&amount=1`, "invalid_output_mint"],
    [`/api/quote?inputMint=${WSOL}&outputMint=${WSOL}&amount=1`, "same_mint"],
    [`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=1.5`, "invalid_amount"],
    [`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=0`, "invalid_amount"],
    [`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=1&taker=nope`, "invalid_taker"],
    [`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=1&slippageBps=10001`, "invalid_slippage"],
  ];
  for (const [path, code] of cases) {
    const res = await call(path);
    assert.equal(res.status, 400, path);
    const body = await res.json();
    assert.equal(body.code, code, path);
  }
});

test("quote surfaces upstream failures as 502 without throwing", async () => {
  const { value } = await withFetch(
    () => jsonResponse({ error: "upstream exploded" }, 500),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000`)
  );
  assert.equal(value.status, 502);
  const body = await value.json();
  assert.equal(body.code, "upstream_error");
  assert.equal(body.error, "upstream exploded");
});

test("quote passes an upstream 429 through with retry-after", async () => {
  const { value } = await withFetch(
    () => jsonResponse({ error: "rate limited" }, 429, { "retry-after": "3" }),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=10000000`)
  );
  assert.equal(value.status, 429);
  const body = await value.json();
  assert.equal(body.code, "upstream_rate_limited");
  assert.equal(body.retryAfter, "3");
});

test("quote preserves a 200 order error so the client can explain it", async () => {
  const { value } = await withFetch(
    () => jsonResponse(orderBody({ transaction: "", error: "Insufficient balance to fund the swap" })),
    () => call(`/api/quote?inputMint=${WSOL}&outputMint=${USDC}&amount=100000000&taker=${TAKER}`)
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.error, "Insufficient balance to fund the swap");
  assert.equal(body.moni.orderError, "Insufficient balance to fund the swap");
  assert.equal(body.transaction, "");
});

test("quote rejects non-GET", async () => {
  const res = await call("/api/quote", { method: "POST" });
  assert.equal(res.status, 405);
});

/* ------------------------------------------------------------------ */
/* execute                                                             */
/* ------------------------------------------------------------------ */

const VALID_TX = Buffer.from("x".repeat(220)).toString("base64");

test("execute rejects malformed bodies before touching Jupiter", async () => {
  const { value, calls } = await withFetch(
    () => jsonResponse({ status: "Success" }),
    async () => {
      const empty = await call("/api/execute", { method: "POST", body: "" });
      assert.equal(empty.status, 400);
      const missing = await call("/api/execute", { method: "POST", body: JSON.stringify({}) });
      assert.equal(missing.status, 400);
      assert.equal((await missing.json()).code, "invalid_signed_transaction");
      const badB64 = await call("/api/execute", { method: "POST", body: JSON.stringify({ signedTransaction: "!!!!", requestId: "r1" }) });
      assert.equal(badB64.status, 400);
      const short = await call("/api/execute", { method: "POST", body: JSON.stringify({ signedTransaction: "eA==", requestId: "r1" }) });
      assert.equal(short.status, 400);
      const noRequest = await call("/api/execute", { method: "POST", body: JSON.stringify({ signedTransaction: VALID_TX }) });
      assert.equal(noRequest.status, 400);
      assert.equal((await noRequest.json()).code, "invalid_request_id");
      return true;
    }
  );
  assert.equal(value, true);
  assert.equal(calls.length, 0);
});

test("execute forwards the signed transaction and requestId", async () => {
  const { value, calls } = await withFetch(
    () => jsonResponse({ status: "Success", signature: "5" + "x".repeat(87), slot: "480917000", code: 0 }),
    () => call("/api/execute", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signedTransaction: VALID_TX, requestId: "req-123" }) })
  );
  assert.equal(value.status, 200);
  const body = await value.json();
  assert.equal(body.status, "Success");
  assert.equal(body.moni.upstreamStatus, 200);
  assert.equal(calls.length, 1);
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.signedTransaction, VALID_TX);
  assert.equal(sent.requestId, "req-123");
  assert.match(calls[0].init.headers["content-type"], /application\/json/);
});

test("execute surfaces a Jupiter failure body", async () => {
  const { value } = await withFetch(
    () => jsonResponse({ status: "Failed", error: "Transaction expired", code: -2 }, 200),
    () => call("/api/execute", { method: "POST", body: JSON.stringify({ signedTransaction: VALID_TX, requestId: "req-123" }) })
  );
  const body = await value.json();
  assert.equal(body.status, "Failed");
  assert.equal(body.error, "Transaction expired");
});

test("execute rejects GET", async () => {
  const res = await call("/api/execute");
  assert.equal(res.status, 405);
});

/* ------------------------------------------------------------------ */
/* static + build                                                      */
/* ------------------------------------------------------------------ */

test("robots, sitemap, manifest, favicon and OG image are served", async () => {
  const robots = await call("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Sitemap: https:\/\/swap\.test\/sitemap\.xml/);

  const sitemap = await call("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(await sitemap.text(), /<loc>https:\/\/swap\.test\/<\/loc>/);

  const manifest = await call("/manifest.webmanifest");
  const manifestBody = await manifest.json();
  assert.equal(manifestBody.name, "moni — Rug-Safe Solana Swap");
  assert.equal(manifestBody.theme_color, "#07080a");

  const favicon = await call("/favicon.svg");
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get("content-type"), /image\/svg\+xml/);

  const og = await call("/og.png");
  assert.equal(og.status, 200);
  assert.equal(og.headers.get("content-type"), "image/png");
  assert.ok((await og.arrayBuffer()).byteLength > 1000);
});

test("fonts are served as immutable woff2", async () => {
  const res = await call("/fonts/space-grotesk.woff2");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "font/woff2");
  assert.match(res.headers.get("cache-control"), /immutable/);
  assert.ok((await res.arrayBuffer()).byteLength > 1000);
});

test("unknown API routes return JSON 404; unknown pages return HTML 404", async () => {
  const api = await call("/api/nope");
  assert.equal(api.status, 404);
  assert.equal((await api.json()).code, "not_found");
  const page = await call("/nope");
  assert.equal(page.status, 404);
  assert.match(page.headers.get("content-type"), /text\/html/);
});

test("public /api/* and /.well-known/* routes emit clean CORS headers without weakening security or /tg/webhook", async () => {
  const health = await call("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("access-control-allow-origin"), "*");
  assert.equal(health.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
  assert.equal(health.headers.get("access-control-allow-headers"), "Content-Type, Accept");
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");

  const healthHead = await call("/api/health", { method: "HEAD" });
  assert.equal(healthHead.status, 200);
  assert.equal(healthHead.headers.get("access-control-allow-origin"), "*");

  __test.reset();
  await withFetch(
    (url) => (url.includes("dexscreener") ? jsonResponse({ pairs: [] }) : jsonResponse(rpcMint())),
    async () => {
      const safety = await call(`/api/safety?mint=${WSOL}`);
      assert.equal(safety.status, 200);
      assert.equal(safety.headers.get("access-control-allow-origin"), "*");
      assert.equal(safety.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
      assert.equal(safety.headers.get("access-control-allow-headers"), "Content-Type, Accept");
    }
  );

  const safetyBad = await call("/api/safety?mint=not-a-mint");
  assert.equal(safetyBad.status, 400);
  assert.equal(safetyBad.headers.get("access-control-allow-origin"), "*");

  const secTxt = await call("/.well-known/security.txt");
  assert.equal(secTxt.status, 200);
  assert.equal(secTxt.headers.get("access-control-allow-origin"), "*");

  const tg = await call("/tg/webhook", { method: "POST", body: "{}" });
  assert.equal(tg.headers.get("access-control-allow-origin"), null);
});

test("dist/worker.mjs is a single zero-dependency module under 1 MB", () => {
  const source = readFileSync(join(root, "dist/worker.mjs"), "utf8");
  const build = JSON.parse(readFileSync(join(root, "dist/build.json"), "utf8"));
  assert.ok(Buffer.byteLength(source) < 1_000_000, "bundle must stay under 1 MB");
  assert.equal(build.exportsFetch, true);
  assert.equal(build.zeroRuntimeDependencies, true);
  assert.equal(build.bytes, Buffer.byteLength(source));
  assert.equal(build.sha256, createHash("sha256").update(source).digest("hex"));
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /\brequire\s*\(/);
  assert.doesNotMatch(source, /\bfrom\s+["']node:/);
  assert.doesNotMatch(source, /\bprocess\./);
  assert.match(source, /export default/);
  assert.match(source, /async fetch\(request, env/);
});

/* ------------------------------------------------------------------ */
/* live smoke (read-only, no taker, no signature)                      */
/* ------------------------------------------------------------------ */

test("live: keyless SOL -> USDC order returns a route", { skip: process.env.MONI_SKIP_LIVE === "1" }, async () => {
  const res = await realFetch(
    "https://api.jup.ag/swap/v2/order?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=10000000",
    { headers: { accept: "application/json" } }
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(BigInt(body.outAmount) > 0n, "outAmount must be positive");
  assert.equal(body.inAmount, "10000000");
  assert.equal(body.mode, "ultra");
  assert.equal(body.taker, null);
  assert.ok(Array.isArray(body.routePlan) && body.routePlan.length > 0);
});
