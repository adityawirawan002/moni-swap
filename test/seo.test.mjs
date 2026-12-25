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

test("GET / and /token/<mint> include companion tools links, OpenGraph, canonical, and valid JSON-LD", async () => {
  for (const path of ["/", `/token/${JUP}`, `/token/${USDC}`]) {
    const res = await call(path);
    assert.equal(res.status, 200);
    const csp = res.headers.get("content-security-policy") || "";
    assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
    assert.match(csp, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);

    const html = await res.text();
    assert.match(html, /<link rel="canonical" href="https:\/\/swap\.test\//);
    assert.match(html, /<meta property="og:title" content="/);
    assert.match(html, /<meta property="og:description" content="/);
    assert.match(html, /<meta property="og:url" content="https:\/\/swap\.test\//);
    assert.match(html, /<meta property="og:image" content="https:\/\/swap\.test\/og\.png">/);

    assert.match(html, /https:\/\/adityawirawan002\.github\.io\/solana-rug-swap-mcp\//);
    assert.match(html, /npx @moni73\/solana-rug-swap-mcp/);
    assert.match(html, /https:\/\/github\.com\/adityawirawan002\/solana-rug-shield-extension/);
    assert.match(html, /https:\/\/route\.monis\.dpdns\.org\/bridge\/solana-to-base/);
    assert.match(html, /https:\/\/sharp\.monis\.dpdns\.org\//);

    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldBlocks.length >= (path === "/" ? 1 : 2), `expected JSON-LD blocks on ${path}`);
    let hasWebApp = false;
    for (const [, raw] of ldBlocks) {
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      if (items.some((item) => item["@type"] === "WebApplication")) hasWebApp = true;
    }
    assert.ok(hasWebApp, `expected WebApplication JSON-LD on ${path}`);
  }
});

test("escHtml strictly escapes HTML special characters and hostile /token/<invalid> paths", async () => {
  assert.equal(
    __test.escHtml(`<script>"&'</script>`),
    "&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;"
  );
  const res = await call(`/token/${encodeURIComponent('<img src=x onerror="alert(1)">')}`);
  assert.equal(res.status, 404);
  const html = await res.text();
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img/);

  const hostileRes = await call("/", {}, { ...ENV, PUBLIC_ORIGIN: 'https://swap.test/"><svg/onload=1>' });
  assert.equal(hostileRes.status, 200);
  const hostileHtml = await hostileRes.text();
  assert.doesNotMatch(hostileHtml, /<svg\/onload=1>/);
  assert.match(hostileHtml, /&quot;&gt;&lt;svg\/onload=1&gt;/);
});

test("GET and HEAD /favicon.ico return 200 SVG to prevent browser 404 errors", async () => {
  const getRes = await call("/favicon.ico");
  assert.equal(getRes.status, 200);
  assert.match(getRes.headers.get("content-type"), /image\/svg\+xml/);
  const svg = await getRes.text();
  assert.match(svg, /^<svg /);

  const headRes = await call("/favicon.ico", { method: "HEAD" });
  assert.equal(headRes.status, 200);
  assert.equal((await headRes.text()).length, 0);
});

test("GET and HEAD /a94e7c3f8b214d609e5f1a3c7d82b4e6.txt return IndexNow verification key", async () => {
  const getRes = await call("/a94e7c3f8b214d609e5f1a3c7d82b4e6.txt");
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(await getRes.text(), "a94e7c3f8b214d609e5f1a3c7d82b4e6");

  const headRes = await call("/a94e7c3f8b214d609e5f1a3c7d82b4e6.txt", { method: "HEAD" });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal((await headRes.text()).length, 0);
});
