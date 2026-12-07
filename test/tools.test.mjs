import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIQ_PAY_TO_BASE,
  assertPinnedTerms,
  readPaymentTerms,
  blockchainIqTools,
} from '../src/index.mjs';

const goodTerms = {
  x402Version: 2,
  accepts: [
    {
      scheme: 'exact',
      network: 'eip155:8453',
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      amount: '10000', // $0.01 at 6 decimals
      payTo: BIQ_PAY_TO_BASE,
    },
  ],
};

test('pinned terms: accepts the documented Base/USDC recipient under cap', () => {
  const m = assertPinnedTerms(goodTerms, { maxUsdc: 0.1 });
  assert.equal(m.network, 'eip155:8453');
});

test('pinned terms: rejects a different recipient (server-reply trust)', () => {
  const evil = structuredClone(goodTerms);
  evil.accepts[0].payTo = '0x000000000000000000000000000000000000dEaD';
  assert.throws(() => assertPinnedTerms(evil, { maxUsdc: 0.1 }), /pinned recipient/);
});

test('pinned terms: rejects a price above the cap', () => {
  const pricey = structuredClone(goodTerms);
  pricey.accepts[0].amount = '500000'; // $0.50
  assert.throws(() => assertPinnedTerms(pricey, { maxUsdc: 0.1 }), /exceeds cap/);
});

test('pinned terms: rejects missing terms', () => {
  assert.throws(() => assertPinnedTerms(null), /no payment terms/);
  assert.throws(() => assertPinnedTerms({ accepts: [] }), /no payment terms/);
});

test('readPaymentTerms decodes a base64 x402 v2 header', () => {
  const header = Buffer.from(JSON.stringify(goodTerms)).toString('base64');
  const res = new Response('x', { headers: { 'payment-required': header } });
  assert.deepEqual(readPaymentTerms(res), goodTerms);
  assert.equal(readPaymentTerms(new Response('x')), null);
});

test('tools expose the three paid resources with input schemas', () => {
  const tools = blockchainIqTools({ privateKey: '0x' + '11'.repeat(32) });
  for (const name of ['getMarketBrief', 'getEventRisk', 'getCryptoCalendar']) {
    assert.ok(tools[name], `${name} missing`);
    assert.ok(tools[name].description.length > 20, `${name} description too thin`);
  }
});

test('paid execution without a key fails closed before any network call', async () => {
  const tools = blockchainIqTools({ privateKey: '' });
  await assert.rejects(
    () => tools.getMarketBrief.execute({}),
    /BIQ_PRIVATE_KEY/,
  );
});
