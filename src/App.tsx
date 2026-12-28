import React, { useEffect, useState, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';
import { SilkWavesCanvas, THEME_CATALOG, type DinacoTheme } from './components/SilkWavesCanvas';
import { Sidebar } from './components/Sidebar';
import { WorkspaceHeader } from './components/WorkspaceHeader';
import { CommandPalette } from './components/CommandPalette';
import { ScanOverlay } from './components/ScanOverlay';
import { ExecutionModal } from './components/ExecutionModal';
import { DashboardView } from './views/DashboardView';
import { BoostsView } from './views/BoostsView';
import { GamesView } from './views/GamesView';
import { SystemView, type SystemSubTab } from './views/SystemView';
import { BiosView } from './views/BiosView';
import { SettingsView } from './views/SettingsView';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import type {
  NavSection,
  ScanProgress,
  ScanResult,
  TweakProgressEvent,
  ExecutionSummary,
  TelemetrySnapshot,
  HistoryEntry,
  ToastMessage,
  GameItem,
  StartupItem,
  BoostPreset,
  UpdateInfo,
} from './types';

const VALID_THEMES = new Set<string>(THEME_CATALOG.map((t) => t.id));

export default function App() {
  const [nav, setNav] = useState<NavSection>('dashboard');
  const [sysSubTab, setSysSubTab] = useState<SystemSubTab>('cleaner');
  const [theme, setTheme] = useState<DinacoTheme>(() => {
    const saved = localStorage.getItem('dinaco_theme_v4');
    return saved && VALID_THEMES.has(saved) ? (saved as DinacoTheme) : 'liquid';
  });
  const [smoothScroll, setSmoothScroll] = useState<boolean>(() => localStorage.getItem('dinaco_smooth') !== '0');
  const [perfMode, setPerfMode] = useState<boolean>(() => localStorage.getItem('dinaco_perf') === '1');

  const [scan, setScan] = useState<ScanResult | null>(null);
  const [isScanning, setIsScanning] = useState(true);
  const [scanProgress, setScanProgress] = useState<ScanProgress>({
    step: 'init',
    percent: 6,
    label: 'Подготовка сканирования…',
    detail: '',
  });

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [historyCpu, setHistoryCpu] = useState<number[]>([0]);
  const [historyRam, setHistoryRam] = useState<number[]>([0]);
  const [historyGpu, setHistoryGpu] = useState<number[]>([0]);
  const [historyPing, setHistoryPing] = useState<number[]>([0]);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [execOpen, setExecOpen] = useState(false);
  const [execMode, setExecMode] = useState<'apply' | 'revert'>('apply');
  const [execTotal, setExecTotal] = useState(0);
  const [execEvents, setExecEvents] = useState<TweakProgressEvent[]>([]);
  const [execSummary, setExecSummary] = useState<ExecutionSummary | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [gameFocus, setGameFocus] = useState(false);
  const [gameFocusBusy, setGameFocusBusy] = useState(false);
  const [appVersion, setAppVersion] = useState('1.2.0');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<NavSection>('dashboard');
  const sysTabRef = useRef<SystemSubTab>('cleaner');
  navRef.current = nav;
  sysTabRef.current = sysSubTab;

  useSmoothScroll(mainScrollRef, smoothScroll && !perfMode && !!scan);

  useEffect(() => {
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [nav]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('dinaco_theme_v4', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('dinaco_smooth', smoothScroll ? '1' : '0');
  }, [smoothScroll]);

  useEffect(() => {
    if (perfMode) document.documentElement.setAttribute('data-perf', 'true');
    else document.documentElement.removeAttribute('data-perf');
    localStorage.setItem('dinaco_perf', perfMode ? '1' : '0');
  }, [perfMode]);

  // Global keyboard shortcuts: Ctrl+K (command palette), Ctrl+1..5 (tabs)
  useEffect(() => {
    const NAV_KEYS: Record<string, NavSection> = {
      '1': 'dashboard',
      '2': 'boosts',
      '3': 'games',
      '4': 'system',
      '5': 'bios',
      '6': 'settings',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && NAV_KEYS[e.key]) {
        e.preventDefault();
        setNav(NAV_KEYS[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const loadHistory = useCallback(async () => {
    try { setHistory((await window.dinaco.getHistory()) || []); } catch {}
  }, []);

  const runScan = useCallback(async () => {
    setIsScanning(true);
    setScanProgress({ step: 'init', percent: 6, label: 'Инициализация…', detail: '' });
    try {
      const data = await window.dinaco.scanSystem();
      setScan(data);
      await loadHistory();
      setTimeout(() => setIsScanning(false), 260);
    } catch (err: any) {
      setIsScanning(false);
      notify('error', `Ошибка сканирования: ${err?.message || 'неизвестно'}`);
    }
  }, [loadHistory, notify]);

  useEffect(() => {
    const offScan = window.dinaco?.onScanProgress?.((p) => setScanProgress(p));
    const offTweak = window.dinaco?.onTweakProgress?.((ev) => setExecEvents((prev) => [...prev, ev]));
    runScan();
    window.dinaco?.getAppVersion?.().then((v) => { if (v) setAppVersion(v); }).catch(() => {});
    // Silent background update check on startup
    const updTimer = setTimeout(() => {
      window.dinaco?.checkForUpdates?.().then((info) => {
        if (!info) return;
        setUpdateInfo(info);
        if (info.hasUpdate) {
          notify('info', `Доступно обновление Dinaco Boost v${info.latestVersion}`);
        }
      }).catch(() => {});
    }, 3500);
    return () => { offScan?.(); offTweak?.(); clearTimeout(updTimer); };
  }, [runScan, notify]);

  useEffect(() => {
    if (!scan) return;
    let alive = true;
    const poll = async () => {
      try {
        const needProcs = navRef.current === 'system' && sysTabRef.current === 'monitor';
        const snap = await window.dinaco.getTelemetry(needProcs);
        if (!alive) return;
        setTelemetry(snap);
        setHistoryCpu((p) => [...p.slice(-23), snap.cpuPercent]);
        setHistoryRam((p) => [...p.slice(-23), snap.ram.percent]);
        setHistoryGpu((p) => [...p.slice(-23), snap.gpu?.utilization ?? 0]);
        if (snap.ping.cloudflareMs !== null) setHistoryPing((p) => [...p.slice(-23), snap.ping.cloudflareMs!]);
      } catch {}
    };
    poll();
    const timer = setInterval(poll, 2200);
    return () => { alive = false; clearInterval(timer); };
  }, [scan]);

  const applyTweakBatch = useCallback(async (ids: string[]) => {
    if (!ids.length) {
      notify('info', 'Все выбранные оптимизации уже применены');
      return;
    }
    setExecMode('apply');
    setExecTotal(ids.length);
    setExecEvents([]);
    setExecSummary(null);
    setExecOpen(true);
    try {
      const res = await window.dinaco.applyTweaks(ids);
      setExecSummary({ ...res, mode: 'apply' });
      if (res.updated) {
        setScan((prev) =>
          prev ? { ...prev, tweaks: res.updated.tweaks, scores: res.updated.scores, insights: res.updated.insights, stats: { ...prev.stats, ...res.updated.statsUpdate } } : prev
        );
      }
      await loadHistory();
    } catch (err: any) {
      setExecOpen(false);
      notify('error', `Ошибка применения: ${err?.message || 'неизвестно'}`);
    }
  }, [loadHistory, notify]);

  const revertTweakBatch = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    setExecMode('revert');
    setExecTotal(ids.length);
    setExecEvents([]);
    setExecSummary(null);
    setExecOpen(true);
    try {
      const res = await window.dinaco.revertTweaks(ids);
      setExecSummary({ ...res, mode: 'revert' });
      if (res.updated) {
        setScan((prev) =>
          prev ? { ...prev, tweaks: res.updated.tweaks, scores: res.updated.scores, insights: res.updated.insights, stats: { ...prev.stats, ...res.updated.statsUpdate } } : prev
        );
      }
      await loadHistory();
    } catch (err: any) {
      setExecOpen(false);
      notify('error', `Ошибка отката: ${err?.message || 'неизвестно'}`);
    }
  }, [loadHistory, notify]);

  const handleApplyPreset = (preset: BoostPreset) => {
    if (!scan) return;
    const todo = preset.tweakIds.filter((id) => !scan.tweaks.find((t) => t.id === id)?.applied);
    applyTweakBatch(todo);
  };

  const handleRelaunchAdmin = async () => {
    notify('info', 'Запрос прав администратора Windows…');
    const res = await window.dinaco.relaunchAsAdmin();
    if (res && res.canceled) {
      notify('info', 'Запуск от имени администратора отменён');
    }
  };

  const handleToggleGameFocus = useCallback(async () => {
    setGameFocusBusy(true);
    try {
      const next = !gameFocus;
      const res = await window.dinaco.toggleGameFocus(next);
      setGameFocus(!!res.active);
      if (res.active) {
        notify('success', `Игровой режим включён · ОЗУ очищена (~${res.ramFreedMb} МБ), DNS сброшен`);
      } else {
        notify('info', 'Игровой режим выключен · прежний план питания восстановлен');
      }
    } catch {
      notify('error', 'Не удалось переключить игровой режим');
    } finally {
      setGameFocusBusy(false);
    }
  }, [gameFocus, notify]);

  return (
    <>
      <SilkWavesCanvas theme={theme} perfMode={perfMode} />

      <AnimatePresence>
        {isScanning && <ScanOverlay progress={scanProgress} />}
      </AnimatePresence>

      {scan && (
        <div className="app-shell">
          <Sidebar
            active={nav}
            onChange={setNav}
            pendingCount={scan.stats.recommendedPending}
            onRescan={runScan}
            isScanning={isScanning}
            telemetry={telemetry}
            onJumpSystem={(sub) => {
              setSysSubTab(sub);
              setNav('system');
            }}
          />

          <div className="workspace">
            <WorkspaceHeader
              active={nav}
              isAdmin={scan.isAdmin}
              onRelaunchAdmin={handleRelaunchAdmin}
              theme={theme}
              onThemeChange={setTheme}
              gameFocus={gameFocus}
              gameFocusBusy={gameFocusBusy}
              onToggleGameFocus={handleToggleGameFocus}
              onOpenPalette={() => setPaletteOpen(true)}
            />

            <main ref={mainScrollRef} className="flex-1 min-h-0 overflow-y-auto scroller px-7 py-6">
              <div className="max-w-[1100px] mx-auto">
                <motion.div
                  key={nav}
                  initial={perfMode ? false : { opacity: 0, y: 10, scale: 0.992 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: perfMode ? 0 : 0.22, ease: [0.23, 1, 0.32, 1] }}
                >
                  {nav === 'dashboard' && (
                    <DashboardView
                      scan={scan}
                      telemetry={telemetry}
                      onSmartBoost={() => {
                        const todo = scan.tweaks.filter((t) => t.recommended && !t.applied).map((t) => t.id);
                        if (todo.length === 0) runScan();
                        else applyTweakBatch(todo);
                      }}
                      onApplyIds={(ids) => applyTweakBatch(ids.filter((id) => !scan.tweaks.find((t) => t.id === id)?.applied))}
                      onNavigate={setNav}
                      onOpenSystemTab={(sub) => {
                        setSysSubTab(sub);
                        setNav('system');
                      }}
                    />
                  )}
                  {nav === 'boosts' && (
                    <BoostsView
                      presets={scan.presets || []}
                      tweaks={scan.tweaks}
                      isAdmin={scan.isAdmin}
                      onApplyIds={applyTweakBatch}
                      onRevertIds={revertTweakBatch}
                      onApplyPreset={handleApplyPreset}
                    />
                  )}
                  {nav === 'games' && (
                    <GamesView
                      games={scan.games}
                      onOptimizeGame={async (payload) => {
                        const res = await window.dinaco.optimizeGame(payload);
                        if (res.games) setScan((prev) => (prev ? { ...prev, games: res.games } : prev));
                        notify(res.ifeoAdminWarn ? 'warning' : 'success', res.message || 'Готово');
                      }}
                      onRevertGame={async (payload) => {
                        const res = await window.dinaco.revertGame(payload);
                        if (res.games) setScan((prev) => (prev ? { ...prev, games: res.games } : prev));
                        notify('info', 'Оптимизации игры сброшены');
                      }}
                      onBoostLaunch={async (game: GameItem) => {
                        const res = await window.dinaco.boostAndLaunch({ exePath: game.exePath, launchExe: game.launchExe, launchUri: game.launchUri });
                        notify(res.ok ? 'success' : 'warning', res.message);
                      }}
                      onAddCustomGame={async () => {
                        const pick = await window.dinaco.pickGameExe();
                        if (!pick.ok || !pick.exePath) return;
                        const name = pick.exePath.split(/[\\/]/).pop()?.replace(/\.exe$/i, '') || 'Игра';
                        const res = await window.dinaco.addCustomGame({ name, exePath: pick.exePath });
                        if (res.games) {
                          setScan((prev) =>
                            prev ? { ...prev, games: res.games, stats: { ...prev.stats, installedGames: res.games.filter((g) => g.installed).length } } : prev
                          );
                          notify('success', `Добавлена игра: ${name}`);
                        }
                      }}
                      onOptimizeAllGames={async () => {
                        let okCnt = 0;
                        let warnAdmin = false;
                        let latestGames = scan.games;
                        for (const g of scan.games) {
                          if (!g.exePath) continue;
                          const res = await window.dinaco.optimizeGame({
                            exePath: g.exePath,
                            exeName: g.exeName,
                            gpuHighPerf: true,
                            disableFso: true,
                            highPriorityIfeo: true,
                          });
                          if (res.games) latestGames = res.games;
                          if (res.ok) okCnt++;
                          if (res.ifeoAdminWarn) warnAdmin = true;
                        }
                        setScan((prev) => (prev ? { ...prev, games: latestGames } : prev));
                        notify(warnAdmin ? 'warning' : 'success', `Оптимизировано игр: ${okCnt}${warnAdmin ? ' (для приоритета CPU нужны права Admin)' : ''}`);
                      }}
                      onApplyRecommendedTweaks={(ids) => applyTweakBatch(ids.filter((id) => !scan.tweaks.find((t) => t.id === id)?.applied))}
                      onNotify={notify}
                    />
                  )}
                  {nav === 'system' && (
                    <SystemView
                      subTab={sysSubTab}
                      onSubTabChange={setSysSubTab}
                      junk={scan.junk}
                      startup={scan.startup}
                      telemetry={telemetry}
                      hardware={scan.hardware}
                      historyCpu={historyCpu}
                      historyRam={historyRam}
                      historyGpu={historyGpu}
                      historyPing={historyPing}
                      onCleanJunk={async (targetIds) => {
                        const res = await window.dinaco.cleanJunk(targetIds);
                        setScan((prev) => (prev ? { ...prev, junk: res.junk, stats: { ...prev.stats, junkMb: res.junk.totalMb } } : prev));
                        await loadHistory();
                        notify('success', `Очищено ${res.freedMb} МБ (${res.deletedFiles} файлов)`);
                      }}
                      onToggleStartup={async (item: StartupItem, enabled: boolean) => {
                        const res = await window.dinaco.toggleStartup(item, enabled);
                        if (res.startup) setScan((prev) => (prev ? { ...prev, startup: res.startup } : prev));
                        notify(res.ok ? 'success' : 'error', res.ok ? `${item.name} ${enabled ? 'включён' : 'отключён'}` : res.error || 'Ошибка');
                      }}
                      onTrimRam={async () => {
                        const res = await window.dinaco.trimRam();
                        notify('success', `ОЗУ очищена — освобождено ~${res.freedMb} МБ`);
                      }}
                      onKillProcess={async (pid, name) => {
                        const res = await window.dinaco.killProcess(pid);
                        if (res.ok) {
                          notify('success', `Процесс ${name} завершён`);
                          setTelemetry(await window.dinaco.getTelemetry(true));
                        } else {
                          notify('error', res.error || 'Не удалось завершить процесс');
                        }
                      }}
                    />
                  )}
                  {nav === 'bios' && (
                    <BiosView
                      hardware={scan.hardware}
                      tweaks={scan.tweaks}
                      isAdmin={scan.isAdmin}
                      onApplyIds={applyTweakBatch}
                      onRevertIds={revertTweakBatch}
                      onRelaunchAdmin={handleRelaunchAdmin}
                      onNotify={notify}
                    />
                  )}
                  {nav === 'settings' && (
                    <SettingsView
                      isAdmin={scan.isAdmin}
                      history={history}
                      tweaks={scan.tweaks}
                      theme={theme}
                      onThemeChange={setTheme}
                      smoothScroll={smoothScroll}
                      onToggleSmoothScroll={() => setSmoothScroll((v) => !v)}
                      perfMode={perfMode}
                      onTogglePerfMode={() => setPerfMode((v) => !v)}
                      updateInfo={updateInfo}
                      appVersion={appVersion}
                      onCheckUpdates={async () => {
                        const info = await window.dinaco.checkForUpdates();
                        setUpdateInfo(info);
                        if (info.hasUpdate) notify('info', `Доступно обновление v${info.latestVersion}`);
                        else if (info.ok) notify('success', `Установлена актуальная версия v${info.currentVersion}`);
                        else notify('error', info.error || 'Не удалось проверить обновления');
                      }}
                      onInstallUpdate={async (url) => {
                        const res = await window.dinaco.installUpdate(url);
                        if (res.ok) notify('success', res.message || 'Перезапуск для установки обновления…');
                        else notify('error', res.error || 'Ошибка обновления');
                      }}
                      onCreateRestorePoint={async () => {
                        const res = await window.dinaco.createRestorePoint('Dinaco Boost Backup');
                        if (res.ok) await loadHistory();
                        notify(res.ok ? 'success' : 'error', res.message);
                      }}
                      onRevertAll={() => {
                        const ids = scan.tweaks.filter((t) => t.applied).map((t) => t.id);
                        if (!ids.length) { notify('info', 'Нет активных твиков для отката'); return; }
                        revertTweakBatch(ids);
                      }}
                      onRevertOne={(id) => revertTweakBatch([id])}
                      onExportProfile={async () => {
                        const ids = scan.tweaks.filter((t) => t.applied).map((t) => t.id);
                        const res = await window.dinaco.exportProfile({ tweakIds: ids });
                        if (res.ok) notify('success', `Профиль сохранён (${ids.length} твиков)`);
                      }}
                      onImportProfile={async () => {
                        const res = await window.dinaco.importProfile();
                        if (res.ok && Array.isArray(res.tweakIds) && res.tweakIds.length > 0) applyTweakBatch(res.tweakIds);
                        else if (res.error) notify('error', res.error);
                      }}
                      onRelaunchAdmin={handleRelaunchAdmin}
                    />
                  )}
                </motion.div>
              </div>
            </main>
          </div>
        </div>
      )}

      <ExecutionModal
        open={execOpen}
        mode={execMode}
        events={execEvents}
        summary={execSummary}
        total={execTotal}
        onClose={() => setExecOpen(false)}
        onRelaunchAdmin={handleRelaunchAdmin}
      />

      {scan && (
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          nav={nav}
          onNavigate={(section, sub) => {
            setNav(section);
            if (sub) setSysSubTab(sub);
          }}
          games={scan.games}
          onLaunchGame={async (game) => {
            const res = await window.dinaco.boostAndLaunch({ exePath: game.exePath, launchExe: game.launchExe, launchUri: game.launchUri });
            notify(res.ok ? 'success' : 'warning', res.message);
          }}
          tweaks={scan.tweaks}
          onToggleTweak={(tw) => (tw.applied ? revertTweakBatch([tw.id]) : applyTweakBatch([tw.id]))}
          gameFocus={gameFocus}
          onToggleGameFocus={handleToggleGameFocus}
          onTrimRam={async () => {
            const res = await window.dinaco.trimRam();
            notify('success', `ОЗУ очищена — освобождено ~${res.freedMb} МБ`);
          }}
          onRescan={runScan}
          theme={theme}
          onThemeChange={setTheme}
        />
      )}

      <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 20, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.95 }}
              className="pointer-events-auto dinaco-modal-dialog px-4 py-2.5 flex items-center gap-2.5 text-[12.5px] font-medium"
              style={{ color: 'var(--text-primary)' }}
            >
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--status-ok)' }} />}
              {t.type === 'error' && <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--status-err)' }} />}
              {t.type === 'warning' && <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: 'var(--status-warn)' }} />}
              {t.type === 'info' && <Info className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
