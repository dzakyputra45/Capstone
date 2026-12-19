import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** "/anggria" atau "anggria/" menjadi "/anggria/"; kosong menjadi "/". */
function normalizeBase(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : '/'
}

export default defineConfig(({ mode }) => {
  // Folder tempat aplikasi dipasang. Samakan dengan BASE_PATH di server.
  const base = normalizeBase(loadEnv(mode, process.cwd(), '').VITE_BASE_PATH)

  return {
    base,
    server: {
      host: true,
      port: 5173,
      proxy: {
        [`${base}api`]: {
          target: 'http://127.0.0.1:3001',
          changeOrigin: true,
          // Server lokal untuk pengembangan selalu dijalankan di akar, jadi folder dibuang
          rewrite: (path: string) => path.slice(base.length - 1),
          // Server perlu tahu permintaan lewat proxy (lihat isServerComputer di server/account.js)
          xfwd: true,
          configure: (proxy) => {
            proxy.on('error', (_err, _req, _res) => {
              // Redam pesan error jika backend server belum dinyalakan
            });
          },
        },
      },
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'Anggria',
          short_name: 'Anggria',
          description: 'Pemantau greenhouse Anggrek Astuti',
          lang: 'id',
          // Relatif terhadap lokasi manifest, jadi ikut folder tempat aplikasi dipasang
          start_url: '.',
          scope: '.',
          display: 'standalone',
          background_color: '#faf8f4',
          theme_color: '#7a5a1a',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        },
        workbox: {
          navigateFallback: `${base}index.html`,
          // Alamat API tidak boleh dijawab dengan halaman aplikasi dari cache
          navigateFallbackDenylist: [/\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith(`${base}api/`),
              handler: 'NetworkOnly'
            }
          ],
          cleanupOutdatedCaches: true
        }
      })
    ]
  }
})
