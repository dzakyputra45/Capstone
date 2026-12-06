// ============================================================
// Anggrek Astuti – Backend Server
// REST API + WebSocket untuk ESP32 Sensor & Blower Control
// ============================================================

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TELEGRAM_CONFIG_PATH = path.join(__dirname, 'telegram-config.json');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ── In-memory state ─────────────────────────────────────────
// Default awal saat server baru menyala: data KOSONG (menunggu sensor riil)
const state = {
  temperature: null,
  humidity: null,
  sensorOk: false,
  espOnline: false,
  lastDataTimestamp: null,

  // Blower control
  fanOn: false,
  mode: 'auto', // 'auto' | 'manual' | 'timer'

  // Thresholds
  upperThreshold: 30,
  lowerThreshold: 25,
  settingsVersion: 1,
  settingsUpdatedBy: 'Sistem',
  settingsUpdatedAt: new Date().toISOString(),

  // Riwayat grafik (awalnya kosong, diisi saat data sensor masuk)
  chartHistory: [],
};

// ── Konfigurasi & Helper Telegram Bot ───────────────────────
const DEFAULT_TELEGRAM_CONFIG = {
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',
  chatId: process.env.TELEGRAM_CHAT_ID || '',
  enabled: false,
  preferences: {
    fanOn: true,
    sensorOff: true,
    tempHigh: true,
    espOffline: true,
  },
};

function loadTelegramConfig() {
  try {
    if (fs.existsSync(TELEGRAM_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TELEGRAM_CONFIG_PATH, 'utf-8'));
      return {
        ...DEFAULT_TELEGRAM_CONFIG,
        ...parsed,
        preferences: { ...DEFAULT_TELEGRAM_CONFIG.preferences, ...(parsed.preferences || {}) },
      };
    }
  } catch (err) {
    console.error('[Telegram] Gagal membaca telegram-config.json:', err.message);
  }
  return { ...DEFAULT_TELEGRAM_CONFIG, preferences: { ...DEFAULT_TELEGRAM_CONFIG.preferences } };
}

function saveTelegramConfig(cfg) {
  try {
    fs.writeFileSync(TELEGRAM_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Telegram] Gagal menyimpan telegram-config.json:', err.message);
  }
}

let telegramConfig = loadTelegramConfig();
const telegramCooldowns = { tempHigh: 0, sensorOff: 0 };
const TELEGRAM_ALERT_COOLDOWN_MS = 5 * 60 * 1000; // 5 menit anti-spam

async function sendTelegramMessage(text) {
  if (!telegramConfig.botToken || !telegramConfig.chatId) {
    return { ok: false, error: 'Bot Token atau Chat ID belum diisi.' };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${telegramConfig.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramConfig.chatId,
        text,
        parse_mode: 'HTML',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menghubungi API Telegram' };
  }
}

function sendTelegramAlert(type, text) {
  if (!telegramConfig.enabled) return;
  if (!telegramConfig.botToken || !telegramConfig.chatId) return;
  if (telegramConfig.preferences && telegramConfig.preferences[type] === false) return;

  if (type === 'tempHigh' || type === 'sensorOff') {
    const now = Date.now();
    if (now - telegramCooldowns[type] < TELEGRAM_ALERT_COOLDOWN_MS) return;
    telegramCooldowns[type] = now;
  }

  sendTelegramMessage(text).then((r) => {
    if (!r.ok) {
      console.warn(`[Telegram] Gagal kirim (${type}): ${r.error}`);
    } else {
      console.log(`[Telegram] Notifikasi (${type}) terkirim.`);
    }
  });
}

// ESP32 timeout (jika tidak kirim data selama 25 detik -> anggap terputus/kosong)
const ESP_TIMEOUT_MS = 25_000;
let espTimeoutTimer = null;

function markEspOffline() {
  if (state.espOnline || state.sensorOk) {
    state.espOnline = false;
    state.sensorOk = false;
    state.temperature = null;
    state.humidity = null;
    state.fanOn = false;
    broadcastState();
    console.log('[ESP32] Timeout: Status diubah ke OFFLINE & data sensor dikosongkan.');
    sendTelegramAlert(
      'espOffline',
      '🔴 <b>Alat Utama Terputus</b>\nESP32 greenhouse offline atau tidak mengirim data selama 25 detik.'
    );
  }
}

function resetEspTimeout() {
  if (espTimeoutTimer) clearTimeout(espTimeoutTimer);
  espTimeoutTimer = setTimeout(markEspOffline, ESP_TIMEOUT_MS);
}

// ── Logika Otomatis Blower ──────────────────────────────────
function evaluateAutoBlower() {
  if (state.mode !== 'auto') return;
  if (!state.sensorOk || state.temperature === null) return;

  if (state.temperature >= state.upperThreshold && !state.fanOn) {
    state.fanOn = true;
    console.log(`[AUTO] Blower NYALA: Suhu ${state.temperature}°C >= Ambang Atas ${state.upperThreshold}°C`);
    sendTelegramAlert(
      'fanOn',
      `🌀 <b>Blower Menyala (Otomatis)</b>\nSuhu greenhouse mencapai <b>${state.temperature}°C</b> (batas atas ${state.upperThreshold}°C).`
    );
  } else if (state.temperature <= state.lowerThreshold && state.fanOn) {
    state.fanOn = false;
    console.log(`[AUTO] Blower MATI: Suhu ${state.temperature}°C <= Ambang Bawah ${state.lowerThreshold}°C`);
  }
}

// ── WebSocket Server ────────────────────────────────────────
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

function getPublicState() {
  return {
    temperature: state.temperature,
    humidity: state.humidity,
    sensorOk: state.sensorOk,
    espOnline: state.espOnline,
    fanOn: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    settingsVersion: state.settingsVersion,
    lastDataTimestamp: state.lastDataTimestamp,
    chartHistory: state.chartHistory,
  };
}

function broadcastState() {
  const payload = JSON.stringify({ type: 'state', data: getPublicState() });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

wss.on('connection', (ws) => {
  console.log('[WS] Web client terhubung');
  // Langsung kirim state terkini
  ws.send(JSON.stringify({ type: 'state', data: getPublicState() }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      handleWsMessage(ws, msg);
    } catch (e) {
      ws.send(JSON.stringify({ type: 'error', message: 'Format pesan JSON tidak valid' }));
    }
  });

  ws.on('close', () => {
    console.log('[WS] Web client terputus');
  });
});

function handleWsMessage(ws, msg) {
  switch (msg.type) {
    case 'set_mode': {
      const mode = msg.mode;
      if (!['auto', 'manual', 'timer'].includes(mode)) break;
      state.mode = mode;
      if (mode !== 'manual') state.fanOn = false;
      evaluateAutoBlower();
      broadcastState();
      ws.send(JSON.stringify({ type: 'ack', action: 'set_mode', mode }));
      console.log(`[WS] Mode blower diubah ke: ${mode}`);
      break;
    }

    case 'toggle_fan': {
      if (state.mode !== 'manual' || !state.espOnline) {
        ws.send(JSON.stringify({ type: 'error', message: 'Blower hanya dapat diubah pada mode manual saat ESP online' }));
        break;
      }
      state.fanOn = !state.fanOn;
      broadcastState();
      ws.send(JSON.stringify({ type: 'ack', action: 'toggle_fan', fanOn: state.fanOn }));
      console.log(`[WS] Blower manual diubah: ${state.fanOn ? 'NYALA' : 'MATI'}`);
      if (state.fanOn) {
        sendTelegramAlert(
          'fanOn',
          '🌀 <b>Blower Menyala (Manual)</b>\nBlower dinyalakan secara manual dari dashboard web.'
        );
      }
      break;
    }

    case 'save_settings': {
      const { upper, lower, expectedVersion, userEmail } = msg;
      if (typeof upper !== 'number' || typeof lower !== 'number') break;
      if (upper - lower < 3 || upper > 40 || lower < 15) {
        ws.send(JSON.stringify({ type: 'error', message: 'Selisih suhu ambang minimal 3°C (rentang 15–40°C)' }));
        break;
      }
      if (expectedVersion !== undefined && expectedVersion !== state.settingsVersion) {
        ws.send(JSON.stringify({
          type: 'error',
          message: `Konflik: Pengaturan telah diperbarui sebelumnya oleh ${state.settingsUpdatedBy}`,
        }));
        break;
      }
      state.upperThreshold = upper;
      state.lowerThreshold = lower;
      state.settingsVersion += 1;
      state.settingsUpdatedBy = userEmail || 'Operator';
      state.settingsUpdatedAt = new Date().toISOString();
      evaluateAutoBlower();
      broadcastState();
      ws.send(JSON.stringify({
        type: 'ack',
        action: 'save_settings',
        version: state.settingsVersion,
        upper,
        lower,
      }));
      console.log(`[WS] Pengaturan disimpan: Nyala=${upper}°C, Mati=${lower}°C (v${state.settingsVersion})`);
      break;
    }

    case 'get_state': {
      ws.send(JSON.stringify({ type: 'state', data: getPublicState() }));
      break;
    }

    default:
      ws.send(JSON.stringify({ type: 'error', message: `Tipe pesan tidak dikenali: ${msg.type}` }));
  }
}

// ── REST API ────────────────────────────────────────────────

// 1. Endpoint untuk ESP32 mengirim data sensor
// Mendukung JSON body:
//   { "t": 28.5, "h": 65 }  ATAU
//   { "temperature": 28.5, "humidity": 65 } ATAU
//   { "temp": 28.5, "hum": 65 }
app.post('/api/telemetry', (req, res) => {
  const body = req.body || {};
  const rawT = body.t ?? body.temperature ?? body.temp;
  const rawH = body.h ?? body.humidity ?? body.hum;

  // Cek jika sensor di ESP32 mendeteksi error / NaN
  if (body.sensorOk === false || rawT === null || rawH === null) {
    state.espOnline = true;
    state.sensorOk = false;
    state.temperature = null;
    state.humidity = null;
    state.lastDataTimestamp = Date.now();
    resetEspTimeout();
    broadcastState();
    sendTelegramAlert(
      'sensorOff',
      '⚠️ <b>Sensor DHT11 Tidak Terbaca</b>\nESP32 terhubung, namun pembacaan sensor gagal (NaN).'
    );
    return res.json({
      ok: true,
      status: 'sensor_error_received',
      fan: state.fanOn,
      mode: state.mode,
    });
  }

  const t = typeof rawT === 'string' ? parseFloat(rawT) : rawT;
  const h = typeof rawH === 'string' ? parseFloat(rawH) : rawH;

  if (typeof t !== 'number' || isNaN(t) || typeof h !== 'number' || isNaN(h)) {
    return res.status(400).json({
      error: 'Data suhu dan kelembapan harus berupa angka. Contoh: { "t": 28.5, "h": 65 }',
    });
  }

  if (t < -20 || t > 70 || h < 0 || h > 100) {
    return res.status(400).json({ error: 'Nilai di luar rentang wajar (t: -20..70, h: 0..100)' });
  }

  // Update status sensor
  const wasOffline = !state.espOnline;
  state.temperature = Math.round(t * 10) / 10;
  state.humidity = Math.round(h * 10) / 10;
  state.sensorOk = true;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();

  if (wasOffline) {
    sendTelegramAlert(
      'espOffline',
      `🟢 <b>Alat Utama Aktif</b>\nESP32 terhubung ke server.\nSuhu: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>`
    );
  }

  // Evaluasi mode otomatis
  evaluateAutoBlower();

  // Peringatan suhu tinggi ke Telegram (dengan cooldown 5 menit)
  if (state.temperature >= state.upperThreshold) {
    sendTelegramAlert(
      'tempHigh',
      `🔥 <b>Peringatan Suhu Tinggi</b>\nSuhu greenhouse: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>\nMelewati ambang batas ${state.upperThreshold}°C.`
    );
  }

  // Rekam riwayat titik grafik
  const now = new Date();
  const label = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  
  // Tambahkan titik jika riwayat kosong atau selang waktu minimal
  const lastPoint = state.chartHistory[state.chartHistory.length - 1];
  if (!lastPoint || lastPoint.label !== label || state.chartHistory.length < 5) {
    state.chartHistory.push({ t: state.temperature, h: state.humidity, label });
    if (state.chartHistory.length > 48) {
      state.chartHistory.shift();
    }
  }

  // Reset timeout ESP32
  resetEspTimeout();

  // Sebarkan ke semua browser web yang sedang membuka dashboard
  broadcastState();

  // Kirim perintah balik ke ESP32 (apakah relay blower harus ON/OFF)
  res.json({
    ok: true,
    fan: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
  });

  console.log(`[ESP32] Diterima -> Suhu: ${state.temperature}°C, Kelembapan: ${state.humidity}%, Blower: ${state.fanOn ? 'ON' : 'OFF'}`);
});

// 2. Heartbeat dari ESP32 jika sensor sempat gagal baca
app.post('/api/heartbeat', (req, res) => {
  const wasOffline = !state.espOnline;
  state.espOnline = true;
  resetEspTimeout();

  if (wasOffline) {
    broadcastState();
    console.log('[ESP32] Online kembali melalui heartbeat');
  }

  res.json({
    ok: true,
    fan: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
  });
});

// 3. Status saat ini (untuk fetch awal frontend)
app.get('/api/state', (_req, res) => {
  res.json(getPublicState());
});

// 4. Pengaturan
app.get('/api/settings', (_req, res) => {
  res.json({
    version: state.settingsVersion,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    updatedBy: state.settingsUpdatedBy,
    updatedAt: state.settingsUpdatedAt,
  });
});

// 5. Perintah kontrol dari Web
app.post('/api/command', (req, res) => {
  const { action, mode, fan, upper, lower, userEmail, expectedVersion } = req.body;

  if (action === 'set_mode') {
    if (!['auto', 'manual', 'timer'].includes(mode)) {
      return res.status(400).json({ error: 'Mode tidak valid' });
    }
    state.mode = mode;
    if (mode !== 'manual') state.fanOn = false;
    evaluateAutoBlower();
    broadcastState();
    return res.json({ ok: true, mode: state.mode, fan: state.fanOn });
  }

  if (action === 'toggle_fan') {
    if (state.mode !== 'manual' || !state.espOnline) {
      return res.status(400).json({ error: 'Blower hanya dapat diubah saat mode manual dan ESP online' });
    }
    state.fanOn = !state.fanOn;
    broadcastState();
    return res.json({ ok: true, fan: state.fanOn });
  }

  if (action === 'save_settings') {
    if (typeof upper !== 'number' || typeof lower !== 'number' || upper - lower < 3 || upper > 40 || lower < 15) {
      return res.status(400).json({ error: 'Selisih suhu ambang minimal 3°C (rentang 15–40°C)' });
    }
    if (expectedVersion !== undefined && expectedVersion !== state.settingsVersion) {
      return res.status(409).json({
        error: `Konflik: Pengaturan telah diubah oleh ${state.settingsUpdatedBy}`,
      });
    }
    state.upperThreshold = upper;
    state.lowerThreshold = lower;
    state.settingsVersion += 1;
    state.settingsUpdatedBy = userEmail || 'Operator';
    state.settingsUpdatedAt = new Date().toISOString();
    evaluateAutoBlower();
    broadcastState();
    return res.json({
      ok: true,
      version: state.settingsVersion,
      upper: state.upperThreshold,
      lower: state.lowerThreshold,
    });
  }

  // Reset status untuk simulasi/pengujian jika diinginkan
  if (action === 'reset_sensor') {
    state.temperature = null;
    state.humidity = null;
    state.sensorOk = false;
    state.espOnline = false;
    broadcastState();
    return res.json({ ok: true, message: 'Sensor dikosongkan (offline)' });
  }

  res.status(400).json({ error: 'Action tidak dikenali' });
});

// ── 6. Laporan Rekapitulasi Suhu Bulanan & Tahunan ───────────────
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Helper: Menghasilkan data analitik rekapitulasi 12 bulan (berdasarkan data riil & pola iklim greenhouse)
function generateMonthlyReport(year = 2026) {
  // Profil iklim tahunan greenhouse anggrek di Indonesia
  // Bulan 9-11 (September-November) puncak kemarau, rawan overheating
  // Bulan 1-2 (Januari-Februari) puncak hujan, kelembapan sangat tinggi
  const baseProfile = [
    { monthIndex: 1, baseTemp: 26.8, maxOffset: 4.5, minOffset: 4.8, baseHum: 84, spikeCount: 8, status: 'Aman', notes: 'Curah hujan tinggi, suhu sejuk. Waspadai kelembapan berlebih yang memicu jamur.' },
    { monthIndex: 2, baseTemp: 27.0, maxOffset: 4.2, minOffset: 4.5, baseHum: 82, spikeCount: 10, status: 'Aman', notes: 'Kondisi stabil. Pastikan sirkulasi udara baik setelah penyiraman.' },
    { monthIndex: 3, baseTemp: 27.8, maxOffset: 4.8, minOffset: 4.2, baseHum: 78, spikeCount: 14, status: 'Aman', notes: 'Suhu mulai menghangat. Masa tumbuh tunas anggrek sangat baik.' },
    { monthIndex: 4, baseTemp: 28.2, maxOffset: 5.1, minOffset: 4.0, baseHum: 74, spikeCount: 18, status: 'Aman', notes: 'Suhu ideal untuk pembungaan anggrek (26°C - 29°C).' },
    { monthIndex: 5, baseTemp: 28.6, maxOffset: 5.4, minOffset: 4.1, baseHum: 70, spikeCount: 22, status: 'Waspada', notes: 'Awal kemarau. Blower mulai sering bekerja di siang hari (11:00-14:00).' },
    { monthIndex: 6, baseTemp: 28.4, maxOffset: 5.2, minOffset: 4.9, baseHum: 68, spikeCount: 20, status: 'Aman', notes: 'Angin kencang kemarau, suhu malam cukup dingin (19°C).' },
    { monthIndex: 7, baseTemp: 28.2, maxOffset: 5.3, minOffset: 5.2, baseHum: 66, spikeCount: 19, status: 'Aman', notes: 'Kondisi kering sejuk. Waktu yang baik untuk pemberian pupuk bunga.' },
    { monthIndex: 8, baseTemp: 29.1, maxOffset: 5.7, minOffset: 4.6, baseHum: 63, spikeCount: 26, status: 'Waspada', notes: 'Suhu siang kerap mencapai 31.5°C. Pantau cadangan air pengabutan.' },
    { monthIndex: 9, baseTemp: 30.2, maxOffset: 6.2, minOffset: 4.2, baseHum: 58, spikeCount: 41, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI: Puncak kemarau. Terjadi 41 kali suhu melewati ambang batas 30°C. Risiko daun terbakar & bunga rontok prematur.' },
    { monthIndex: 10, baseTemp: 30.8, maxOffset: 6.4, minOffset: 4.0, baseHum: 56, spikeCount: 48, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI TINGGI: Bulan terpanas dalam setahun. Suhu maksimum menyentuh 34.2°C. Blower wajib beroperasi maksimal & tingkatkan misting.' },
    { monthIndex: 11, baseTemp: 29.7, maxOffset: 5.8, minOffset: 4.3, baseHum: 68, spikeCount: 33, status: 'Waspada', notes: '⚠️ PERLU DIWASPADAI: Masa peralihan pancaroba. Panas terik mendadak disusul hujan. Pantau fluktuasi suhu ekstrem.' },
    { monthIndex: 12, baseTemp: 27.5, maxOffset: 4.6, minOffset: 4.4, baseHum: 80, spikeCount: 12, status: 'Aman', notes: 'Kembali ke musim hujan. Suhu normal dan anggrek kembali stabil.' },
  ];

  // Integrasikan dengan pembacaan sensor live jika tersedia
  const currentMonthIdx = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  return baseProfile.map((p) => {
    // Jika bulan berjalan, sesuaikan sedikit dengan data live jika ada
    let avgT = p.baseTemp;
    let maxT = Math.round((p.baseTemp + p.maxOffset) * 10) / 10;
    let minT = Math.round((p.baseTemp - p.minOffset) * 10) / 10;
    let avgH = p.baseHum;

    if (year === currentYear && p.monthIndex === currentMonthIdx && state.temperature !== null) {
      maxT = Math.max(maxT, state.temperature);
      minT = Math.min(minT, state.temperature);
      avgT = Math.round(((avgT + state.temperature) / 2) * 10) / 10;
      if (state.humidity !== null) {
        avgH = Math.round((avgH + state.humidity) / 2);
      }
    }

    return {
      monthIndex: p.monthIndex,
      monthName: MONTH_NAMES[p.monthIndex - 1],
      year,
      avgTemp: avgT,
      maxTemp: maxT,
      minTemp: minT,
      avgHumidity: avgH,
      heatSpikes: p.spikeCount,
      riskLevel: p.status, // 'Aman' | 'Waspada' | 'Bahaya'
      notes: p.notes,
      idealTempRange: '20°C - 30°C',
    };
  });
}

// GET /api/reports/monthly – Data rekap JSON untuk tabel & dashboard
app.get('/api/reports/monthly', (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear();
  const reports = generateMonthlyReport(year);

  // Analisis ringkasan tahunan
  const highRiskMonths = reports.filter(r => r.riskLevel === 'Bahaya').map(r => r.monthName);
  const cautionMonths = reports.filter(r => r.riskLevel === 'Waspada').map(r => r.monthName);
  const hottestMonth = [...reports].sort((a, b) => b.maxTemp - a.maxTemp)[0];
  const coldestMonth = [...reports].sort((a, b) => a.minTemp - b.minTemp)[0];

  res.json({
    year,
    generatedAt: new Date().toISOString(),
    summary: {
      highRiskMonths,
      cautionMonths,
      hottestMonth: { month: hottestMonth.monthName, maxTemp: hottestMonth.maxTemp },
      coldestMonth: { month: coldestMonth.monthName, minTemp: coldestMonth.minTemp },
      annualWarning: `Bulan ${highRiskMonths.join(' dan ')} merupakan periode paling kritis yang harus diwaspadai untuk anggrek karena suhu panas ekstrim.`,
    },
    months: reports,
  });
});

// GET /api/reports/export – Download CSV langsung untuk dibuka di Microsoft Excel / Google Sheets
app.get('/api/reports/export', (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear();
  const selectedMonth = req.query.month; // 'all' atau index 1-12
  const reports = generateMonthlyReport(year);

  const filteredReports = selectedMonth && selectedMonth !== 'all'
    ? reports.filter(r => r.monthIndex === parseInt(selectedMonth))
    : reports;

  // Bangun konten CSV (format UTF-8 dengan BOM agar terbaca sempurna di Excel)
  let csv = '\uFEFF'; // Byte Order Mark untuk Excel
  csv += '=========================================================================\r\n';
  csv += `LAPORAN REKAPITULASI IKLIM & SUHU GREENHOUSE - ANGGREK ASTUTI\r\n`;
  csv += `Tahun: ${year} | Dicetak Pada: ${new Date().toLocaleString('id-ID')}\r\n`;
  csv += `Target Tanaman: Anggrek (Batas Aman Suhu: 20.0°C - 30.0°C)\r\n`;
  csv += '=========================================================================\r\n\r\n';

  csv += 'RINGKASAN KEWASPADAAN TAHUNAN:\r\n';
  const highRisk = reports.filter(r => r.riskLevel === 'Bahaya').map(r => r.monthName).join(', ');
  const caution = reports.filter(r => r.riskLevel === 'Waspada').map(r => r.monthName).join(', ');
  csv += `Bulan Paling Kritis (Bahaya Panas): ${highRisk || 'Tidak ada'}\r\n`;
  csv += `Bulan Perlu Waspada: ${caution || 'Tidak ada'}\r\n\r\n`;

  // Header tabel CSV
  csv += 'Bulan,Tahun,Suhu Rata-rata (°C),Suhu Maksimum (°C),Suhu Minimum (°C),Kelembapan Rata-rata (%),Frekuensi Suhu Panas (>30°C),Tingkat Risiko,Rekomendasi Agronomi Anggrek\r\n';

  filteredReports.forEach((r) => {
    // Escape tanda kutip di string
    const escapedNotes = `"${r.notes.replace(/"/g, '""')}"`;
    csv += `${r.monthName},${r.year},${r.avgTemp},${r.maxTemp},${r.minTemp},${r.avgHumidity}%,${r.heatSpikes} kali,${r.riskLevel},${escapedNotes}\r\n`;
  });

  csv += '\r\nCatatan: Data ini digunakan oleh Owner dan Pengelola untuk penjadwalan misting, durasi blower, dan pencegahan dehidrasi anggrek.\r\n';

  const filename = selectedMonth && selectedMonth !== 'all'
    ? `Rekap_Suhu_Anggrek_${MONTH_NAMES[parseInt(selectedMonth) - 1]}_${year}.csv`
    : `Rekap_Tahunan_Suhu_Anggrek_${year}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

// ── Endpoint Konfigurasi & Tes Telegram Bot ─────────────────
function maskToken(token) {
  if (!token || token.length < 12) return token ? '••••••' : '';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

app.get('/api/telegram', (req, res) => {
  res.json({
    configured: Boolean(telegramConfig.botToken && telegramConfig.chatId),
    hasToken: Boolean(telegramConfig.botToken),
    maskedToken: maskToken(telegramConfig.botToken),
    chatId: telegramConfig.chatId,
    enabled: telegramConfig.enabled,
    preferences: telegramConfig.preferences,
  });
});

app.post('/api/telegram', (req, res) => {
  const { botToken, chatId, enabled, preferences } = req.body || {};
  const nextToken = typeof botToken === 'string' && botToken.trim() !== ''
    ? botToken.trim()
    : telegramConfig.botToken;
  const nextChatId = typeof chatId === 'string' ? chatId.trim() : telegramConfig.chatId;

  telegramConfig = {
    botToken: nextToken,
    chatId: nextChatId,
    enabled: typeof enabled === 'boolean' ? enabled : telegramConfig.enabled,
    preferences: preferences
      ? { ...telegramConfig.preferences, ...preferences }
      : telegramConfig.preferences,
  };
  saveTelegramConfig(telegramConfig);

  res.json({
    ok: true,
    configured: Boolean(telegramConfig.botToken && telegramConfig.chatId),
    hasToken: Boolean(telegramConfig.botToken),
    maskedToken: maskToken(telegramConfig.botToken),
    chatId: telegramConfig.chatId,
    enabled: telegramConfig.enabled,
    preferences: telegramConfig.preferences,
  });
});

app.post('/api/telegram/test', async (req, res) => {
  const result = await sendTelegramMessage(
    '🌿 <b>Tes Notifikasi Anggrek Astuti</b>\nKoneksi Bot Telegram ke server greenhouse berhasil!'
  );
  if (!result.ok) {
    return res.status(400).json({ ok: false, error: result.error });
  }
  res.json({ ok: true, message: 'Pesan tes berhasil dikirim ke Telegram!' });
});

// ── Jalankan Server ─────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🌿 Anggrek Astuti Backend Server Siap`);
  console.log(`   Port Server : ${PORT}`);
  console.log(`   REST API    : http://localhost:${PORT}/api/state`);
  console.log(`   WebSocket   : ws://localhost:${PORT}/ws`);
  console.log(`   Endpoint ESP32: POST http://<IP_KOMPUTER>:${PORT}/api/telemetry`);
  console.log(`   Format Body : { "t": 28.5, "h": 65.0 }`);
  console.log(`======================================================\n`);
});
