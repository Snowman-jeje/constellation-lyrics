export type LyricsStyle = 'stars' | 'lines' | 'bigWords' | 'lens' | 'depth3d';
export type LyricsBackdrop = 'black' | 'white' | 'cover' | 'aura';
export type LyricsMotion = 'words' | 'backdrop' | 'standing';

export type WallpaperWeatherKind = 'none' | 'rain' | 'snow' | 'mist' | 'stars';
export type KeyProfileKind = 'tactile' | 'office' | 'thocky' | 'typewriter';
export type TaskbarModeKind = 'normal' | 'opaque' | 'clear' | 'blur' | 'acrylic' | 'album' | 'beat';
export type PerformanceModeKind = 'high' | 'balanced' | 'eco';
export type WindowRouteKind = 'main' | 'turntable';

export interface LyricsSettings {
  style: LyricsStyle;
  backdrop: LyricsBackdrop;
  motion: LyricsMotion;
  scatter: boolean;
  tilt: boolean;
  bulge: boolean;
  coverInWords: boolean;
  keepScreenOn: boolean;
  fontScale: number;
}

export interface DesktopSettings {
  turntableEnabled: boolean;
  turntableSize: number;
  turntableOpacity: number;
  wallpaperParallax: boolean;
  wallpaperParallaxAmount: number;
  wallpaperWeather: WallpaperWeatherKind;
}

export interface UtilitySettings {
  keySounds: boolean;
  keyProfile: KeyProfileKind;
  keyVolume: number;
  keyRelease: boolean;
  buddyEnabled: boolean;
  mirrorEnabled: boolean;
  taskbarMode: TaskbarModeKind;
  hideSystemVolume: boolean;
  performanceMode: PerformanceModeKind;
  autoUpdate: boolean;
}

export interface AppSettings {
  lyrics: LyricsSettings;
  desktop: DesktopSettings;
  utilities: UtilitySettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  lyrics: {
    style: 'stars',
    backdrop: 'aura',
    motion: 'words',
    scatter: true,
    tilt: true,
    bulge: true,
    coverInWords: false,
    keepScreenOn: false,
    fontScale: 1.0,
  },
  desktop: {
    turntableEnabled: false,
    turntableSize: 1.0,
    turntableOpacity: 0.94,
    wallpaperParallax: true,
    wallpaperParallaxAmount: 0.5,
    wallpaperWeather: 'none',
  },
  utilities: {
    keySounds: false,
    keyProfile: 'tactile',
    keyVolume: 0.55,
    keyRelease: true,
    buddyEnabled: false,
    mirrorEnabled: false,
    taskbarMode: 'normal',
    hideSystemVolume: false,
    performanceMode: 'balanced',
    autoUpdate: true,
  },
};

export interface BeatFrame {
  beat: number;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

export interface HardwareSnapshot {
  cpu_pct: number;
  ram_used_gb: number;
  ram_total_gb: number;
  net_rx_kbps: number;
  net_tx_kbps: number;
  battery_pct: number | null;
  charging: boolean;
}

export interface AudioSessionItem {
  id: string;
  name: string;
  volume: number;
  muted: boolean;
  peak: number;
}

export interface PlatformCapabilities {
  os: 'windows' | 'linux' | 'macos' | string;
  supports_taskbar_styling: boolean;
  supports_volume_osd_hide: boolean;
  supports_per_app_mixer: boolean;
  supports_global_key_hook: boolean;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface IslandNotesTasks {
  notes: string;
  tasks: TaskItem[];
}

export interface KeyPulseEvent {
  kind: 'letter' | 'space' | 'wide';
  down: boolean;
  wpm: number;
}

export interface SystemHudEvent {
  kind: 'volume' | 'brightness' | 'charging' | 'headphones';
  value: number;
  label: string;
}

export type BuddyMood = 'resting' | 'typing' | 'fast' | 'record' | 'celebrating';

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string;
  has_update: boolean;
  release_notes: string;
  asset_name: string | null;
  asset_size: number;
  download_url: string | null;
  html_url: string;
}

export interface UpdateProgressEvent {
  stage: 'checking' | 'downloading' | 'verifying' | 'installing' | 'error' | string;
  progress: number;
  message: string;
}
