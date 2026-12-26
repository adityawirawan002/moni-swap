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
const WSOL = "So11111111111111111111111111111111111111112";
const MSOL = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
const JITOSOL = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
const PNUT = "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump";
const PUMP = "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn";
const CBBTC = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
const MOODENG = "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY";
const SPX = "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr";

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
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, new RegExp(`"out":"${JUP}"`));
  assert.match(html, /"outMeta":\{"symbol":"JUP","name":"Jupiter"/);
  assert.match(html, /Popular token checks/);
  assert.match(html, new RegExp(`href="/token/${BONK}"`));
  assert.doesNotMatch(html, /__SEO_|__POPULAR_LINKS__|__QUICK_LINKS__/);
  assert.doesNotMatch(html, /<!--<script type="application\/ld\+json">/);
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
  const allLocs = xml.match(/<loc>https:\/\/swap\.test\//g) || [];
  const tokenLocs = xml.match(/<loc>https:\/\/swap\.test\/token\//g) || [];
  assert.ok(allLocs.length >= 51, `expected >= 51 sitemap URLs, got ${allLocs.length}`);
  assert.equal(allLocs.length, 51);
  assert.equal(tokenLocs.length, 50);
  for (const mint of [JUP, BONK, USDC, WIF, WSOL, PNUT, PUMP, CBBTC, MOODENG, SPX]) {
    assert.match(xml, new RegExp(`<loc>https://swap\\.test/token/${mint}</loc>`));
  }
});

test("curated mint table is complete and every mint is a valid base58 pubkey", () => {
  assert.ok(__test.curated.length >= 50, `expected >= 50 curated tokens, got ${__test.curated.length}`);
  assert.equal(__test.curated.length, 50);
  const symbols = __test.curated.map((token) => token.symbol);
  assert.equal(new Set(symbols).size, 50);
  assert.equal(new Set(symbols.map((s) => s.toUpperCase())).size, 50);
  assert.equal(new Set(__test.curated.map((token) => token.mint)).size, 50);
  for (const token of __test.curated) {
    assert.ok(__test.isPubkey(token.mint), `${token.symbol} mint must be base58`);
    assert.ok(Number.isInteger(token.decimals), `${token.symbol} decimals`);
  }
});

test("newly added /token/<mint> pages render HTTP 200, token-specific FAQPage JSON-LD, canonical URL, and internal-link strips", async () => {
  for (const [symbol, mint] of [
    ["PNUT", PNUT],
    ["PUMP", PUMP],
    ["CBBTC", CBBTC],
    ["MOODENG", MOODENG],
  ]) {
    const res = await call(`/token/${mint}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, new RegExp(`<link rel="canonical" href="https://swap\\.test/token/${mint}">`));
    assert.doesNotMatch(html, /<!--<script type="application\/ld\+json">/);

    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldBlocks.length >= 2, `expected >= 2 JSON-LD blocks on /token/${mint}`);
    const tokenGraph = JSON.parse(ldBlocks[1][1])["@graph"];
    const webApp = tokenGraph.find((item) => item["@type"] === "WebApplication");
    const faq = tokenGraph.find((item) => item["@type"] === "FAQPage");
    assert.ok(webApp, `expected WebApplication in token JSON-LD for ${symbol}`);
    assert.ok(faq, `expected FAQPage in token JSON-LD for ${symbol}`);
    const questions = faq.mainEntity.map((q) => q.name);
    assert.ok(
      questions.includes(`How does MoniSwap check if ${symbol} is a rug pull?`),
      `missing rug-pull FAQ for ${symbol}`
    );
    assert.ok(questions.includes("Is MoniSwap non-custodial?"));
    assert.ok(questions.includes("What is the swap fee?"));

    // Quick rug-check strip (8-10 chips) + full 50-token directory
    const quickNavMatch = html.match(/<nav class="quick-checks"[\s\S]*?<\/nav>/);
    assert.ok(quickNavMatch, "expected quick-checks internal-link strip");
    const quickChips = quickNavMatch[0].match(/href="\/token\/[^"]+"/g) || [];
    assert.ok(quickChips.length >= 8 && quickChips.length <= 10, `expected 8-10 quick chips, got ${quickChips.length}`);

    const popularNavMatch = html.match(/<nav class="popular-links"[\s\S]*?<\/nav>/);
    assert.ok(popularNavMatch, "expected popular-links directory");
    const popularChips = popularNavMatch[0].match(/href="\/token\/[^"]+"/g) || [];
    assert.equal(popularChips.length, 50);
    assert.match(popularNavMatch[0], new RegExp(`href="/token/${mint}" aria-current="page"`));
  }
});

test("blue chips (USDC, WSOL, JUP, mSOL, jitoSOL) remain SAFE 100/100 and new meme tokens do not bypass rug checks", async () => {
  const prevFetch = globalThis.fetch;
  const makeRpc = ({ mintAuthority = null, freezeAuthority = null, decimals = 6 } = {}) => ({
    jsonrpc: "2.0",
    id: 1,
    result: {
      value: {
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        data: {
          program: "spl-token",
          parsed: {
            type: "mint",
            info: { decimals, isInitialized: true, mintAuthority, freezeAuthority, supply: "1000000000000" },
          },
        },
      },
    },
  });
  try {
    const blueCases = [
      [USDC, { mintAuthority: "2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9", freezeAuthority: "3sNBr7kMccME5D55xNgsmYpZnzPgP2g12CixAajXypn6", decimals: 6 }],
      [WSOL, { decimals: 9 }],
      [JUP, { decimals: 6 }],
      [MSOL, { mintAuthority: "3JLPCS1qM2zRw3Dp6V4hZnYHd4toMNPkNesXdX9tg6KM", decimals: 9 }],
      [JITOSOL, { mintAuthority: "6iQKfEyhr3bZMotVkW6beNZz5CPAkiwvgV2CTje9pVSS", decimals: 9 }],
    ];
    for (const [mint, rpcOpts] of blueCases) {
      __test.reset();
      globalThis.fetch = async (url) => {
        const u = String(url);
        if (u.includes("dexscreener") || u.includes("geckoterminal")) {
          return new Response(JSON.stringify({ pairs: [], data: [] }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify(makeRpc(rpcOpts)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      };
      const res = await call(`/api/safety?mint=${mint}`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.verdict, "SAFE", `${mint} must remain SAFE`);
      assert.equal(body.score, 100, `${mint} must remain 100/100`);
    }

    // Newly added meme token (PNUT) must NOT get blue-chip exemption when DexScreener has no pairs
    __test.reset();
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("dexscreener") || u.includes("geckoterminal")) {
        return new Response(JSON.stringify({ pairs: [], data: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify(makeRpc({ decimals: 6 })), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    const pnutRes = await call(`/api/safety?mint=${PNUT}`);
    const pnutBody = await pnutRes.json();
    assert.notEqual(pnutBody.verdict, "SAFE");
    assert.ok(pnutBody.score < 80, `expected non-blue-chip PNUT without market data to score < 80, got ${pnutBody.score}`);
  } finally {
    globalThis.fetch = prevFetch;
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
    const expectedOg = path === "/" ? "https://swap.test/og/default.svg" : `https://swap.test/og${path}.svg`;
    assert.match(html, new RegExp(`<meta property="og:image" content="${expectedOg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`));
    assert.match(html, /<meta property="og:image:width" content="1200">/);
    assert.match(html, /<meta property="og:image:height" content="630">/);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(html, new RegExp(`<meta name="twitter:image" content="${expectedOg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`));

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

  const hostileTokenRes = await call(`/token/${PNUT}`, {}, { ...ENV, PUBLIC_ORIGIN: 'https://swap.test/</script><svg/onload=1>' });
  assert.equal(hostileTokenRes.status, 200);
  const hostileTokenHtml = await hostileTokenRes.text();
  assert.doesNotMatch(hostileTokenHtml, /<svg\/onload=1>/);
  assert.doesNotMatch(hostileTokenHtml, /<\/script><svg/);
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

test("GET and HEAD /og/default.svg return 1200x630 branded SVG with strict CSP and cache headers", async () => {
  const res = await call("/og/default.svg");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal(res.headers.get("cache-control"), "public, max-age=300");
  assert.equal(res.headers.get("content-security-policy"), "default-src 'none'");
  const svg = await res.text();
  assert.match(svg, /<svg[^>]+width="1200"[^>]+height="630"[^>]+viewBox="0 0 1200 630"/);
  assert.match(svg, /Swap Solana Tokens/);
  assert.match(svg, /Without Stepping on a /);
  assert.match(svg, /Live Mint\/Freeze &amp; Liquidity Shield · Jupiter Ultra V2/);
  assert.match(svg, /swap\.monis\.dpdns\.org/);

  const head = await call("/og/default.svg", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal(head.headers.get("content-security-policy"), "default-src 'none'");
  assert.equal((await head.text()).length, 0);
});

test("GET and HEAD /og/token/<mint>.svg render blue-chip, curated, uncurated, and XSS-safe cards", async () => {
  // 1) Curated Blue-Chip token (JUP)
  const jupRes = await call(`/og/token/${JUP}.svg`);
  assert.equal(jupRes.status, 200);
  assert.equal(jupRes.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal(jupRes.headers.get("cache-control"), "public, max-age=300");
  assert.equal(jupRes.headers.get("content-security-policy"), "default-src 'none'");
  const jupSvg = await jupRes.text();
  assert.match(jupSvg, /width="1200" height="630" viewBox="0 0 1200 630"/);
  assert.match(jupSvg, />JUP</);
  assert.match(jupSvg, />Jupiter</);
  assert.match(jupSvg, /JUPyiw…NsDvCN/);
  assert.match(jupSvg, /BLUE-CHIP VERIFIED SHIELD/);
  assert.match(jupSvg, /Pre-Swap Mint, Freeze &amp; Liquidity Verification · Jupiter Ultra V2/);
  assert.match(jupSvg, new RegExp(`swap\\.monis\\.dpdns\\.org/token/${JUP}`));

  const jupHead = await call(`/og/token/${JUP}.svg`, { method: "HEAD" });
  assert.equal(jupHead.status, 200);
  assert.equal(jupHead.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal((await jupHead.text()).length, 0);

  // 2) Curated non-blue-chip token (PNUT)
  const pnutRes = await call(`/og/token/${PNUT}.svg`);
  assert.equal(pnutRes.status, 200);
  const pnutSvg = await pnutRes.text();
  assert.match(pnutSvg, />PNUT</);
  assert.match(pnutSvg, />Peanut the Squirrel</);
  assert.match(pnutSvg, /LIVE RUG-CHECK SHIELD/);
  assert.doesNotMatch(pnutSvg, /BLUE-CHIP VERIFIED SHIELD/);

  // 3) Uncurated valid pubkey fallback
  const custom = "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA";
  const customRes = await call(`/og/token/${custom}.svg`);
  assert.equal(customRes.status, 200);
  const customSvg = await customRes.text();
  assert.match(customSvg, /AWLoj1…dHa8DA/);
  assert.match(customSvg, /Custom Solana SPL Token/);
  assert.match(customSvg, /LIVE RUG-CHECK SHIELD/);

  // 4) Hostile XSS mint path is strictly escaped
  const xssRes = await call(`/og/token/${encodeURIComponent('<script>alert(1)</script>')}.svg`);
  assert.equal(xssRes.status, 200);
  assert.equal(xssRes.headers.get("content-security-policy"), "default-src 'none'");
  const xssSvg = await xssRes.text();
  assert.doesNotMatch(xssSvg, /<script>/i);
  assert.match(xssSvg, /&lt;script/);
});

test("GET and HEAD /feed.xml serve valid RSS 2.0 with all 50 curated tokens and strict XML escaping", async () => {
  const prodEnv = { ...ENV, PUBLIC_ORIGIN: "https://swap.monis.dpdns.org" };
  const res = await call("/feed.xml", {}, prodEnv);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/rss+xml; charset=utf-8");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal(res.headers.get("cache-control"), "public, max-age=300, s-maxage=300");
  assert.match(res.headers.get("content-security-policy") || "", /default-src 'self'/);

  const xml = await res.text();
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<rss version="2\.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/);
  assert.match(
    xml,
    /<atom:link href="https:\/\/swap\.monis\.dpdns\.org\/feed\.xml" rel="self" type="application\/rss\+xml"\/>/
  );

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  assert.equal(items.length, 50);
  assert.equal(__test.curated.length, 50);
  for (const token of __test.curated) {
    assert.ok(xml.includes(`<link>https://swap.monis.dpdns.org/token/${token.mint}</link>`), `missing link for ${token.symbol}`);
    assert.ok(xml.includes(token.mint), `missing mint ${token.mint}`);
  }
  assert.match(xml, /Non-custodial Jupiter Ultra V2/);
  assert.match(xml, /Rug-Shield/);

  const head = await call("/feed.xml", { method: "HEAD" }, prodEnv);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "application/rss+xml; charset=utf-8");
  assert.equal(head.headers.get("access-control-allow-origin"), "*");
  assert.equal(head.headers.get("cache-control"), "public, max-age=300, s-maxage=300");
  assert.equal((await head.text()).length, 0);

  const post = await call("/feed.xml", { method: "POST" });
  assert.equal(post.status, 405);

  // Strict XML entity escaping for all 5 XML special chars: & < > " '
  assert.equal(__test.escXml(`a&b<c>d"e'f`), "a&amp;b&lt;c&gt;d&quot;e&apos;f");
  const hostileXml = __test.renderRssFeed("https://swap.monis.dpdns.org", [
    { symbol: `X&<>"'`, name: `<script>alert('xss')</script>`, mint: JUP, decimals: 6 },
  ]);
  assert.doesNotMatch(hostileXml, /<script>/i);
  assert.match(hostileXml, /X&amp;&lt;&gt;&quot;&apos;/);
  assert.match(hostileXml, /&lt;script&gt;alert\(&apos;xss&apos;\)&lt;\/script&gt;/);
});

test("GET and HEAD /feed.json serve valid JSON Feed 1.1 with all 50 curated tokens", async () => {
  const prodEnv = { ...ENV, PUBLIC_ORIGIN: "https://swap.monis.dpdns.org" };
  const res = await call("/feed.json", {}, prodEnv);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/feed+json; charset=utf-8");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal(res.headers.get("cache-control"), "public, max-age=300, s-maxage=300");

  const feed = await res.json();
  assert.equal(feed.version, "https://jsonfeed.org/version/1.1");
  assert.equal(feed.home_page_url, "https://swap.monis.dpdns.org/");
  assert.equal(feed.feed_url, "https://swap.monis.dpdns.org/feed.json");
  assert.equal(feed.items.length, 50);
  for (let i = 0; i < __test.curated.length; i++) {
    const token = __test.curated[i];
    const item = feed.items[i];
    assert.equal(item.url, `https://swap.monis.dpdns.org/token/${token.mint}`);
    assert.equal(item.id, item.url);
    assert.ok(item.title.includes(token.symbol));
    assert.ok(item.title.includes(token.name));
    assert.ok(item.summary.includes(token.mint));
    assert.match(item.summary, /Non-custodial Jupiter Ultra V2/);
  }

  const head = await call("/feed.json", { method: "HEAD" }, prodEnv);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "application/feed+json; charset=utf-8");
  assert.equal(head.headers.get("access-control-allow-origin"), "*");
  assert.equal(head.headers.get("cache-control"), "public, max-age=300, s-maxage=300");
  assert.equal((await head.text()).length, 0);

  const post = await call("/feed.json", { method: "POST" });
  assert.equal(post.status, 405);
});

test("HTML head advertises RSS 2.0 and JSON Feed 1.1 alternate links on home and token pages", async () => {
  const prodEnv = { ...ENV, PUBLIC_ORIGIN: "https://swap.monis.dpdns.org" };
  for (const path of ["/", `/token/${JUP}`]) {
    const res = await call(path, {}, prodEnv);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(
      html,
      /<link rel="alternate" type="application\/rss\+xml"[^>]+href="https:\/\/swap\.monis\.dpdns\.org\/feed\.xml">/
    );
    assert.match(
      html,
      /<link rel="alternate" type="application\/feed\+json"[^>]+href="https:\/\/swap\.monis\.dpdns\.org\/feed\.json">/
    );
  }
  const testOriginRes = await call("/");
  const testOriginHtml = await testOriginRes.text();
  assert.match(testOriginHtml, /<link rel="alternate" type="application\/rss\+xml"[^>]+href="https:\/\/swap\.test\/feed\.xml">/);
  assert.match(testOriginHtml, /<link rel="alternate" type="application\/feed\+json"[^>]+href="https:\/\/swap\.test\/feed\.json">/);
});

test("Wave 37A conversion UX: compact above-the-fold layout and Phantom Mobile deep link without innerHTML in walletMenu", async () => {
  const res = await call("/");
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("content-security-policy")?.includes("default-src 'self'"));
  const html = await res.text();
  assert.match(html, /phantom\.app\/ul\/browse\//);
  assert.match(html, /Open in Phantom Mobile ↗/);
  assert.doesNotMatch(html, /els\.walletMenu\.innerHTML\s*=/);
});
