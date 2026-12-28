import React, { useMemo, useState } from 'react';
import { AlertTriangle, RotateCw, ShieldAlert } from 'lucide-react';
import type { HardwareInfo, TweakItem } from '../types';

interface Props {
  hardware: HardwareInfo;
  tweaks: TweakItem[];
  isAdmin: boolean;
  onApplyIds: (ids: string[]) => void;
  onRevertIds: (ids: string[]) => void;
  onRelaunchAdmin: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

const BIOS_TWEAK_IDS = [
  'bios_vbs_hvci_off',
  'cpu_timer_bcd',
  'cpu_dpc_timer_resolution',
  'cpu_boost_aggressive',
  'cpu_min_state_100',
  'cpu_core_parking',
  'pcie_link_state',
  'sys_fast_startup_off',
];

function detectBiosGuide(hw: HardwareInfo) {
  const m = `${hw.motherboard.manufacturer} ${hw.motherboard.product}`.toLowerCase();
  const isMsi = m.includes('msi') || m.includes('micro-star');
  const isAsus = m.includes('asus');
  const isGigabyte = m.includes('gigabyte');
  const isAsrock = m.includes('asrock');
  const isIntel = hw.cpu.vendor === 'Intel';
  const isAmd = hw.cpu.vendor === 'AMD';
  const unlockedCpu = isIntel
    ? /\d{4,5}k[fs]?/i.test(hw.cpu.name)
    : isAmd;

  const vendorLabel = isMsi
    ? 'MSI Click BIOS'
    : isAsus
      ? 'ASUS UEFI BIOS'
      : isGigabyte
        ? 'Gigabyte UEFI'
        : isAsrock
          ? 'ASRock UEFI'
          : 'BIOS / UEFI';

  const items = [
    {
      name: isAmd ? 'EXPO / XMP (частота ОЗУ)' : 'XMP / Extreme Memory Profile',
      path: isMsi
        ? 'OC → Extreme Memory Profile (XMP) → Profile 1'
        : isAsus
          ? 'Ai Tweaker → Ai Overclock Tuner → XMP I / EXPO I'
          : isGigabyte
            ? 'Tweaker → Extreme Memory Profile → Profile 1'
            : 'OC / Memory → XMP / EXPO → Enabled (Profile 1)',
      effect: hw.ram.speedMhz && hw.ram.speedMhz < 3000
        ? `Сейчас ${hw.ram.speedMhz} МГц — похоже на базовый JEDEC. Включение XMP даст +5–15% к 1% Low FPS.`
        : `Сейчас ${hw.ram.speedMhz || 3200} МГц (${hw.ram.channelLabel || 'Dual Channel'}). Убедитесь, что активен Profile 1.`,
      recommended: 'Enabled (Profile 1)',
    },
    {
      name: 'Resizable BAR / Above 4G Decoding',
      path: isMsi
        ? 'Settings → Advanced → PCIe Subsystem → Above 4G Memory + Re-Size BAR'
        : isAsus
          ? 'Advanced → PCI Subsystem → Above 4G Decoding + Re-Size BAR'
          : 'Settings / IO Ports → Above 4G Decoding → Enabled, Re-Size BAR → Auto',
      effect: `Ускоряет прямой доступ ${hw.cpu.shortName} к видеопамяти ${hw.gpu.shortName} (${hw.gpu.vramGb || 6} ГБ VRAM).`,
      recommended: 'Enabled / Auto',
    },
    {
      name: unlockedCpu ? (isAmd ? 'Precision Boost Overdrive (PBO)' : 'Разгон множителя CPU и PL1/PL2') : 'Лимиты питания CPU (PL1 / PL2) и Turbo',
      path: isMsi
        ? 'OC → CPU Cooler Tuning → Tower Air / Water Cooler (снимает лимит мощности)'
        : isAsus
          ? 'Ai Tweaker → Precision Boost Overdrive / MultiCore Enhancement'
          : 'OC / Tweaker → Power Limit / PBO → Enhanced / Max',
      effect: unlockedCpu
        ? `${hw.cpu.shortName} поддерживает расширенный буст / PBO. Следите за температурами (< 85°C под нагрузкой).`
        : `${hw.cpu.shortName} имеет заблокированный множитель (non-K) на плате ${hw.motherboard.product || 'чипсета'}. Доступны снятие PL1/PL2 и стабильный Turbo Boost.`,
      recommended: unlockedCpu ? 'Auto / Enhanced' : 'Max PL1/PL2 (Turbo)',
    },
    {
      name: 'C-States и энергосбережение CPU',
      path: isMsi
        ? 'OC → CPU Features → Intel C-State → Disabled'
        : 'Advanced → CPU Configuration → CPU C-States → Disabled',
      effect: 'Снижает задержки переключения частот и стабилизирует минимальный FPS (на настольном ПК).',
      recommended: hw.isLaptop ? 'Auto (ноутбук)' : 'Disabled',
    },
    {
      name: 'Spread Spectrum / ErP Ready',
      path: isMsi
        ? 'OC → CPU BCLK Spread Spectrum → Disabled'
        : 'Advanced / Tweaker → Spread Spectrum → Disabled',
      effect: 'Фиксирует стабильную частоту шины BCLK 100.00 МГц без микро-колебаний.',
      recommended: 'Disabled',
    },
  ];

  return { vendorLabel, unlockedCpu, items };
}

export const BiosView: React.FC<Props> = ({
  hardware,
  tweaks,
  isAdmin,
  onApplyIds,
  onRevertIds,
  onRelaunchAdmin,
  onNotify,
}) => {
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [rebooting, setRebooting] = useState(false);

  const biosTweaks = useMemo(() => {
    const map = new Map(tweaks.map((t) => [t.id, t]));
    return BIOS_TWEAK_IDS.map((id) => map.get(id)).filter(Boolean) as TweakItem[];
  }, [tweaks]);

  const guide = useMemo(() => detectBiosGuide(hardware), [hardware]);

  const ramLow = (hardware.ram.speedMhz || 0) > 0 && (hardware.ram.speedMhz || 0) < 3000;

  const handleRebootBios = async () => {
    if (!isAdmin) {
      onRelaunchAdmin();
      return;
    }
    setRebooting(true);
    try {
      const res = await window.dinaco.rebootToBios();
      if (res.ok) onNotify('warning', res.message || 'Перезагрузка в BIOS/UEFI…');
      else onNotify('error', res.error || 'Не удалось перезагрузить в BIOS/UEFI');
    } finally {
      setRebooting(false);
      setConfirmReboot(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Warning Banner */}
      <section
        className="dinaco-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{
          borderColor: 'var(--status-warn-border)',
          background: 'color-mix(in srgb, var(--status-warn-bg) 55%, var(--bg-card))',
        }}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5"
            style={{ background: 'var(--status-warn-bg)', color: 'var(--status-warn)', border: '1px solid var(--status-warn-border)' }}
          >
            <AlertTriangle className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
              Осторожно: параметры уровня BIOS / UEFI и ядра Windows
            </h2>
            <p className="text-[12.5px] mt-1 leading-relaxed max-w-[68ch]" style={{ color: 'var(--text-secondary)' }}>
              Из Windows можно безопасно ускорить таймеры BCD, отключить VBS/HVCI и снять ограничения Turbo/PCIe.
              Частоту ОЗУ (XMP/EXPO), Re-Size BAR и множитель CPU нельзя безопасно перепрошить из ОС — для них ниже
              подготовлен точный чеклист под <strong>{guide.vendorLabel}</strong> и кнопка входа в UEFI.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!confirmReboot ? (
            <button
              type="button"
              onClick={() => (isAdmin ? setConfirmReboot(true) : onRelaunchAdmin())}
              className="btn-mac-secondary btn-sm"
              style={{ borderColor: 'var(--status-warn-border)', color: 'var(--status-warn)' }}
            >
              {isAdmin ? <RotateCw className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              <span>{isAdmin ? 'Перезагрузить в BIOS' : 'Нужны права Admin'}</span>
            </button>
          ) : (
            <>
              <button type="button" onClick={handleRebootBios} disabled={rebooting} className="btn-mac-primary btn-sm">
                {rebooting ? 'Перезагрузка…' : 'Подтвердить (3с)'}
              </button>
              <button type="button" onClick={() => setConfirmReboot(false)} className="btn-mac-ghost btn-sm">
                Отмена
              </button>
            </>
          )}
        </div>
      </section>

      {/* Firmware & Hardware Diagnostics Strip */}
      <section className="telemetry-strip">
        <div className="telemetry-cell cursor-default">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Плата / BIOS</div>
          <div className="text-[14px] font-bold mt-1 truncate" style={{ color: 'var(--text-primary)' }}>
            {hardware.motherboard.product || 'UEFI'}
          </div>
          <div className="text-[11px] tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {guide.vendorLabel} · {hardware.motherboard.biosVersion || '—'}
          </div>
        </div>

        <div className="telemetry-cell cursor-default">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Частота ОЗУ</div>
          <div className="text-[16px] font-bold tabular mt-1" style={{ color: ramLow ? 'var(--status-warn)' : 'var(--status-ok)' }}>
            {hardware.ram.speedMhz ? `${hardware.ram.speedMhz} МГц` : '—'}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {ramLow ? 'Вероятно выключен XMP' : `${hardware.ram.channelLabel || 'Dual Channel'}`}
          </div>
        </div>

        <div className="telemetry-cell cursor-default">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Разгон CPU</div>
          <div className="text-[14.5px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
            {guide.unlockedCpu ? 'Поддерживается' : 'Turbo + PL1/PL2'}
          </div>
          <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {hardware.cpu.shortName}
          </div>
        </div>

        <div className="telemetry-cell cursor-default">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>VBS (Изоляция)</div>
          <div className="text-[16px] font-bold mt-1" style={{ color: hardware.flags?.vbsEnabled ? 'var(--status-warn)' : 'var(--status-ok)' }}>
            {hardware.flags?.vbsEnabled ? 'Активна' : 'Отключена'}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {hardware.flags?.vbsEnabled ? 'Отнимает часть FPS' : 'Оптимально для игр'}
          </div>
        </div>
      </section>

      {/* Executable Windows / BCD / Firmware Tweaks */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Применяется напрямую из Windows (BCD, питание и ядро)
          </h3>
          <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Все параметры обратимы
          </span>
        </div>

        <div className="inset-list">
          {biosTweaks.map((t) => (
            <div key={t.id} className="inset-row">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t.title}
                  </span>
                  {t.risk === 'advanced' && <span className="status-badge warn">Осторожно</span>}
                  {t.requiresReboot && <span className="status-badge muted">Перезагрузка</span>}
                </div>
                <p className="text-[12px] leading-relaxed max-w-[70ch]" style={{ color: 'var(--text-muted)' }}>
                  {t.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => (t.applied ? onRevertIds([t.id]) : onApplyIds([t.id]))}
                className={`mac-toggle shrink-0 ${t.applied ? 'is-on' : ''}`}
                title={t.applied ? 'Отключить' : 'Включить'}
              >
                <span className="mac-toggle-thumb" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Vendor-Specific BIOS/UEFI Checklist */}
      <section className="space-y-2.5">
        <h3 className="text-[13.5px] font-semibold px-1" style={{ color: 'var(--text-primary)' }}>
          Что включить вручную в {guide.vendorLabel}
        </h3>
        <div className="inset-list">
          {guide.items.map((item) => (
            <div key={item.name} className="inset-row flex-col sm:flex-row sm:items-center items-start gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {item.name}
                </div>
                <div className="text-[11.5px]" style={{ fontFamily: '"JetBrains Mono", Consolas, monospace', color: 'var(--accent-text)' }}>
                  {item.path}
                </div>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {item.effect}
                </p>
              </div>
              <span className="status-badge active shrink-0">{item.recommended}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
