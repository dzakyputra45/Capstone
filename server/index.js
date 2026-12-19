// Anggrek Astuti: server REST API untuk ESP32, kontrol blower, dan akun.
// Susunan aplikasi ada di app.js. Di Vercel, aplikasi dijalankan lewat api/index.js tanpa mendengarkan port.
import app from './app.js';
import { BASE_PATH, IS_VERCEL, PORT } from './config.js';

if (!IS_VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`🌿 Anggrek Astuti Backend Server Siap`);
    console.log(`   Port Server : ${PORT}`);
    console.log(`   REST API    : http://localhost:${PORT}${BASE_PATH}api/state`);
    console.log(`   Endpoint ESP32: POST http://<IP_KOMPUTER>:${PORT}${BASE_PATH}api/telemetry`);
    console.log(`   Format Body : { "t": 28.5, "h": 65.0 }`);
    console.log(`======================================================\n`);
  });
}

export default app;
