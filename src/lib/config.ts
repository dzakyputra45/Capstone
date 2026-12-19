// Satu-satunya tempat alamat aplikasi ditentukan. Jangan menulis "/api/..." atau "/logo.png" langsung
// di komponen: pakai fungsi di bawah, supaya aplikasi tetap jalan saat dipasang di subfolder.

/** Folder tempat aplikasi dipasang, selalu diakhiri "/". Diatur lewat VITE_BASE_PATH saat build. Contoh: "/anggria/". */
export const BASE_PATH = import.meta.env.BASE_URL;

// Server API. Bawaan: "<BASE_PATH>api". VITE_API_URL dipakai bila server API ada di alamat lain.
const API_ROOT = (import.meta.env.VITE_API_URL || `${BASE_PATH}api`).replace(/\/+$/, '');

const trimSlash = (path: string) => path.replace(/^\/+/, '');

/** Alamat endpoint API. Contoh: apiUrl('/auth/login'). */
export function apiUrl(path: string): string {
  return `${API_ROOT}/${trimSlash(path)}`;
}

/** Alamat file di folder public. Contoh: assetUrl('logo.png'). */
export function assetUrl(file: string): string {
  return `${BASE_PATH}${trimSlash(file)}`;
}

/** Alamat lengkap halaman aplikasi, untuk dibagikan ke orang lain. Contoh: appUrl('/undangan/abc'). */
export function appUrl(route: string): string {
  return new URL(trimSlash(route), `${window.location.origin}${BASE_PATH}`).href;
}
