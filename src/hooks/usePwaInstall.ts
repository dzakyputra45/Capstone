import { useSyncExternalStore } from 'react';

// Chrome dan Edge mengirim tanda "bisa dipasang" sekali, bisa sebelum halaman login dimuat.
// Karena itu tanda ditangkap sejak berkas ini dimuat (lihat main.tsx), lalu disimpan.
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * 'prompt'    = browser bisa langsung memasang (Android, laptop)
 * 'ios'       = iPhone/iPad: harus lewat Bagikan > Tambahkan ke Layar Utama
 * 'installed' = sedang dibuka sebagai aplikasi, atau baru saja dipasang
 * 'none'      = browser tidak mendukung, tombol tidak ditampilkan
 */
export type InstallMode = 'prompt' | 'ios' | 'installed' | 'none';

let deferred: InstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

function runningAsApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isAppleMobile(): boolean {
  const ua = navigator.userAgent;
  // iPad versi baru mengaku sebagai Mac, tetapi punya layar sentuh
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // tampilkan lewat tombol kita, bukan spanduk bawaan browser
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    justInstalled = true;
    notify();
  });
}

function getMode(): InstallMode {
  if (justInstalled || runningAsApp()) return 'installed';
  if (deferred) return 'prompt';
  if (isAppleMobile()) return 'ios';
  return 'none';
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Membuka jendela pasang milik browser. Tanda hanya bisa dipakai sekali. */
export async function promptInstall(): Promise<void> {
  const event = deferred;
  if (!event) return;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === 'accepted') justInstalled = true;
  notify();
}

export function usePwaInstall(): InstallMode {
  return useSyncExternalStore(subscribe, getMode, () => 'none');
}
