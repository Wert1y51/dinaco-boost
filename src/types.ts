export type NavSection = 'dashboard' | 'boosts' | 'games' | 'system' | 'bios' | 'settings';

export interface BoostPreset {
  id: string;
  title: string;
  subtitle: string;
  accent: 'teal' | 'sky' | 'emerald' | 'amber';
  tag: string;
  tweakIds: string[];
}

export interface ScanProgress {
  step: string;
  percent: number;
  label: string;
  detail: string;
}

export interface HardwareInfo {
  os: {
    caption: string;
    version: string;
    build: string;
    isWin11: boolean;
  };
  cpu: {
    name: string;
    shortName: string;
    vendor: 'Intel' | 'AMD' | 'Other';
    cores: number;
    threads: number;
    maxClockGhz: number | null;
    l2CacheMb?: number | null;
    l3CacheMb?: number | null;
  };
  gpu: {
    name: string;
    shortName: string;
    vendor: 'NVIDIA' | 'AMD' | 'Intel' | 'Other';
    vramGb: number;
    driverVersion: string;
    driverDate?: string;
  };
  display?: {
    width: number;
    height: number;
    refreshHz: number;
  };
  ram: {
    totalGb: number;
    sticks: number;
    speedMhz: number | null;
    manufacturer?: string;
    channelLabel?: string;
  };
  storage: {
    primaryName: string;
    mediaType: string;
    busType: string;
    healthStatus?: string;
    totalGb: number;
    freeGb: number;
    hasSsd: boolean;
    hasNvme: boolean;
    disks: Array<{ FriendlyName: string; MediaType: string; BusType: string; HealthStatus?: string; SizeGb: number }>;
    volumes?: Array<{ DeviceID: string; TotalGb: number; FreeGb: number }>;
  };
  motherboard: {
    manufacturer: string;
    product: string;
    biosVersion: string;
  };
  network: {
    primaryName: string;
    adapterAlias: string;
    linkSpeed: string;
    vpnCount: number;
    vpnNames: string[];
  };
  flags?: {
    vbsEnabled: boolean;
    hagsEnabled: boolean;
    gameModeEnabled: boolean;
  };
  isLaptop: boolean;
  powerPlanLabel: string;
}

export interface CategoryMeta {
  id: string;
  label: string;
  short: string;
  description: string;
}

export interface TweakItem {
  id: string;
  category: string;
  title: string;
  description: string;
  technicalDetail: string;
  impact: 'critical' | 'high' | 'medium';
  risk: 'safe' | 'moderate' | 'advanced';
  requiresAdmin: boolean;
  requiresReboot: boolean;
  recommended: boolean;
  priority: number;
  hardwareReason: string;
  applied: boolean;
}

export interface SmartInsight {
  id: string;
  badge: string;
  title: string;
  summary: string;
  accent: 'azure' | 'cobalt' | 'emerald' | 'amber';
  tweakIds: string[];
  pendingCount: number;
  impactLabel: string;
}

export interface JunkItem {
  id: string;
  title: string;
  description: string;
  path: string;
  sizeMb: number;
  files: number;
  safe: boolean;
}

export interface StartupItem {
  name: string;
  command: string;
  scope: 'HKCU' | 'HKLM';
  enabled: boolean;
  impact: 'high' | 'medium';
}

export interface GameTip {
  setting: string;
  value: string;
  note: string;
}

export interface GameItem {
  id: string;
  name: string;
  genre: string;
  engine: string;
  accentColor: string;
  installed: boolean;
  source: string | null;
  iconKey?: string | null;
  iconDataUrl?: string | null;
  exePath: string | null;
  exeName: string;
  launchExe?: string | null;
  launchUri: string | null;
  launchOptions: string;
  fpsGainEstimate: string;
  recommendedSystemTweaks: string[];
  inGameRecommendations: GameTip[];
  isCustom?: boolean;
  optimizations: {
    gpuHighPerf: boolean;
    disableFso: boolean;
    highPriorityIfeo: boolean;
  };
}

export interface ScanResult {
  scannedAt: string;
  isAdmin: boolean;
  hardware: HardwareInfo;
  categories: CategoryMeta[];
  presets: BoostPreset[];
  tweaks: TweakItem[];
  scores: {
    overall: number;
    potential: number;
    byCategory: Record<string, { score: number; applied: number; total: number }>;
  };
  insights: SmartInsight[];
  junk: {
    items: JunkItem[];
    totalMb: number;
  };
  startup: StartupItem[];
  games: GameItem[];
  stats: {
    totalTweaks: number;
    appliedTweaks: number;
    recommendedPending: number;
    installedGames: number;
    junkMb: number;
  };
}

export interface TweakProgressEvent {
  index: number;
  total: number;
  tweakId: string;
  title: string;
  status: 'running' | 'success' | 'skipped_admin' | 'error';
  durationMs?: number;
  message?: string;
}

export interface ExecutionSummary {
  ok: boolean;
  mode: 'apply' | 'revert';
  appliedCount: number;
  skippedAdminCount: number;
  errorCount: number;
  rebootRecommended: boolean;
  results: Array<{
    tweakId: string;
    title: string;
    status: 'success' | 'skipped_admin' | 'error';
    durationMs: number;
    message: string;
  }>;
}

export interface TelemetrySnapshot {
  timestamp: number;
  cpuPercent: number;
  ram: {
    totalGb: number;
    usedGb: number;
    freeGb: number;
    percent: number;
  };
  gpu: {
    utilization: number | null;
    temperature: number | null;
    vramUsedMb: number | null;
    vramTotalMb: number | null;
    powerW: number | null;
  } | null;
  ping: {
    cloudflareMs: number | null;
    googleMs: number | null;
  };
  uptimeHours: number;
  processes: Array<{
    pid: number;
    name: string;
    ramMb: number;
    cpuSec: number;
    detail: string;
    protected: boolean;
  }> | null;
}

export interface ServerPingResult {
  id: string;
  region: string;
  detail: string;
  host: string;
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPct: number;
}

export interface UpdateInfo {
  ok: boolean;
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseName?: string | null;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl: string | null;
  publishedAt?: string | null;
  error?: string;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  action: 'apply' | 'revert' | 'restore_point' | 'clean';
  tweakId: string | null;
  title: string;
  category: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

declare global {
  interface Window {
    dinaco: {
      minimize: () => Promise<void>;
      toggleMaximize: () => Promise<boolean>;
      close: () => Promise<void>;
      isMaximized: () => Promise<boolean>;
      onMaximized: (cb: (val: boolean) => void) => () => void;
      getAdminStatus: () => Promise<{ isAdmin: boolean }>;
      relaunchAsAdmin: () => Promise<{ ok: boolean; canceled?: boolean }>;
      openExternal: (url: string) => Promise<void>;
      scanSystem: () => Promise<ScanResult>;
      onScanProgress: (cb: (data: ScanProgress) => void) => () => void;
      applyTweaks: (ids: string[]) => Promise<any>;
      revertTweaks: (ids: string[]) => Promise<any>;
      revertAllTweaks: () => Promise<any>;
      onTweakProgress: (cb: (data: TweakProgressEvent) => void) => () => void;
      getHistory: () => Promise<HistoryEntry[]>;
      exportProfile: (data: { tweakIds: string[] }) => Promise<any>;
      importProfile: () => Promise<any>;
      createRestorePoint: (desc?: string) => Promise<{ ok: boolean; needsAdmin?: boolean; message: string }>;
      cleanJunk: (targetIds: string[]) => Promise<{ ok: boolean; freedMb: number; deletedFiles: number; junk: ScanResult['junk'] }>;
      toggleStartup: (item: StartupItem, enabled: boolean) => Promise<{ ok: boolean; error?: string; startup: StartupItem[] }>;
      trimRam: () => Promise<{ ok: boolean; freedMb: number }>;
      optimizeGame: (payload: { exePath: string | null; exeName: string; gpuHighPerf: boolean; disableFso: boolean; highPriorityIfeo: boolean }) => Promise<any>;
      revertGame: (payload: { exePath: string | null; exeName: string }) => Promise<any>;
      pickGameExe: () => Promise<{ ok: boolean; canceled?: boolean; exePath?: string }>;
      addCustomGame: (entry: { name: string; exePath: string; genre?: string }) => Promise<{ ok: boolean; games: GameItem[] }>;
      boostAndLaunch: (payload: { exePath: string | null; launchExe?: string | null; launchUri: string | null }) => Promise<{ ok: boolean; ramFreedMb: number; message: string }>;
      getTelemetry: (includeProcesses?: boolean) => Promise<TelemetrySnapshot>;
      pingServers: () => Promise<ServerPingResult[]>;
      toggleGameFocus: (enable: boolean) => Promise<{ ok: boolean; active: boolean; ramFreedMb: number; dnsFlushed?: boolean }>;
      killProcess: (pid: number) => Promise<{ ok: boolean; error?: string }>;
      getAppVersion: () => Promise<string>;
      checkForUpdates: () => Promise<UpdateInfo>;
      installUpdate: (downloadUrl: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
      rebootToBios: () => Promise<{ ok: boolean; needsAdmin?: boolean; message?: string; error?: string }>;
    };
  }
}
