import test from "node:test";
import assert from "node:assert/strict";
import {
  DISCRIMINATORS,
  EXPECTED_MONI_SWAP_PDA,
  ULTRA_PROJECT,
  PROGRAM_ID,
  WSOL,
  USDC,
  derivePlan,
  inspectOnChain,
  formatPlan,
} from "../scripts/init_referral.mjs";

test("derivePlan matches the live moni-swap referral PDA", () => {
  const plan = derivePlan();
  assert.equal(plan.program, PROGRAM_ID);
  assert.equal(plan.project, ULTRA_PROJECT);
  assert.equal(plan.partner, "AWLoj1kvKdq5BGWVa4BVhUyyp7RUpwYDBS6sfUdHa8DA");
  assert.equal(plan.name, "moni-swap");
  assert.equal(plan.referral.pda, EXPECTED_MONI_SWAP_PDA);
  assert.equal(plan.referral.bump, 254);
  assert.deepEqual(plan.referral.seeds, ["referral", ULTRA_PROJECT, "moni-swap"]);
});

test("derivePlan matches the live V2 referral token ATAs and the legacy PDA seeds", () => {
  const plan = derivePlan();
  const wsol = plan.tokenAccounts.find((t) => t.mint === WSOL);
  const usdc = plan.tokenAccounts.find((t) => t.mint === USDC);
  assert.equal(wsol.ata, "4jPh8GwFTRiP2muHgSLMsc5wHcUUyQKgZXqbgbb3Mrh5");
  assert.equal(usdc.ata, "9RYTNe9q7JeEjKYJDA2fRgfi5kJcZsEg1oLNSC374HtF");
  assert.equal(wsol.legacyPda, "GKekLyo5BYeCUfT7y5B89shU5zgSMqdwVK9XnEkzPhRT");
  assert.equal(usdc.legacyPda, "8n24LzXX8aPE7hBpzUs4jtxD1ddQ8L7LFA4z38XZVC7X");
});

test("a different name derives a different referral PDA", () => {
  const a = derivePlan({ name: "moni-swap" });
  const b = derivePlan({ name: "moni-swap-2" });
  assert.notEqual(a.referral.pda, b.referral.pda);
});

test("instruction and account discriminators match sha256", () => {
  assert.deepEqual(DISCRIMINATORS, {
    initialize_project: "457ed725143c49eb",
    initialize_referral_account: "5c1900f3e6cdfe43",
    initialize_referral_account_with_name: "f1be6b1af4ec77e5",
    initialize_referral_token_account: "7d12465f56b3ddbe",
    account_project: "cda8bdcab5f78e13",
    account_referral_account: "eda2504ec4e95b02",
  });
});

test("formatPlan renders the dry-run report with the exact rent and seeds", () => {
  const plan = derivePlan();
  const synthetic = {
    network: "https://api.mainnet-beta.solana.com",
    slot: 480000000,
    partner: plan.partner,
    name: plan.name,
    projectAddress: ULTRA_PROJECT,
    program: { address: PROGRAM_ID, exists: true },
    project: {
      exists: true,
      address: ULTRA_PROJECT,
      owner: PROGRAM_ID,
      name: "Jupiter Ultra",
      discriminator: DISCRIMINATORS.account_project,
      discriminatorOk: true,
      defaultShareBps: 8000,
      jupiterShareBps: 2000,
    },
    referral: {
      ...plan.referral,
      exists: false,
      rentLamports: 1035150,
      rentSol: 0.00103515,
      data: { exists: false },
    },
    tokenAccounts: plan.tokenAccounts.map((t) => ({ ...t, exists: false, rentLamports: 754475, rentSol: 0.000754475 })),
    missing: { referral: true, tokenAccounts: 2, transactions: 3 },
    rentTotalLamports: 2544100,
    rentTotalSol: 0.0025441,
    txFeeLamports: 15000,
    txFeeSol: 0.000015,
    totalLamports: 2559100,
    totalSol: 0.0025591,
    pdaSelfCheck: true,
    discriminators: DISCRIMINATORS,
  };
  const text = formatPlan(synthetic);
  assert.match(text, /referral PDA\s+6Cso17UYVR6cJ83B7uudT8wpsLbrC5ithq3xuJyDs3VV/);
  assert.match(text, /default_share_bps 8000/);
  assert.match(text, /TOTAL\s+0\.0025591 SOL/);
  assert.match(text, /initialize_referral_account_with_name\s+f1be6b1af4ec77e5/);
  assert.match(text, /Nothing was signed\. Nothing was spent\./);
});

test("live: inspectOnChain verifies the Jupiter Ultra project and prices the setup", { skip: process.env.MONI_SKIP_LIVE === "1" }, async () => {
  const plan = derivePlan();
  const report = await inspectOnChain(plan);
  assert.equal(report.program.exists, true);
  assert.equal(report.project.owner, PROGRAM_ID);
  assert.equal(report.project.name, "Jupiter Ultra");
  assert.equal(report.project.discriminatorOk, true);
  assert.equal(report.project.defaultShareBps, 8000);
  assert.equal(report.project.jupiterShareBps, 2000);
  assert.equal(report.pdaSelfCheck, true);
  assert.equal(report.referral.pda, EXPECTED_MONI_SWAP_PDA);
  assert.equal(typeof report.referral.exists, "boolean");
  assert.equal(report.tokenAccounts.length, 2);
  assert.ok(report.missing.transactions >= 0 && report.missing.transactions <= 3);
  assert.equal(report.tokenAccounts[0].ata, "4jPh8GwFTRiP2muHgSLMsc5wHcUUyQKgZXqbgbb3Mrh5");
  assert.equal(report.tokenAccounts[1].ata, "9RYTNe9q7JeEjKYJDA2fRgfi5kJcZsEg1oLNSC374HtF");
  // The referral PDA and both fee ATAs are live now, so a fresh inspection
  // prices only what is still missing. Keep the arithmetic check exact instead
  // of assuming the pre-initialization 0.0025591 SOL total.
  const expectedRent =
    (report.missing.referral ? report.referral.rentSol : 0) +
    report.missing.tokenAccounts * report.tokenAccounts[0].rentSol;
  const expectedTotal = expectedRent + report.missing.transactions * 0.000005;
  assert.ok(Math.abs(report.totalSol - expectedTotal) < 1e-12, `unexpected total ${report.totalSol} vs ${expectedTotal}`);
  assert.ok(report.totalSol >= 0 && report.totalSol < 0.003, `unexpected total ${report.totalSol}`);
});
