import { thresholdSchema, timerSchema, telemetryReadingSchema, emailSchema } from './src/lib/schemas.ts';
import { getRolePermissions, getRestrictedReason } from './src/lib/permissions.ts';
import { getTone } from './src/features/dashboard/state/rules.ts';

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
const acceptsThreshold = (upper: number, lower: number) => thresholdSchema.safeParse({ upper, lower }).success;
assert('Ambang bebas: di luar 15-40, selisih kecil, dan desimal diterima', acceptsThreshold(50, 10) && acceptsThreshold(28.5, 28));
assert('Ambang atas yang sama atau lebih rendah dari ambang bawah ditolak', !acceptsThreshold(25, 25) && !acceptsThreshold(20, 25));
assert('Ambang di luar rentang ukur sensor ditolak', !acceptsThreshold(126, 25) && !acceptsThreshold(30, -41));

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

// 5. Warna status layar tamu
const normal = { temperature: 27, humidity: 68, sensorOk: true, espOnline: true, fanOn: false, upperThreshold: 30, lowerThreshold: 25 };
assert('Layar tamu: kondisi ideal berwarna aman', getTone(normal) === 'ok');
assert('Layar tamu: suhu di ambang atas berwarna panas', getTone({ ...normal, temperature: 30 }) === 'hot');
assert('Layar tamu: udara kering berwarna panas', getTone({ ...normal, humidity: 45 }) === 'hot');
assert('Layar tamu: suhu rendah berwarna dingin', getTone({ ...normal, temperature: 18 }) === 'cold');
assert('Layar tamu: udara lembap berwarna dingin', getTone({ ...normal, humidity: 85 }) === 'cold');
assert('Layar tamu: alat terputus berwarna offline', getTone({ ...normal, espOnline: false }) === 'off');
assert('Layar tamu: sensor gagal berwarna offline', getTone({ ...normal, sensorOk: false }) === 'off');

console.log(`\nHasil: ${passed}/${total} pengujian lulus.\n`);

if (passed < total) process.exitCode = 1;
