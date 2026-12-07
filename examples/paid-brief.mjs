/**
 * Paid example: buys ONE Blockchain IQ market brief ($0.01 USDC on Base)
 * through the Vercel AI SDK tool path and prints the settlement tx hash
 * from the x-payment-response header.
 *
 * Requires BIQ_PRIVATE_KEY in env pointing at a DEDICATED hot wallet with
 * a little Base ETH (gas) + USDC. Never commit a real key.
 */
import { blockchainIqTools } from '../src/index.mjs';

const tools = blockchainIqTools({ maxUsdcPerCall: 0.1 });
const brief = await tools.getMarketBrief.execute({});
console.log(JSON.stringify(brief, null, 2).slice(0, 3000));
console.log('\nRecord the settlement tx hash from the x-payment-response header');
console.log('into TXHASH.txt before emailing the contest entry.');
