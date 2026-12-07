import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";

/**
 * FairGate's core policy state: free quota is keyed by the human's Self
 * nullifier — NOT by wallet address. One person can run many agent keys;
 * they all draw from the same daily free pool. That is the whole point of
 * gating with Self Agent ID instead of an address allowlist.
 *
 * Persisted to data/quota.json so a restart does not reset anyone's quota.
 */
const dataDir = join(config.root, "data");
const storePath = join(dataDir, "quota.json");

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function load() {
  if (!existsSync(storePath)) return {};
  try { return JSON.parse(readFileSync(storePath, "utf8")); } catch { return {}; }
}

function save(db) {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(storePath, JSON.stringify(db, null, 2));
}

function recordFor(db, nullifier) {
  const day = todayUtc();
  const key = String(nullifier);
  if (!db[key] || db[key].day !== day) db[key] = { day, freeUsed: 0, paidCount: 0, agents: {} };
  return db[key];
}

/** How many free calls this human has left today. */
export function freeRemaining(nullifier) {
  const db = load();
  const rec = recordFor(db, nullifier);
  return Math.max(0, config.freeQuotaPerHumanPerDay - rec.freeUsed);
}

/** Consume one free call for this human (called only after a free serve). */
export function consumeFree(nullifier, agentAddress) {
  const db = load();
  const rec = recordFor(db, nullifier);
  rec.freeUsed += 1;
  if (agentAddress) rec.agents[agentAddress.toLowerCase()] = true;
  save(db);
  return Math.max(0, config.freeQuotaPerHumanPerDay - rec.freeUsed);
}

/** Record a paid call for this human. */
export function recordPaid(nullifier, agentAddress) {
  const db = load();
  const rec = recordFor(db, nullifier);
  rec.paidCount += 1;
  if (agentAddress) rec.agents[agentAddress.toLowerCase()] = true;
  save(db);
  return rec.paidCount;
}
