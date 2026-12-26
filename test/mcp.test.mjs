import test from "node:test";
import assert from "node:assert/strict";
import worker, { __test } from "../dist/worker.mjs";

const realFetch = globalThis.fetch;
const REFERRAL = "6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV";
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const CUSTOM_MINT = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const TAKER = "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA";
const ENV = {
  REFERRAL_ACCOUNT: REFERRAL,
  REFERRAL_FEE_BPS: "50",
  MONI_THROTTLE: "0",
  PUBLIC_ORIGIN: "https://swap.monis.dpdns.org",
};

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
  return worker.fetch(new Request(`https://swap.monis.dpdns.org${path}`, init), env, {});
}

function mcpPost(payload, env = ENV) {
  return call(
    "/mcp",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    },
    env
  );
}

function rpcMint({ mintAuthority = null, freezeAuthority = null, supply = "1000000000", decimals = 6 } = {}) {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      context: { slot: 480000000 },
      value: {
        data: {
          program: "spl-token",
          parsed: {
            info: { decimals, supply, mintAuthority, freezeAuthority, isInitialized: true },
            type: "mint",
          },
          space: 82,
        },
        executable: false,
        lamports: 1,
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        rentEpoch: 0,
      },
    },
  };
}

function dexPair({ mint = CUSTOM_MINT, symbol = "TEST", name = "Test Token", liquidity = 1_500_000, created = Date.now() - 86400_000 * 120, buys = 250, sells = 210, fdv = 8_000_000, volume = 420_000 } = {}) {
  return {
    schemaVersion: "1.0.0",
    pairs: [
      {
        chainId: "solana",
        dexId: "raydium",
        pairAddress: "Pair111111111111111111111111111111111111111",
        baseToken: { address: mint, name, symbol },
        quoteToken: { address: USDC, name: "USD Coin", symbol: "USDC" },
        priceUsd: "0.42",
        liquidity: { base: 1000, quote: 750000, usd: liquidity },
        fdv,
        marketCap: fdv,
        volume: { h24: volume },
        priceChange: { h24: 4.5 },
        pairCreatedAt: created,
        txns: { h24: { buys, sells } },
        info: { socials: [{ type: "twitter", url: "https://x.com/test" }], websites: [{ url: "https://example.com" }] },
      },
    ],
  };
}

function jupOrder({ inAmount = "100000000", outAmount = "14250000", taker = null, feeBps = 50 } = {}) {
  return {
    swapType: "aggregator",
    router: "iris",
    requestId: "req-mcp-test-001",
    inAmount,
    outAmount,
    otherAmountThreshold: "14100000",
    priceImpactPct: "0.08",
    slippageBps: 50,
    feeBps,
    routePlan: [
      {
        percent: 100,
        swapInfo: {
          ammKey: "Whirlpool1111111111111111111111111111111111",
          label: "Orca Whirlpool",
          inputMint: WSOL,
          outputMint: USDC,
          inAmount,
          outAmount,
        },
      },
    ],
    transaction: taker ? "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==" : null,
  };
}

test.beforeEach(() => {
  __test.reset();
});

test("GET /.well-known/mcp.json advertises Streamable HTTP endpoint, tools and referral config", async () => {
  const res = await call("/.well-known/mcp.json");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const body = await res.json();
  assert.equal(body.name, "io.github.adityawirawan002/solana-rug-swap");
  assert.equal(body.transport, "streamable-http");
  assert.equal(body.endpoint, "https://swap.monis.dpdns.org/mcp");
  assert.deepEqual(body.tools, [
    "solana_rug_check",
    "solana_swap_quote",
    "solana_safe_swap_plan",
    "solana_popular_tokens",
  ]);
  assert.equal(body.referral.feeBps, 50);
  assert.equal(body.referral.netBps, 40);
  assert.equal(body.referral.account, REFERRAL);
  assert.equal(body.npmPackage, "@moni73/solana-rug-swap-mcp");
});

test("OPTIONS /mcp returns CORS preflight, GET /mcp returns 200 discovery, and PUT /mcp returns 405", async () => {
  const opt = await call("/mcp", { method: "OPTIONS" });
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("access-control-allow-origin"), "*");
  assert.match(opt.headers.get("access-control-allow-headers"), /mcp-session-id/i);

  const get = await call("/mcp", { method: "GET" });
  assert.equal(get.status, 200);
  assert.equal(get.headers.get("access-control-allow-origin"), "*");
  assert.match(get.headers.get("content-type"), /application\/json/i);
  const meta = await get.json();
  assert.equal(meta.ok, true);
  assert.equal(meta.protocol, "mcp-jsonrpc-2.0");
  assert.equal(meta.endpoint, "https://swap.monis.dpdns.org/mcp");
  assert.equal(meta.method, "POST");
  assert.equal(meta.serverInfo.name, "solana-rug-swap");
  assert.equal(meta.toolsCount, 4);
  assert.deepEqual(meta.tools, [
    "solana_rug_check",
    "solana_swap_quote",
    "solana_safe_swap_plan",
    "solana_popular_tokens",
  ]);

  const put = await call("/mcp", { method: "PUT" });
  assert.equal(put.status, 405);
  assert.match(put.headers.get("allow"), /POST/);
});

test("POST /mcp handles initialize, ping, notifications/initialized, and tools/list", async () => {
  const initRes = await mcpPost({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(initRes.status, 200);
  const init = await initRes.json();
  assert.equal(init.id, 1);
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "solana-rug-swap");

  const notifRes = await mcpPost({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(notifRes.status, 202);

  const pingRes = await mcpPost({ jsonrpc: "2.0", id: 2, method: "ping" });
  assert.equal(pingRes.status, 200);
  assert.deepEqual((await pingRes.json()).result, {});

  const listRes = await mcpPost({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.result.tools.length, 4);
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ["solana_rug_check", "solana_swap_quote", "solana_safe_swap_plan", "solana_popular_tokens"]
  );
});

test("POST /mcp handles parse errors, unknown methods, unknown tools, and batches", async () => {
  const badJson = await mcpPost("{broken");
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, -32700);

  const badMethod = await mcpPost({ jsonrpc: "2.0", id: 9, method: "nope/method" });
  assert.equal(badMethod.status, 200);
  assert.equal((await badMethod.json()).error.code, -32601);

  const badTool = await mcpPost({ jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "does_not_exist", arguments: {} } });
  assert.equal(badTool.status, 200);
  assert.equal((await badTool.json()).error.code, -32602);

  const batchRes = await mcpPost([
    { jsonrpc: "2.0", id: "b1", method: "ping" },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: "b2", method: "tools/list" },
  ]);
  assert.equal(batchRes.status, 200);
  const batch = await batchRes.json();
  assert.equal(batch.length, 2);
  assert.equal(batch[0].id, "b1");
  assert.equal(batch[1].id, "b2");
});

test("MCP tool solana_rug_check audits SPL mint and resolves curated symbols", async () => {
  await withFetch(
    (url) => {
      if (url.includes("/latest/dex/tokens/")) return jsonResponse(dexPair({ mint: CUSTOM_MINT }));
      return jsonResponse(rpcMint());
    },
    async () => {
      const res = await mcpPost({
        jsonrpc: "2.0",
        id: 20,
        method: "tools/call",
        params: { name: "solana_rug_check", arguments: { mint: CUSTOM_MINT } },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.result.isError, false);
      const data = body.result.structuredContent;
      assert.equal(data.ok, true);
      assert.equal(data.mint.address, CUSTOM_MINT);
      assert.equal(data.verdict, "SAFE");
      assert.ok(data.score >= 80);
      assert.equal(data.swapTerminalUrl, `https://swap.monis.dpdns.org/token/${CUSTOM_MINT}`);

      const invalid = await mcpPost({
        jsonrpc: "2.0",
        id: 21,
        method: "tools/call",
        params: { name: "solana_rug_check", arguments: { mint: "not-a-mint" } },
      });
      assert.equal((await invalid.json()).error.code, -32602);
    }
  );
});

test("MCP tool solana_swap_quote embeds 50 bps referral PDA, converts amountUi, and returns unsigned tx for taker", async () => {
  const { calls } = await withFetch(
    (url) => {
      assert.match(url, /api\.jup\.ag\/swap\/v2\/order/);
      const u = new URL(url);
      assert.equal(u.searchParams.get("inputMint"), WSOL);
      assert.equal(u.searchParams.get("outputMint"), USDC);
      assert.equal(u.searchParams.get("amount"), "100000000");
      assert.equal(u.searchParams.get("referralAccount"), REFERRAL);
      assert.equal(u.searchParams.get("referralFee"), "50");
      assert.equal(u.searchParams.get("taker"), TAKER);
      return jsonResponse(jupOrder({ inAmount: "100000000", outAmount: "14250000", taker: TAKER, feeBps: 50 }));
    },
    async () => {
      const res = await mcpPost({
        jsonrpc: "2.0",
        id: 30,
        method: "tools/call",
        params: {
          name: "solana_swap_quote",
          arguments: { inputMint: "SOL", outputMint: "USDC", amountUi: 0.1, taker: TAKER },
        },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.result.isError, false);
      const data = body.result.structuredContent;
      assert.equal(data.ok, true);
      assert.equal(data.inAmount, "100000000");
      assert.equal(data.inAmountUi, "0.1");
      assert.equal(data.outAmount, "14250000");
      assert.equal(data.outAmountUi, "14.25");
      assert.equal(data.requestId, "req-mcp-test-001");
      assert.ok(typeof data.transaction === "string" && data.transaction.length > 20);
      assert.equal(data.readyToSign, true);
      assert.equal(data.feeDisclosure.feeBps, 50);
      assert.equal(data.feeDisclosure.netBps, 40);
      assert.equal(data.feeDisclosure.referralAccount, REFERRAL);
      assert.equal(data.feeDisclosure.referralApplied, true);
      assert.match(data.feeDisclosure.disclosure, /0\.50%/);
      assert.equal(data.executeEndpoint, "https://swap.monis.dpdns.org/api/execute");
    }
  );
  assert.equal(calls.length, 1);
});

test("MCP tool solana_safe_swap_plan flags HIGH_RISK / DANGER tokens while returning quote + rug check", async () => {
  await withFetch(
    (url) => {
      if (url.includes("/latest/dex/tokens/")) {
        return jsonResponse(
          dexPair({
            mint: CUSTOM_MINT,
            symbol: "RUG",
            liquidity: 2500,
            created: Date.now() - 1000 * 60 * 30,
            buys: 10,
            sells: 220,
          })
        );
      }
      if (url.includes("api.jup.ag/swap/v2/order")) {
        return jsonResponse(jupOrder({ inAmount: "250000000", outAmount: "500000000", taker: TAKER, feeBps: 50 }));
      }
      return jsonResponse(
        rpcMint({
          mintAuthority: "MintAuth11111111111111111111111111111111111",
          freezeAuthority: "FreezAuth1111111111111111111111111111111111",
          decimals: 6,
        })
      );
    },
    async () => {
      const res = await mcpPost({
        jsonrpc: "2.0",
        id: 40,
        method: "tools/call",
        params: {
          name: "solana_safe_swap_plan",
          arguments: { inputMint: WSOL, outputMint: CUSTOM_MINT, amountUi: 0.25, taker: TAKER },
        },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()).result.structuredContent;
      assert.equal(data.ok, true);
      assert.equal(data.rugCheck.verdict, "HIGH RISK");
      assert.equal(data.riskGate.riskStatus, "DANGER");
      assert.equal(data.riskGate.safeToSign, false);
      assert.equal(data.riskGate.recommendation, "DO_NOT_SIGN_WITHOUT_MANUAL_REVIEW");
      assert.match(data.riskGate.warning, /DANGER/);
      assert.equal(data.quote.inAmount, "250000000");
      assert.equal(data.quote.feeDisclosure.referralApplied, true);
    }
  );
});

test("MCP tool solana_safe_swap_plan marks SAFE tokens safeToSign=true and preserves rugCheck if quote fails", async () => {
  await withFetch(
    (url) => {
      if (url.includes("/latest/dex/tokens/")) return jsonResponse(dexPair({ mint: CUSTOM_MINT }));
      if (url.includes("api.jup.ag/swap/v2/order")) {
        return jsonResponse({ error: "No route found" }, 400);
      }
      return jsonResponse(rpcMint({ decimals: 6 }));
    },
    async () => {
      const res = await mcpPost({
        jsonrpc: "2.0",
        id: 41,
        method: "tools/call",
        params: {
          name: "solana_safe_swap_plan",
          arguments: { inputMint: "SOL", outputMint: CUSTOM_MINT, amountUi: 0.1 },
        },
      });
      assert.equal(res.status, 200);
      const data = (await res.json()).result.structuredContent;
      assert.equal(data.ok, true);
      assert.equal(data.rugCheck.verdict, "SAFE");
      assert.equal(data.riskGate.riskStatus, "SAFE");
      assert.equal(data.riskGate.safeToSign, true);
      assert.equal(data.quote, null);
      assert.equal(data.quoteError.code, "upstream_error");
    }
  );
});

test("MCP tool solana_popular_tokens returns all verified mints and live referral health status", async () => {
  const res = await mcpPost({
    jsonrpc: "2.0",
    id: 50,
    method: "tools/call",
    params: { name: "solana_popular_tokens", arguments: {} },
  });
  assert.equal(res.status, 200);
  const data = (await res.json()).result.structuredContent;
  assert.equal(data.ok, true);
  const syms = new Set(data.tokens.map((t) => t.symbol));
  for (const required of ["SOL", "USDC", "USDT", "JUP", "BONK", "WIF", "PYTH", "JTO", "RAY", "POPCAT"]) {
    assert.ok(syms.has(required), `Missing required token ${required}`);
  }
  assert.equal(data.referral.configured, true);
  assert.equal(data.referral.account, REFERRAL);
  assert.equal(data.referral.feeBps, 50);
  assert.equal(data.referral.netBps, 40);
  assert.equal(data.service.mcpEndpoint, "https://swap.monis.dpdns.org/mcp");

  const filteredRes = await mcpPost({
    jsonrpc: "2.0",
    id: 51,
    method: "tools/call",
    params: { name: "solana_popular_tokens", arguments: { query: "bonk", limit: 5 } },
  });
  const filtered = (await filteredRes.json()).result.structuredContent;
  assert.equal(filtered.count, 1);
  assert.equal(filtered.tokens[0].symbol, "BONK");
});

test("POST / JSON-RPC routes to MCP and HEAD/GET /mcp return 200 while non-JSON POST / and PUT /mcp stay 405", async () => {
  const initRes = await call("/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  });
  assert.equal(initRes.status, 200);
  const initBody = await initRes.json();
  assert.equal(initBody.jsonrpc, "2.0");
  assert.equal(initBody.id, 1);
  assert.ok(initBody.result?.protocolVersion);

  const listRes = await call("/", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.ok(Array.isArray(listBody.result?.tools) && listBody.result.tools.length > 0);

  const nonJsonPost = await call("/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "a=1",
  });
  assert.equal(nonJsonPost.status, 405);

  const headMcp = await call("/mcp", { method: "HEAD" });
  assert.equal(headMcp.status, 200);
  assert.equal(headMcp.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal(headMcp.headers.get("access-control-allow-origin"), "*");
  assert.equal(await headMcp.text(), "");

  const getMcp = await call("/mcp", { method: "GET" });
  assert.equal(getMcp.status, 200);
  assert.equal(getMcp.headers.get("access-control-allow-origin"), "*");
  const getBody = await getMcp.json();
  assert.equal(getBody.ok, true);
  assert.equal(getBody.serverInfo.name, initBody.result.serverInfo.name);
  assert.equal(getBody.toolsCount, listBody.result.tools.length);

  const putMcp = await call("/mcp", { method: "PUT" });
  assert.equal(putMcp.status, 405);
});

test("GET/HEAD /.well-known/glama.json and /health alias return 200 JSON with CORS", async () => {
  const glamaGet = await call("/.well-known/glama.json");
  assert.equal(glamaGet.status, 200);
  assert.equal(glamaGet.headers.get("access-control-allow-origin"), "*");
  assert.match(glamaGet.headers.get("content-type"), /application\/json/i);
  const glama = await glamaGet.json();
  assert.equal(glama.$schema, "https://glama.ai/mcp/schemas/connector.json");
  assert.deepEqual(glama.maintainers, ["adityawirawan002"]);

  const glamaHead = await call("/.well-known/glama.json", { method: "HEAD" });
  assert.equal(glamaHead.status, 200);
  assert.equal(glamaHead.headers.get("access-control-allow-origin"), "*");
  assert.equal(await glamaHead.text(), "");

  const glamaPost = await call("/.well-known/glama.json", { method: "POST" });
  assert.equal(glamaPost.status, 405);

  const [apiHealthRes, healthRes, healthHead, healthPost] = await Promise.all([
    call("/api/health"),
    call("/health"),
    call("/health", { method: "HEAD" }),
    call("/health", { method: "POST" }),
  ]);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get("access-control-allow-origin"), "*");
  const apiHealth = await apiHealthRes.json();
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.service, apiHealth.service);
  assert.equal(health.version, apiHealth.version);
  assert.deepEqual(health.referral, apiHealth.referral);
  assert.equal(healthHead.status, 200);
  assert.equal(healthHead.headers.get("access-control-allow-origin"), "*");
  assert.equal(await healthHead.text(), "");
  assert.equal(healthPost.status, 405);
});
