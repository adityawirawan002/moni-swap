#!/usr/bin/env node
/**
 * Bind the moni-swap Telegram bot webhook.
 *
 * Dry-run by default: prints the exact setWebhook call with every secret
 * redacted. Pass --apply to actually call the Telegram Bot API.
 *
 *   node scripts/set_tg_webhook.mjs \
 *     --token "$TG_BOT_TOKEN" --secret "$TG_WEBHOOK_SECRET" --apply
 *
 * The token and secret are read from CLI flags or the environment only. This
 * script never reads .secrets/ and never prints a token or secret value.
 */

const DEFAULT_WEBHOOK = "https://swap.monis.dpdns.org/tg/webhook";

function parseArgs(argv) {
  const out = { apply: false, delete: false, info: false, url: DEFAULT_WEBHOOK, token: "", secret: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") out.apply = true;
    else if (arg === "--delete") out.delete = true;
    else if (arg === "--info") out.info = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--url") out.url = argv[++i] || "";
    else if (arg === "--token") out.token = argv[++i] || "";
    else if (arg === "--secret") out.secret = argv[++i] || "";
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  out.token = out.token || process.env.TG_BOT_TOKEN || "";
  out.secret = out.secret || process.env.TG_WEBHOOK_SECRET || "";
  return out;
}

function redact(value) {
  if (!value) return "(missing)";
  const text = String(value);
  if (text.length <= 8) return "***";
  return `${text.slice(0, 4)}…${text.slice(-2)} (redacted)`;
}

function usage() {
  console.log(`moni-swap Telegram webhook binder

Usage:
  node scripts/set_tg_webhook.mjs [--token TOKEN] [--secret SECRET] [--url URL]
                                  [--apply | --delete | --info]

Default is a dry run. Secrets are read from flags or TG_BOT_TOKEN /
TG_WEBHOOK_SECRET. The script never reads .secrets/ and never prints values.

Examples:
  TG_BOT_TOKEN=123:abc TG_WEBHOOK_SECRET=s3cret node scripts/set_tg_webhook.mjs
  TG_BOT_TOKEN=123:abc TG_WEBHOOK_SECRET=s3cret node scripts/set_tg_webhook.mjs --apply
  TG_BOT_TOKEN=123:abc node scripts/set_tg_webhook.mjs --info`);
}

async function telegram(token, method, payload) {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Never let an error message echo the token-bearing request URL.
    throw new Error("Telegram request failed (network)");
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return 0;
  }
  if (!args.token) {
    console.error("Missing bot token. Set TG_BOT_TOKEN or pass --token.");
    return 2;
  }
  if (!args.url || !/^https:\/\//.test(args.url)) {
    console.error("--url must be an https URL.");
    return 2;
  }

  const method = args.delete ? "deleteWebhook" : args.info ? "getWebhookInfo" : "setWebhook";
  const payload = args.delete
    ? { drop_pending_updates: false }
    : args.info
      ? {}
      : {
          url: args.url,
          allowed_updates: ["message", "inline_query"],
          drop_pending_updates: false,
          ...(args.secret ? { secret_token: args.secret } : {}),
        };

  console.log(`moni-swap Telegram webhook — ${args.apply ? "APPLY" : "DRY RUN"}`);
  console.log(`  method        ${method}`);
  console.log(`  bot token     ${redact(args.token)}`);
  console.log(`  webhook url   ${args.delete || args.info ? "(not sent)" : args.url}`);
  console.log(`  secret header ${args.secret ? "configured (value hidden)" : "not set"}`);
  console.log(`  payload       ${JSON.stringify({ ...payload, ...(payload.secret_token ? { secret_token: "(hidden)" } : {}) })}`);

  if (!args.apply) {
    console.log("\nDry run only. Re-run with --apply to call the Telegram Bot API.");
    return 0;
  }

  const result = await telegram(args.token, method, payload);
  const ok = Boolean(result.data && result.data.ok);
  console.log(`\nTelegram HTTP ${result.status} · ok=${ok}`);
  if (!ok) {
    console.error(`  error: ${(result.data && result.data.description) || "unknown Telegram error"}`);
    return 1;
  }
  const value = result.data.result;
  if (args.info) {
    console.log(`  url                  ${value.url || "(none)"}`);
    console.log(`  pending_update_count ${value.pending_update_count ?? "?"}`);
    console.log(`  last_error_message   ${value.last_error_message || "(none)"}`);
  } else if (args.delete) {
    console.log("  webhook deleted");
  } else {
    console.log(`  webhook bound        ${args.url}`);
    console.log("  allowed_updates      message, inline_query");
  }
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`Failed: ${error && error.message ? error.message : error}`);
    process.exit(1);
  });
