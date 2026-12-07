import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { writeFileSync, readFileSync, existsSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { config } from "../src/config.js";

// Generates the SERVICE wallet (PayTo + settlement submitter). The buyer
// agent's key is NOT generated here — it comes from Self registration
// (scripts/register-self.js exports it after the human's passport proof).
const path = join(config.root, ".keys", "service.key");
if (existsSync(path)) {
  const key = readFileSync(path, "utf8").trim();
  console.log("service.key already exists — not overwriting.");
  console.log("Service wallet:", privateKeyToAccount(key).address);
} else {
  const key = generatePrivateKey();
  writeFileSync(path, key + "\n");
  chmodSync(path, 0o600);
  console.log("Service wallet created:", privateKeyToAccount(key).address);
  console.log("Key written to .keys/service.key (0600, gitignored).");
}
