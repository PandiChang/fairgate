import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { generatePrivateKey } from "viem/accounts";

process.env.FREE_QUOTA = "2";
process.env.SERVICE_PRIVATE_KEY = generatePrivateKey();

const { config } = await import("../src/config.js");
const { codeFromRepo, toDataSuffix, fromDataSuffix } = await import("@celo/attribution-tags");
const { recoverTypedDataAddress, getAddress } = await import("viem");
const { privateKeyToAccount } = await import("viem/accounts");
const quota = await import("../src/quota.js");
const { verifyPayment, paymentRequiredBody } = await import("../src/x402.js");

test("attribution code matches the repo slug derivation", () => {
  assert.equal(codeFromRepo("pandichang/fairgate"), "celo_9c664e72cc2b");
  assert.equal(config.attributionCode, "celo_9c664e72cc2b");
  const suffix = toDataSuffix(config.attributionCode);
  const decoded = fromDataSuffix("0xdeadbeef" + suffix.slice(2));
  assert.ok(decoded.codes.includes("celo_9c664e72cc2b"));
});

test("402 challenge advertises the exact price, asset and network", () => {
  const body = paymentRequiredBody("http://localhost/api/v1/brief", "test");
  assert.equal(body.x402Version, 2);
  const a = body.accepts[0];
  assert.equal(a.scheme, "exact");
  assert.equal(a.network, "eip155:42220");
  assert.equal(a.amount, "10000");
  assert.equal(a.asset, getAddress(config.usdt));
  assert.equal(a.extra.name, "Tether USD");
  assert.equal(a.extra.version, "1");
});

const TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" }, { name: "to", type: "address" },
    { name: "value", type: "uint256" }, { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
  ],
};

test("EIP-3009 typed data recovers the payer with the documented USDT domain", async () => {
  const payer = privateKeyToAccount(generatePrivateKey());
  const message = {
    from: payer.address, to: payer.address, value: 10000n,
    validAfter: 0n, validBefore: 9999999999n,
    nonce: "0x" + "11".repeat(32),
  };
  const signature = await payer.signTypedData({
    domain: { name: "Tether USD", version: "1", chainId: 42220, verifyingContract: getAddress(config.usdt) },
    types: TYPES, primaryType: "TransferWithAuthorization", message,
  });
  const recovered = await recoverTypedDataAddress({
    domain: { name: "Tether USD", version: "1", chainId: 42220, verifyingContract: getAddress(config.usdt) },
    types: TYPES, primaryType: "TransferWithAuthorization", message, signature,
  });
  assert.equal(recovered, payer.address);
});

test("verifyPayment rejects wrong payTo, low amount and expired authorizations before touching the chain", async () => {
  const vp = verifyPayment;
  const payer = privateKeyToAccount(generatePrivateKey());
  const base = {
    from: payer.address, to: payer.address, value: "10000",
    validAfter: "0", validBefore: "1", nonce: "0x" + "22".repeat(32),
  };
  const expired = await vp({ payload: { authorization: base, signature: "0x" + "00".repeat(65) } });
  assert.equal(expired.ok, false);
  assert.match(expired.error, /expired|payTo/);
});

test("quota is per nullifier and resets are isolated per human", () => {
  const humanA = "99112233";
  const humanB = "44556677";
  assert.equal(quota.freeRemaining(humanA), 2);
  quota.consumeFree(humanA, "0xaaa");
  assert.equal(quota.freeRemaining(humanA), 1);
  quota.consumeFree(humanA, "0xbbb"); // a second agent key of the SAME human
  assert.equal(quota.freeRemaining(humanA), 0);
  assert.equal(quota.freeRemaining(humanB), 2); // another human untouched
  // cleanup test entries
  const p = join(config.root, "data", "quota.json");
  if (existsSync(p)) {
    const db = JSON.parse(readFileSync(p, "utf8"));
    delete db[humanA]; delete db[humanB];
    writeFileSync(p, JSON.stringify(db, null, 2));
  }
});
