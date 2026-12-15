// Laporan suhu. Data sensor dan perkiraan iklim selalu dihitung terpisah dan tidak pernah dicampur.
// source: 'sensor' = hasil pengukuran, 'estimate' = pola iklim buatan sebagai gambaran

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const CLIMATE_PROFILE = [
  { monthIndex: 1, baseTemp: 26.8, maxOffset: 4.5, minOffset: 4.8, baseHum: 84, spikeCount: 8, status: 'Aman', notes: 'Curah hujan tinggi, suhu sejuk. Waspadai kelembapan berlebih yang memicu jamur.' },
  { monthIndex: 2, baseTemp: 27.0, maxOffset: 4.2, minOffset: 4.5, baseHum: 82, spikeCount: 10, status: 'Aman', notes: 'Kondisi stabil. Pastikan sirkulasi udara baik setelah penyiraman.' },
  { monthIndex: 3, baseTemp: 27.8, maxOffset: 4.8, minOffset: 4.2, baseHum: 78, spikeCount: 14, status: 'Aman', notes: 'Suhu mulai menghangat. Masa tumbuh tunas anggrek sangat baik.' },
  { monthIndex: 4, baseTemp: 28.2, maxOffset: 5.1, minOffset: 4.0, baseHum: 74, spikeCount: 18, status: 'Aman', notes: 'Suhu ideal untuk pembungaan anggrek (26°C - 29°C).' },
  { monthIndex: 5, baseTemp: 28.6, maxOffset: 5.4, minOffset: 4.1, baseHum: 70, spikeCount: 22, status: 'Waspada', notes: 'Awal kemarau. Blower mulai sering bekerja di siang hari (11:00-14:00).' },
  { monthIndex: 6, baseTemp: 28.4, maxOffset: 5.2, minOffset: 4.9, baseHum: 68, spikeCount: 20, status: 'Aman', notes: 'Angin kencang kemarau, suhu malam cukup dingin (19°C).' },
  { monthIndex: 7, baseTemp: 28.2, maxOffset: 5.3, minOffset: 5.2, baseHum: 66, spikeCount: 19, status: 'Aman', notes: 'Kondisi kering sejuk. Waktu yang baik untuk pemberian pupuk bunga.' },
  { monthIndex: 8, baseTemp: 29.1, maxOffset: 5.7, minOffset: 4.6, baseHum: 63, spikeCount: 26, status: 'Waspada', notes: 'Suhu siang kerap mencapai 31.5°C. Pantau cadangan air pengabutan.' },
  { monthIndex: 9, baseTemp: 30.2, maxOffset: 6.2, minOffset: 4.2, baseHum: 58, spikeCount: 41, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI: Puncak kemarau. Rawan suhu melewati 30°C. Risiko daun terbakar & bunga rontok prematur.' },
  { monthIndex: 10, baseTemp: 30.8, maxOffset: 6.4, minOffset: 4.0, baseHum: 56, spikeCount: 48, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI TINGGI: Bulan terpanas. Blower wajib beroperasi maksimal & tingkatkan misting.' },
  { monthIndex: 11, baseTemp: 29.7, maxOffset: 5.8, minOffset: 4.3, baseHum: 68, spikeCount: 33, status: 'Waspada', notes: '⚠️ PERLU DIWASPADAI: Masa peralihan pancaroba. Pantau fluktuasi suhu ekstrem.' },
  { monthIndex: 12, baseTemp: 27.5, maxOffset: 4.6, minOffset: 4.4, baseHum: 80, spikeCount: 12, status: 'Aman', notes: 'Kembali ke musim hujan. Suhu normal dan anggrek kembali stabil.' },
];

const round1 = (value) => Math.round(value * 10) / 10;
const pad = (value) => String(value).padStart(2, '0');
const daysInMonth = (year, month) => new Date(year, month, 0).getDate();
const sumOf = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
const highest = (rows, pick) => rows.reduce((best, row) => (pick(row) > pick(best) ? row : best));

function seededRatio(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// ── Bulanan ─────────────────────────────────────────────────
function measuredMonths(telemetry, year) {
  return MONTH_NAMES.flatMap((monthName, i) => {
    const month = i + 1;
    const days = Object.values(telemetry).filter(
      (d) => d.date?.startsWith(`${year}-${pad(month)}-`) && d.count > 0
    );
    if (days.length === 0) return [];

    const samples = sumOf(days, (d) => d.count);
    const avgTemp = round1(sumOf(days, (d) => d.sumTemp) / samples);
    const maxTemp = Math.max(...days.map((d) => d.maxTemp ?? avgTemp));
    const minTemp = Math.min(...days.map((d) => d.minTemp ?? avgTemp));
    const heatSpikes = sumOf(days, (d) => d.heatSpikes || 0);

    let riskLevel = 'Aman';
    let advice = 'Suhu dalam batas aman anggrek.';
    if (maxTemp >= 32.5 || heatSpikes >= 15) {
      riskLevel = 'Bahaya';
      advice = 'Suhu melewati batas aman. Aktifkan blower penuh dan tambah misting.';
    } else if (maxTemp >= 30.2 || heatSpikes >= 5) {
      riskLevel = 'Waspada';
      advice = 'Suhu sempat hangat, pantau sirkulasi udara.';
    }

    return [{
      monthIndex: month,
      monthName,
      year,
      avgTemp,
      maxTemp,
      minTemp,
      avgHumidity: Math.round(sumOf(days, (d) => d.sumHum) / samples),
      heatSpikes,
      riskLevel,
      notes: `${days.length} dari ${daysInMonth(year, month)} hari tercatat. ${advice}`,
    }];
  });
}

function estimatedMonths(year) {
  return CLIMATE_PROFILE.map((p) => ({
    monthIndex: p.monthIndex,
    monthName: MONTH_NAMES[p.monthIndex - 1],
    year,
    avgTemp: p.baseTemp,
    maxTemp: round1(p.baseTemp + p.maxOffset),
    minTemp: round1(p.baseTemp - p.minOffset),
    avgHumidity: p.baseHum,
    heatSpikes: p.spikeCount,
    riskLevel: p.status,
    notes: p.notes,
  }));
}

export function monthlyReport(telemetry, year, source) {
  const months = source === 'estimate' ? estimatedMonths(year) : measuredMonths(telemetry, year);
  if (months.length === 0) return { source, year, summary: null, months };

  const hottest = highest(months, (m) => m.maxTemp);
  const coldest = highest(months, (m) => -m.minTemp);
  return {
    source,
    year,
    summary: {
      highRiskMonths: months.filter((m) => m.riskLevel === 'Bahaya').map((m) => m.monthName),
      hottestMonth: { month: hottest.monthName, maxTemp: hottest.maxTemp },
      coldestMonth: { month: coldest.monthName, minTemp: coldest.minTemp },
    },
    months,
  };
}

// ── Harian ──────────────────────────────────────────────────
function measuredDay(entry) {
  const avgTemp = round1(entry.sumTemp / entry.count);
  return {
    avgTemp,
    maxTemp: entry.maxTemp ?? avgTemp,
    minTemp: entry.minTemp ?? avgTemp,
    avgHumidity: Math.round(entry.sumHum / entry.count),
    heatSpikes: entry.heatSpikes || 0,
    prefix: `${entry.count} sampel. `,
  };
}

function estimatedDay(year, month, day) {
  const base = CLIMATE_PROFILE[month - 1];
  const seed = year * 10000 + month * 100 + day;
  const r1 = seededRatio(seed);
  const r2 = seededRatio(seed + 31);
  const r3 = seededRatio(seed + 67);
  const avgTemp = round1(base.baseTemp + (r1 - 0.5) * 2.4);
  const maxTemp = round1(avgTemp + 2.6 + r2 * 2.4);
  return {
    avgTemp,
    maxTemp,
    minTemp: round1(avgTemp - 2.4 - r3 * 1.8),
    avgHumidity: Math.min(95, Math.max(45, Math.round(base.baseHum + (0.5 - r1) * 12))),
    heatSpikes: maxTemp >= 32.5 ? Math.max(2, Math.round(2 + r2 * 3)) : maxTemp >= 30.2 ? 1 : 0,
    prefix: '',
  };
}

function assessDay({ maxTemp, avgHumidity }) {
  if (maxTemp >= 32.5) {
    return ['Bahaya', 'Suhu siang melewati batas aman. Aktifkan blower penuh & tambah misting.'];
  }
  if (maxTemp >= 30.2) return ['Waspada', 'Suhu siang cukup hangat, pantau sirkulasi udara.'];
  if (avgHumidity >= 83) {
    return ['Aman', 'Kelembapan tinggi, pastikan sirkulasi udara lancar setelah siram.'];
  }
  return ['Aman', 'Suhu dalam batas aman anggrek.'];
}

export function dailyReport(telemetry, year, requestedMonth, source) {
  const month = Math.min(12, Math.max(1, requestedMonth));
  const days = [];
  for (let day = 1; day <= daysInMonth(year, month); day++) {
    const date = `${year}-${pad(month)}-${pad(day)}`;
    const entry = telemetry[date];
    if (source !== 'estimate' && !(entry?.count > 0)) continue;

    const { prefix, ...values } = source === 'estimate' ? estimatedDay(year, month, day) : measuredDay(entry);
    const [riskLevel, notes] = assessDay(values);
    days.push({
      day,
      date,
      dayName: DAY_NAMES[new Date(year, month - 1, day).getDay()],
      ...values,
      riskLevel,
      notes: prefix + notes,
    });
  }

  const report = { source, year, month, monthName: MONTH_NAMES[month - 1], summary: null, days };
  if (days.length === 0) return report;

  const hottest = highest(days, (d) => d.maxTemp);
  const coldest = highest(days, (d) => -d.minTemp);
  const countRisk = (level) => days.filter((d) => d.riskLevel === level).length;
  report.summary = {
    avgTemp: round1(sumOf(days, (d) => d.avgTemp) / days.length),
    hottestDay: { day: hottest.day, date: hottest.date, maxTemp: hottest.maxTemp },
    coldestDay: { day: coldest.day, date: coldest.date, minTemp: coldest.minTemp },
    dangerDays: countRisk('Bahaya'),
    cautionDays: countRisk('Waspada'),
    safeDays: countRisk('Aman'),
  };
  return report;
}

// ── CSV ─────────────────────────────────────────────────────
const quote = (text) => `"${text.replace(/"/g, '""')}"`;
const fileSource = (source) => (source === 'estimate' ? 'Perkiraan' : 'Sensor');

function buildCsv({ title, period, source, columns, rows }) {
  const rule = '='.repeat(73);
  const lines = [
    rule,
    title,
    `Periode: ${period} | Dicetak Pada: ${new Date().toLocaleString('id-ID')}`,
    source === 'estimate'
      ? 'Sumber Data: PERKIRAAN IKLIM, BUKAN HASIL PENGUKURAN SENSOR'
      : 'Sumber Data: Sensor greenhouse (hanya periode yang tercatat)',
    'Target Tanaman: Anggrek (Batas Aman Suhu: 20.0°C - 30.0°C)',
    rule,
    '',
    columns,
    ...rows,
  ];
  // BOM agar Excel membaca tanda derajat dengan benar
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function dailyCsv({ source, year, monthName, days }) {
  return {
    filename: `Rekap_Harian_${fileSource(source)}_${monthName}_${year}.csv`,
    content: buildCsv({
      title: 'LAPORAN HARIAN SUHU & KELEMBAPAN GREENHOUSE - ANGGREK ASTUTI',
      period: `${monthName} ${year}`,
      source,
      columns:
        'Tanggal,Hari,Suhu Rata-rata (°C),Suhu Maksimum (°C),Suhu Minimum (°C),Kelembapan Rata-rata (%),Lonjakan Panas (>30°C),Status Risiko,Catatan',
      rows: days.map(
        (d) =>
          `${d.date},${d.dayName},${d.avgTemp},${d.maxTemp},${d.minTemp},${d.avgHumidity}%,${d.heatSpikes} kali,${d.riskLevel},${quote(d.notes)}`
      ),
    }),
  };
}

export function monthlyCsv({ source, year, months }, month = null) {
  const period = month ? `${MONTH_NAMES[month - 1]} ${year}` : `Tahun ${year}`;
  return {
    filename: `Rekap_Bulanan_${fileSource(source)}_${period.replace(' ', '_')}.csv`,
    content: buildCsv({
      title: 'LAPORAN REKAPITULASI SUHU GREENHOUSE - ANGGREK ASTUTI',
      period,
      source,
      columns:
        'Bulan,Tahun,Suhu Rata-rata (°C),Suhu Maksimum (°C),Suhu Minimum (°C),Kelembapan Rata-rata (%),Frekuensi Suhu Panas (>30°C),Tingkat Risiko,Catatan',
      rows: months
        .filter((m) => !month || m.monthIndex === month)
        .map(
          (m) =>
            `${m.monthName},${m.year},${m.avgTemp},${m.maxTemp},${m.minTemp},${m.avgHumidity}%,${m.heatSpikes} kali,${m.riskLevel},${quote(m.notes)}`
        ),
    }),
  };
}
