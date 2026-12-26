const statuses = new Set([408, 429, 500, 502, 503, 504]);
const timerLimit = 2147483647;

export function retryDelay(value, now = Date.now()) {
  const text = value?.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  if (!/[a-z]/i.test(text)) return null;
  const at = Date.parse(text);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

function sleep(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(id);
      reject(signal.reason);
    };
    const id = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, {once: true});
  });
}

export async function readWithRetry(input, init = {}, options = {}) {
  const { attempts = 3, maxWait = 30000, base = 300,
    fetcher = fetch, pause = sleep, random = Math.random } = options;
  if (!Number.isSafeInteger(attempts) || attempts < 1 ||
      ![base, maxWait].every(n => Number.isFinite(n) && n >= 0 && n <= timerLimit)) {
    throw new RangeError('Invalid retry settings');
  }
  const request = new Request(input, init);
  if (!['GET', 'HEAD'].includes(request.method)) throw new TypeError('Use GET or HEAD');
  for (let index = 0; index < attempts; index++) {
    request.signal.throwIfAborted();
    const last = index === attempts - 1;
    let response;
    try {
      response = await fetcher(request.clone());
    } catch (error) {
      request.signal.throwIfAborted();
      if (last || !(error instanceof TypeError)) throw error;
    }
    if (response && (last || !statuses.has(response.status))) return response;
    const requested = retryDelay(response?.headers.get('retry-after'));
    // Return the intact response when the server asks for more than our budget.
    if (requested !== null && requested > maxWait) return response;
    const wait = requested ?? Math.floor(random() * Math.min(maxWait, base * 2 ** Math.min(index, 31)));
    await response?.body?.cancel();
    await pause(wait, request.signal);
  }
}
