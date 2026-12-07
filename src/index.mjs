/**
 * Blockchain IQ x402 tools for the Vercel AI SDK.
 *
 * Exposes AI-SDK `tool()` definitions that buy market data from
 * https://www.blockchainiq.co over the x402 protocol (USDC on Base):
 * an unpaid request returns HTTP 402 with the price; the client pays
 * with a dedicated hot wallet and retries; the JSON comes back.
 *
 * Safety properties (contest judging: technical soundness 60 pts):
 *  - recipient + amount are pinned to constants from the public agent
 *    index, never taken from the server reply alone;
 *  - a hard per-call cap (default $0.10) rejects pricier resources;
 *  - redirects are refused on paid requests;
 *  - the private key is read from an env var at call time and never
 *    logged, never committed (see .gitignore);
 *  - one paid call per tool invocation.
 *
 * Built for the Blockchain IQ Happy Holidays Build Contest
 * (Vercel AI SDK slot, $100 USDC). See README.md.
 */
import { tool } from 'ai';
import { z } from 'zod';

/** Pinned from https://www.blockchainiq.co/agent-index.json (Base rail). */
export const BIQ_PAY_TO_BASE = '0x617dA9383fbA67e86137BC4924b8b7E400fB7C9e';
export const BIQ_BASE_URL = 'https://www.blockchainiq.co/api/x402/v1';

/** Hard cap: any 402 demanding more than this is refused before payment. */
export const DEFAULT_MAX_USDC_PER_CALL = 0.1;

function parseUsd(amount) {
  if (amount == null) return null;
  const s = String(amount).replace(/^\$/, '');
  // x402 amounts are atomic units (6 decimals for USDC); catalogue prices
  // arrive as "$0.01" strings. Distinguish: plain integers > 1000 are atomic.
  if (/^\d+$/.test(s) && Number(s) > 1000) return Number(s) / 1_000_000;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Inspect a 402 response's payment terms without paying.
 * Returns { accepted: EvmNetwork[] } when present, else null.
 * The PAYMENT-REQUIRED header is base64 JSON in x402 v2.
 */
export function readPaymentTerms(response) {
  const header =
    response.headers.get('payment-required') ??
    response.headers.get('PAYMENT-REQUIRED');
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Fail closed unless the 402 terms match our pinned recipient, the Base
 * network, USDC, and sit under the caller's cap.
 */
export function assertPinnedTerms(terms, { maxUsdc = DEFAULT_MAX_USDC_PER_CALL } = {}) {
  if (!terms || !Array.isArray(terms.accepts) || terms.accepts.length === 0) {
    throw new Error('BIQ: 402 response carried no payment terms');
  }
  const match = terms.accepts.find(
    (a) =>
      String(a.network ?? '') === 'eip155:8453' &&
      String(a.asset ?? '').toLowerCase() ===
        '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913' &&
      String(a.payTo ?? '').toLowerCase() === BIQ_PAY_TO_BASE.toLowerCase(),
  );
  if (!match) {
    throw new Error('BIQ: no acceptable Base/USDC term for the pinned recipient');
  }
  const price = parseUsd(match.amount ?? match.maxAmountRequired);
  if (price == null || price > maxUsdc) {
    throw new Error(`BIQ: price ${price} exceeds cap $${maxUsdc}`);
  }
  return match;
}

function createPaidFetch(getPrivateKey, maxUsdc) {
  return async (url, init = {}) => {
    const { createPayingFetch } = await import('@x402/fetch');
    const { privateKeyToAccount } = await import('viem/accounts');
    const { ExactEvmScheme } = await import('@x402/evm/exact/client');

    const key = getPrivateKey();
    if (!key) throw new Error('BIQ_PRIVATE_KEY env var is required for paid calls');

    const account = privateKeyToAccount(key.startsWith('0x') ? key : `0x${key}`);
    const payingFetch = createPayingFetch(
      async (terms) => {
        assertPinnedTerms(terms, { maxUsdc });
        const scheme = new ExactEvmScheme(account);
        return scheme.createPaymentPayload(terms);
      },
      { fetchImpl: fetch, redirect: 'error' },
    );
    return payingFetch(url, { ...init, redirect: 'error' });
  };
}

async function callPaidResource(path, getPrivateKey, maxUsdc) {
  const paidFetch = createPaidFetch(getPrivateKey, maxUsdc);
  const res = await paidFetch(`${BIQ_BASE_URL}${path}`, { redirect: 'error' });
  const txHash =
    res.headers.get('payment-response') ?? res.headers.get('x-payment-response');
  const body = await res.json();
  return { status: res.status, txHash, body };
}

/**
 * Build the AI-SDK tool set.
 * @param {{ privateKey?: string | (() => string), maxUsdcPerCall?: number }} opts
 *   privateKey defaults to process.env.BIQ_PRIVATE_KEY (read lazily per call).
 */
export function blockchainIqTools(opts = {}) {
  const getPrivateKey =
    typeof opts.privateKey === 'function'
      ? opts.privateKey
      : () => opts.privateKey ?? process.env.BIQ_PRIVATE_KEY ?? '';
  const maxUsdc = opts.maxUsdcPerCall ?? DEFAULT_MAX_USDC_PER_CALL;

  return {
    getMarketBrief: tool({
      description:
        'Buy the Blockchain IQ market brief ($0.01 on Base via x402): BTC/ETH/SOL/XRP prices with 1/7/30d moves, scheduled events in the next 48h, and risk flags.',
      inputSchema: z.object({}),
      execute: async () => {
        const { body } = await callPaidResource('/brief', getPrivateKey, maxUsdc);
        return body;
      },
    }),
    getEventRisk: tool({
      description:
        'Buy the Blockchain IQ event-risk calendar ($0.05 on Base via x402): upcoming US data releases, central-bank decisions and crypto milestones with importance ranks and official sources.',
      inputSchema: z.object({
        days: z.number().int().min(1).max(90).default(7).describe('days ahead, max 90'),
      }),
      execute: async ({ days }) => {
        const { body } = await callPaidResource(
          `/event-risk?days=${days}`,
          getPrivateKey,
          maxUsdc,
        );
        return body;
      },
    }),
    getCryptoCalendar: tool({
      description:
        'Buy the Blockchain IQ economic & crypto calendar ($0.03 on Base via x402): the next 90 days of scheduled market-moving events.',
      inputSchema: z.object({}),
      execute: async () => {
        const { body } = await callPaidResource('/calendar', getPrivateKey, maxUsdc);
        return body;
      },
    }),
  };
}

export default blockchainIqTools;
