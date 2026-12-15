// Server di Vercel memakai jam UTC. Semua hari dan jam di aplikasi mengikuti zona waktu greenhouse.
const TIME_ZONE = process.env.APP_TIMEZONE || 'Asia/Jakarta';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function zonedParts(date = new Date()) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(date = new Date()) {
  const { year, month, day } = zonedParts(date);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function clockLabel(date = new Date()) {
  const { hour, minute } = zonedParts(date);
  return `${pad(hour)}:${pad(minute)}`;
}
