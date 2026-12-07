import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Minimal .env loader (no dependency): KEY=VALUE lines.
const envPath = join(root, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

function keyFrom(fileEnv, filePath) {
  if (process.env[fileEnv]) return process.env[fileEnv].trim();
  if (filePath && existsSync(filePath)) return readFileSync(filePath, "utf8").trim();
  return null;
}

export const config = {
  root,
  port: Number(process.env.PORT || 8402),

  // Celo mainnet
  chainId: 42220,
  network: "eip155:42220",
  rpcUrl: process.env.CELO_RPC_URL || "https://forno.celo.org",

  // Tokens (Celo mainnet). USDT: EIP-712 domain name "Tether USD", version "1", 6 decimals, EIP-3009.
  usdt: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  usdtDomainName: "Tether USD",
  usdtDomainVersion: "1",

  // Registries (Celo mainnet)
  selfRegistry: "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944",
  erc8004Identity: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",

  // ERC-8021 attribution codes for this app. `attributionCode` is our
  // self-derived app code (codeFromRepo("pandichang/fairgate")). The code
  // Loops House ASSIGNS at project registration is the one the leaderboard
  // credits — set LOOPS_ATTRIBUTION_CODE once registration returns it, and
  // every transaction will carry both codes in one suffix.
  attributionCode: "celo_9c664e72cc2b",
  repoSlug: "pandichang/fairgate",

  // Gate policy
  freeQuotaPerHumanPerDay: Number(process.env.FREE_QUOTA || 3),
  priceUsdtBaseUnits: process.env.PRICE_USDT || "10000", // $0.01
  minAge: 18,

  // Keys (never commit; .keys/ is gitignored)
  servicePrivateKey: keyFrom("SERVICE_PRIVATE_KEY", join(root, ".keys", "service.key")),
  agentPrivateKey: keyFrom("AGENT_PRIVATE_KEY", join(root, ".keys", "agent.key")),
  agent2PrivateKey: keyFrom("AGENT2_PRIVATE_KEY", join(root, ".keys", "agent2.key")),

  // Optional: hosted Celo facilitator key. When unset, the service self-settles
  // EIP-3009 authorizations (same on-chain mechanism, service pays gas).
  x402ApiKey: process.env.X402_API_KEY || null,
};

export function requireKey(name) {
  const v = config[name];
  if (!v) throw new Error(`Missing ${name}: set it in .env or .keys/ (see .env.example)`);
  return v;
}

/** All attribution codes a transaction must carry (assigned first). */
export function attributionCodes() {
  const assigned = process.env.LOOPS_ATTRIBUTION_CODE;
  return assigned ? [assigned, config.attributionCode] : [config.attributionCode];
}
