# RECHECK — FairGate（Track 3 · Self Agent ID）复检记录

规则：逐轮当时记；无此文件不许提交。目标截止 2026-12-07 17:00 CST。

## 第 0 轮 · 开工核查（2026-12-07 12:14–12:25 CST，当时记）

查了什么：
- 读 bounty_work_discipline 技能全文，按其流程开工。
- 官方页 loops.house/agents-open-for-business 全文（browser.open 直读）：四赛道奖金、共同底座（ERC-8004 必注册、Celo 主网、公开 GitHub 仓、每笔计数交易带 attribution tag、x402 卖家另注册 PayTo 地址）、代码须 2026-11-20 后写、提交截止 12-07 09:00 GMT = 17:00 CST、12-11 公布。
- Track 3 专项：官方 FAQ 明文「Self Agent ID is required in the Self Agent ID track」；赛道定义 = 服务用 Self Agent ID 决定哪些 agent 被服务/付费/限额 + x402 付款。评分：集成质量 30% / 创新与价值 30% / 指名用户与真实任务 25% / 真实使用 15%（Self 团队评审）。
- Self 官方文档（docs.celo.org + docs.self.xyz SDK 页）：主网 SelfAgentRegistry = 0xaC3DF9ABf80d0F5c020C06B04Cced27763355944；SDK @selfxyz/agent-sdk 0.3.1（已装）：SelfAgent 签名头 x-self-agent-*、SelfAgentVerifier 服务端校验（isVerifiedAgent + isProofFresh）、requestRegistration wallet-free 模式（号主用 Self App 扫护照出 ZK 证明、管线 exportKey 拿 agent 密钥）。
- x402 Celo 官方 skill（x402.celo.org/skill.md）：facilitator api.x402.celo.org 需人工在网页连钱包建 API key（GitHub 登录才有主网免费额度）——属号主/浏览器步骤；USDT 主网 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e，EIP-712 域 name="Tether USD" version="1"，6 位小数，支持 EIP-3009。
- attribution tag（celo-org/attribution-tags BUILDERS.md）：代码由 GitHub 仓 slug 派生 codeFromRepo = "celo_" + sha256(slug) 前 12 hex。本仓定名 PandiChang/fairgate → 实算 celo_9c664e72cc2b。
- 查重（画廊已见作品）：CeloAgentDesk（四赛道全进，Track 3 做 FX 报价 API 门禁）、Nonce（Track 3 做按人计数的返现/忠诚度层）。本作差异：卖「按人公平配额」的 API 访问门禁（每真人每日免费配额、超额 x402 按次付费），问题、实现、文案均不同。
- 与第一份（Track 1 稳定币通道 / Payguard 改向）差异：不同问题（API 女巫防护 vs 稳定币汇款）、不同核心集成（Self 验证门禁 vs Textile FX 兑换）、不同代码与文案。

发现/决定：
- x402 结算走「自结算」：服务端自己校验 EIP-3009 签名并提交 transferWithAuthorization（与官方 facilitator 同机制），不依赖人工 API key；代码留 X402_API_KEY 开关，日后有 key 可切官方 facilitator。理由：17:00 死线前 key 需号主连钱包+GitHub 登录，属不可控外部步骤；自结算全程可控且链上可验。
- ERC-8004 agentURI 用 data: URI（规范允许、零托管依赖），内容与仓内 agent-registration.json 一致。
- 号主必做步骤（已备好、待主会话转达）：① Self App 扫码注册（护照 NFC，约 3–5 分钟）——Track 3 硬要求，无此步作品不计分；② 水龙头领 CELO/USDT 到 agent/service 钱包（或由已领到的钱包转尘埃量）。

## 待记（后续轮次当时补）
- 第 1 轮：代码自查（完整性/格式/明显缺陷）
- 第 2 轮：换角度复检（子代理新眼睛，专攻边缘：签名重放、配额跨日、未验证 agent、金额/域参数错误）
- 链上实测：ERC-8004 注册 tx、x402 结算 tx、tag 解码验证

## 第 1 轮 · 完整性/格式/明显缺陷（2026-12-07 12:17–12:24 CST，当时记）

- 装依赖时发现 @celo/attribution-tags 无 1.x（最新 0.7.0），已改版本号装好（101 包）。
- 跑 gen-wallets 时发现 scripts/*.js 相对路径错误（./config.js 应为 ../src/config.js），4 个脚本已修。
- 测试文件 generatePrivateKey 重复声明、npm test 目录发现失败，均已修；`npm test` 5/5 过：tag 派生断言（codeFromRepo == celo_9c664e72cc2b）、402 挑战形状、EIP-3009 域参数签名恢复、verifyPayment 链下拒绝路径、配额按 nullifier 隔离。
- 本地冒烟：服务起动，/ 与 /api/v1/policy 正常；匿名请求 /api/v1/brief 返回 401 带说明。
- 真链验证：用一次性未注册密钥经 SDK 签名调用 → 401「Agent not verified on-chain」，证明服务端确实读主网 Self 注册表（非本地假判）。
- Self 注册会话已开（后台轮询中）：agent 地址 0x415F1CD8Bc41A44ccE91E6205F1452FACC43110c，会话过期 2026-12-07 12:52 CST，扫码信息在 .keys/scan-info.json。

## 第 2 轮 · 换角度边缘探针（2026-12-07 12:26–12:31 CST，当时记）

专攻公开样例不覆盖的路径：
- 重放：Self 侧 SDK verifier 默认开重放保护（同签名二次使用被拒）；x402 侧 nonce 先查链上 authorizationState、结算即消耗，重放付款头必然失败。✓
- 配额竞态：freeRemaining 与 consumeFree 之间无 await（同步读改写 JSON），单进程事件循环内原子；并发两请求不会双吃同一免费额。✓
- 超额付款：verifyPayment 只要求 value ≥ price，客户端按精确价签发；若有人多签，结算按授权额全额转入——EIP-3009 语义如此，记录在案不改。
- sybilLimit：服务端 verifier 设 sybilLimit(0) 是故意的——配额由我方按 nullifier 记账；若用 SDK 默认 1，同一真人的第二个 agent 会在配额逻辑之前就被拒，演示不了「共享池」。✓
- 年龄政策一致性：注册 disclosures 只请求 minimumAge 18，verifier requireAge(18)，两边对齐；护照证明自带年龄披露。✓
- gas 兜底：register-8004 在 CELO 为零时走 USDT feeCurrency 适配器（0x0E2A…6f72）；此路径未实测（等注资后首跑验证），列为残余风险。
- x402 头兼容：PAYMENT-SIGNATURE 与 X-PAYMENT 双收、payload 有无 accepted 回显都可解析。✓
- 结论：改无可改（代码层）。剩余全部是外部步骤：号主扫码（12:52 前）、钱包注资、GitHub 建仓推送、loops.house 提交表单——均已备好确切参数，见回报。

## 第 2 轮补记 · 与 work1 核查文件交叉核对（2026-12-07 12:34 CST，当时记）

- 读到共享 VERIFICATION.md（work1 线 12:20 落盘）：① 我方尚未在 loops.house 注册，tag 由 Loops 注册时分配；② 水龙头定额 CELO 0.25 / USDT 0.10 一次。
- 实证打脸第 0 轮假设：Nonce 公布 tag celo_7984a43413af，而 sha256("rohitamalraj/nonce") 前 12 位 = aac9d21043ce ≠ 其 tag → 分配码不是 repo 派生，我方 celo_9c664e72cc2b 不能当官方码用。
- 已修：config 新增 LOOPS_ATTRIBUTION_CODE 开关，attributionCodes() 返回 [分配码, 自派生码]，chain.js 的 withAttribution 与 x402 的 builder-code 扩展都改走该函数；README 同步改口径。本作至今未发任何链上交易（全是读操作），无已污染记录；ERC-8004 注册与演示必须等注册拿到分配码后才发。
- 注资口径按定额修正：agent 领 CELO 0.25（gas）+ USDT 0.10（=10 次付费调用，够演示）；service 领 CELO 0.25（结算 gas）。

## 同步 · 分配码到手（2026-12-07 12:26 CST，当时记）

- 主会话同步：loops.house 注册已完成（12:23），我方分配码 = celo_3ad97156523a；领奖地址已登记 0x00f66c…8888（只填地址未连钱包）。
- 已写入 work2/.env 的 LOOPS_ATTRIBUTION_CODE，实测 attributionCodes() = [celo_3ad97156523a, celo_9c664e72cc2b]，toDataSuffix 后缀解码双码齐全、分配码在首位。✓
- 水龙头口径变更：两池须连钱包领、无填地址入口 → 并入号主欧易签名批次（活动钱包 0x111111…fefa 先领），我方两钱包靠该钱包转账注资，转账单已列入回报的同批清单（金额按两队共享 0.25 CELO / 0.10 USDT 定额压到最低需求）。
- Self 注册：截至 12:26 未完成（号主未扫码），后台轮询在跑，会话 12:52 过期。
