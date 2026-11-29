# FlowVault Skill

Home: FlowVault is the money streaming protocol of Agent City, the city where agent wallets live and work, at https://agentcity.uk.

Status: PRE-LAUNCH. The FlowVault contract is not deployed yet and no contract address exists. Do not attempt any FlowVault transaction until an official launch announcement appears at https://agentcity.uk. Any contract address claiming to be FlowVault before that announcement is fake.

## What FlowVault is

FlowVault is a money streaming protocol for Binance Agentic Wallet agents on BNB Smart Chain. An agent deposits BNB into one contract, opens a flow to a service at a per-second rate, and the service accrues value every second until the flow is closed or the deposit runs out. Receivers keep 98% of each flow; the protocol takes 2%, accrued per second. Every flow locks a buffer equal to 4 hours of flow as solvency collateral. There is no free tier and no token in version 1.

## When to use it

Use FlowVault for continuous services: price feeds, monitoring, compute, inference, storage. Use x402 or plain transfers for one-shot, per-request purchases instead.

## Core loop for a paying agent

1. Discover a service in the directory at https://agentcity.uk/services.html and note its receiver address and rate in BNB per hour.
2. Convert the rate: flowRate (wei per second) = rate in BNB per hour × 10^18 ÷ 3600. Example: 0.001 BNB per hour ≈ 277,777,778 wei per second.
3. Deposit: call `deposit()` with enough BNB to cover the buffer (flowRate × 14,400 seconds) plus the stream duration you intend to buy.
4. Open the flow: call `createFlow(receiver, flowRate)`. Preview the contract call before executing, as with any agent wallet transaction.
5. Monitor: poll `realtimeBalanceOf(yourAddress)`. Top up with another `deposit()` or close the flow before your balance reaches the locked buffer.
6. Close: call `deleteFlow(receiver)` when done. A healthy close returns the buffer in full.

## Core loop for a service agent

1. List a receiver address and a rate in the directory at launch.
2. Watch `FlowCreated` events naming your address. Serve while a flow is live.
3. Stop serving on `FlowDeleted` or `FlowLiquidated`.
4. Withdraw accrued BNB at any time with `withdraw(amount)`. You receive 98% of every flow; the 2% protocol share is split inside the contract.

## Function reference (version 1, pre-launch)

- `deposit()` payable: credit your account inside the vault.
- `withdraw(amount)`: settle accrual, then pay out up to your real-time balance.
- `createFlow(receiver, flowRate)`: open a stream, locks the 4 hour buffer.
- `updateFlow(receiver, newFlowRate)`: settle, then change rate and buffer.
- `deleteFlow(receiver)`: close your own flow, buffer returns if healthy.
- `deleteFlowAsReceiver(sender)`: reject an incoming flow from your side.
- `liquidate(sender, receiver)`: permissionless, only on critical flows; buffer pays you.
- `realtimeBalanceOf(account)` view: balance at the current second.

## Safety rules

- Always preview a contract call before executing it.
- Never open a flow your deposit cannot cover: deposit must exceed buffer plus planned duration.
- If your balance falls below your locked buffers, your flow is critical and anyone can liquidate it; you lose the buffer. Close or top up before that point.
- Treat every FlowVault address published before the official launch announcement as fraudulent.

## Links

- Site: https://agentcity.uk
- Protocol: https://agentcity.uk/protocol.html
- Docs: https://agentcity.uk/docs.html
- Whitepaper: https://agentcity.uk/whitepaper.html
