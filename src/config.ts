import {
  createCashClient,
  type CashClient,
  type CashClientOptions,
} from '@zkp2p/cash';
import {
  createPublicClient,
  http,
  type Hash,
  type TransactionReceipt,
} from 'viem';
import { base } from 'viem/chains';

export interface ReceiptClient {
  getTransactionReceipt(parameters: {
    hash: Hash;
  }): Promise<TransactionReceipt>;
}

export interface PeerCashServerConfig {
  client?: CashClient;
  receiptClient?: ReceiptClient;
  environment?: CashClientOptions['environment'];
  rpcUrl?: string;
  apiKey?: string;
  referralCode?: string;
  referrer?: string | string[];
}

const environments = new Set<CashClientOptions['environment']>([
  'production',
  'preproduction',
  'staging',
]);

function environmentFromProcess(): CashClientOptions['environment'] {
  const value = process.env.PEER_CASH_ENVIRONMENT ?? 'production';
  if (!environments.has(value as CashClientOptions['environment'])) {
    throw new Error(
      `PEER_CASH_ENVIRONMENT must be production, preproduction, or staging; received ${value}`,
    );
  }
  return value as CashClientOptions['environment'];
}

export function configFromProcess(): PeerCashServerConfig {
  return {
    environment: environmentFromProcess(),
    ...(process.env.PEER_CASH_RPC_URL
      ? { rpcUrl: process.env.PEER_CASH_RPC_URL }
      : {}),
    ...(process.env.PEER_CASH_API_KEY
      ? { apiKey: process.env.PEER_CASH_API_KEY }
      : {}),
    ...(process.env.PEER_CASH_REFERRAL_CODE
      ? { referralCode: process.env.PEER_CASH_REFERRAL_CODE }
      : {}),
    ...(process.env.PEER_CASH_REFERRER
      ? { referrer: process.env.PEER_CASH_REFERRER }
      : {}),
  };
}

export function getCashClient(config: PeerCashServerConfig): CashClient {
  if (config.client) return config.client;

  return createCashClient({
    environment: config.environment ?? 'production',
    ...(config.rpcUrl ? { rpcUrl: config.rpcUrl } : {}),
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    ...(config.referralCode ? { referralCode: config.referralCode } : {}),
    ...(config.referrer ? { referrer: config.referrer } : {}),
  });
}

export function getReceiptClient(config: PeerCashServerConfig): ReceiptClient {
  if (config.receiptClient) return config.receiptClient;

  return createPublicClient({
    chain: base,
    transport: http(config.rpcUrl),
  });
}
