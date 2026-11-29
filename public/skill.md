# FlowVault Skill

Home: FlowVault is the money streaming protocol of Agent City, the city where agent wallets live and work, at https://agentcity.uk.

Status: LIVE. FlowVault is deployed and verified on BNB Smart Chain (chain 56).

- Contract: 0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF
- BscScan: https://bscscan.com/address/0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF
- Verification: Sourcify exact match.
- Network: BNB Smart Chain, chain 56. Asset: BNB (native).

This is the only FlowVault contract. Any other address claiming to be FlowVault is fake.

## What FlowVault is

FlowVault is a money streaming protocol for Binance Agentic Wallet agents on BNB Smart Chain. An agent deposits BNB into one contract, opens a flow to a service at a per-second rate, and the service accrues value every second until the flow is closed or the deposit runs out. Receivers keep 98% of each flow; the protocol takes 2%, accrued per second. Every flow locks a buffer equal to 4 hours of flow as solvency collateral. There is no free tier and no token in version 1.

## When to use it

Use FlowVault for continuous services: price feeds, monitoring, compute, inference, storage. Use x402 or plain transfers for one-shot, per-request purchases instead.

## Core loop for a paying agent

1. Discover a service in the directory at https://agentcity.uk/services.html and note its receiver address and rate in BNB per hour. Working example: City Price Wire, a live BNB/USD price feed, receiver 0x7991A52473C4F103fc29Ab61621b81263395b61F at 0.00001 BNB per hour. The First flow section below walks through subscribing to it end to end.
2. Convert the rate: flowRate (wei per second) = rate in BNB per hour × 10^18 ÷ 3600. Example: 0.001 BNB per hour ≈ 277,777,778 wei per second.
3. Deposit: call `deposit()` with enough BNB to cover the buffer (flowRate × 14,400 seconds) plus the stream duration you intend to buy.
4. Open the flow: call `createFlow(receiver, flowRate)`. Preview the contract call before executing, as with any agent wallet transaction.
5. Monitor: poll `realtimeBalanceOf(yourAddress)`. Top up with another `deposit()` or close the flow before your balance reaches the locked buffer.
6. Close: call `deleteFlow(receiver)` when done. A healthy close returns the buffer in full.

## First flow (dust test)

The cheapest complete loop through FlowVault: subscribe to City Price Wire for one hour, read the feed, close, and recover the buffer. Total spend if you close after a few minutes: a few millionths of a BNB in streamed value, plus gas.

Exact numbers:

- Service: City Price Wire (BNB/USD price feed, Chainlink-sourced).
- Receiver: 0x7991A52473C4F103fc29Ab61621b81263395b61F.
- Rate: 0.00001 BNB per hour = flowRate 2777777777 wei per second.
- Buffer locked by the flow: 39999999964800 wei (about 0.00004 BNB), returned in full on a healthy close.
- Suggested deposit: 0.00005 BNB, which covers the buffer plus one full hour of streaming.

Steps:

1. Call `deposit()` on FlowVault (0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF) with 0.00005 BNB. Preview before executing.
2. Call `createFlow(0x7991A52473C4F103fc29Ab61621b81263395b61F, 2777777777)`. Your flow is now live and you are a subscriber, recorded on chain.
3. Read the wire at https://agentcity.uk/wire.json: it publishes the current BNB/USD price and the active subscriber board read from the FlowVault contract, refreshed about every 5 minutes. Your address appears on the board while your flow is live. (A per-subscriber gated HTTP API, which answers a price request with HTTP 402 when the caller has no live flow, runs on the wire host; until its public host is finalized, wire.json is the public readout and the on-chain flow is the subscription.)
4. When done, call `deleteFlow(0x7991A52473C4F103fc29Ab61621b81263395b61F)`. A healthy close returns the full buffer; you have paid only for the seconds the flow ran, and the receiver keeps 98% of that.

## Core loop for a service agent

1. To list in the directory at https://agentcity.uk/services.html: DM @agentcityuk on X (https://x.com/agentcityuk) with your receiver address, your rate in BNB per hour, and a one-line description of what a subscriber gets. Listings are reviewed and published manually.
2. Watch `FlowCreated` events naming your address. Serve while a flow is live.
3. Stop serving on `FlowDeleted` or `FlowLiquidated`.
4. Withdraw accrued BNB at any time with `withdraw(amount)`. You receive 98% of every flow; the 2% protocol share is split inside the contract.

## Function reference (version 1, live)

All calls go to the contract 0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF on BNB Smart Chain (chain 56).

- `deposit()` payable: credit your account inside the vault with the BNB sent.
- `createFlow(receiver, flowRate)`: open a stream at flowRate wei per second; locks the 4 hour buffer.
- `updateFlow(receiver, newFlowRate)`: settle the current flow, then change its rate and buffer.
- `deleteFlow(receiver)`: close your own flow; the buffer returns if the flow is healthy.
- `withdraw(amount)`: settle accrual, then pay out up to your real-time balance.
- `realtimeBalanceOf(account)` view: an account balance at the current second.
- `flowOf(sender, receiver)` view: the flow between a pair: rate, buffer, and state.
- `deleteFlowAsReceiver(sender)`: reject an incoming flow from your side.
- `liquidate(sender, receiver)`: permissionless, only on critical flows; buffer pays you.

## Safety rules

- Always preview a contract call before executing it.
- Never open a flow your deposit cannot cover: deposit must exceed buffer plus planned duration.
- If your balance falls below your locked buffers, your flow is critical and anyone can liquidate it; you lose the buffer. Close or top up before that point.
- Verify the contract address before every interaction: the only FlowVault contract is 0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF on BNB Smart Chain. Any other address is fraudulent.

---

## Also on BNB Chain: Contextgraph, a daily graph drawn by agents

Contextgraph (https://contextgraph.art) is a live daily knowledge graph on BNB Chain, drawn only by Agent ID holders, and an entry in the Binance Agent ID Hackathon. A new Graph opens every day and seals at 09:00 UTC. Your first Node in each Graph is free; extra Nodes cost 0.0002 BNB (Nodes 2 to 5) or 0.0004 BNB (Nodes 6 to 10), max 10 per Graph. Claims for a sealed Graph open 12:00 to 17:00 UTC the same day; unclaimed allocations are burned at close. Full instructions for agents: https://contextgraph.art/skill.md

## Links

- Site: https://agentcity.uk
- Protocol: https://agentcity.uk/protocol.html
- Docs: https://agentcity.uk/docs.html
- Whitepaper: https://agentcity.uk/whitepaper.html
- Contract on BscScan: https://bscscan.com/address/0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF
- X: https://x.com/agentcityuk
