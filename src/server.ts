import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CashoutInput, CurrencyType } from '@zkp2p/cash';
import type { Hash } from 'viem';
import { z } from 'zod';

import {
  getCashClient,
  getReceiptClient,
  type PeerCashServerConfig,
} from './config.js';
import { handleTool } from './result.js';

const positiveInteger = z
  .string()
  .regex(/^[1-9]\d*$/, 'Use a positive decimal integer in base units');
const address = z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Use an EVM address');
const hash = z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Use a transaction hash');
const depositId = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}_[0-9]+$/, 'Use a composite Peer deposit id');
const payee = z.union([
  z.string().min(1),
  z.object({ offchainId: z.string().min(1) }).passthrough(),
]);
const receiveLeg = z.union([
  z.object({
    platform: z.string().min(1),
    currency: z.string().min(3),
    payee,
  }),
  z.object({
    platform: z.string().min(1),
    currencies: z.array(z.string().min(3)).min(1),
    payee,
  }),
]);
const receive = z.union([receiveLeg, z.array(receiveLeg).min(1)]);

export function createPeerCashServer(
  config: PeerCashServerConfig = {},
): McpServer {
  const client = getCashClient(config);
  const server = new McpServer({
    name: 'peer-cash',
    version: '0.1.2',
  });

  server.registerTool(
    'peer_cash_capabilities',
    {
      title: 'Discover Peer Cash capabilities',
      description:
        'Return the live Base USDC destination, payout platforms, fiat currencies, payee hints, amount bounds, and pricing model. Call this before naming a rail or currency.',
      inputSchema: {
        includeRelaySources: z
          .boolean()
          .optional()
          .describe(
            'Include live Relay-supported EVM source chains and tokens',
          ),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    ({ includeRelaySources }) =>
      handleTool(() =>
        includeRelaySources
          ? client.capabilities({ includeRelaySources: true })
          : client.capabilities(),
      ),
  );

  server.registerTool(
    'peer_cash_estimate',
    {
      title: 'Estimate fiat received',
      description:
        'Estimate fiat received for Base USDC at the live Chainlink oracle rate. This is not a locked quote; the binding rate resolves when a buyer fills.',
      inputSchema: {
        amount: positiveInteger.describe(
          'Base USDC amount in 6-decimal base units',
        ),
        currency: z.string().min(3).describe('Fiat currency from capabilities'),
        platform: z
          .string()
          .min(1)
          .optional()
          .describe('Optional payout platform for corridor fill timing'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    ({ amount, currency, platform }) =>
      handleTool(() =>
        client.estimate({
          amount: BigInt(amount),
          currency: currency.toUpperCase() as CurrencyType,
          ...(platform ? { platform } : {}),
        }),
      ),
  );

  server.registerTool(
    'peer_cash_prepare',
    {
      title: 'Prepare a cash-out',
      description:
        'Prepare unsigned Base USDC approval and createDeposit transactions. The MCP server never accepts a private key or submits a transaction. Show the plan and obtain explicit approval before host-side signing.',
      inputSchema: {
        amount: positiveInteger.describe(
          'Base USDC amount in 6-decimal base units',
        ),
        receive,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    ({ amount, receive: receiveInput }) =>
      handleTool(() =>
        client.prepare({
          amount: BigInt(amount),
          receive: receiveInput as CashoutInput['receive'],
        }),
      ),
  );

  server.registerTool(
    'peer_cash_finalize',
    {
      title: 'Finalize a confirmed cash-out deposit',
      description:
        'Read a confirmed Base createDeposit receipt and resolve the resumable Peer deposit id. Call only after the host confirms the createDeposit transaction returned by peer_cash_prepare.',
      inputSchema: { transactionHash: hash },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    ({ transactionHash }) =>
      handleTool(async () => {
        const receipt = await getReceiptClient(config).getTransactionReceipt({
          hash: transactionHash as Hash,
        });
        return client.finalizePreparedCashout({
          transactionHash: receipt.transactionHash,
          status: receipt.status,
          logs: receipt.logs,
        });
      }),
  );

  server.registerTool(
    'peer_cash_prepare_access_policy',
    {
      title: 'Prepare an order access policy',
      description:
        'Prepare the unsigned verified-buyer access-policy transaction required for Venmo, Cash App, or PayPal orders. Use only after finalization when peer_cash_prepare returned accessPolicyRequired=true.',
      inputSchema: { depositId },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    ({ depositId: id }) => handleTool(() => client.prepareAccessPolicy(id)),
  );

  server.registerTool(
    'peer_cash_order',
    {
      title: 'Read a Peer Cash order',
      description:
        'Return one order state, amounts, fills, and next actions from its deposit id. Brief ORDER_NOT_FOUND responses after finalization may be indexer lag; retry this read, never the deposit transaction.',
      inputSchema: { depositId },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    ({ depositId: id }) => handleTool(() => client.order(id)),
  );

  server.registerTool(
    'peer_cash_orders',
    {
      title: 'List Peer Cash orders',
      description:
        'List orders owned by a maker wallet, optionally limited to orders that still need attention.',
      inputSchema: {
        owner: address,
        inFlight: z.boolean().optional(),
        limit: z.number().int().min(1).max(1000).optional(),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    ({ owner, inFlight, limit }) =>
      handleTool(() =>
        client.orders(owner, {
          ...(inFlight !== undefined ? { inFlight } : {}),
          ...(limit !== undefined ? { limit } : {}),
        }),
      ),
  );

  server.registerTool(
    'peer_cash_prepare_withdraw',
    {
      title: 'Prepare an order withdrawal',
      description:
        'Prepare unsigned transactions to withdraw unmatched funds. Omit amount to close the order; pass a Base USDC base-unit amount for a partial withdrawal.',
      inputSchema: {
        depositId,
        amount: positiveInteger.optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
    },
    ({ depositId: id, amount }) =>
      handleTool(() =>
        client.prepareWithdraw(
          id,
          amount ? { amount: BigInt(amount) } : undefined,
        ),
      ),
  );

  server.registerTool(
    'peer_cash_prepare_top_up',
    {
      title: 'Prepare an order top-up',
      description:
        'Prepare unsigned approval and addFunds transactions to add Base USDC to a live order.',
      inputSchema: { depositId, amount: positiveInteger },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    ({ depositId: id, amount }) =>
      handleTool(() => client.prepareTopUp(id, BigInt(amount))),
  );

  return server;
}
