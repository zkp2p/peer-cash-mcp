---
name: peer-cash
description: Cash out Base USDC to fiat with custody-separated tools.
version: 1.0.1
author: Andrew Wilkinson (ADWilkinson)
license: MIT
prerequisites:
  commands: [npx]
metadata:
  hermes:
    tags: [payments, USDC, Base, fiat, MCP]
    related_skills: [evm]
    requires_toolsets: [terminal]
  openclaw:
    requires:
      bins:
        - npx
    envVars:
      - name: PEER_CASH_ENVIRONMENT
        required: false
        description: Peer Cash environment. Defaults to production.
      - name: PEER_CASH_RPC_URL
        required: false
        description: Custom Base RPC URL for reads and receipt finalization.
      - name: PEER_CASH_API_KEY
        required: false
        description: Curator API key when the selected environment requires one.
      - name: PEER_CASH_REFERRAL_CODE
        required: false
        description: Six-character Peer integration referral code.
      - name: PEER_CASH_REFERRER
        required: false
        description: Analytics-only ERC-8021 attribution code.
    homepage: https://github.com/zkp2p/peer-cash-mcp
---

# Peer Cash Skill

Cash out Base USDC through Peer Cash, compare supported fiat payout rails, and manage open orders. The MCP server prepares transactions and reads protocol state, but it never accepts private keys, signs, or broadcasts.

## When to Use

- A user wants to cash out Base USDC to fiat.
- A user needs current payout platforms, currencies, or amount bounds.
- A user wants an estimated payout before preparing a cash-out.
- A user needs to inspect, withdraw from, or top up an existing Peer order.
- A prior attempt has an unknown transaction or indexing outcome that must be recovered safely.

## Prerequisites

- Node.js 22 or newer with `npx` available.
- A Base wallet controlled by the host. Never request a private key or seed phrase.
- No credential is required for standard production reads through the public Base RPC.
- Optional environment settings belong in the host's secret or MCP configuration, never in prompts or tracked files.

For Hermes, invoke this through the `terminal` tool, then restart the session so the new MCP toolset is loaded:

```bash
hermes mcp add peer-cash --command npx --args -y peer-cash-mcp@0.1.0
```

For OpenClaw:

```bash
openclaw mcp add peer-cash --command npx --arg -y --arg peer-cash-mcp@0.1.0
```

Do not overwrite an existing `peer-cash` definition without inspecting it and getting operator approval.

## How to Run

Use the Peer Cash MCP tools exposed by the host. Tool names may be namespaced, so match the exact `peer_cash_*` suffixes in the live tool list.

Before preparing any transaction:

1. Call `peer_cash_capabilities` for live platform and currency support.
2. Call `peer_cash_estimate` with the requested amount and payout currency.
3. Explain that the estimate is approximate because the binding oracle rate resolves when a buyer fills.
4. Collect only the payee fields required by the chosen payout platform.

## Quick Reference

| Tool                              | Purpose                                                         |
| --------------------------------- | --------------------------------------------------------------- |
| `peer_cash_capabilities`          | List live payout rails, currencies, assets, and limits.         |
| `peer_cash_estimate`              | Estimate fiat received for a Base USDC amount.                  |
| `peer_cash_prepare`               | Build the unsigned approval and deposit transaction plan.       |
| `peer_cash_finalize`              | Resolve the confirmed deposit transaction into a durable order. |
| `peer_cash_prepare_access_policy` | Prepare a required post-deposit access-policy transaction.      |
| `peer_cash_order`                 | Read one order by `depositId`.                                  |
| `peer_cash_orders`                | List a maker wallet's orders.                                   |
| `peer_cash_prepare_withdraw`      | Prepare a full or partial unmatched-funds withdrawal.           |
| `peer_cash_prepare_top_up`        | Prepare approval and `addFunds` transactions for a live order.  |

Base USDC uses 6 decimals. Amount inputs are decimal base-unit strings, so 100 USDC is `100000000`.

## Procedure

1. Call `peer_cash_capabilities`; do not name a rail or currency from memory.
2. Call `peer_cash_estimate` and present it as an oracle estimate, not a locked quote.
3. Call `peer_cash_prepare` with the Base USDC amount and one or more receive legs.
4. Show the returned destination, value, calldata purpose, ordered steps, and expected effect.
5. Obtain explicit user approval for that exact transaction plan.
6. Have the configured host wallet submit each transaction in the returned order.
7. Confirm the `createDeposit` receipt, then call `peer_cash_finalize` with its transaction hash.
8. If `accessPolicyRequired` is true, call `peer_cash_prepare_access_policy`, obtain approval, and submit it with the depositor wallet.
9. Return and persist the resulting `depositId`; it is the durable resume key.
10. Use `peer_cash_order` for current state and next actions.

Withdrawal and top-up plans use the same approval and ordered-submission rules. Omit `amount` from `peer_cash_prepare_withdraw` for a full close, or include it for a partial unmatched-funds withdrawal.

## Pitfalls

- Never request, store, or transmit a private key or seed phrase.
- Never treat `peer_cash_estimate` as a guaranteed payout.
- Never reuse cached platform support without a fresh `peer_cash_capabilities` call.
- Never submit transactions out of order or continue before the required receipt confirms.
- Never blindly retry an unknown transaction outcome. Inspect the named hash, wallet activity, and existing orders first.
- `ORDER_NOT_FOUND` immediately after finalization can be indexer lag. Retry only the read.
- `TRANSACTION_SUBMISSION_UNKNOWN` requires wallet and order inspection before resubmission.
- `TRANSACTION_STATUS_UNKNOWN` requires inspection of the named transaction hash.
- `ACCESS_POLICY_CONFIGURATION_FAILED` means the deposit already exists. Repair the policy step instead of creating another cash-out.
- `INDEXER_UNAVAILABLE` and `ORACLE_READ_FAILED` are read failures; retry only the read.

If evidence cannot prove whether a mutation happened, stop and ask the user to inspect the wallet or block explorer.

## Verification

For Hermes, invoke through the `terminal` tool:

```bash
hermes mcp test peer-cash
```

For OpenClaw:

```bash
openclaw mcp doctor peer-cash --probe
```

Verification succeeds only when the server starts, answers MCP initialization, and exposes the expected `peer_cash_*` tools.
