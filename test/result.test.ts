import { describe, expect, it } from 'vitest';

import { handleTool, jsonSafe } from '../src/result.js';

describe('tool results', () => {
  it('serializes bigint values for MCP clients', () => {
    expect(jsonSafe({ amount: 100_000_000n })).toEqual({
      amount: '100000000',
    });
  });

  it('returns structured recovery details on Peer Cash errors', async () => {
    const result = await handleTool(() => {
      throw Object.assign(
        new Error('Inspect the transaction before retrying'),
        {
          code: 'TRANSACTION_STATUS_UNKNOWN',
          retryable: false,
          remediation: 'Inspect the named transaction hash first.',
          recovery: { transactionHash: '0xabc' },
        },
      );
    });

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({
      error: {
        message: 'Inspect the transaction before retrying',
        code: 'TRANSACTION_STATUS_UNKNOWN',
        retryable: false,
        remediation: 'Inspect the named transaction hash first.',
        recovery: { transactionHash: '0xabc' },
      },
    });
  });
});
