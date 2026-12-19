import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getBotInfo, networkErrorText } from './telegram-api.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const timeout = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });

test('koneksi yang sempat putus dicoba lagi', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    if (++calls < 3) throw timeout();
    return Response.json({ ok: true, result: { username: 'bot_uji', first_name: 'Bot' } });
  };
  assert.deepEqual(await getBotInfo('1:a', { tries: 3 }), { ok: true, username: 'bot_uji', firstName: 'Bot' });
});

test('kalau tetap putus, pesannya menyebut internet dan tidak memuat token', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw timeout(); };
  const result = await getBotInfo('1:rahasia', { tries: 2 });
  assert.equal(calls, 2);
  assert.equal(result.ok, false);
  assert.match(result.error, /internet/);
  assert.doesNotMatch(result.error, /rahasia|aborted/);
  assert.match(networkErrorText(new TypeError('fetch failed')), /internet/);
});

test('token yang ditolak Telegram tidak dicoba ulang', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ ok: false, description: 'Unauthorized' }, { status: 401 }); };
  assert.deepEqual(await getBotInfo('1:a', { tries: 3 }), { ok: false, error: 'Token ditolak Telegram. Salin ulang dari @BotFather.' });
  assert.equal(calls, 1);
});
