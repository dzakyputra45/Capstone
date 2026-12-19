import React, { useEffect, useState } from 'react';
import { api, type AuditEntry } from '../../lib/api';

export const AuditLogSection: React.FC = () => {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterAction, setFilterAction] = useState<string>('ALL');

  // Log diambil per halaman; halaman berikutnya ditambahkan ke bawah daftar
  useEffect(() => {
    let cancelled = false;
    api
      .getAuditLog(page)
      .then((result) => {
        if (cancelled) return;
        setLogs((prev) => (page === 1 ? result.logs : [...prev, ...result.logs]));
        setHasMore(result.hasMore);
        setTotal(result.total);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err.message || 'Gagal memuat log audit');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const loadMore = () => {
    setError(null);
    setLoading(true);
    setPage((p) => p + 1);
  };

  const filtered = filterAction === 'ALL'
    ? logs
    : logs.filter((l) => l.action.toLowerCase().includes(filterAction.toLowerCase()));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Log Audit & Aktivitas (Owner)</h3>
          <p style={{ fontSize: 13, color: 'var(--mute)' }}>
            Catatan permanen setiap tindakan sensitif di sistem greenhouse.
          </p>
        </div>

        <select
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--radius-pill)',
            border: '1px solid var(--line)',
            background: 'var(--card)',
            color: 'var(--ink)',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          <option value="ALL">Semua Aktivitas</option>
          <option value="LOGIN">Login & Sesi</option>
          <option value="SETTINGS">Perubahan Ambang</option>
          <option value="BLOWER">Perintah Blower</option>
          <option value="USER">Pengguna & Peran</option>
        </select>
      </div>

      {error && (
        <div style={{ color: 'var(--bad)', fontSize: 13, fontWeight: 600 }}>{error}</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {loading && logs.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--mute)', padding: '24px 0', fontSize: 13 }}>
            Memuat log audit...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--mute)', padding: '24px 0', fontSize: 13 }}>
            Tidak ada riwayat log yang cocok.
          </div>
        ) : (
          filtered.map((log) => (
            <div
              key={log.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                padding: '12px 14px',
                background: 'var(--soft)',
                borderRadius: 14,
                gap: 10,
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 200px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: 'rgba(185, 140, 60, 0.15)',
                      color: 'var(--gt)',
                      fontWeight: 700,
                      fontSize: 11,
                    }}
                  >
                    {log.action}
                  </span>
                  <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{log.userEmail}</span>
                </div>
                <div style={{ color: 'var(--mute)' }}>{log.details}</div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0, color: 'var(--mute)', fontSize: 11 }}>
                <div>{new Date(log.timestamp).toLocaleString('id-ID')}</div>
                <div>{log.ip}</div>
              </div>
            </div>
          ))
        )}
      </div>

      {logs.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ color: 'var(--mute)', fontSize: 12.5 }} role="status">
            Menampilkan {logs.length} dari {total} log
          </span>
          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loading}
              style={{
                minHeight: 44,
                padding: '0 18px',
                borderRadius: 12,
                border: '1px solid var(--line)',
                background: 'var(--card)',
                color: 'var(--ink)',
                fontSize: 13,
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Memuat...' : 'Muat log sebelumnya'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
