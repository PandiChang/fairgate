import { SelfAgent } from "@selfxyz/agent-sdk";
import { privateKeyToAccount } from "viem/accounts";
import { config, requireKey } from "./config.js";
import { buildPaymentPayload } from "./x402.js";

/**
 * FairGate demo buyer: the Self-registered agent calling the gated API.
 *
 * Usage: node src/agent-client.js [calls] [baseUrl]
 * Each call is Self-signed. Free quota is consumed per HUMAN; once it is
 * drained the API answers 402 and this client pays $0.01 USDT via x402
 * (EIP-3009) and retries — printing every step so the flow can be audited.
 */
const calls = Number(process.argv[2] || 5);
const base = process.argv[3] || `http://localhost:${config.port}`;
const url = `${base}/api/v1/brief`;

const agentKey = requireKey("agentPrivateKey");
const agent = new SelfAgent({ privateKey: agentKey, network: "mainnet" });
const account = privateKeyToAccount(agentKey);

const info = await agent.getInfo().catch((e) => ({ error: String(e.message || e) }));
console.log("Agent:", agent.address);
console.log("Self info:", JSON.stringify(info, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2));

for (let i = 1; i <= calls; i++) {
  const res = await agent.fetch(url);
  if (res.status === 402) {
    const challenge = await res.json();
    const payTo = challenge.accepts?.[0]?.payTo;
    console.log(`call ${i}: 402 Payment Required (payTo ${payTo}) — paying $0.01 USDT via x402…`);
    const payment = await buildPaymentPayload(account, payTo);
    const paid = await agent.fetch(url, { headers: { "PAYMENT-SIGNATURE": payment } });
    const body = await paid.json().catch(() => ({}));
    console.log(`call ${i}: retry -> HTTP ${paid.status}`, JSON.stringify(body.billing || body));
    if (paid.headers.get("payment-response")) {
      console.log(`call ${i}: PAYMENT-RESPONSE ${Buffer.from(paid.headers.get("payment-response"), "base64").toString()}`);
    }
  } else {
    const body = await res.json().catch(() => ({}));
    console.log(`call ${i}: HTTP ${res.status}`, JSON.stringify(body.billing || body));
  }
}
