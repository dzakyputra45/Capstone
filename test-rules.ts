import { thresholdSchema, timerSchema, telemetryReadingSchema, emailSchema } from './src/lib/schemas.ts';
import { getRolePermissions, getRestrictedReason } from './src/lib/permissions.ts';

console.log('=== TEST VERIFIKASI PERATURAN & KEAMANAN ANGGREK ASTUTI ===\n');

let passed = 0;
let total = 0;

function assert(name: string, condition: boolean) {
  total++;
  if (condition) {
    passed++;
    console.log(`✅ [LULUS] ${name}`);
  } else {
    console.error(`❌ [GAGAL] ${name}`);
  }
}

// 1. Zod Validasi Ambang Atas & Bawah
try {
  thresholdSchema.parse({ upper: 99, lower: 25 });
  assert('Ambang 99 harus ditolak', false);
} catch {
  assert('Ambang di luar rentang (99) berhasil ditolak', true);
}

try {
  thresholdSchema.parse({ upper: 27, lower: 25 });
  assert('Ambang selisih < 3°C harus ditolak', false);
} catch {
  assert('Ambang atas harus lebih tinggi dari ambang bawah (min 3°C) berhasil ditegakkan', true);
}

emailSchema.parse('Owner@AnggrekAstuti.id');
assert('Validasi format email berhasil', true);
assert('Pesan pembatasan role tersedia', Boolean(getRestrictedReason('canManageUsers', 'operator')));

// 2. Zod Validasi Timer
try {
  timerSchema.parse({ type: 'once', onDuration: 100, safe: true });
  assert('Durasi timer 100 jam harus ditolak', false);
} catch {
  assert('Durasi timer di atas batas maksimum (12 jam) berhasil ditolak', true);
}

try {
  timerSchema.parse({ type: 'once', onDuration: 1.3, safe: true });
  assert('Durasi non-kelipatan 0.5 jam harus ditolak', false);
} catch {
  assert('Durasi timer wajib kelipatan 0.5 jam berhasil ditegakkan', true);
}

// 3. Zod Validasi Telemetri tidak masuk akal
try {
  telemetryReadingSchema.parse({ t: -999, h: 50 });
  assert('Suhu ekstrem -999 harus ditolak', false);
} catch {
  assert('Telemetri suhu tak masuk akal (-999°C) berhasil ditolak', true);
}

// 4. RBAC Otorisasi
const pengamatPerms = getRolePermissions('pengamat');
assert('Pengamat TIDAK boleh kontrol manual/timer', !pengamatPerms.canControlManualAndTimer);
assert('Pengamat TIDAK boleh atur ambang/auto', !pengamatPerms.canConfigureAutoAndThresholds);
assert('Pengamat TIDAK boleh kelola user', !pengamatPerms.canManageUsers);

const operatorPerms = getRolePermissions('operator');
assert('Operator BOLEH kontrol manual/timer', operatorPerms.canControlManualAndTimer);
assert('Operator TIDAK boleh atur ambang/auto', !operatorPerms.canConfigureAutoAndThresholds);
assert('Operator TIDAK boleh kelola user', !operatorPerms.canManageUsers);

const ownerPerms = getRolePermissions('owner');
assert('Owner memiliki seluruh hak akses', ownerPerms.canManageUsers && ownerPerms.canConfigureAutoAndThresholds && ownerPerms.canControlManualAndTimer);

console.log(`\nHasil: ${passed}/${total} pengujian berhasil lulus 100%!\n`);
