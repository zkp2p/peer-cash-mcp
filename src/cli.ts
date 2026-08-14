import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { configFromProcess } from './config.js';
import { createPeerCashServer } from './server.js';

async function main(): Promise<void> {
  const server = createPeerCashServer(configFromProcess());
  await server.connect(new StdioServerTransport());
  console.error('Peer Cash MCP server running on stdio');
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Peer Cash MCP server failed',
  );
  process.exit(1);
});
