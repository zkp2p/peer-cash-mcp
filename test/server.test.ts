import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CashClient } from '@zkp2p/cash';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPeerCashServer } from '../src/server.js';

describe('Peer Cash MCP server', () => {
  const close: Array<() => Promise<void>> = [];

  afterEach(async () => {
    await Promise.all(close.splice(0).map((callback) => callback()));
  });

  it('advertises the complete custody-separated tool set', async () => {
    const cash = {
      capabilities: () => ({
        destination: { chainId: 8453, token: 'USDC' },
        platforms: ['venmo'],
      }),
    } as unknown as CashClient;
    const server = createPeerCashServer({ client: cash });
    const client = new Client({ name: 'peer-cash-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    close.push(
      () => client.close(),
      () => server.close(),
    );

    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name)).toEqual([
      'peer_cash_capabilities',
      'peer_cash_estimate',
      'peer_cash_prepare',
      'peer_cash_finalize',
      'peer_cash_prepare_access_policy',
      'peer_cash_order',
      'peer_cash_orders',
      'peer_cash_prepare_withdraw',
      'peer_cash_prepare_top_up',
    ]);

    const result = await client.callTool({
      name: 'peer_cash_capabilities',
      arguments: {},
    });
    expect(result.structuredContent).toEqual({
      result: {
        destination: { chainId: 8453, token: 'USDC' },
        platforms: ['venmo'],
      },
    });
  });

  it('rejects malformed deposit ids and structured payees before SDK calls', async () => {
    const order = vi.fn();
    const prepare = vi.fn();
    const cash = {
      order,
      prepare,
    } as unknown as CashClient;
    const server = createPeerCashServer({ client: cash });
    const client = new Client({ name: 'peer-cash-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    close.push(
      () => client.close(),
      () => server.close(),
    );

    await expect(
      client.callTool({
        name: 'peer_cash_order',
        arguments: { depositId: 'not-a-deposit-id' },
      }),
    ).resolves.toMatchObject({ isError: true });
    await expect(
      client.callTool({
        name: 'peer_cash_prepare',
        arguments: {
          amount: '1000000',
          receive: {
            platform: 'wise',
            currency: 'USD',
            payee: {},
          },
        },
      }),
    ).resolves.toMatchObject({ isError: true });
    expect(order).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });
});
