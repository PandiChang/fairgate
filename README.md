# FairGate — One Human, One Quota

**Track 3 · Self Agent ID: Verified Agent Payments** — Agents Open for Business (Celo × Loops House)

An API gate for the agent economy. **Self Agent ID decides which agents get served, how much they get for free, and when they start paying** — and the unit of fairness is the *verified human*, not the wallet. Payments run over **x402** in USDT on **Celo mainnet**.

---

## The problem

Every API that serves agents gets farmed the same way: one operator spins up 500 fresh keys, drains the free tier 500 times, and resells the haul. Address-based quotas, API keys and rate limits all count *keys* — and keys are free. The seller cannot tell 500 bots from 500 customers.

## The named user and the job

**Chen Wei**, an indie developer, sells a small Celo chain-data API that MiniPay companion agents call to decide when to move money (gas conditions, stablecoin supply). In one weekend, bot keys burned his free tier ~40,000 times and his RPC bill ate the month's revenue. He does not want to charge everyone from the first call — real users' agents should get a fair free taste. He wants one rule he cannot state with wallets alone:

> *"Every real person gets 3 free calls a day — no matter how many agent keys they run — and after that it's a cent a call, paid by the agent itself."*

FairGate is that rule, enforced by cryptography instead of accounts.

## How it works

```
agent ──Self-signed request──▶ FairGate gate ──▶ brief API
                                  │
              1. verify signature + timestamp + replay (SDK)
              2. read SelfAgentRegistry on Celo mainnet:
                 isVerifiedAgent && isProofFresh, human age >= 18
              3. quota ledger keyed by the human's NULLIFIER
                 free pool left? ── yes ──▶ serve free
                                  no ──▶ HTTP 402 (x402)
              4. agent pays $0.01 USDT (EIP-3009) ──▶ settle on-chain ──▶ serve
```

- **Served / limited / paid, decided by Self.** No valid Self Agent ID proof → `401`, never served. Verified → free quota. Quota out → pay per call. That is the track's sentence, implemented literally.
- **Per human, not per wallet.** The quota ledger is keyed by the Self **nullifier** from the verified proof. A second agent key registered by the same person finds the pool already drained — the sybil move that breaks every other free tier does nothing here. (Demo step 5 below proves it.)
- **x402 settlement.** Paid calls use the x402 `exact` scheme: the agent signs an EIP-3009 `transferWithAuthorization` for USDT; FairGate verifies the typed-data signature and every field against the chain, then settles it on Celo mainnet and answers with a `PAYMENT-RESPONSE` receipt. Settlement is performed by the service itself (the same on-chain mechanism the hosted Celo facilitator runs; if an `X402_API_KEY` is provided the code path can be pointed at `api.x402.celo.org` instead).
- **Attribution.** Every transaction FairGate's wallets send carries an ERC-8021 attribution suffix. It holds two codes: the code **Loops House assigns at project registration** (the one the leaderboard credits — set via `LOOPS_ATTRIBUTION_CODE` as soon as registration returns it) and our self-derived app code **`celo_9c664e72cc2b`** (`codeFromRepo("pandichang/fairgate")`). Per the event FAQ, x402 settlements are attributed via the registered PayTo address instead.

## On-chain anchors (Celo mainnet, chain 42220)

| Thing | Value |
|---|---|
| Self Agent ID registry | `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944` |
| ERC-8004 Identity Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| USDT (payment asset) | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` |
| FairGate service wallet (x402 PayTo) | `0x56B27c2D31D29283bEB19030Cc9D52625cc48359` |
| Buyer agent wallet | `0x415F1CD8Bc41A44ccE91E6205F1452FACC43110c` |
| Buyer agent ERC-8004 ID | *(filled after registration — see `data/identity.json`)* |
| Buyer agent Self Agent ID | *(filled after registration — see `.keys/registration-result.json` summary in the demo log)* |
| Attribution codes | `celo_9c664e72cc2b` (self-derived app code) + the Loops-assigned code, added via `LOOPS_ATTRIBUTION_CODE` at registration |

## Run it

```bash
npm install
node scripts/gen-wallets.js        # service wallet -> .keys/service.key
node scripts/register-self.js      # prints the Self scan link for the human;
                                   # after the passport proof, exports .keys/agent.key
node scripts/register-8004.js      # ERC-8004 registration (tagged, 2 txs)
npm start                          # FairGate API on :8402
node src/agent-client.js 6         # demo buyer: free quota, then paid calls
npm test                           # offline unit tests (signature, tag, quota, 402 shape)
```

Policy knobs (`.env`): `FREE_QUOTA` (default 3 per human per day), `PRICE_USDT` (default `10000` = $0.01).

## Demo script (what the judges can replay)

1. `curl /api/v1/brief` with no headers → **401** with instructions (anonymous agents are not served).
2. A signed request from an *unregistered* key → **401 `Agent not verified on-chain`** (the gate reads the real mainnet registry).
3. The Self-registered agent calls 3 times → **200, free**; each response shows the nullifier-keyed quota counting down.
4. 4th call → **402**; the client pays $0.01 USDT via x402; settlement lands on Celo mainnet; retry → **200** with the settlement tx in `PAYMENT-RESPONSE`.
5. *(Sybil proof, optional)* A **second agent key registered by the same human** calls for the first time → its free quota is **already gone** (same nullifier) → straight to 402.

## Layout

- `src/server.js` — the gated API (`/api/v1/brief`, `/api/v1/policy`)
- `src/gate.js` — Self verification (official `@selfxyz/agent-sdk` verifier) + quota policy
- `src/x402.js` — x402 challenge / EIP-3009 verify / on-chain settlement
- `src/quota.js` — per-nullifier daily quota ledger (persisted)
- `src/agent-client.js` — demo buyer agent (Self-signed, pays x402)
- `scripts/` — wallet generation, Self registration, ERC-8004 registration, status check
- `test/` — offline tests; `RECHECK.md` — the two-pass review record

## Notes for judges

- Code was written during the hackathon window (from 20 Nov 2026); this repo's history starts 7 Dec 2026.
- The human behind the buyer agent completed a real Self passport proof (age ≥ 18 disclosure only — no name or document data is requested or stored). The proof, not our say-so, is what the gate reads on-chain.
- Gas for the agent's own transactions is paid in CELO, or in USDT through Celo's native fee abstraction when the CELO balance is empty (`scripts/register-8004.js`).
