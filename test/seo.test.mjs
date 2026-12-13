import test from "node:test";
import assert from "node:assert/strict";
import worker, { __test } from "../dist/worker.mjs";

const ENV = {
  REFERRAL_ACCOUNT: "6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV",
  MONI_THROTTLE: "0",
  PUBLIC_ORIGIN: "https://swap.test",
};

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

function call(path, init = {}, env = ENV) {
  return worker.fetch(new Request(`https://swap.test${path}`, init), env, {});
}

test.beforeEach(() => {
  __test.reset();
});

test("GET /token/<mint> serves mint-specific SEO and pre-selects the output token", async () => {
  const res = await call(`/token/${JUP}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  const html = await res.text();

  assert.match(html, /<title>JUP Rug Check &amp; Instant Swap/);
  assert.match(html, new RegExp(`<link rel="canonical" href="https://swap\\.test/token/${JUP}">`));
  assert.match(html, /<meta name="description" content="Check JUP/);
  assert.match(html, /<meta property="og:title" content="JUP rug check/);
  assert.match(html, /<meta property="og:url" content="https:\/\/swap\.test\/token\/JUP/);
  assert.match(html, /"@type":"FinancialProduct"/);
  assert.match(html, /"@type":"WebApplication"/);
  assert.match(html, new RegExp(`"out":"${JUP}"`));
  assert.match(html, /"outMeta":\{"symbol":"JUP","name":"Jupiter"/);
  assert.match(html, /Popular token checks/);
  assert.match(html, new RegExp(`href="/token/${BONK}"`));
  assert.doesNotMatch(html, /__SEO_|__POPULAR_LINKS__/);
});

test("GET /token/<invalid> is a 404 with noindex and no terminal", async () => {
  const res = await call("/token/not-a-mint");
  assert.equal(res.status, 404);
  assert.match(res.headers.get("content-type"), /text\/html/);
  const html = await res.text();
  assert.match(html, /not a Solana mint/i);
  assert.match(html, /noindex/);
  assert.doesNotMatch(html, /id="swapBtn"/);
});

test("GET /token/<unknown valid pubkey> still renders a custom-token landing", async () => {
  const custom = "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA";
  const res = await call(`/token/${custom}`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, new RegExp(`"out":"${custom}"`));
  assert.match(html, /"outMeta":\{"mint":"AWLoj1kv/);
  assert.match(html, /"symbol":"MINT"/);
});

test("?out=, ?in= and ?amount= deep-link into the swap terminal", async () => {
  const res = await call(`/?in=${USDC}&out=${BONK}&amount=12.5`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, new RegExp(`"out":"${BONK}"`));
  assert.match(html, new RegExp(`"in":"${USDC}"`));
  assert.match(html, /"amount":"12.5"/);
  assert.match(html, /"outMeta":\{"symbol":"BONK"/);
  assert.match(html, /"inMeta":\{"symbol":"USDC"/);
});

test("invalid or hostile deep-link values are ignored, not echoed into config", async () => {
  const res = await call(`/?out=not-a-mint&in=${WIF}&amount=1e9`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /"out":null/);
  assert.match(html, /"amount":null/);
  assert.match(html, new RegExp(`"in":"${WIF}"`));
  assert.doesNotMatch(html, /not-a-mint/);
});

test("/token/<mint> keeps explicit ?in= and ?amount= overrides", async () => {
  const res = await call(`/token/${BONK}?in=${USDC}&amount=250`);
  const html = await res.text();
  assert.match(html, new RegExp(`"out":"${BONK}"`));
  assert.match(html, new RegExp(`"in":"${USDC}"`));
  assert.match(html, /"amount":"250"/);
  assert.match(html, /<title>BONK Rug Check/);
});

test("/sitemap.xml lists the root plus every curated token landing page", async () => {
  const res = await call("/sitemap.xml");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/xml/);
  const xml = await res.text();
  assert.match(xml, /<loc>https:\/\/swap\.test\/<\/loc>/);
  assert.equal((xml.match(/<loc>https:\/\/swap\.test\/token\//g) || []).length, 25);
  for (const mint of [JUP, BONK, USDC, WIF, "So11111111111111111111111111111111111111112"]) {
    assert.match(xml, new RegExp(`<loc>https://swap\\.test/token/${mint}</loc>`));
  }
});

test("curated mint table is complete and every mint is a valid base58 pubkey", () => {
  assert.equal(__test.curated.length, 25);
  const symbols = __test.curated.map((token) => token.symbol);
  assert.equal(new Set(symbols).size, 25);
  assert.equal(new Set(__test.curated.map((token) => token.mint)).size, 25);
  for (const token of __test.curated) {
    assert.ok(__test.isPubkey(token.mint), `${token.symbol} mint must be base58`);
    assert.ok(Number.isInteger(token.decimals), `${token.symbol} decimals`);
  }
});

test("HEAD /token/<mint> returns the SEO headers without a body", async () => {
  const res = await call(`/token/${JUP}`, { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.equal((await res.text()).length, 0);
});
