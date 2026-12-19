// Hasil dari service: status HTTP dan isi jawaban. Service tidak menyentuh req/res;
// route yang mengubah hasil ini menjadi jawaban HTTP.

export const ok = (body = { ok: true }) => ({ status: 200, body });
export const fail = (status, error) => ({ status, body: { error } });

/** Dipakai route: mengirim hasil service apa adanya. */
export function send(res, result) {
  res.status(result.status).json(result.body);
}
