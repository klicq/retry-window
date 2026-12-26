# Retry Window

An abortable JavaScript fetch wrapper for read requests with Retry-After support.

Import the single ES module in a browser or Node.js 20+.

```js
import { readWithRetry } from './retry.mjs';

const response = await readWithRetry('https://example.org/', {
  signal: AbortSignal.timeout(10000)
}, { attempts: 3, maxWait: 4000 });
console.log(response.status);
```

The attempt limit includes the first request. Times are in milliseconds.
GET and HEAD retry on network TypeErrors and 408, 429, 500, 502, 503 or 504.
A retry waits for the requested cooldown or uses randomized exponential backoff.
If the server asks for longer than maxWait, the caller receives the response immediately.
The final response remains readable. Use an AbortSignal for an overall deadline.

## Tests

Run `node --test` in the project directory with Node.js 20+.
