import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

export function jsonSafe(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, item: unknown) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as unknown;
}

export function toolResult(value: unknown): CallToolResult {
  const result = jsonSafe(value);
  const structuredContent = { result };
  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    structuredContent,
  };
}

export function toolError(error: unknown): CallToolResult {
  const source = error as {
    message?: unknown;
    code?: unknown;
    retryable?: unknown;
    remediation?: unknown;
    recovery?: unknown;
  };
  const result = jsonSafe({
    error: {
      message:
        typeof source?.message === 'string'
          ? source.message
          : 'Peer Cash request failed',
      ...(typeof source?.code === 'string' ? { code: source.code } : {}),
      ...(typeof source?.retryable === 'boolean'
        ? { retryable: source.retryable }
        : {}),
      ...(typeof source?.remediation === 'string'
        ? { remediation: source.remediation }
        : {}),
      ...(source?.recovery ? { recovery: source.recovery } : {}),
    },
  });
  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    structuredContent: result as Record<string, unknown>,
    isError: true,
  };
}

export async function handleTool(
  operation: () => unknown | Promise<unknown>,
): Promise<CallToolResult> {
  try {
    return toolResult(await operation());
  } catch (error) {
    return toolError(error);
  }
}
