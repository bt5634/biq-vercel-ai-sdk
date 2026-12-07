# biq-vercel-ai-sdk

Vercel AI SDK tools that buy [Blockchain IQ](https://www.blockchainiq.co) market
data over the **x402** protocol (USDC on Base) — one paid call at a time, no
account, no API key.

Built for the **Blockchain IQ Happy Holidays Build Contest** (Vercel AI SDK
slot, **$100 USDC**, entries close 2026-12-25 11:59 PM Central, winners paid by
2026-12-31). Authors: Johnny Alice. License: MIT.

## What it does

Three AI SDK `tool()` definitions:

| Tool | Resource | Price (Base) |
|---|---|---|
| `getMarketBrief` | `GET /api/x402/v1/brief` — BTC/ETH/SOL/XRP prices + 48h events + risk flags | $0.01 |
| `getEventRisk` | `GET /api/x402/v1/event-risk?days=N` — calendar with importance ranks | $0.05 |
| `getCryptoCalendar` | `GET /api/x402/v1/calendar` — next 90 days of scheduled events | $0.03 |

An unpaid request returns HTTP 402; the wrapper pays with a dedicated hot
wallet (EIP-3009 exact scheme via `@x402/fetch` + `@x402/evm`) and retries.
Errors (404/503) are never charged by the server.

**Creativity angle:** the tools are designed to compose inside a single agent
loop — brief → risk-ranked calendar → a one-paragraph risk memo. See
`examples/paid-brief.mjs`.

## Safety (technical soundness)

- **Pinned recipient + amount:** payment terms must match the Base USDC
  contract and the `payTo` from the public agent index
  (`0x617dA938…400fB7C9e`) — never trusted from the server reply alone.
- **Hard cap:** default $0.10/call; pricier 402s are refused before paying.
- **No redirects** on paid requests (`redirect: 'error'`).
- **Secrets:** `BIQ_PRIVATE_KEY` env var, read lazily, never logged.
  `.gitignore` blocks `.env` and key files.

## Quickstart

```bash
npm install
npm test            # offline unit tests (payment-term pinning, fail-closed)
npm run example:free   # free sample resource — no payment, no key
```

Paid call (needs a Base wallet with a little USDC + ETH for gas —
**never** commit the key):

```bash
export BIQ_PRIVATE_KEY=0x...        # dedicated hot wallet only
npm run example:paid               # buys one $0.01 brief, prints tx hash
```

Using with the AI SDK:

```js
import { generateText, tool } from 'ai';
import { blockchainIqTools } from './src/index.mjs';

const result = await generateText({
  model: YOUR_MODEL,
  tools: blockchainIqTools(), // reads BIQ_PRIVATE_KEY lazily
  prompt: 'Summarize market risk for today using the brief and event risk.',
});
```

## Contest entry checklist

- [x] Public repo, MIT license, this README
- [x] Integration makes paid x402 calls to `brief` / `event-risk` / `calendar`
- [ ] One real paid call completed; tx hash recorded (see `TXHASH.txt`)
- [ ] Email entry to partnerships@blockchainiq.co with repo link, slot
      ("Vercel AI SDK"), tx hash, and payout wallet
- [ ] Keep the repository public for at least 90 days after payment

The judges clone into a clean folder, follow this README, and must complete a
paid call — so keep `npm install && npm test` green and the examples honest
about funding requirements.
