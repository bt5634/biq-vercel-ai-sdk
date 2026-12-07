/**
 * Free probe: reads office-hour state without paying anything.
 * - GET /api/x402/v1/sample  (free sample resource)
 * Prints the JSON envelope. No key needed, no payment.
 */
const res = await fetch('https://www.blockchainiq.co/api/x402/v1/sample', {
  redirect: 'error',
});
console.log('status:', res.status);
console.log(JSON.stringify(await res.json(), null, 2).slice(0, 2000));
