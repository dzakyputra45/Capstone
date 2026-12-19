/** "/anggria" atau "anggria/" menjadi "/anggria/"; kosong menjadi "/". Sama dengan normalizeBase di vite.config.ts. */
export function normalizeBasePath(value) {
  const trimmed = String(value ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}
