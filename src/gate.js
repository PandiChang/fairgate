import { SelfAgentVerifier } from "@selfxyz/agent-sdk";
import { config } from "./config.js";
import { freeRemaining, consumeFree, recordPaid } from "./quota.js";
import { requirePayment } from "./x402.js";

/**
 * The Self Agent ID gate — the heart of FairGate.
 *
 * Policy, enforced in order:
 *  1. No Self signature headers        -> 401, with instructions.
 *  2. Signature/proof fails on-chain   -> 401 (not a verified human-backed agent).
 *  3. Verified agent, free quota left  -> served free; quota is charged to the
 *     HUMAN (Self nullifier), not to the wallet: a second agent key owned by
 *     the same person finds the pool already drained.
 *  4. Verified agent, quota exhausted  -> x402 payment ($0.01 USDT per call).
 *
 * Verification itself is done by the official SDK verifier, which checks the
 * request signature, timestamp freshness, replay, and the SelfAgentRegistry
 * state on Celo mainnet (isVerifiedAgent && isProofFresh), plus our policy:
 * the human behind the agent must have proven age >= 18.
 */
const verifier = SelfAgentVerifier.create()
  .network("mainnet")
  .requireAge(config.minAge)
  .sybilLimit(0) // we do our own per-human accounting via the nullifier
  .build();

export async function selfAuth(req, res, next) {
  const signature = req.headers["x-self-agent-signature"];
  const timestamp = req.headers["x-self-agent-timestamp"];
  if (!signature || !timestamp) {
    return res.status(401).json({
      error: "missing_agent_authentication",
      message:
        "This API serves agents backed by a verified human. Sign the request with your Self Agent ID " +
        "(x-self-agent-address / x-self-agent-signature / x-self-agent-timestamp headers, @selfxyz/agent-sdk) and retry. " +
        `Registry: ${config.selfRegistry} on Celo mainnet.`,
    });
  }
  let result;
  try {
    result = await verifier.verify({
      signature,
      timestamp,
      method: req.method,
      url: req.originalUrl,
      body: req.rawBody ? req.rawBody.toString("utf8") : "",
      keytype: req.headers["x-self-agent-keytype"],
      agentKey: req.headers["x-self-agent-key"],
    });
  } catch (e) {
    return res.status(503).json({ error: "verification_unavailable", message: String(e.message || e) });
  }
  if (!result.valid) {
    return res.status(401).json({ error: "agent_not_verified", message: result.error || "verification failed" });
  }
  req.agent = {
    address: result.agentAddress,
    agentId: result.agentId?.toString(),
    nullifier: result.nullifier?.toString(),
    agentCount: result.agentCount?.toString(),
  };
  return next();
}

export function quotaOrPay(description) {
  const pay = requirePayment(description);
  return (req, res, next) => {
    const { nullifier, address } = req.agent;
    if (freeRemaining(nullifier) > 0) {
      const left = consumeFree(nullifier, address);
      req.billing = { mode: "free-quota", freeRemainingAfter: left };
      return next();
    }
    return pay(req, res, () => {
      recordPaid(nullifier, address);
      req.billing = { mode: "x402", txHash: req.payment.txHash, payer: req.payment.from };
      return next();
    });
  };
}
