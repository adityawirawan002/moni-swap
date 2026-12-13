#!/usr/bin/env node
/**
 * moni-swap — Jupiter Ultra referral account initializer.
 *
 * DRY-RUN BY DEFAULT. It derives every PDA, checks mainnet, and prices the exact
 * rent. Nothing is signed or spent unless --execute is present AND the operator
 * confirms (or passes --yes in a non-interactive shell).
 *
 *   node scripts/init_referral.mjs
 *   node scripts/init_referral.mjs --json
 *   node scripts/init_referral.mjs --print-tx
 *   node scripts/init_referral.mjs --execute --keypair /path/to/keypair.json --yes
 *
 * The Commander is the only caller expected to use --execute.
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";

export const PROGRAM_ID = "REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3";
export const ULTRA_PROJECT = "DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc";
export const DEFAULT_PARTNER = "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA";
export const DEFAULT_NAME = "moni-swap";
export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
export const REFERRAL_ACCOUNT_LEN = 274;
export const TOKEN_ACCOUNT_LEN = 165;
export const WSOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const EXPECTED_MONI_SWAP_PDA = "6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV";

const sha = (value) => createHash("sha256").update(value).digest();

export const DISCRIMINATORS = {
  initialize_project: sha("global:initialize_project").subarray(0, 8).toString("hex"),
  initialize_referral_account: sha("global:initialize_referral_account").subarray(0, 8).toString("hex"),
  initialize_referral_account_with_name: sha("global:initialize_referral_account_with_name").subarray(0, 8).toString("hex"),
  initialize_referral_token_account: sha("global:initialize_referral_token_account").subarray(0, 8).toString("hex"),
  account_project: sha("account:Project").subarray(0, 8).toString("hex"),
  account_referral_account: sha("account:ReferralAccount").subarray(0, 8).toString("hex"),
};

export function derivePlan({ partner = DEFAULT_PARTNER, name = DEFAULT_NAME, mints = [WSOL, USDC] } = {}) {
  const program = new PublicKey(PROGRAM_ID);
  const project = new PublicKey(ULTRA_PROJECT);
  const partnerKey = new PublicKey(partner);
  const [referral, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from("referral"), project.toBuffer(), Buffer.from(name)],
    program
  );
  const tokenAccounts = mints.map((mint) => {
    const mintKey = new PublicKey(mint);
    const [legacyPda, legacyBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("referral_ata"), referral.toBuffer(), mintKey.toBuffer()],
      program
    );
    // Jupiter's documented V2 fee account is the standard ATA owned by the
    // referral account (allowOwnerOffCurve = true), not the legacy PDA.
    const ata = getAssociatedTokenAddress(referral, mintKey);
    return {
      mint,
      symbol: mint === WSOL ? "WSOL" : mint === USDC ? "USDC" : null,
      ata: ata.toBase58(),
      legacyPda: legacyPda.toBase58(),
      legacyBump,
    };
  });
  return {
    program: PROGRAM_ID,
    project: ULTRA_PROJECT,
    partner: partnerKey.toBase58(),
    name,
    referral: { pda: referral.toBase58(), bump, seeds: ["referral", ULTRA_PROJECT, name] },
    tokenAccounts,
  };
}

/* Local ATA derivation: avoids a runtime dependency on @solana/spl-token. */
function getAssociatedTokenAddress(owner, mint) {
  const tokenProgram = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const associatedProgram = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
  const [address] = PublicKey.findProgramAddressSync(
    [owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()],
    associatedProgram
  );
  return address;
}

function b64ToBuffer(value) {
  return Buffer.from(value, "base64");
}

export async function inspectOnChain(plan, rpc = DEFAULT_RPC) {
  const connection = new Connection(rpc, "confirmed");
  const addresses = [plan.referral.pda, ...plan.tokenAccounts.map((t) => t.ata), ULTRA_PROJECT];
  const infos = await connection.getMultipleAccountsInfo(addresses.map((a) => new PublicKey(a)));
  const [referralInfo, ...rest] = infos;
  const projectInfo = rest.pop();
  const tokenInfos = rest;

  const project = parseProject(projectInfo);
  const referral = parseReferral(referralInfo);
  const rentReferral = await connection.getMinimumBalanceForRentExemption(REFERRAL_ACCOUNT_LEN);
  const rentToken = await connection.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_LEN);

  const tokenAccounts = plan.tokenAccounts.map((token, index) => {
    const info = tokenInfos[index];
    return {
      ...token,
      exists: Boolean(info),
      owner: info ? info.owner.toBase58() : null,
      rentLamports: rentToken,
      rentSol: rentToken / 1e9,
    };
  });
  const missingReferral = !referralInfo;
  const missingTokenAccounts = tokenAccounts.filter((t) => !t.exists).length;
  const rentTotalLamports = (missingReferral ? rentReferral : 0) + missingTokenAccounts * rentToken;
  const txCount = (missingReferral ? 1 : 0) + missingTokenAccounts;
  const txFeeLamports = txCount * 5000; // one signature per transaction
  const totalLamports = rentTotalLamports + txFeeLamports;

  return {
    network: rpc,
    slot: await connection.getSlot("confirmed"),
    partner: plan.partner,
    name: plan.name,
    projectAddress: ULTRA_PROJECT,
    program: {
      address: PROGRAM_ID,
      exists: Boolean((await connection.getAccountInfo(new PublicKey(PROGRAM_ID)))),
    },
    project,
    referral: {
      ...plan.referral,
      exists: Boolean(referralInfo),
      owner: referralInfo ? referralInfo.owner.toBase58() : null,
      data: referral,
      rentLamports: rentReferral,
      rentSol: rentReferral / 1e9,
    },
    tokenAccounts,
    missing: { referral: missingReferral, tokenAccounts: missingTokenAccounts, transactions: txCount },
    rentTotalLamports,
    rentTotalSol: rentTotalLamports / 1e9,
    txFeeLamports,
    txFeeSol: txFeeLamports / 1e9,
    totalLamports,
    totalSol: totalLamports / 1e9,
    pdaSelfCheck: plan.name === DEFAULT_NAME ? plan.referral.pda === EXPECTED_MONI_SWAP_PDA : null,
    discriminators: DISCRIMINATORS,
    checkedAt: new Date().toISOString(),
  };
}

function parseProject(info) {
  if (!info) return { exists: false };
  const data = Buffer.from(info.data);
  const disc = data.subarray(0, 8).toString("hex");
  let base = null;
  let admin = null;
  let name = null;
  let defaultShareBps = null;
  try {
    base = new PublicKey(data.subarray(8, 40)).toBase58();
    admin = new PublicKey(data.subarray(40, 72)).toBase58();
    const len = data.readUInt32LE(72);
    name = data.subarray(76, 76 + len).toString("utf8");
    defaultShareBps = data.readUInt16LE(76 + len);
  } catch {
    /* layout guard */
  }
  return {
    exists: true,
    address: ULTRA_PROJECT,
    owner: info.owner.toBase58(),
    discriminator: disc,
    discriminatorExpected: DISCRIMINATORS.account_project,
    discriminatorOk: disc === DISCRIMINATORS.account_project,
    base,
    admin,
    name,
    defaultShareBps,
    jupiterShareBps: defaultShareBps === null ? null : 10000 - defaultShareBps,
  };
}

function parseReferral(info) {
  if (!info) return { exists: false };
  const data = Buffer.from(info.data);
  const disc = data.subarray(0, 8).toString("hex");
  try {
    const partner = new PublicKey(data.subarray(8, 40)).toBase58();
    const project = new PublicKey(data.subarray(40, 72)).toBase58();
    const shareBps = data.readUInt16LE(72);
    const bump = data[74];
    const len = data.readUInt32LE(75);
    const name = data.subarray(79, 79 + len).toString("utf8");
    return {
      exists: true,
      owner: info.owner.toBase58(),
      discriminator: disc,
      discriminatorExpected: DISCRIMINATORS.account_referral_account,
      discriminatorOk: disc === DISCRIMINATORS.account_referral_account,
      partner,
      project,
      shareBps,
      bump,
      name,
    };
  } catch {
    return { exists: true, owner: info.owner.toBase58(), discriminator: disc };
  }
}

function sol(lamports) {
  return (lamports / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatPlan(plan) {
  const lines = [];
  lines.push("moni-swap — Jupiter Ultra referral setup (DRY RUN)");
  lines.push("────────────────────────────────────────────────────────────");
  lines.push(`network        ${plan.network}`);
  lines.push(`slot           ${plan.slot}`);
  lines.push(`program        ${plan.program.address}  ${plan.program.exists ? "OK" : "MISSING"}`);
  lines.push(`project        ${plan.project.address}`);
  if (plan.project.exists) {
    lines.push(`  owner        ${plan.project.owner}`);
    lines.push(`  name         ${JSON.stringify(plan.project.name)}`);
    lines.push(`  discriminator ${plan.project.discriminator}  ${plan.project.discriminatorOk ? "MATCH account:Project" : "MISMATCH"}`);
    lines.push(`  default_share_bps ${plan.project.defaultShareBps}  →  integrator ${((plan.project.defaultShareBps || 0) / 100).toFixed(2)}% / Jupiter ${((plan.project.jupiterShareBps || 0) / 100).toFixed(2)}%`);
  }
  lines.push("");
  lines.push(`partner        ${plan.partner}`);
  lines.push(`name           ${plan.name}`);
  lines.push(`referral PDA   ${plan.referral.pda}  bump ${plan.referral.bump}`);
  lines.push(`  seeds        ["referral", project, "${plan.name}"]`);
  lines.push(`  status       ${plan.referral.exists ? "EXISTS" : "MISSING"}`);
  lines.push(`  rent         ${sol(plan.referral.rentLamports)} SOL (${REFERRAL_ACCOUNT_LEN} bytes)`);
  if (plan.pdaSelfCheck !== null) lines.push(`  self-check   ${plan.pdaSelfCheck ? "MATCH known moni-swap PDA" : "MISMATCH"}`);
  if (plan.referral.data && plan.referral.data.exists) {
    lines.push(`  on-chain     shareBps=${plan.referral.data.shareBps} name=${JSON.stringify(plan.referral.data.name)}`);
  }
  lines.push("");
  lines.push("referral token accounts (Jupiter V2 = standard ATA)");
  for (const token of plan.tokenAccounts) {
    lines.push(`  ${String(token.symbol || token.mint).padEnd(5)} ${token.ata}  ${token.exists ? "EXISTS" : "MISSING"}  rent ${sol(token.rentLamports)} SOL`);
    lines.push(`        legacy referral_ata PDA ${token.legacyPda} (not used by Ultra V2)`);
  }
  lines.push("");
  lines.push(`rent total     ${sol(plan.rentTotalLamports)} SOL`);
  lines.push(`tx fees        ${sol(plan.txFeeLamports)} SOL (${plan.missing.transactions} signature${plan.missing.transactions === 1 ? "" : "s"})`);
  lines.push(`TOTAL          ${sol(plan.totalLamports)} SOL`);
  if (plan.missing.transactions === 0) lines.push("state          all accounts already exist; nothing to do");
  lines.push("");
  lines.push("instruction discriminators (sha256, first 8 bytes)");
  for (const [key, value] of Object.entries(plan.discriminators)) {
    lines.push(`  ${key.padEnd(38)} ${value}`);
  }
  lines.push("  initialize_referral_token_account_v2   01 (1-byte variant, SDK 0.3.0)");
  lines.push("");
  lines.push("Nothing was signed. Nothing was spent.");
  lines.push("Commander execute:");
  lines.push(`  node scripts/init_referral.mjs --execute --keypair /path/to/partner-keypair.json --yes`);
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = {
    execute: false,
    printTx: false,
    json: false,
    yes: false,
    name: DEFAULT_NAME,
    partner: DEFAULT_PARTNER,
    rpc: DEFAULT_RPC,
    keypair: null,
    mints: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--execute") args.execute = true;
    else if (arg === "--print-tx") args.printTx = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--yes") args.yes = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--name") args.name = argv[++i];
    else if (arg === "--partner") args.partner = argv[++i];
    else if (arg === "--rpc") args.rpc = argv[++i];
    else if (arg === "--keypair") args.keypair = argv[++i];
    else if (arg === "--mint") args.mints.push(argv[++i]);
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (!args.mints.length) args.mints = [WSOL, USDC];
  return args;
}

function loadKeypair(path) {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(raw) || raw.length !== 64) {
    throw new Error("Keypair file must be a JSON array of 64 bytes.");
  }
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

async function buildTransactions(plan, payer, report) {
  const { ReferralProvider } = await import("@jup-ag/referral-sdk");
  const connection = new Connection(plan.network, "confirmed");
  const provider = new ReferralProvider(connection);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transactions = [];

  if (!report.referral.exists) {
    const referral = await provider.initializeReferralAccountWithName({
      payerPubKey: payer.publicKey,
      partnerPubKey: new PublicKey(plan.partner),
      projectPubKey: new PublicKey(plan.projectAddress || ULTRA_PROJECT),
      name: plan.name,
    });
    referral.tx.recentBlockhash = blockhash;
    referral.tx.feePayer = payer.publicKey;
    transactions.push({
      kind: "referral",
      label: `referral account ${referral.referralAccountPubKey.toBase58()}`,
      tx: referral.tx,
      discriminator: referral.tx.instructions[0].data.subarray(0, 8).toString("hex"),
    });
  }

  for (const token of plan.tokenAccounts) {
    if (token.exists) continue;
    const built = await provider.initializeReferralTokenAccountV2({
      payerPubKey: payer.publicKey,
      referralAccountPubKey: new PublicKey(plan.referral.pda),
      mint: new PublicKey(token.mint),
    });
    built.tx.recentBlockhash = blockhash;
    built.tx.feePayer = payer.publicKey;
    transactions.push({
      kind: "token",
      label: `${token.symbol || token.mint} ATA ${built.tokenAccount.toBase58()}`,
      tx: built.tx,
      discriminator: Buffer.from(built.tx.instructions[0].data).toString("hex"),
    });
  }
  return { connection, blockhash, lastValidBlockHeight, transactions };
}

async function confirm(question) {
  if (!process.stdin.isTTY) return false;
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim() === "EXECUTE";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`moni-swap referral initializer

  node scripts/init_referral.mjs [--json] [--rpc URL] [--name NAME] [--partner PUBKEY] [--mint MINT ...]
  node scripts/init_referral.mjs --print-tx [--keypair PATH]
  node scripts/init_referral.mjs --execute --keypair PATH [--yes]

Dry-run is the default. --execute is the only mode that signs or spends.`);
    return;
  }

  const plan = derivePlan({ partner: args.partner, name: args.name, mints: args.mints });
  const report = await inspectOnChain(plan, args.rpc);
  report.mode = args.execute ? "execute" : args.printTx ? "print-tx" : "dry-run";

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatPlan(report));
  }

  if (!args.execute && !args.printTx) return;

  let payer;
  if (args.keypair) {
    payer = loadKeypair(args.keypair);
    if (report.mode === "execute" && !args.json) {
      console.log(`\npayer          ${payer.publicKey.toBase58()}`);
    }
  } else if (args.printTx) {
    payer = Keypair.generate();
    if (!args.json) console.log(`\nprint-tx uses a random fee payer: ${payer.publicKey.toBase58()}`);
  } else {
    console.error("--execute requires --keypair <path>.");
    process.exit(2);
  }

  if (report.missing.transactions === 0) {
    console.log("\nAll referral accounts already exist. Nothing to sign or spend.");
    return;
  }

  const built = await buildTransactions(report, payer, report);
  if (args.printTx) {
    console.log(`\nunsigned transactions (recentBlockhash ${built.blockhash})`);
    for (const item of built.transactions) {
      const serialized = item.tx.serialize({ requireAllSignatures: false, verifySignatures: false });
      console.log(`  ${item.kind.padEnd(8)} ${item.label}`);
      console.log(`    discriminator ${item.discriminator}`);
      console.log(`    bytes         ${serialized.length}`);
      console.log(`    base64        ${serialized.toString("base64")}`);
    }
    console.log("\nNothing was signed. Nothing was spent.");
    return;
  }

  const connection = built.connection;
  const balance = await connection.getBalance(payer.publicKey);
  const needed = report.totalLamports + 1_000_000; // 0.001 SOL buffer
  if (balance < needed) {
    console.error(
      `\nInsufficient balance: ${sol(balance)} SOL available, ${sol(needed)} SOL required (rent + fees + 0.001 SOL buffer).`
    );
    process.exit(3);
  }

  if (!args.yes) {
    const ok = await confirm(
      `\nThis will spend up to ${sol(report.totalLamports)} SOL from ${payer.publicKey.toBase58()}.\nType EXECUTE to continue: `
    );
    if (!ok) {
      console.error("Aborted. Nothing was signed.");
      process.exit(4);
    }
  }

  const signatures = [];
  for (const item of built.transactions) {
    if (!args.json) console.log(`\nsending ${item.label} …`);
    item.tx.sign(payer);
    const signature = await connection.sendRawTransaction(item.tx.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    });
    const confirmation = await connection.confirmTransaction(
      { signature, blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight },
      "confirmed"
    );
    if (confirmation.value && confirmation.value.err) {
      console.error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
      process.exit(5);
    }
    signatures.push({ kind: item.kind, label: item.label, signature });
    if (!args.json) console.log(`  confirmed ${signature}`);
    if (!args.json) console.log(`  https://solscan.io/tx/${signature}`);
  }

  const after = await inspectOnChain(plan, args.rpc);
  if (args.json) {
    console.log(JSON.stringify({ executed: true, payer: payer.publicKey.toBase58(), signatures, after }, null, 2));
  } else {
    console.log("\nfinal state");
    console.log(`  referral ${after.referral.pda} ${after.referral.exists ? "EXISTS" : "MISSING"}`);
    for (const token of after.tokenAccounts) {
      console.log(`  ${String(token.symbol || token.mint).padEnd(5)} ${token.ata} ${token.exists ? "EXISTS" : "MISSING"}`);
    }
    console.log("\nSet the worker variable:");
    console.log(`  REFERRAL_ACCOUNT = ${after.referral.pda}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error && error.stack ? error.stack : String(error));
    process.exit(1);
  });
}
