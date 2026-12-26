import test from 'node:test';
import assert from 'node:assert/strict';
import {readWithRetry, retryDelay} from './retry.mjs';

const url = 'https://example.org/';

test('parses seconds and dates', () => {
  assert.equal(retryDelay('4'), 4000);
  assert.equal(retryDelay('Thu, 01 Jan 1970 00:00:07 GMT', 5000), 2000);
  assert.equal(retryDelay('-5'), null);
});

test('respects server pause and retries a throttled request', async () => {
  const waits = [];
  const responses = [new Response('busy', {status:429, headers:{'Retry-After':'2'}}), new Response('hi')];
  const result = await readWithRetry(url, {}, {fetcher: () => responses.shift(), pause: n => waits.push(n)});
  assert.equal(await result.text(), 'hi');
  assert.deepEqual(waits,[2000]);
});

test('returns a long cooldown without consuming its body', async () => {
  const fetcher = () => new Response('later', {status:503, headers:{'Retry-After':'45'}});
  assert.equal(await (await readWithRetry(url, {}, {fetcher})).text(), 'later');
});

test('aborts between attempts and rejects writes', async () => {
  const controller = new AbortController();
  let calls = 0;
  const fetcher = () => { calls++; throw new TypeError('lost connection'); };
  await assert.rejects(readWithRetry(url, {signal:controller.signal},
    {fetcher, pause: () => controller.abort()}), {name:'AbortError'});
  await assert.rejects(readWithRetry(url, {method:'POST'}, {fetcher}), TypeError);
  assert.equal(calls, 1);
});
