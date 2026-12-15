export interface StateSummary {
  temperature: number | null;
  humidity: number | null;
  sensorOk: boolean;
  fanOn: boolean;
  espOnline: boolean;
  upperThreshold: number;
  lowerThreshold: number;
}

export function getVerdict(state: StateSummary): string {
  if (!state.espOnline) {
    return 'Alat tidak terhubung';
  }
  if (!state.sensorOk || state.temperature === null || state.humidity === null) {
    return 'Sensor tidak aktif';
  }
  if (state.temperature >= state.upperThreshold) {
    return state.fanOn ? 'Panas, blower sedang bekerja' : 'Greenhouse panas';
  }
  if (state.temperature < 20) {
    return 'Greenhouse terlalu dingin';
  }
  if (state.humidity < 50) {
    return 'Udara terlalu kering';
  }
  if (state.humidity > 80) {
    return 'Udara terlalu lembap';
  }
  return 'Kondisi nyaman untuk anggrek';
}

export function getGlowColor(state: StateSummary): string {
  if (!state.espOnline || !state.sensorOk || state.temperature === null || state.humidity === null) {
    return '#8a8272'; // offline/tanpa data
  }
  if (state.temperature >= state.upperThreshold || state.humidity < 50) {
    return '#ff9a5a'; // panas / kering
  }
  if (state.temperature < 20 || state.humidity > 80) {
    return '#8fb8ff'; // dingin / lembap
  }
  return '#e8cf94'; // normal
}

export function getGaugeColor(type: 'suhu' | 'kelembapan', value: number | null, upperThreshold: number): string {
  if (value === null) return '#8a8272';
  if (type === 'suhu') {
    if (value >= upperThreshold) return '#ff9a5a';
    if (value < 20) return '#8fb8ff';
    return '#e8cf94';
  } else {
    if (value < 50) return '#ff9a5a';
    if (value > 80) return '#8fb8ff';
    return '#e8cf94';
  }
}

export function getAlertBanner(state: StateSummary): { message: string; type: 'bad' | 'hot' } | null {
  if (!state.espOnline) {
    return {
      message: 'Alat utama tidak terhubung. Data dan kontrol blower tidak tersedia.',
      type: 'bad',
    };
  }
  if (!state.sensorOk || state.temperature === null) {
    return {
      message: 'Sensor tidak aktif, suhu dan kelembapan tidak terbaca.',
      type: 'bad',
    };
  }
  if (state.temperature >= state.upperThreshold) {
    const actionText = state.fanOn ? 'Blower sedang menyala.' : 'Nyalakan blower.';
    return {
      message: `Suhu ${state.temperature.toFixed(1)}°C melewati ambang atas ${state.upperThreshold}°C. ${actionText}`,
      type: 'hot',
    };
  }
  return null;
}

export function getTempTag(t: number | null, upperThreshold: number): { label: string; color: string } {
  if (t === null) return { label: 'Tanpa data', color: 'var(--mute)' };
  if (t >= upperThreshold) return { label: 'Panas', color: 'var(--hot)' };
  if (t < 20) return { label: 'Dingin', color: 'var(--cold)' };
  return { label: 'Ideal', color: 'var(--ok)' };
}

export function getHumidityTag(h: number | null): { label: string; color: string } {
  if (h === null) return { label: 'Tanpa data', color: 'var(--mute)' };
  if (h < 50) return { label: 'Kering', color: 'var(--hot)' };
  if (h > 80) return { label: 'Terlalu lembap', color: 'var(--cold)' };
  return { label: 'Ideal', color: 'var(--ok)' };
}

export function getSensorColor(state: StateSummary): string {
  if (!state.sensorOk || !state.espOnline || state.temperature === null) {
    return 'var(--mute)';
  }
  if (state.temperature >= state.upperThreshold) {
    return 'var(--hot)';
  }
  return 'var(--ok)';
}

export type Tone = 'ok' | 'hot' | 'cold' | 'off';

/** Kelompok warna untuk kalimat getVerdict; urutan pemeriksaannya harus sama. */
export function getTone(state: StateSummary): Tone {
  if (!state.espOnline || !state.sensorOk || state.temperature === null || state.humidity === null) return 'off';
  if (state.temperature >= state.upperThreshold) return 'hot';
  if (state.temperature < 20) return 'cold';
  if (state.humidity < 50) return 'hot';
  if (state.humidity > 80) return 'cold';
  return 'ok';
}
