import { requestRegistration } from "@selfxyz/agent-sdk";
import { writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { config } from "../src/config.js";

/**
 * Self Agent ID registration (wallet-free mode) for the FairGate buyer agent.
 *
 * What this does: opens a registration session with the Self Agent API and
 * prints the scan link for the human. THE HUMAN then, in the Self app:
 *   1. opens the link / scans the QR,
 *   2. scans their passport with NFC and confirms the ZK proof
 *      (disclosures requested: age >= 18 only — no name, no document number),
 * after which the registry mints the agent's soulbound NFT on Celo mainnet.
 * This script polls until completion, exports the agent private key into
 * .keys/agent.key (0600, gitignored) and records the result.
 *
 * Run it in the background and relay .keys/scan-info.json to the human.
 */
const which = process.argv[2] === "agent2" ? "agent2" : "agent";
const keyFile = join(config.root, ".keys", `${which}.key`);
const infoFile = join(config.root, ".keys", `scan-info${which === "agent2" ? "2" : ""}.json`);
const resultFile = join(config.root, ".keys", `registration-result${which === "agent2" ? "2" : ""}.json`);

const session = await requestRegistration({
  mode: "wallet-free",
  network: "mainnet",
  disclosures: { minimumAge: 18 },
});

const scanInfo = {
  agent: which,
  agentAddress: session.agentAddress,
  deepLink: session.deepLink,
  scanUrl: session.scanUrl,
  expiresAt: session.expiresAt,
  humanInstructions: session.humanInstructions,
};
writeFileSync(infoFile, JSON.stringify(scanInfo, null, 2));
console.log("SCAN INFO:", JSON.stringify(scanInfo, null, 2));
console.log("Waiting for the human to complete the Self passport proof…");

const result = await session.waitForCompletion({ timeoutMs: 30 * 60 * 1000, pollIntervalMs: 5000 });
console.log("Registration complete:", JSON.stringify(result));

const key = await session.exportKey();
writeFileSync(keyFile, key + "\n");
chmodSync(keyFile, 0o600);
writeFileSync(resultFile, JSON.stringify({ ...result, keyFile }, null, 2));
console.log(`Agent key exported to ${keyFile} (0600). Agent ID: ${result.agentId}, address: ${result.agentAddress}`);
