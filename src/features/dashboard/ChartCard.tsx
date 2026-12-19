import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDashboardStore } from './state/reducer';
import styles from './ChartCard.module.css';

type TimeRange = '6h' | '12h' | '24h';

interface ChartCardProps {
  onOpenReports?: () => void;
}

export const ChartCard: React.FC<ChartCardProps> = ({ onOpenReports }) => {
  const navigate = useNavigate();
  const activeTab = useDashboardStore((s) => s.activeChartTab);
  const setTab = useDashboardStore((s) => s.setChartTab);
  const chartHistory = useDashboardStore((s) => s.chartHistory);
  const chartStatus = useDashboardStore((s) => s.chartStatus);
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const lowerThreshold = useDashboardStore((s) => s.lowerThreshold);

  // --- Time range filter ---
  const [timeRange, setTimeRange] = useState<TimeRange>('24h');

  // Slice data based on selected range (by timestamp if available, with downsampling to <= 48 points)
  const slicedHistory = (() => {
    const hours = timeRange === '6h' ? 6 : timeRange === '12h' ? 12 : 24;
    const hasTimestamps = chartHistory.some((pt) => typeof pt.ts === 'number');
    let filtered = chartHistory;
    if (hasTimestamps) {
      const lastTs = chartHistory[chartHistory.length - 1]?.ts;
      if (typeof lastTs === 'number') {
        const cutoff = lastTs - hours * 3600 * 1000;
        filtered = chartHistory.filter((pt) => !pt.ts || pt.ts >= cutoff);
      }
    } else {
      filtered = timeRange === '6h' ? chartHistory.slice(-12) : timeRange === '12h' ? chartHistory.slice(-24) : chartHistory;
    }

    if (filtered.length <= 48) return filtered;
    const step = (filtered.length - 1) / 47;
    return Array.from({ length: 48 }, (_, i) => filtered[Math.round(i * step)]);
  })();

  // --- Hover tooltip state ---
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const chartWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Di layar sempit grafik bisa digeser; mulai dari sisi kanan agar data terbaru langsung terlihat
  useEffect(() => {
    const wrap = chartWrapRef.current;
    if (wrap) wrap.scrollLeft = wrap.scrollWidth;
  }, [timeRange]);

  const isTemp = activeTab === 'suhu';

  // Range Y
  const minY = isTemp ? 15 : 30;
  const maxY = isTemp ? 40 : 100;

  // ViewBox: 700 x 210
  const plotLeft = 45;
  const plotRight = 680;
  const plotTop = 20;
  const plotBottom = 175;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const pointsCount = slicedHistory.length;
  const coords = slicedHistory.map((pt, idx) => {
    const val = isTemp ? pt.t : pt.h;
    const clamped = Math.min(maxY, Math.max(minY, val));
    const x = plotLeft + (idx / Math.max(1, pointsCount - 1)) * plotWidth;
    const y = plotBottom - ((clamped - minY) / (maxY - minY)) * plotHeight;
    return { x, y, val, t: pt.t, h: pt.h, label: pt.label };
  });

  // Build SVG path
  let pathD = '';
  if (coords.length > 0) {
    pathD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      pathD += ` L ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)}`;
    }
  }

  // Build area fill path
  const areaD = coords.length > 0
    ? `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${plotBottom} L ${coords[0].x.toFixed(1)} ${plotBottom} Z`
    : '';

  // Threshold lines for Temperature
  const upperY = isTemp
    ? plotBottom - ((Math.min(maxY, Math.max(minY, upperThreshold)) - minY) / (maxY - minY)) * plotHeight
    : null;
  const lowerY = isTemp
    ? plotBottom - ((Math.min(maxY, Math.max(minY, lowerThreshold)) - minY) / (maxY - minY)) * plotHeight
    : null;

  // Last point
  const lastPoint = coords[coords.length - 1];

  // Y-axis 3 labels
  const midYVal = Math.round((minY + maxY) / 2);

  // Time labels for X axis (ambil 4 sampel)
  const xLabels = [
    { text: slicedHistory[0]?.label || '00:00', x: plotLeft },
    { text: slicedHistory[Math.floor(pointsCount * 0.33)]?.label || '08:00', x: plotLeft + plotWidth * 0.33 },
    { text: slicedHistory[Math.floor(pointsCount * 0.66)]?.label || '16:00', x: plotLeft + plotWidth * 0.66 },
    { text: slicedHistory[pointsCount - 1]?.label || 'Sekarang', x: plotRight },
  ];

  // --- Mouse move handler: find nearest data point ---
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!svgRef.current || coords.length === 0) return;

      const svgEl = svgRef.current;
      const rect = svgEl.getBoundingClientRect();
      // Map mouse X to SVG viewBox coordinate
      const viewBoxWidth = 700;
      const mouseXInSVG = ((e.clientX - rect.left) / rect.width) * viewBoxWidth;

      // Find nearest point by X distance
      let nearest = 0;
      let minDist = Infinity;
      for (let i = 0; i < coords.length; i++) {
        const dist = Math.abs(coords[i].x - mouseXInSVG);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      }

      // Only show tooltip if mouse is within the plot area (with some padding)
      if (mouseXInSVG >= plotLeft - 10 && mouseXInSVG <= plotRight + 10) {
        setHoverIndex(nearest);
      } else {
        setHoverIndex(null);
      }
    },
    [coords, plotLeft, plotRight],
  );

  const handleMouseLeave = useCallback(() => {
    setHoverIndex(null);
  }, []);

  // Hovered point data
  const hoveredPt = hoverIndex !== null ? coords[hoverIndex] : null;

  // Chart title changes with range
  const rangeLabel = timeRange === '6h' ? '6 JAM' : timeRange === '12h' ? '12 JAM' : '24 JAM';

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitle}>GRAFIK TREN {rangeLabel}</div>

        {/* Header right: range filter + rekap + tab */}
        <div className={styles.headerRight}>
          {/* Range filter buttons */}
          <div className={styles.rangeFilterGroup}>
            {(['6h', '12h', '24h'] as TimeRange[]).map((r) => (
              <button
                key={r}
                className={`${styles.rangeBtn} ${timeRange === r ? styles.rangeBtnActive : ''}`}
                onClick={() => setTimeRange(r)}
              >
                {r === '6h' ? '6 Jam' : r === '12h' ? '12 Jam' : '24 Jam'}
              </button>
            ))}
          </div>

          <button
            className={styles.reportLinkBtn}
            onClick={() => {
              if (onOpenReports) {
                onOpenReports();
              } else {
                navigate('/dashboard?tab=reports');
              }
            }}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Rekap Bulanan
          </button>

          <div className={styles.tabGroup}>
            <button
              className={`${styles.tabBtn} ${isTemp ? styles.tabActive : ''}`}
              onClick={() => setTab('suhu')}
            >
              Suhu (°C)
            </button>
            <button
              className={`${styles.tabBtn} ${!isTemp ? styles.tabActive : ''}`}
              onClick={() => setTab('kelembapan')}
            >
              Kelembapan (%)
            </button>
          </div>
        </div>
      </div>

      <div
        className={styles.chartWrap}
        ref={chartWrapRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* Floating Hover Tooltip */}
        {hoveredPt && (
          <div className={styles.tooltipOverlay}>
            <span className={styles.tooltipTime}>{hoveredPt.label}</span>
            <div className={styles.tooltipValues}>
              <div className={styles.tooltipItem}>
                <span className={styles.tooltipLabel}>Suhu</span>
                <span className={styles.tooltipVal}>{hoveredPt.t.toFixed(1)}°C</span>
              </div>
              <div className={styles.tooltipItem}>
                <span className={styles.tooltipLabel}>RH</span>
                <span className={styles.tooltipVal}>{hoveredPt.h}%</span>
              </div>
            </div>
          </div>
        )}

        <svg viewBox="0 0 700 210" className={styles.svg} ref={svgRef}>
          <defs>
            <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--gt)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--gt)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines & Y-axis labels */}
          <g className={styles.gridGroup}>
            {/* Top */}
            <line x1={plotLeft} y1={plotTop} x2={plotRight} y2={plotTop} stroke="var(--line)" strokeDasharray="3 3" opacity={0.4} />
            <text x={plotLeft - 8} y={plotTop + 4} textAnchor="end" className={styles.axisLabel}>
              {maxY}{isTemp ? '°' : '%'}
            </text>

            {/* Mid */}
            <line x1={plotLeft} y1={plotTop + plotHeight / 2} x2={plotRight} y2={plotTop + plotHeight / 2} stroke="var(--line)" strokeDasharray="3 3" opacity={0.4} />
            <text x={plotLeft - 8} y={plotTop + plotHeight / 2 + 4} textAnchor="end" className={styles.axisLabel}>
              {midYVal}{isTemp ? '°' : '%'}
            </text>

            {/* Bottom */}
            <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="var(--line)" opacity={0.7} />
            <text x={plotLeft - 8} y={plotBottom + 4} textAnchor="end" className={styles.axisLabel}>
              {minY}{isTemp ? '°' : '%'}
            </text>
          </g>

          {/* Temperature Mode: Threshold Lines */}
          {isTemp && upperY !== null && (
            <g>
              <line
                x1={plotLeft}
                y1={upperY}
                x2={plotRight}
                y2={upperY}
                stroke="var(--hot)"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                opacity={0.8}
              />
              <text x={plotRight} y={upperY - 4} textAnchor="end" fill="var(--hot)" className={styles.thresholdLabel}>
                Ambang atas {upperThreshold}°C
              </text>
            </g>
          )}

          {isTemp && lowerY !== null && (
            <g>
              <line
                x1={plotLeft}
                y1={lowerY}
                x2={plotRight}
                y2={lowerY}
                stroke="var(--ok)"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                opacity={0.8}
              />
              <text x={plotRight} y={lowerY - 4} textAnchor="end" fill="var(--ok)" className={styles.thresholdLabel}>
                Ambang bawah {lowerThreshold}°C
              </text>
            </g>
          )}

          {/* Empty State Text */}
          {pointsCount === 0 && (
            <g>
              <text
                x={plotLeft + plotWidth / 2}
                y={plotTop + plotHeight / 2 - 8}
                textAnchor="middle"
                fill="var(--mute)"
                style={{ fontSize: '13px', fontWeight: 600 }}
              >
                {chartStatus === 'loading' ? 'Memuat grafik...' : chartStatus === 'error' ? 'Grafik gagal dimuat' : 'Belum ada data sensor tercatat'}
              </text>
              <text
                x={plotLeft + plotWidth / 2}
                y={plotTop + plotHeight / 2 + 14}
                textAnchor="middle"
                fill="var(--mute)"
                opacity={0.7}
                style={{ fontSize: '11px' }}
              >
                {chartStatus === 'loading'
                  ? 'Mengambil data 24 jam terakhir'
                  : chartStatus === 'error'
                    ? 'Server tidak terjangkau, dicoba lagi tiap menit'
                    : 'Menunggu kiriman data pertama dari ESP32...'}
              </text>
            </g>
          )}

          {/* Area Fill */}
          {areaD && <path d={areaD} fill="url(#areaGradient)" />}

          {/* Main Line with Drawing Animation (key re-triggers anim on tab/range switch) */}
          {pathD && (
            <path
              key={`${activeTab}-${timeRange}`}
              d={pathD}
              fill="none"
              stroke="var(--gt)"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className="animChartLine"
            />
          )}

          {/* Hover Vertical Dashed Line + Circle */}
          {hoveredPt && (
            <g>
              <line
                x1={hoveredPt.x}
                y1={plotTop}
                x2={hoveredPt.x}
                y2={plotBottom}
                stroke="var(--mute)"
                strokeDasharray="4 3"
                strokeWidth={1}
                opacity={0.5}
              />
              <circle
                cx={hoveredPt.x}
                cy={hoveredPt.y}
                r={5}
                fill="var(--gt)"
                opacity={0.3}
              />
              <circle
                cx={hoveredPt.x}
                cy={hoveredPt.y}
                r={3.5}
                fill="#ffffff"
                stroke="var(--gt)"
                strokeWidth={2}
              />
            </g>
          )}

          {/* Last Point Halo & Circle (hide if hover active) */}
          {lastPoint && hoverIndex === null && (
            <g>
              <circle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r={6}
                fill="var(--gt)"
                className="animChartDotHalo"
              />
              <circle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r={4}
                fill="#ffffff"
                stroke="var(--gt)"
                strokeWidth={2}
              />
            </g>
          )}

          {/* X-axis labels */}
          <g>
            {xLabels.map((lbl, idx) => (
              <text
                key={idx}
                x={lbl.x}
                y={plotBottom + 18}
                textAnchor={idx === 0 ? 'start' : idx === xLabels.length - 1 ? 'end' : 'middle'}
                className={styles.timeLabel}
              >
                {lbl.text}
              </text>
            ))}
          </g>
        </svg>
      </div>
      {chartStatus === 'error' && pointsCount > 0 && (
        <p className={styles.staleNote} role="status">
          Grafik belum diperbarui karena server tidak terjangkau. Data di atas adalah data terakhir yang diterima.
        </p>
      )}
    </div>
  );
};
