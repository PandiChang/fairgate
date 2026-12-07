import express from "express";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { formatUnits, getAddress } from "viem";
import { config } from "./config.js";
import { publicClient, ERC20_ABI } from "./chain.js";
import { selfAuth, quotaOrPay } from "./gate.js";
import { serviceAddress } from "./x402.js";

const app = express();

// The Self signature covers the exact body bytes — keep them around.
app.use(
  express.json({
    verify: (req, _res, buf) => { req.rawBody = buf; },
  }),
);

app.get("/health", (_req, res) => res.json({ ok: true }));

app.get("/", (_req, res) => {
  res.json({
    name: "FairGate",
    tagline: "One human, one quota.",
    what:
      "An API gate for the agent economy: Self Agent ID decides which agents get served, " +
      "how much they get for free, and when they start paying — per verified human, not per wallet.",
    policy: {
      whoGetsServed: "Only agents whose Self Agent ID proof is verified and fresh on Celo mainnet, with a human aged 18+ behind them.",
      freeQuota: `${config.freeQuotaPerHumanPerDay} free calls per human per day (keyed by Self nullifier, shared across all of that human's agent keys)`,
      afterQuota: `$${Number(config.priceUsdtBaseUnits) / 1e6} USDT per call via x402 (EIP-3009, Celo mainnet)`,
      payTo: serviceAddress(),
      selfRegistry: config.selfRegistry,
      attributionCode: config.attributionCode,
    },
    endpoints: { brief: "GET /api/v1/brief (Self-signed, gated)", policy: "GET /api/v1/policy" },
  });
});

app.get("/api/v1/policy", (_req, res) => {
  res.json({
    freeQuotaPerHumanPerDay: config.freeQuotaPerHumanPerDay,
    priceUsdt: Number(config.priceUsdtBaseUnits) / 1e6,
    asset: getAddress(config.usdt),
    network: config.network,
    payTo: serviceAddress(),
    selfRegistry: config.selfRegistry,
    minAge: config.minAge,
  });
});

const BRIEF_DESCRIPTION =
  "FairGate Celo chain brief: live block, gas price and USDT supply for agent decision-making. " +
  `Builder code ${config.attributionCode}.`;

app.get("/api/v1/brief", selfAuth, quotaOrPay(BRIEF_DESCRIPTION), async (req, res) => {
  try {
    const [block, gasPrice, usdtSupply] = await Promise.all([
      publicClient.getBlockNumber(),
      publicClient.getGasPrice(),
      publicClient.readContract({ address: getAddress(config.usdt), abi: ERC20_ABI, functionName: "totalSupply" }),
    ]);
    res.json({
      brief: {
        chain: "celo-mainnet",
        block: block.toString(),
        gasPriceWei: gasPrice.toString(),
        usdtTotalSupply: formatUnits(usdtSupply, 6),
        generatedAt: new Date().toISOString(),
      },
      caller: {
        agentAddress: req.agent.address,
        selfAgentId: req.agent.agentId,
        humanNullifier: req.agent.nullifier,
        agentsForThisHuman: req.agent.agentCount,
      },
      billing: req.billing,
    });
  } catch (e) {
    res.status(503).json({ error: "chain_read_failed", message: String(e.shortMessage || e.message || e) });
  }
});

// The ERC-8004 registration file of the FairGate buyer agent, served for convenience.
app.get("/.well-known/agent-registration.json", (_req, res) => {
  const p = join(config.root, "agent-registration.json");
  if (!existsSync(p)) return res.status(404).json({ error: "not published yet" });
  res.type("application/json").send(readFileSync(p, "utf8"));
});

app.listen(config.port, () => {
  console.log(`FairGate listening on :${config.port}`);
  console.log(`PayTo (service wallet): ${serviceAddress()}`);
  console.log(`Attribution code: ${config.attributionCode}`);
});
