import test from "node:test";
import assert from "node:assert/strict";
import worker, { __test } from "../dist/worker.mjs";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const POPCAT = "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr";
const TG_ENV = { TG_BOT_TOKEN: "123456:test-token", TG_WEBHOOK_SECRET: "hook-secret", MONI_THROTTLE: "0" };
const realFetch = globalThis.fetch;

function jsonResponse(body, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function rpcMint({ mintAuthority = null, freezeAuthority = null } = {}) {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      context: { slot: 480000000 },
      value: {
        data: {
          program: "spl-token",
          parsed: {
            info: {
              decimals: 6,
              supply: "1000000000000",
              mintAuthority,
              freezeAuthority,
              isInitialized: true,
            },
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

function dexscreener({ liquidity = 2_000_000, created = Date.now() - 1000 * 60 * 60 * 24 * 400, buys = 120, sells = 100 } = {}) {
  return {
    pairs: [
      {
        chainId: "solana",
        dexId: "raydium",
        pairAddress: "Pair111111111111111111111111111111111111111",
        baseToken: { address: JUP, name: "Jupiter", symbol: "JUP" },
        quoteToken: { address: USDC, name: "USD Coin", symbol: "USDC" },
        priceUsd: "0.9",
        liquidity: { usd: liquidity },
        fdv: 1_000_000_000,
        marketCap: 900_000_000,
        volume: { h24: 4_000_000 },
        priceChange: { h24: 1.1 },
        pairCreatedAt: created,
        txns: { h24: { buys, sells } },
        info: {},
      },
    ],
  };
}

function mockUpstream({ rpc = rpcMint(), dex = dexscreener() } = {}) {
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("https://api.telegram.org/")) {
      return jsonResponse({ ok: true, result: { message_id: 99 } });
    }
    if (url.includes("/latest/dex/tokens/")) return jsonResponse(dex);
    if (url.includes("solana") || url.includes("rpc")) return jsonResponse(rpc);
    return jsonResponse({ error: "unexpected" }, 500);
  };
  return calls;
}

function tgCall(path, update, env = TG_ENV, headers = { "x-telegram-bot-api-secret-token": "hook-secret" }) {
  return worker.fetch(
    new Request(`https://swap.test${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(update),
    }),
    env,
    {}
  );
}

function sentMessages(calls) {
  return calls
    .filter((call) => call.url.includes("/sendMessage"))
    .map((call) => JSON.parse(call.init.body));
}

test.beforeEach(() => {
  __test.reset();
  globalThis.fetch = realFetch;
});

test.afterEach(() => {
  globalThis.fetch = realFetch;
});

test("POST /tg/webhook rejects a missing or wrong secret token with 401 before any fetch", async () => {
  const calls = mockUpstream();
  const wrong = await tgCall("/tg/webhook", { update_id: 1 }, TG_ENV, { "x-telegram-bot-api-secret-token": "nope" });
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).code, "tg_unauthorized");
  const missing = await tgCall("/tg/webhook", { update_id: 1 }, TG_ENV, {});
  assert.equal(missing.status, 401);
  assert.equal(calls.length, 0);
});

test("POST /tg/webhook returns 503 when TG_BOT_TOKEN is not configured", async () => {
  const calls = mockUpstream();
  const res = await tgCall("/tg/webhook", { update_id: 1 }, { MONI_THROTTLE: "0" });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, "tg_not_configured");
  assert.equal(calls.length, 0);
});

test("POST /tg/webhook only accepts POST and JSON bodies", async () => {
  const calls = mockUpstream();
  const get = await worker.fetch(new Request("https://swap.test/tg/webhook"), TG_ENV, {});
  assert.equal(get.status, 405);
  const bad = await worker.fetch(
    new Request("https://swap.test/tg/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "hook-secret" },
      body: "{not json",
    }),
    TG_ENV,
    {}
  );
  assert.equal(bad.status, 400);
  assert.equal(calls.length, 0);
});

test("/start and /help explain the bot in one message", async () => {
  const calls = mockUpstream();
  for (const text of ["/start", "/help", "/help@moni_bot"]) {
    __test.reset();
    const res = await tgCall("/tg/webhook", {
      update_id: 1,
      message: { message_id: 1, chat: { id: 42, type: "private" }, text },
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
  }
  const messages = sentMessages(calls);
  assert.equal(messages.length, 3);
  for (const message of messages) {
    assert.equal(message.chat_id, 42);
    assert.equal(message.parse_mode, "HTML");
    assert.match(message.text, /Paste any Solana token mint/);
    assert.match(message.text, /\/check/);
    assert.match(message.text, /\/tools/);
    assert.match(message.text, /\/swap/);
    const btn = message.reply_markup?.inline_keyboard?.[0]?.[0];
    assert.deepEqual(btn, {
      text: "Open Global Tools & 197-Coin Swap",
      web_app: { url: "https://tools.monis.dpdns.org/tma" },
    });
  }
});

test("/tools launches the Global MoniTools Mini App with web_app in private and url in groups", async () => {
  const calls = mockUpstream();
  const dm = await tgCall("/tg/webhook", {
    update_id: 10,
    message: { message_id: 10, chat: { id: 42, type: "private" }, text: "/tools" },
  });
  assert.equal(dm.status, 200);
  const grp = await tgCall("/tg/webhook", {
    update_id: 11,
    message: { message_id: 11, chat: { id: -100777, type: "supergroup" }, text: "/tools@freshbot37123_bot" },
  });
  assert.equal(grp.status, 200);

  const [dmMsg, grpMsg] = sentMessages(calls);
  assert.match(dmMsg.text, /MoniTools/);
  assert.match(dmMsg.text, /197-Coin Swap/);
  assert.deepEqual(dmMsg.reply_markup.inline_keyboard[0][0], {
    text: "Open Global Tools & 197-Coin Swap",
    web_app: { url: "https://tools.monis.dpdns.org/tma" },
  });
  assert.deepEqual(grpMsg.reply_markup.inline_keyboard[0][0], {
    text: "Open Global Tools & 197-Coin Swap",
    url: "https://tools.monis.dpdns.org/tma",
  });
});

test("/swap without a mint exposes the Mini App + Solana terminal; /swap <mint> checks the mint", async () => {
  const calls = mockUpstream();
  const res1 = await tgCall("/tg/webhook", {
    update_id: 12,
    message: { message_id: 12, chat: { id: 42, type: "private" }, text: "/swap" },
  });
  assert.equal(res1.status, 200);
  const res2 = await tgCall("/tg/webhook", {
    update_id: 13,
    message: { message_id: 13, chat: { id: 42, type: "private" }, text: `/swap ${JUP}` },
  });
  assert.equal(res2.status, 200);

  const [launcher, card] = sentMessages(calls);
  assert.match(launcher.text, /197-Coin Swap/);
  assert.deepEqual(launcher.reply_markup.inline_keyboard[0][0], {
    text: "Open Global Tools & 197-Coin Swap",
    web_app: { url: "https://tools.monis.dpdns.org/tma" },
  });
  assert.deepEqual(launcher.reply_markup.inline_keyboard[1][0], {
    text: "Open Solana Safety Swap Terminal",
    url: "https://swap.monis.dpdns.org",
  });
  assert.match(card.text, /<b>🛡 JUP — ✅ SAFE<\/b> · <b>100\/100<\/b>/);
  assert.equal(card.reply_markup.inline_keyboard[0][0].url, `https://swap.monis.dpdns.org/token/${JUP}`);
});

test("/check <mint> sends the full safety card with the swap button", async () => {
  const calls = mockUpstream();
  const res = await tgCall("/tg/webhook", {
    update_id: 2,
    message: { message_id: 2, chat: { id: -100123, type: "supergroup" }, text: `/check ${JUP}` },
  });
  assert.equal(res.status, 200);
  const [message] = sentMessages(calls);
  assert.ok(message, "sendMessage must be called");
  assert.match(message.text, /<b>🛡 JUP — ✅ SAFE<\/b> · <b>100\/100<\/b>/);
  assert.match(message.text, new RegExp(`<code>${JUP}</code>`));
  assert.match(message.text, /Mint authority: <b>Renounced<\/b>/);
  assert.match(message.text, /Freeze authority: <b>Renounced<\/b>/);
  assert.match(message.text, /Liquidity: <b>\$2\.00M<\/b>/);
  assert.match(message.text, /Pair age: <b>400\.0d<\/b>/);
  assert.match(message.text, /24h buys \/ sells: <b>120 \/ 100<\/b>/);
  assert.equal(message.reply_markup.inline_keyboard[0][0].text, "Swap Safely on moni-swap (0.5% transparent fee)");
  assert.equal(message.reply_markup.inline_keyboard[0][0].url, `https://swap.monis.dpdns.org/token/${JUP}`);
});

test("a bare mint pasted in a group is detected and checked", async () => {
  const calls = mockUpstream();
  const res = await tgCall("/tg/webhook", {
    update_id: 3,
    message: { message_id: 3, chat: { id: -100456, type: "group" }, text: `is this safe? ${JUP} thanks` },
  });
  assert.equal(res.status, 200);
  // Immediate duplicate paste of the same mint in the same group is deduplicated (anti-spam).
  const dup = await tgCall("/tg/webhook", {
    update_id: 30,
    message: { message_id: 30, chat: { id: -100456, type: "group" }, text: `again ${JUP}` },
  });
  assert.equal(dup.status, 200);
  // System/Token program IDs pasted in a group are ignored to prevent noise.
  const noise = await tgCall("/tg/webhook", {
    update_id: 31,
    message: { message_id: 31, chat: { id: -100456, type: "group" }, text: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
  });
  assert.equal(noise.status, 200);
  const msgs = sentMessages(calls);
  assert.equal(msgs.length, 1);
  const [message] = msgs;
  assert.ok(message);
  assert.equal(message.reply_to_message_id, 3);
  assert.match(message.text, /JUP — ✅ SAFE/);
  assert.match(message.text, /Price <b>\$0\.900000<\/b>/);
  assert.equal(message.reply_markup.inline_keyboard[0][0].url, `https://swap.monis.dpdns.org/token/${JUP}`);
  assert.equal(message.reply_markup.inline_keyboard[1][0].url, `https://dexscreener.com/solana/${JUP}`);
  assert.match(message.reply_markup.inline_keyboard[1][1].url, /startgroup=true$/);
});

test("a risky mint maps to HIGH RISK with the same swap button", async () => {
  const calls = mockUpstream({
    rpc: rpcMint({ mintAuthority: "Auth111111111111111111111111111111111111111", freezeAuthority: "Freeze11111111111111111111111111111111111111" }),
    dex: dexscreener({ liquidity: 5_000, created: Date.now() - 1000 * 60 * 60 * 2, buys: 10, sells: 80 }),
  });
  const res = await tgCall("/tg/webhook", {
    update_id: 4,
    message: { message_id: 4, chat: { id: 7, type: "private" }, text: POPCAT },
  });
  assert.equal(res.status, 200);
  const [message] = sentMessages(calls);
  assert.match(message.text, /HIGH RISK/);
  assert.match(message.text, /Mint authority: <b>Live<\/b>/);
  assert.match(message.text, /Freeze authority: <b>Live<\/b>/);
  assert.match(message.text, /Liquidity: <b>\$5\.0k<\/b>/);
  assert.match(message.text, /Pair age: <b>2\.0h<\/b>/);
  assert.match(message.text, /24h buys \/ sells: <b>10 \/ 80<\/b>/);
  assert.equal(message.reply_markup.inline_keyboard[0][0].url, `https://swap.monis.dpdns.org/token/${POPCAT}`);
});

test("inline_query answers with a card and a production swap deep-link", async () => {
  const calls = mockUpstream();
  const res = await tgCall("/tg/webhook", {
    update_id: 5,
    inline_query: { id: "inline-1", from: { id: 9 }, query: `@moni_bot ${JUP}` },
  });
  assert.equal(res.status, 200);
  const answer = calls.find((call) => call.url.includes("/answerInlineQuery"));
  assert.ok(answer, "answerInlineQuery must be called");
  const payload = JSON.parse(answer.init.body);
  assert.equal(payload.inline_query_id, "inline-1");
  assert.equal(payload.results.length, 1);
  const result = payload.results[0];
  assert.equal(result.type, "article");
  assert.match(result.title, /JUP — SAFE · 100\/100/);
  assert.equal(result.reply_markup.inline_keyboard[0][0].url, `https://swap.monis.dpdns.org/token/${JUP}`);
  assert.match(result.input_message_content.message_text, /Mint authority/);
});

test("inline_query without a mint returns an empty result set plus a switch-pm hint", async () => {
  const calls = mockUpstream();
  const res = await tgCall("/tg/webhook", {
    update_id: 6,
    inline_query: { id: "inline-2", from: { id: 9 }, query: "@moni_bot hello" },
  });
  assert.equal(res.status, 200);
  const answer = calls.find((call) => call.url.includes("/answerInlineQuery"));
  const payload = JSON.parse(answer.init.body);
  assert.deepEqual(payload.results, []);
  assert.match(payload.switch_pm_text, /Paste a Solana mint/);
  assert.equal(calls.filter((call) => call.url.includes("/latest/dex/tokens/")).length, 0);
});

test("telegram helper card escapes hostile token symbols and mint text", () => {
  const payload = {
    mint: { address: JUP, symbol: "<script>&" },
    verdict: "CAUTION",
    score: 55,
    flags: [
      { code: "mint_authority", value: "Live & <bad>" },
      { code: "freeze_authority", value: "Renounced" },
      { code: "liquidity", value: "$1.00k" },
      { code: "pair_age", value: "3.0d" },
      { code: "trade_balance", value: "1 / 2" },
    ],
  };
  const card = __test.tgCard(payload, "https://swap.monis.dpdns.org");
  assert.match(card, /&lt;script&gt;&amp;/);
  assert.match(card, /Live &amp; &lt;bad&gt;/);
  assert.doesNotMatch(card, /<script>/);
});

test("set_tg_webhook.mjs is dry-run by default and never prints secrets", async () => {
  const { spawnSync } = await import("node:child_process");
  const { dirname, join, resolve } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const run = spawnSync(
    process.execPath,
    [join(root, "scripts/set_tg_webhook.mjs"), "--token", "123456:super-secret-token", "--secret", "hook-secret-value"],
    { encoding: "utf8" }
  );
  assert.equal(run.status, 0);
  assert.match(run.stdout, /DRY RUN/);
  assert.match(run.stdout, /https:\/\/swap\.monis\.dpdns\.org\/tg\/webhook/);
  assert.match(run.stdout, /secret header configured/);
  assert.doesNotMatch(run.stdout, /super-secret-token/);
  assert.doesNotMatch(run.stdout, /hook-secret-value/);
  assert.match(run.stdout, /Re-run with --apply/);
});
