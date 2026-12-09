import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowCounterClockwise,
  Keyboard,
  SlidersHorizontal,
  Sparkle,
  X,
} from '@phosphor-icons/react';
import { isTauriRuntime, getCalibratedAccent, safeInvoke, safeListen } from '../../store/tauriBridge';

declare const __APP_VERSION__: string;
import { useSuiteStore } from '../../store/useSuiteStore';
import type { ColorPalette } from '../../types/music';
import type {
  KeyProfileKind,
  LyricsBackdrop,
  LyricsMotion,
  LyricsStyle,
  PerformanceModeKind,
  TaskbarModeKind,
  UpdateCheckResult,
  UpdateProgressEvent,
  WallpaperWeatherKind,
} from '../../types/suite';
import { AtelierSwitch, BezelPanel, HairlineSlider } from './AtelierPrimitives';

type SettingsTab =
  | 'lyrics'
  | 'desktop'
  | 'utilities';

interface LuxurySettingsHubProps {
  open: boolean;
  onClose: () => void;
  palette: ColorPalette;
  onOpenMixer: () => void;
}

const TABS: ReadonlyArray<{ id: SettingsTab; icon: typeof Sparkle; label: string }> = [
  { id: 'lyrics', icon: Sparkle, label: 'Lyrics' },
  { id: 'desktop', icon: SlidersHorizontal, label: 'Desktop' },
  { id: 'utilities', icon: Keyboard, label: 'System' },
];

const LYRIC_STYLES: ReadonlyArray<{ id: LyricsStyle; label: string }> = [
  { id: 'stars', label: 'Stars' },
  { id: 'lines', label: 'Lines' },
  { id: 'bigWords', label: 'BigWords' },
  { id: 'lens', label: 'Lens' },
  { id: 'depth3d', label: 'Depth 3D' },
];

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
      <span className="truncate text-xs text-[#F4F2ED]/90">{label}</span>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SegmentedPills<T extends string>({
  options,
  value,
  accent,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  accent: string;
  onChange: (val: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
              active
                ? 'text-[#F4F2ED]'
                : 'border-white/[0.07] bg-white/[0.02] text-[#8E8A82] hover:border-white/[0.14] hover:text-[#F4F2ED]'
            }`}
            style={
              active
                ? { borderColor: `${accent}88`, backgroundColor: `${accent}22` }
                : undefined
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function LuxurySettingsHub({
  open,
  onClose,
  palette,
  onOpenMixer,
}: LuxurySettingsHubProps) {
  const { settings, updateSection, resetSettings, capabilities, pushToast } = useSuiteStore();
  const reducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('lyrics');
  const accent = getCalibratedAccent(palette);

  const { lyrics, desktop, utilities } = settings;
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgressEvent | null>(null);

  useEffect(() => {
    if (!open || !isTauriRuntime()) return;
    let cancelled = false;
    let unlisten: (() => void) | null = null;
    void safeListen<UpdateProgressEvent>('update-progress', (ev) => {
      if (!cancelled) setUpdateProgress(ev);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [open]);

  const handleCheckUpdates = async () => {
    if (!isTauriRuntime()) {
      pushToast('Updater available in desktop build', 'info');
      return;
    }
    setCheckingUpdate(true);
    try {
      const res = await safeInvoke<UpdateCheckResult>('check_for_updates');
      if (res) {
        setUpdateInfo(res);
        pushToast(
          res.has_update
            ? `Update v${res.latest_version} ready`
            : `Up to date (v${res.current_version})`,
          res.has_update ? 'success' : 'info',
        );
      } else {
        pushToast('Unable to reach GitHub releases', 'warning');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!isTauriRuntime()) return;
    setInstallingUpdate(true);
    try {
      await safeInvoke('download_and_install_update');
    } catch {
      pushToast('Update install failed', 'error');
    } finally {
      setInstallingUpdate(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-40 flex justify-end bg-black/45 p-3 sm:p-4 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.aside
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-[min(94vw,600px)]"
          >
            <BezelPanel
              radiusClass="rounded-[1.75rem]"
              innerRadiusClass="rounded-[calc(1.75rem-0.375rem)]"
              className="h-full"
              innerClassName="flex h-full overflow-hidden"
            >
              {/* Vertical Icon Rail */}
              <nav className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-white/[0.07] bg-white/[0.015] py-3">
                <div className="flex flex-col items-center gap-2">
                  {TABS.map((tab) => {
                    const IconComp = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        title={tab.label}
                        aria-label={tab.label}
                        className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                          active
                            ? 'text-[#F4F2ED]'
                            : 'text-[#8E8A82] hover:bg-white/[0.05] hover:text-[#F4F2ED]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-rail-pill"
                            className="absolute inset-0 rounded-xl border border-white/[0.14] bg-white/[0.08]"
                            style={{ borderColor: `rgba(${accent.rgb}, 0.45)` }}
                          />
                        )}
                        <IconComp size={17} weight="light" className="relative z-10" />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={resetSettings}
                  title="Restore defaults"
                  aria-label="Restore default settings"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#8E8A82] transition-colors hover:bg-white/[0.06] hover:text-[#F4F2ED]"
                >
                  <ArrowCounterClockwise size={15} weight="light" />
                </button>
              </nav>

              {/* Content Pane */}
              <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
                  <div className="flex items-baseline gap-2">
                    <h2 className="font-display text-lg tracking-wide text-[#F4F2ED]">
                      {TABS.find((t) => t.id === activeTab)?.label}
                    </h2>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                      Atelier
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    title="Close (Esc)"
                    aria-label="Close settings"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.05] text-[#8E8A82] transition-colors hover:bg-white/[0.12] hover:text-[#F4F2ED]"
                  >
                    <X size={14} weight="light" />
                  </button>
                </header>

                <div className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-5">
                  {activeTab === 'lyrics' && (
                    <>
                      {/* 5 Interactive Style Preview Tiles */}
                      <div className="grid grid-cols-5 gap-2">
                        {LYRIC_STYLES.map((st) => {
                          const active = lyrics.style === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => updateSection('lyrics', { style: st.id })}
                              className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2 transition-all ${
                                active
                                  ? 'bg-white/[0.08]'
                                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14]'
                              }`}
                              style={active ? { borderColor: accent.css } : undefined}
                            >
                              <div className="flex h-10 w-full items-center justify-center rounded-lg bg-[#070709] text-[#F4F2ED]">
                                {st.id === 'stars' && (
                                  <svg viewBox="0 0 36 22" className="h-5 w-8">
                                    <line x1="6" y1="15" x2="18" y2="7" stroke={accent.css} strokeWidth="0.9" strokeOpacity="0.6" />
                                    <line x1="18" y1="7" x2="30" y2="13" stroke={accent.css} strokeWidth="0.9" strokeOpacity="0.6" />
                                    <circle cx="6" cy="15" r="1.5" fill="#F4F2ED" />
                                    <circle cx="18" cy="7" r="2" fill={accent.css} />
                                    <circle cx="30" cy="13" r="1.5" fill="#F4F2ED" />
                                  </svg>
                                )}
                                {st.id === 'lines' && (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="h-[1.5px] w-6 rounded bg-white/30" />
                                    <span className="h-[2px] w-7 rounded" style={{ backgroundColor: accent.css }} />
                                    <span className="h-[1.5px] w-5 rounded bg-white/30" />
                                  </div>
                                )}
                                {st.id === 'bigWords' && (
                                  <span className="font-display text-sm tracking-tight" style={{ color: accent.css }}>
                                    Aa
                                  </span>
                                )}
                                {st.id === 'lens' && (
                                  <div className="h-5 w-5 rounded-full border border-white/30 bg-white/[0.08]" />
                                )}
                                {st.id === 'depth3d' && (
                                  <div className="flex flex-col items-center gap-0.5" style={{ perspective: '40px' }}>
                                    <span className="h-[1px] w-3 rounded bg-white/25" />
                                    <span className="h-[1.5px] w-5 rounded bg-white/45" />
                                    <span className="h-[2px] w-7 rounded" style={{ backgroundColor: accent.css }} />
                                  </div>
                                )}
                              </div>
                              <span className="text-[10px] text-[#8E8A82]">{st.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                          Backdrop
                        </span>
                        <SegmentedPills<LyricsBackdrop>
                          value={lyrics.backdrop}
                          accent={accent.css}
                          onChange={(backdrop) => updateSection('lyrics', { backdrop })}
                          options={[
                            { id: 'black', label: 'Obsidian' },
                            { id: 'white', label: 'Ivory' },
                            { id: 'cover', label: 'Cover' },
                            { id: 'aura', label: 'Aura' },
                          ]}
                        />
                      </div>

                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                          Motion
                        </span>
                        <SegmentedPills<LyricsMotion>
                          value={lyrics.motion}
                          accent={accent.css}
                          onChange={(motion) => updateSection('lyrics', { motion })}
                          options={[
                            { id: 'words', label: 'Words' },
                            { id: 'backdrop', label: 'Backdrop' },
                            { id: 'standing', label: 'Still' },
                          ]}
                        />
                      </div>

                      <HairlineSlider
                        label="Scale"
                        value={lyrics.fontScale}
                        min={0.7}
                        max={1.6}
                        step={0.05}
                        accent={accent.css}
                        displayValue={`${lyrics.fontScale.toFixed(2)}x`}
                        onChange={(fontScale) => updateSection('lyrics', { fontScale })}
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <SettingRow label="Scatter">
                          <AtelierSwitch
                            checked={lyrics.scatter}
                            accent={accent.css}
                            onChange={(scatter) => updateSection('lyrics', { scatter })}
                          />
                        </SettingRow>
                        <SettingRow label="Tilt">
                          <AtelierSwitch
                            checked={lyrics.tilt}
                            accent={accent.css}
                            onChange={(tilt) => updateSection('lyrics', { tilt })}
                          />
                        </SettingRow>
                        <SettingRow label="Bulge">
                          <AtelierSwitch
                            checked={lyrics.bulge}
                            accent={accent.css}
                            onChange={(bulge) => updateSection('lyrics', { bulge })}
                          />
                        </SettingRow>
                        <SettingRow label="Cover Words">
                          <AtelierSwitch
                            checked={lyrics.coverInWords}
                            accent={accent.css}
                            onChange={(coverInWords) => updateSection('lyrics', { coverInWords })}
                          />
                        </SettingRow>
                        <SettingRow label="Wake Lock">
                          <AtelierSwitch
                            checked={lyrics.keepScreenOn}
                            accent={accent.css}
                            onChange={(keepScreenOn) => updateSection('lyrics', { keepScreenOn })}
                          />
                        </SettingRow>
                      </div>
                    </>
                  )}

                  {activeTab === 'desktop' && (
                    <>
                      <SettingRow label="Vinyl Turntable">
                        <AtelierSwitch
                          checked={desktop.turntableEnabled}
                          accent={accent.css}
                          onChange={(turntableEnabled) =>
                            updateSection('desktop', { turntableEnabled })
                          }
                        />
                      </SettingRow>
                      <HairlineSlider
                        label="Turntable Scale"
                        value={desktop.turntableSize}
                        min={0.65}
                        max={1.45}
                        step={0.05}
                        accent={accent.css}
                        displayValue={`${desktop.turntableSize.toFixed(2)}x`}
                        onChange={(turntableSize) => updateSection('desktop', { turntableSize })}
                      />
                      <HairlineSlider
                        label="Turntable Opacity"
                        value={desktop.turntableOpacity}
                        min={0.35}
                        max={1}
                        step={0.05}
                        accent={accent.css}
                        displayValue={`${Math.round(desktop.turntableOpacity * 100)}%`}
                        onChange={(turntableOpacity) =>
                          updateSection('desktop', { turntableOpacity })
                        }
                      />

                      <SettingRow label="Parallax Drift">
                        <AtelierSwitch
                          checked={desktop.wallpaperParallax}
                          accent={accent.css}
                          onChange={(wallpaperParallax) =>
                            updateSection('desktop', { wallpaperParallax })
                          }
                        />
                      </SettingRow>

                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                          Atmosphere Overlay
                        </span>
                        <SegmentedPills<WallpaperWeatherKind>
                          value={desktop.wallpaperWeather}
                          accent={accent.css}
                          onChange={(wallpaperWeather) =>
                            updateSection('desktop', { wallpaperWeather })
                          }
                          options={[
                            { id: 'none', label: 'None' },
                            { id: 'rain', label: 'Rain' },
                            { id: 'snow', label: 'Snow' },
                            { id: 'mist', label: 'Mist' },
                            { id: 'stars', label: 'Stars' },
                          ]}
                        />
                      </div>
                    </>
                  )}

                  {activeTab === 'utilities' && (
                    <>
                      <SettingRow label="Mechanical Key Sounds">
                        <AtelierSwitch
                          checked={utilities.keySounds}
                          accent={accent.css}
                          onChange={(keySounds) => {
                            updateSection('utilities', { keySounds });
                            pushToast(keySounds ? 'Key acoustics enabled' : 'Key acoustics muted');
                          }}
                        />
                      </SettingRow>

                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                          Switch Profile
                        </span>
                        <SegmentedPills<KeyProfileKind>
                          value={utilities.keyProfile}
                          accent={accent.css}
                          onChange={(keyProfile) => updateSection('utilities', { keyProfile })}
                          options={[
                            { id: 'tactile', label: 'Tactile' },
                            { id: 'office', label: 'Office' },
                            { id: 'thocky', label: 'Thocky' },
                            { id: 'typewriter', label: 'Typewriter' },
                          ]}
                        />
                      </div>

                      <HairlineSlider
                        label="Key Volume"
                        value={utilities.keyVolume}
                        min={0.05}
                        max={1}
                        step={0.05}
                        accent={accent.css}
                        displayValue={`${Math.round(utilities.keyVolume * 100)}%`}
                        onChange={(keyVolume) => updateSection('utilities', { keyVolume })}
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <SettingRow label="Key Upstroke">
                          <AtelierSwitch
                            checked={utilities.keyRelease}
                            accent={accent.css}
                            onChange={(keyRelease) => updateSection('utilities', { keyRelease })}
                          />
                        </SettingRow>
                        <SettingRow label="Typing Telemetry">
                          <AtelierSwitch
                            checked={utilities.buddyEnabled}
                            accent={accent.css}
                            onChange={(buddyEnabled) =>
                              updateSection('utilities', { buddyEnabled })
                            }
                          />
                        </SettingRow>
                        <SettingRow label="Mirror Widget">
                          <AtelierSwitch
                            checked={utilities.mirrorEnabled}
                            accent={accent.css}
                            onChange={(mirrorEnabled) =>
                              updateSection('utilities', { mirrorEnabled })
                            }
                          />
                        </SettingRow>
                        <button
                          type="button"
                          onClick={onOpenMixer}
                          className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs text-[#F4F2ED] hover:bg-white/[0.1]"
                        >
                          <span>Audio Mixer</span>
                          <SlidersHorizontal size={14} weight="light" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                          Performance Tier
                        </span>
                        <SegmentedPills<PerformanceModeKind>
                          value={utilities.performanceMode}
                          accent={accent.css}
                          onChange={(performanceMode) =>
                            updateSection('utilities', { performanceMode })
                          }
                          options={[
                            { id: 'high', label: 'High' },
                            { id: 'balanced', label: 'Balanced' },
                            { id: 'eco', label: 'Eco' },
                          ]}
                        />
                      </div>

                      {capabilities.supports_taskbar_styling && (
                        <div className="space-y-2 border-t border-white/[0.07] pt-3">
                          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8A82]">
                            Windows Taskbar
                          </span>
                          <SegmentedPills<TaskbarModeKind>
                            value={utilities.taskbarMode}
                            accent={accent.css}
                            onChange={(taskbarMode) => updateSection('utilities', { taskbarMode })}
                            options={[
                              { id: 'normal', label: 'Normal' },
                              { id: 'opaque', label: 'Opaque' },
                              { id: 'clear', label: 'Clear' },
                              { id: 'blur', label: 'Blur' },
                              { id: 'acrylic', label: 'Acrylic' },
                              { id: 'album', label: 'Album' },
                              { id: 'beat', label: 'Beat' },
                            ]}
                          />
                        </div>
                      )}

                      {capabilities.supports_volume_osd_hide && (
                        <SettingRow label="Suppress System Volume HUD">
                          <AtelierSwitch
                            checked={utilities.hideSystemVolume}
                            accent={accent.css}
                            onChange={(hideSystemVolume) =>
                              updateSection('utilities', { hideSystemVolume })
                            }
                          />
                        </SettingRow>
                      )}

                      <div className="space-y-2 border-t border-white/[0.07] pt-3">
                        <SettingRow label="Auto Update">
                          <AtelierSwitch
                            checked={utilities.autoUpdate}
                            accent={accent.css}
                            onChange={(autoUpdate) =>
                              updateSection('utilities', { autoUpdate })
                            }
                          />
                        </SettingRow>

                        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                          <span className="font-mono text-[11px] tabular-nums text-[#8E8A82]">
                            v{updateInfo?.current_version ?? (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '3.1.4')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={checkingUpdate || installingUpdate}
                              onClick={() => void handleCheckUpdates()}
                              className="rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1 text-[11px] text-[#F4F2ED] transition-colors hover:bg-white/[0.1] disabled:opacity-50"
                            >
                              {checkingUpdate ? 'Checking...' : 'Check'}
                            </button>
                            {updateInfo?.has_update && updateInfo.download_url && (
                              <button
                                type="button"
                                disabled={installingUpdate}
                                onClick={() => void handleInstallUpdate()}
                                className="rounded-full px-3 py-1 text-[11px] font-medium text-[#070709] transition-opacity hover:opacity-90 disabled:opacity-50"
                                style={{ backgroundColor: accent.css }}
                              >
                                {installingUpdate
                                  ? 'Installing...'
                                  : `Install v${updateInfo.latest_version}`}
                              </button>
                            )}
                          </div>
                        </div>

                        {updateProgress && installingUpdate && (
                          <div className="space-y-1 px-1">
                            <div className="flex items-center justify-between font-mono text-[10px] text-[#8E8A82]">
                              <span className="truncate">{updateProgress.message}</span>
                              <span>{updateProgress.progress}%</span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${Math.min(100, Math.max(0, updateProgress.progress))}%`,
                                  backgroundColor: accent.css,
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </BezelPanel>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
