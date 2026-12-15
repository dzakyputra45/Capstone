import test from 'node:test';
import assert from 'node:assert/strict';
import { clockLabel, dayKey, zonedParts } from './clock.js';

// Vercel berjalan di UTC. Jam 00:30 WIB sudah hari berikutnya.
const lateNightWib = new Date('2026-12-15T17:30:00Z');

test('hari dan jam mengikuti WIB, bukan jam server', () => {
  assert.equal(dayKey(lateNightWib), '2026-12-16');
  assert.equal(clockLabel(lateNightWib), '00:30');
  assert.deepEqual(zonedParts(lateNightWib), { year: 2026, month: 12, day: 16, hour: 0, minute: 30 });
});

test('siang hari dan pergantian tahun', () => {
  assert.equal(dayKey(new Date('2026-12-15T05:05:00Z')), '2026-12-15');
  assert.equal(clockLabel(new Date('2026-12-15T05:05:00Z')), '12:05');
  assert.equal(dayKey(new Date('2026-12-31T18:00:00Z')), '2027-01-01');
});
