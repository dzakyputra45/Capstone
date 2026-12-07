import React from 'react';
import { useDashboardStore } from './state/reducer';
import { useSession } from '../auth/useSession';
import type { BlowerMode } from '../../lib/schemas';
import styles from './BlowerCard.module.css';

export const BlowerCard: React.FC = () => {
  const { user } = useSession();
  const canControl = user?.role === 'owner' || user?.role === 'operator';
  const canEditThresholds = user?.role === 'owner';
  const mode = useDashboardStore((s) => s.mode);
  const setMode = useDashboardStore((s) => s.setMode);
  const modeNotice = useDashboardStore((s) => s.modeNotice);

  const fanOn = useDashboardStore((s) => s.fanOn);
  const espOnline = useDashboardStore((s) => s.espOnline);
  const blowerStats = useDashboardStore((s) => s.blowerStats);
  const toggleFanManual = useDashboardStore((s) => s.toggleFanManual);

  // Auto mode settings
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const lowerThreshold = useDashboardStore((s) => s.lowerThreshold);
  const draftUpper = useDashboardStore((s) => s.draftUpper);
  const draftLower = useDashboardStore((s) => s.draftLower);
  const isSettingsDirty = useDashboardStore((s) => s.isSettingsDirty);
  const settingsNotice = useDashboardStore((s) => s.settingsNotice);
  const setDraftUpper = useDashboardStore((s) => s.setDraftUpper);
  const setDraftLower = useDashboardStore((s) => s.setDraftLower);
  const setDraftDiff5 = useDashboardStore((s) => s.setDraftDiff5);
  const saveSettings = useDashboardStore((s) => s.saveSettings);
  const cancelDraft = useDashboardStore((s) => s.cancelDraft);

  // Timer mode
  const timerType = useDashboardStore((s) => s.timerType);
  const setTimerType = useDashboardStore((s) => s.setTimerType);
  const timerOnHours = useDashboardStore((s) => s.timerOnHours);
  const setTimerOnHours = useDashboardStore((s) => s.setTimerOnHours);
  const timerOffHours = useDashboardStore((s) => s.timerOffHours);
  const setTimerOffHours = useDashboardStore((s) => s.setTimerOffHours);
  const timerSafety = useDashboardStore((s) => s.timerSafety);
  const toggleTimerSafety = useDashboardStore((s) => s.toggleTimerSafety);
  const timerRunning = useDashboardStore((s) => s.timerRunning);
  const timerPhase = useDashboardStore((s) => s.timerPhase);
  const timerRemainingSeconds = useDashboardStore((s) => s.timerRemainingSeconds);
  const timerTotalSeconds = useDashboardStore((s) => s.timerTotalSeconds);
  const startTimer = useDashboardStore((s) => s.startTimer);
  const stopTimer = useDashboardStore((s) => s.stopTimer);
  const timerSpeedMultiplier = useDashboardStore((s) => s.timerSpeedMultiplier);
  const toggleTimerSpeedMultiplier = useDashboardStore((s) => s.toggleTimerSpeedMultiplier);

  // Current effective thresholds
  const currentUpper = draftUpper ?? upperThreshold;
  const currentLower = draftLower ?? lowerThreshold;
  const diff = currentUpper - currentLower;

  // Range bar scale 15 - 40 (25 units range)
  const rangeLeftPct = ((currentLower - 15) / 25) * 100;
  const rangeWidthPct = ((currentUpper - currentLower) / 25) * 100;

  // Format timer countdown [j:]mm:ss
  const formatCountdown = (totalSec: number) => {
    const sec = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = m.toString().padStart(2, '0');
    const ss = s.toString().padStart(2, '0');
    if (h > 0) {
      return `${h}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
  };

  const timerProgress = timerTotalSeconds > 0
    ? Math.min(100, Math.max(0, ((timerTotalSeconds - timerRemainingSeconds) / timerTotalSeconds) * 100))
    : 0;

  const formatActiveDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0) return `${h}j ${m}m`;
    if (m > 0) return `${m}m`;
    return `${sec}d`;
  };

  // Status text
  let statusText = 'Mati';
  let statusSub = 'Semua 4 blower dalam kondisi mati';
  if (!espOnline) {
    statusText = 'Belum Terhubung';
    statusSub = 'Menunggu koneksi dari alat utama (ESP32)';
  } else if (fanOn) {
    statusText = 'Menyala';
    statusSub =
      mode === 'auto'
        ? 'Bekerja sesuai otomatisasi suhu'
        : mode === 'timer'
        ? `Menyala sesuai siklus timer (${timerPhase})`
        : 'Menyala secara manual';
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitle}>BLOWER, 4 UNIT</div>
        {modeNotice && <span className={styles.modeNotice}>{modeNotice}</span>}
      </div>

      {/* Segmented Control Mode */}
      <div className={styles.segmentedControl}>
        {(['auto', 'manual', 'timer'] as BlowerMode[]).map((m) => (
          <button
            key={m}
            className={`${styles.segmentBtn} ${mode === m ? styles.segmentActive : ''}`}
            onClick={() => canControl && setMode(m)}
            disabled={!canControl}
            title={!canControl ? 'Hanya Owner dan Operator yang dapat mengubah mode' : undefined}
          >
            {m === 'auto' ? 'Otomatis' : m === 'manual' ? 'Manual' : 'Timer'}
          </button>
        ))}
      </div>

      {!canControl && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 10,
            backgroundColor: 'var(--soft)',
            border: '1px solid var(--line)',
            fontSize: 12,
            color: 'var(--mute)',
            fontWeight: 600,
          }}
        >
          Mode Pengamat: Hanya dapat memantau. Kontrol blower khusus Owner &amp; Operator.
        </div>
      )}

      {/* Status Row with Spring Switch */}
      <div className={styles.statusRow}>
        <div className={styles.statusInfo}>
          <div className={styles.statusTitle}>{statusText}</div>
          <div className={styles.statusSub}>{statusSub}</div>
        </div>

        <button
          className={`${styles.switchTrack} ${fanOn ? styles.switchOn : ''} ${
            !canControl || mode !== 'manual' || !espOnline ? styles.switchDisabled : ''
          }`}
          onClick={toggleFanManual}
          disabled={!canControl || mode !== 'manual' || !espOnline}
          aria-label="Toggle Blower Manual"
          title={
            !canControl
              ? 'Khusus Owner & Operator'
              : !espOnline
              ? 'ESP32 offline'
              : mode !== 'manual'
              ? 'Saklar hanya aktif di mode Manual'
              : 'Nyalakan/matikan blower'
          }
        >
          <span className={`${styles.switchThumb} springSwitchThumb`} />
        </button>
      </div>

      {/* Mini Metrik Efisiensi Blower Hari Ini */}
      <div className={styles.blowerStatsGrid}>
        <div className={styles.blowerStatBox}>
          <span className={styles.blowerStatLabel}>Aktif Hari Ini</span>
          <span className={styles.blowerStatVal}>
            {formatActiveDuration(blowerStats.activeSecondsToday)}
            {espOnline && fanOn ? ' (ON)' : ''}
          </span>
        </div>
        <div className={styles.blowerStatBox}>
          <span className={styles.blowerStatLabel}>Siklus Kerja</span>
          <span className={styles.blowerStatVal}>{blowerStats.cyclesToday} kali</span>
        </div>
        <div className={styles.blowerStatBox}>
          <span className={styles.blowerStatLabel}>Konsumsi Daya</span>
          <span className={styles.blowerStatVal}>± {blowerStats.estimatedKwhToday.toFixed(2)} kWh</span>
        </div>
      </div>

      {/* Mode Auto Panel */}
      {mode === 'auto' && (
        <fieldset disabled={!canEditThresholds} style={{ border: 'none', padding: 0, margin: 0, opacity: canEditThresholds ? 1 : 0.72 }}>
        <div className={`${styles.panel} animPanelFadeUp`}>
          <div className={styles.steppersGrid}>
            <div className={styles.stepperBox}>
              <span className={styles.stepperLabel}>Ambang Atas (Nyala)</span>
              <div className={styles.stepperCtrl}>
                <button
                  className={styles.stepBtn}
                  onClick={() => setDraftUpper(currentUpper - 1)}
                  disabled={currentUpper <= currentLower + 3}
                >
                  -
                </button>
                <span className={styles.stepVal}>{currentUpper}°C</span>
                <button
                  className={styles.stepBtn}
                  onClick={() => setDraftUpper(currentUpper + 1)}
                  disabled={currentUpper >= 40}
                >
                  +
                </button>
              </div>
            </div>

            <div className={styles.stepperBox}>
              <span className={styles.stepperLabel}>Ambang Bawah (Mati)</span>
              <div className={styles.stepperCtrl}>
                <button
                  className={styles.stepBtn}
                  onClick={() => setDraftLower(currentLower - 1)}
                  disabled={currentLower <= 15}
                >
                  -
                </button>
                <span className={styles.stepVal}>{currentLower}°C</span>
                <button
                  className={styles.stepBtn}
                  onClick={() => setDraftLower(currentLower + 1)}
                  disabled={currentLower >= currentUpper - 3}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Range Visualizer Scale 15-40 */}
          <div className={styles.rangeSection}>
            <div className={styles.rangeTrack}>
              <div
                className={`${styles.rangeBar} thresholdRangeBar`}
                style={{ left: `${rangeLeftPct}%`, width: `${rangeWidthPct}%` }}
              />
            </div>
            <div className={styles.rangeLabels}>
              <span>15°C</span>
              <span className={styles.diffLabel}>Selisih: {diff}°C</span>
              <span>40°C</span>
            </div>
            <button className={styles.quickDiffBtn} onClick={setDraftDiff5}>
              Atur selisih 5°
            </button>
          </div>

          {/* Action Row */}
          <div className={styles.saveActionRow}>
            {isSettingsDirty ? (
              <span className={styles.dirtyNotice}>Perubahan belum disimpan</span>
            ) : settingsNotice ? (
              <span className={styles.saveSuccessNotice}>{settingsNotice}</span>
            ) : (
              <span className={styles.cleanNotice}>Pengaturan tersimpan aktif</span>
            )}

            <div className={styles.actionBtns}>
              {isSettingsDirty && (
                <button className={styles.cancelBtn} onClick={cancelDraft}>
                  Batalkan
                </button>
              )}
              <button
                className={styles.saveBtn}
                disabled={!isSettingsDirty || !canEditThresholds}
                onClick={() => saveSettings()}
              >
                Simpan pengaturan
              </button>
            </div>
          </div>
        </div>
        </fieldset>
      )}

      {/* Mode Timer Panel */}
      {mode === 'timer' && (
        <fieldset disabled={!canControl} style={{ border: 'none', padding: 0, margin: 0, opacity: canControl ? 1 : 0.65 }}>
        <div className={`${styles.panel} animPanelFadeUp`}>
          {/* Sub Segmented Once / Cycle */}
          <div className={styles.subSegmented}>
            <button
              className={`${styles.subSegmentBtn} ${timerType === 'once' ? styles.subActive : ''}`}
              onClick={() => setTimerType('once')}
              disabled={timerRunning}
            >
              Sekali
            </button>
            <button
              className={`${styles.subSegmentBtn} ${timerType === 'cycle' ? styles.subActive : ''}`}
              onClick={() => setTimerType('cycle')}
              disabled={timerRunning}
            >
              Berulang
            </button>
          </div>

          {/* Stepper Duration */}
          <div className={styles.timerInputs}>
            <div className={styles.stepperBox}>
              <span className={styles.stepperLabel}>Blower nyala selama</span>
              <div className={styles.stepperCtrl}>
                <button
                  className={styles.stepBtn}
                  onClick={() => setTimerOnHours(timerOnHours - 0.5)}
                  disabled={timerRunning || timerOnHours <= 0.5}
                >
                  -
                </button>
                <span className={styles.stepVal}>{timerOnHours} Jam</span>
                <button
                  className={styles.stepBtn}
                  onClick={() => setTimerOnHours(timerOnHours + 0.5)}
                  disabled={timerRunning || timerOnHours >= 12}
                >
                  +
                </button>
              </div>

              {/* Preset buttons */}
              <div className={styles.presetRow}>
                {[0.5, 1, 2, 4].map((p) => (
                  <button
                    key={p}
                    className={`${styles.presetBtn} ${timerOnHours === p ? styles.presetActive : ''}`}
                    onClick={() => setTimerOnHours(p)}
                    disabled={timerRunning}
                  >
                    {p}j
                  </button>
                ))}
              </div>
            </div>

            {timerType === 'cycle' && (
              <div className={styles.stepperBox}>
                <span className={styles.stepperLabel}>Lalu mati selama</span>
                <div className={styles.stepperCtrl}>
                  <button
                    className={styles.stepBtn}
                    onClick={() => setTimerOffHours(timerOffHours - 0.5)}
                    disabled={timerRunning || timerOffHours <= 0.5}
                  >
                    -
                  </button>
                  <span className={styles.stepVal}>{timerOffHours} Jam</span>
                  <button
                    className={styles.stepBtn}
                    onClick={() => setTimerOffHours(timerOffHours + 0.5)}
                    disabled={timerRunning || timerOffHours >= 24}
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Safety Checkbox */}
          <label className={styles.safetyRow}>
            <input
              type="checkbox"
              checked={timerSafety}
              onChange={toggleTimerSafety}
              className={styles.checkbox}
            />
            <span className={styles.safetyText}>
              Pengaman: Blower tetap dipaksa menyala jika suhu melewati ambang atas + 2°C
            </span>
          </label>

          {/* Progress Bar & Countdown */}
          {timerRunning && (
            <div className={styles.timerLiveBox}>
              <div className={styles.progressWrap}>
                <div
                  className={`${styles.progressBar} timerProgressBar`}
                  style={{ width: `${timerProgress}%` }}
                />
              </div>

              <div className={styles.countdownRow}>
                <span className={styles.phaseLabel}>
                  Fase: <strong>{timerPhase.toUpperCase()}</strong>
                </span>
                <span className={styles.countdownNum}>
                  {formatCountdown(timerRemainingSeconds)}
                </span>
              </div>
            </div>
          )}

          {/* Timer CTA */}
          <div className={styles.timerActions}>
            {!timerRunning ? (
              <button
                className={styles.startTimerBtn}
                onClick={startTimer}
                disabled={!espOnline}
              >
                Mulai timer
              </button>
            ) : (
              <button
                className={styles.stopTimerBtn}
                onClick={() => stopTimer('Dihentikan oleh pengguna')}
              >
                Hentikan timer
              </button>
            )}

            <button
              className={`${styles.demoSpeedBtn} ${timerSpeedMultiplier > 1 ? styles.demoActive : ''}`}
              onClick={toggleTimerSpeedMultiplier}
              title="Percepat simulasi timer 60x"
            >
              {timerSpeedMultiplier > 1 ? 'Kecepatan ×60 Aktif' : 'Percepat timer ×60'}
            </button>
          </div>
        </div>
        </fieldset>
      )}
    </div>
  );
};
