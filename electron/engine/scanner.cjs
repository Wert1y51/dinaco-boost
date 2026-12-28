const os = require('os');
const path = require('path');
const fs = require('fs');
const { runPSJson, isAdmin, normalizeArray } = require('./psRunner.cjs');
const { CATEGORY_META, TWEAKS, BOOST_PRESETS, getPublicTweakMeta } = require('./tweaksCatalog.cjs');
const { discoverGames } = require('./gameOptimizer.cjs');
const { getDirSize, getDisabledStartup, JUNK_TARGETS } = require('./tweakEngine.cjs');

function shortenCpuName(name) {
  return String(name || 'Процессор')
    .replace(/\(R\)|\(TM\)|CPU|@.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectGpuVendor(name) {
  const s = String(name || '').toLowerCase();
  if (s.includes('nvidia') || s.includes('geforce') || s.includes('rtx') || s.includes('gtx')) return 'NVIDIA';
  if (s.includes('amd') || s.includes('radeon') || s.includes('rx ')) return 'AMD';
  if (s.includes('intel') || s.includes('arc') || s.includes('uhd') || s.includes('iris')) return 'Intel';
  return 'Other';
}

function detectCpuVendor(name) {
  const s = String(name || '').toLowerCase();
  if (s.includes('intel')) return 'Intel';
  if (s.includes('amd') || s.includes('ryzen')) return 'AMD';
  return 'Other';
}

async function scanHardware() {
  const script = `
    $os = Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber
    $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed, L2CacheSize, L3CacheSize
    $gpus = @(Get-CimInstance Win32_VideoController | Select-Object Name, AdapterRAM, DriverVersion, DriverDate, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate)
    $gpuMem = @(Get-ItemProperty "HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*" -Name "HardwareInformation.qwMemorySize","DriverDesc" -ErrorAction SilentlyContinue | Where-Object { $_."HardwareInformation.qwMemorySize" } | Select-Object DriverDesc, @{N='VramGb';E={[math]::Round($_."HardwareInformation.qwMemorySize"/1GB,1)}})
    $cs = Get-CimInstance Win32_ComputerSystem | Select-Object TotalPhysicalMemory, Manufacturer, Model
    $ramModules = @(Get-CimInstance Win32_PhysicalMemory | Select-Object Capacity, Speed, ConfiguredClockSpeed, Manufacturer, PartNumber, DeviceLocator)
    $disks = @(Get-PhysicalDisk | Select-Object FriendlyName, MediaType, BusType, HealthStatus, @{N='SizeGb';E={[math]::Round($_.Size/1GB,0)}})
    $volumes = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, @{N='TotalGb';E={[math]::Round($_.Size/1GB,0)}}, @{N='FreeGb';E={[math]::Round($_.FreeSpace/1GB,1)}})
    $cDrive = $volumes | Where-Object { $_.DeviceID -eq 'C:' } | Select-Object -First 1
    $mb = Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer, Product
    $bios = Get-CimInstance Win32_BIOS | Select-Object SMBIOSBIOSVersion
    $battery = Get-CimInstance Win32_Battery | Select-Object -First 1 Name
    $nics = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Select-Object Name, InterfaceDescription, LinkSpeed, Virtual)
    $power = (powercfg /getactivescheme) -join ' '
    $dg = Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\\Microsoft\\Windows\\DeviceGuard -ErrorAction SilentlyContinue | Select-Object VirtualizationBasedSecurityStatus
    $hagsVal = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name HwSchMode -ErrorAction SilentlyContinue).HwSchMode
    $gmVal = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar' -Name AutoGameModeEnabled -ErrorAction SilentlyContinue).AutoGameModeEnabled

    @{
      os = $os
      cpu = $cpu
      gpus = $gpus
      gpuMem = $gpuMem
      cs = $cs
      ramModules = $ramModules
      disks = $disks
      volumes = $volumes
      cDrive = $cDrive
      mb = $mb
      bios = $bios
      hasBattery = [bool]$battery
      nics = $nics
      powerPlan = $power
      vbsStatus = if ($dg) { [int]$dg.VirtualizationBasedSecurityStatus } else { 0 }
      hagsVal = if ($null -ne $hagsVal) { [int]$hagsVal } else { 0 }
      gmVal = if ($null -ne $gmVal) { [int]$gmVal } else { 0 }
    } | ConvertTo-Json -Compress -Depth 5
  `;

  const raw = await runPSJson(script, null, { timeout: 18000 });

  const osCaption = raw?.os?.Caption || 'Windows 11';
  const buildNum = parseInt(raw?.os?.BuildNumber || '0', 10);
  const isWin11 = buildNum >= 22000 || osCaption.includes('11');

  const cpuName = raw?.cpu?.Name || os.cpus()[0]?.model || 'Процессор';
  const cpuCores = raw?.cpu?.NumberOfCores || Math.max(1, Math.round(os.cpus().length / 2));
  const cpuThreads = raw?.cpu?.NumberOfLogicalProcessors || os.cpus().length;
  const cpuMaxMhz = raw?.cpu?.MaxClockSpeed || 0;

  const gpusList = normalizeArray(raw?.gpus);
  const gpuMemList = normalizeArray(raw?.gpuMem);
  // Pick primary discrete GPU if multiple
  const primaryGpu =
    gpusList.find((g) => /nvidia|rtx|gtx|radeon rx/i.test(g.Name || '')) ||
    gpusList[0] ||
    { Name: 'Видеоадаптер', AdapterRAM: 0, DriverVersion: '' };
  const matchedMem = gpuMemList.find(
    (m) => m.DriverDesc && primaryGpu.Name && m.DriverDesc.toLowerCase().includes(primaryGpu.Name.toLowerCase().slice(0, 10))
  ) || gpuMemList[0];

  const vramGb = matchedMem?.VramGb
    ? Number(matchedMem.VramGb)
    : primaryGpu.AdapterRAM
      ? +Math.round(primaryGpu.AdapterRAM / 1073741824)
      : 0;

  const totalRamBytes = raw?.cs?.TotalPhysicalMemory || os.totalmem();
  const totalRamGb = +(totalRamBytes / 1073741824).toFixed(1);
  const ramModules = normalizeArray(raw?.ramModules);
  const ramSpeedMhz = ramModules.reduce((max, m) => Math.max(max, Number(m.ConfiguredClockSpeed || m.Speed || 0)), 0);
  const ramManufacturer = String(ramModules.find((m) => m.Manufacturer)?.Manufacturer || '').trim();
  const ramChannelLabel = ramModules.length >= 2 ? 'Dual Channel' : 'Single Channel';

  let driverDateStr = '';
  if (primaryGpu.DriverDate) {
    const m = String(primaryGpu.DriverDate).match(/\/Date\((\d+)\)\//);
    if (m) {
      driverDateStr = new Date(Number(m[1])).toLocaleDateString('ru-RU');
    } else {
      driverDateStr = String(primaryGpu.DriverDate).slice(0, 10);
    }
  }
  const dispW = Number(primaryGpu.CurrentHorizontalResolution || 0);
  const dispH = Number(primaryGpu.CurrentVerticalResolution || 0);
  const dispHz = Number(primaryGpu.CurrentRefreshRate || 0);

  const disks = normalizeArray(raw?.disks);
  const volumes = normalizeArray(raw?.volumes);
  const primaryDisk = disks.find((d) => d.MediaType === 'SSD') || disks[0] || { FriendlyName: 'Диск C:', MediaType: 'SSD', BusType: 'SATA', HealthStatus: 'Healthy', SizeGb: raw?.cDrive?.TotalGb || 0 };
  const hasSsd = disks.some((d) => String(d.MediaType).toUpperCase() === 'SSD' || String(d.BusType).toUpperCase() === 'NVME');
  const hasNvme = disks.some((d) => String(d.BusType).toUpperCase() === 'NVME');

  const nics = normalizeArray(raw?.nics);
  const physicalNics = nics.filter(
    (n) => !n.Virtual && !/radmin|tailscale|tap|zerotier|hamachi|virtual|vpn|hyper-v|vmware|loopback/i.test(`${n.Name} ${n.InterfaceDescription}`)
  );
  const vpnNics = nics.filter((n) => !physicalNics.includes(n));
  const primaryNic = physicalNics[0] || nics[0] || { Name: 'Ethernet', InterfaceDescription: 'Сетевой адаптер', LinkSpeed: '1 Gbps' };

  const powerRaw = String(raw?.powerPlan || '');
  let powerPlanLabel = 'Сбалансированная';
  if (/ultimate|максимальная|e9a42b02/i.test(powerRaw)) powerPlanLabel = 'Максимальная производительность';
  else if (/high performance|высокая производительность|8c5e7fda/i.test(powerRaw)) powerPlanLabel = 'Высокая производительность';
  else if (/power saver|экономия/i.test(powerRaw)) powerPlanLabel = 'Экономия энергии';

  const l2Kb = Number(raw?.cpu?.L2CacheSize || 0);
  const l3Kb = Number(raw?.cpu?.L3CacheSize || 0);

  return {
    os: {
      caption: osCaption.replace('Майкрософт ', ''),
      version: raw?.os?.Version || '',
      build: String(raw?.os?.BuildNumber || ''),
      isWin11,
    },
    cpu: {
      name: cpuName.trim(),
      shortName: shortenCpuName(cpuName),
      vendor: detectCpuVendor(cpuName),
      cores: cpuCores,
      threads: cpuThreads,
      maxClockGhz: cpuMaxMhz ? +(cpuMaxMhz / 1000).toFixed(2) : null,
      l2CacheMb: l2Kb > 0 ? +(l2Kb / 1024).toFixed(1) : null,
      l3CacheMb: l3Kb > 0 ? +(l3Kb / 1024).toFixed(0) : null,
    },
    gpu: {
      name: primaryGpu.Name || 'Видеоадаптер',
      shortName: String(primaryGpu.Name || 'GPU').replace(/NVIDIA |AMD |GeForce /gi, '').trim(),
      vendor: detectGpuVendor(primaryGpu.Name),
      vramGb,
      driverVersion: primaryGpu.DriverVersion || '',
      driverDate: driverDateStr,
    },
    display: {
      width: dispW,
      height: dispH,
      refreshHz: dispHz,
    },
    ram: {
      totalGb: totalRamGb,
      sticks: ramModules.length || 1,
      speedMhz: ramSpeedMhz || null,
      manufacturer: ramManufacturer,
      channelLabel: ramChannelLabel,
    },
    storage: {
      primaryName: primaryDisk.FriendlyName || 'SSD',
      mediaType: primaryDisk.MediaType || 'SSD',
      busType: primaryDisk.BusType || 'SATA',
      healthStatus: primaryDisk.HealthStatus || 'Healthy',
      totalGb: raw?.cDrive?.TotalGb || primaryDisk.SizeGb || 0,
      freeGb: raw?.cDrive?.FreeGb || 0,
      hasSsd,
      hasNvme,
      disks,
      volumes,
    },
    motherboard: {
      manufacturer: String(raw?.mb?.Manufacturer || '').replace('Micro-Star International Co., Ltd.', 'MSI').trim(),
      product: raw?.mb?.Product || '',
      biosVersion: raw?.bios?.SMBIOSBIOSVersion || '',
    },
    network: {
      primaryName: primaryNic.InterfaceDescription || primaryNic.Name,
      adapterAlias: primaryNic.Name,
      linkSpeed: primaryNic.LinkSpeed || '',
      vpnCount: vpnNics.length,
      vpnNames: vpnNics.map((v) => v.Name),
    },
    flags: {
      vbsEnabled: Number(raw?.vbsStatus || 0) === 2,
      hagsEnabled: Number(raw?.hagsVal || 0) === 2,
      gameModeEnabled: Number(raw?.gmVal || 0) === 1,
    },
    isLaptop: !!raw?.hasBattery,
    powerPlanLabel,
  };
}

async function scanTweakStates() {
  // Batch all 47 checkScripts in one PowerShell execution for speed (~1-2s)
  const checks = TWEAKS.map((t) => {
    const id = t.id;
    return `
      try {
        $res = & {
          ${t.checkScript}
        }
        $out['${id}'] = [bool]($res | Select-Object -Last 1)
      } catch {
        $out['${id}'] = $false
      }
    `;
  }).join('\n');

  const script = `
    $out = @{}
    ${checks}
    $out | ConvertTo-Json -Compress -Depth 2
  `;
  const result = await runPSJson(script, {}, { timeout: 20000 });
  return result || {};
}

async function scanJunk() {
  const labels = {
    user_temp: { title: 'Временные файлы пользователя', description: '%TEMP% — остатки установщиков и приложений', safe: true },
    win_temp: { title: 'Системные временные файлы', description: 'C:\\Windows\\Temp — временный кэш Windows', safe: true },
    dx_cache: { title: 'Кэш шейдеров DirectX', description: 'D3DSCache — старые скомпилированные шейдеры', safe: true },
    nvidia_dxcache: { title: 'Кэш шейдеров NVIDIA DX', description: 'NVIDIA\\DXCache — может разрастаться на гигабайты', safe: true },
    nvidia_glcache: { title: 'Кэш шейдеров NVIDIA OpenGL', description: 'NVIDIA\\GLCache — старые профили игр', safe: true },
    amd_dxcache: { title: 'Кэш шейдеров AMD', description: 'AMD\\DxCache — кэш драйвера Radeon', safe: true },
    discord_cache: { title: 'Кэш Discord', description: 'discord\\Cache_Data — временные картинки и медиа чатов', safe: true },
    steam_htmlcache: { title: 'Кэш браузера Steam', description: 'Steam\\htmlcache — кэш магазина и оверлея', safe: true },
    crash_dumps: { title: 'Дампы сбоев программ', description: 'CrashDumps — отчёты о прошлых вылетах', safe: true },
  };

  const items = [];
  let totalBytes = 0;

  for (const t of JUNK_TARGETS) {
    const p = t.path();
    if (!fs.existsSync(p)) continue;
    const sz = getDirSize(p);
    totalBytes += sz.bytes;
    items.push({
      id: t.id,
      title: labels[t.id].title,
      description: labels[t.id].description,
      path: p,
      sizeMb: +(sz.bytes / 1048576).toFixed(1),
      files: sz.files,
      safe: true,
    });
  }

  // Sort largest first
  items.sort((a, b) => b.sizeMb - a.sizeMb);

  return {
    items,
    totalMb: +(totalBytes / 1048576).toFixed(1),
  };
}

async function scanStartup() {
  const script = `
    $list = @()
    $scopes = @(
      @{ scope = 'HKCU'; path = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' },
      @{ scope = 'HKLM'; path = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' }
    )
    foreach ($s in $scopes) {
      if (Test-Path $s.path) {
        $props = (Get-ItemProperty -Path $s.path).PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' }
        foreach ($p in $props) {
          $list += [PSCustomObject]@{
            name = $p.Name
            command = [string]$p.Value
            scope = $s.scope
            enabled = $true
          }
        }
      }
    }
    @($list) | ConvertTo-Json -Compress -Depth 3
  `;
  const active = normalizeArray(await runPSJson(script, [], { timeout: 8000 }));
  const disabled = getDisabledStartup().map((d) => ({
    name: d.name,
    command: d.command || '',
    scope: d.scope || 'HKCU',
    enabled: false,
  }));

  const highImpactRe = /discord|steam|epic|spotify|onedrive|teams|skype|adobe|chrome|edge|opera|yandex|telegram|wallpaper|razer|logitech|icue/i;

  const combined = [...active, ...disabled].map((item) => ({
    ...item,
    impact: highImpactRe.test(`${item.name} ${item.command}`) ? 'high' : 'medium',
  }));

  return combined;
}

function buildSmartInsights(hw, tweaksWithState) {
  const insights = [];
  const byId = new Map(tweaksWithState.map((t) => [t.id, t]));
  const unappliedOf = (ids) => ids.filter((id) => byId.has(id) && !byId.get(id).applied);

  // 1. CPU & Power insight
  const cpuIds = ['power_ultimate', 'cpu_power_throttling', 'cpu_priority_separation', 'cpu_core_parking', 'cpu_boost_aggressive', 'cpu_dpc_timer_resolution'];
  const cpuTodo = unappliedOf(cpuIds);
  const vbsNote = hw.flags?.vbsEnabled ? ' Обнаружена активная VBS (изоляция ядра) — учитывайте небольшой резерв производительности.' : '';
  insights.push({
    id: 'insight_cpu',
    badge: 'Процессор',
    title: `${hw.cpu.shortName} (${hw.cpu.cores} ядер / ${hw.cpu.threads} потоков)`,
    summary: hw.cpu.cores <= 6
      ? `Для ${hw.cpu.cores}-ядерного ${hw.cpu.vendor} критически важно убрать парковку ядер, включить агрессивный boost и схему максимальной производительности.${vbsNote}`
      : `Оптимизируйте кванты потоков, системный таймер и питание ${hw.cpu.shortName} для мгновенного отклика в тяжёлых играх.${vbsNote}`,
    accent: 'azure',
    tweakIds: cpuIds,
    pendingCount: cpuTodo.length,
    impactLabel: '+8–18% 1% Low FPS',
  });

  // 2. GPU & DirectX insight
  const gpuIds = ['gpu_hags', 'gpu_mpo_disable', 'gpu_game_dvr_off', 'gpu_mmcss_games', 'gpu_fso_disable', 'gpu_windowed_opt'];
  if (hw.gpu.vendor === 'NVIDIA') gpuIds.push('gpu_nvidia_telemetry');
  if ((hw.display?.refreshHz || 0) >= 120) gpuIds.push('gpu_vrr_enable');
  const gpuTodo = unappliedOf(gpuIds);
  const dispNote = hw.display?.width && hw.display?.refreshHz
    ? ` Экран ${hw.display.width}×${hw.display.height} ${hw.display.refreshHz} Гц.`
    : '';
  insights.push({
    id: 'insight_gpu',
    badge: 'Видеокарта',
    title: `${hw.gpu.name}${hw.gpu.vramGb ? ` · ${hw.gpu.vramGb} ГБ VRAM` : ''}`,
    summary: hw.gpu.vramGb && hw.gpu.vramGb <= 6
      ? `На ${hw.gpu.shortName} (${hw.gpu.vramGb} ГБ VRAM) отключение Game DVR, MPO и оптимизация оконных игр (Flip Model) освобождают память и убирают микрофризы.${dispNote}`
      : `Включите HAGS, VRR, Flip Model и оптимизируйте MMCSS для максимального раскрытия ${hw.gpu.shortName}.${dispNote}`,
    accent: 'cobalt',
    tweakIds: gpuIds,
    pendingCount: gpuTodo.length,
    impactLabel: '+10–24% стабильность кадров',
  });

  // 3. RAM & SSD insight
  const ramSsdIds = ['ram_bg_apps_off', 'ram_paging_executive', 'ram_svchost_split', 'ram_ndu_off'];
  if ((hw.ram?.totalGb || 0) >= 15) ramSsdIds.push('ram_memory_compression_off');
  if (hw.storage.hasSsd) ramSsdIds.push('ram_sysmain_off', 'storage_trim', 'storage_last_access', 'storage_wsearch_off', 'storage_mft_zone');
  const ramTodo = unappliedOf(ramSsdIds);
  insights.push({
    id: 'insight_ram_ssd',
    badge: 'Память и диск',
    title: `${hw.ram.totalGb} ГБ ОЗУ · ${hw.storage.primaryName} (${hw.storage.mediaType})`,
    summary: hw.storage.hasSsd
      ? `Обнаружен SSD (${hw.storage.busType}). Отключение сжатия памяти, SysMain, NDU и оптимизация NTFS снижают износ и освобождают до 1.8 ГБ ОЗУ.`
      : `Оптимизация фоновых UWP-приложений и SvcHost под ${hw.ram.totalGb} ГБ ОЗУ ускорит загрузку игр.`,
    accent: 'emerald',
    tweakIds: ramSsdIds,
    pendingCount: ramTodo.length,
    impactLabel: '−1.8 ГБ фоновой ОЗУ',
  });

  // 4. Network insight
  const netIds = ['net_throttling_off', 'net_nagle_off', 'net_tcp_optimize', 'net_delivery_opt', 'net_adapter_eee_off', 'net_dns_cache_tune', 'net_tcp_heuristics_off'];
  const netTodo = unappliedOf(netIds);
  insights.push({
    id: 'insight_net',
    badge: 'Сеть и пинг',
    title: `${hw.network.primaryName}${hw.network.linkSpeed ? ` · ${hw.network.linkSpeed}` : ''}`,
    summary: hw.network.vpnCount > 0
      ? `Обнаружено VPN-адаптеров: ${hw.network.vpnCount} (${hw.network.vpnNames.join(', ')}). Dinaco Boost оптимизирует только физический адаптер, не ломая ваши VPN.`
      : `Отключение алгоритма Нагла, троттлинга сети и энергосбережения NIC снижает пинг и джиттер в онлайн-играх.`,
    accent: 'amber',
    tweakIds: netIds,
    pendingCount: netTodo.length,
    impactLabel: '−3–12 мс джиттер',
  });

  // 5. Privacy & Input lag insight
  const privInputIds = ['priv_telemetry_off', 'priv_copilot_widgets', 'priv_edge_bg_off', 'priv_copilot_policy_off', 'priv_services_trim', 'input_mouse_raw', 'input_mouse_queue_size', 'input_accessibility_keys', 'input_menu_delay', 'input_audio_ducking_off'];
  const privTodo = unappliedOf(privInputIds);
  insights.push({
    id: 'insight_input',
    badge: 'Отклик и чистота',
    title: 'Минимальный Input Lag и отключение телеметрии',
    summary: 'Сырой ввод мыши 1:1, буфер ввода 32, отключение фонового Edge, Copilot, залипания Shift ×5 и телеметрии сделают систему максимально резкой.',
    accent: 'azure',
    tweakIds: privInputIds,
    pendingCount: privTodo.length,
    impactLabel: '1:1 Raw Input',
  });

  return insights;
}

function computeScores(tweaksWithState) {
  const weights = { critical: 3, high: 2, medium: 1 };
  let totalW = 0;
  let appliedW = 0;
  let potentialW = 0;
  const categories = {};

  for (const cat of CATEGORY_META) {
    categories[cat.id] = { totalW: 0, appliedW: 0, applied: 0, total: 0 };
  }

  for (const t of tweaksWithState) {
    const w = weights[t.impact] || 1;
    totalW += w;
    if (t.applied) appliedW += w;
    if (t.applied || t.recommended) potentialW += w;
    const c = categories[t.category];
    if (c) {
      c.totalW += w;
      c.total++;
      if (t.applied) {
        c.appliedW += w;
        c.applied++;
      }
    }
  }

  const score = totalW > 0 ? Math.round(28 + (appliedW / totalW) * 72) : 50;
  const potentialScore = totalW > 0 ? Math.min(100, Math.round(28 + (potentialW / totalW) * 72)) : 96;
  const categoryScores = {};
  for (const cat of CATEGORY_META) {
    const c = categories[cat.id];
    categoryScores[cat.id] = {
      score: c.totalW > 0 ? Math.round(25 + (c.appliedW / c.totalW) * 75) : 100,
      applied: c.applied,
      total: c.total,
    };
  }

  return { score, potentialScore: Math.max(score, potentialScore), categoryScores };
}

async function performFullScan(onProgress) {
  const emit = (step, percent, label, detail) => {
    if (onProgress) onProgress({ step, percent, label, detail });
  };

  emit('init', 8, 'Инициализация ядра сканирования', 'Проверка привилегий и среды Windows...');
  const admin = await isAdmin(true);

  emit('hardware', 22, 'Глубокое сканирование железа', 'Опрос CPU, GPU, VRAM, ОЗУ, накопителей и сетевых карт...');
  const hardware = await scanHardware();

  emit('tweaks', 46, `Аудит ${TWEAKS.length} системных параметров`, 'Проверка реестра, планов питания, служб, TCP и MMCSS...');
  const tweakStates = await scanTweakStates();

  emit('junk', 66, 'Анализ мусорных файлов и кэшей шейдеров', 'Сканирование Temp, DirectX, NVIDIA/AMD DXCache и CrashDumps...');
  const junk = await scanJunk();

  emit('startup', 78, 'Проверка автозагрузки Windows', 'Чтение ветвей HKCU/HKLM Run...');
  const startup = await scanStartup();

  emit('games', 89, 'Поиск установленных игр', 'Анализ Steam, Epic Games, Riot, Roblox и ярлыков...');
  const games = await discoverGames(hardware);

  emit('analysis', 96, 'Подбор персональных рекомендаций', `Калибровка профиля под ${hardware.cpu.shortName} + ${hardware.gpu.shortName}...`);

  const tweaks = TWEAKS.map((t) => ({
    ...getPublicTweakMeta(t, hardware),
    applied: !!tweakStates[t.id],
  })).sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return b.priority - a.priority;
  });

  const { score, potentialScore, categoryScores } = computeScores(tweaks);
  const insights = buildSmartInsights(hardware, tweaks);

  emit('done', 100, 'Сканирование завершено', 'Система проанализирована. Готово к оптимизации.');

  return {
    scannedAt: new Date().toISOString(),
    isAdmin: admin,
    hardware,
    categories: CATEGORY_META,
    presets: BOOST_PRESETS,
    tweaks,
    scores: {
      overall: score,
      potential: potentialScore,
      byCategory: categoryScores,
    },
    insights,
    junk,
    startup,
    games,
    stats: {
      totalTweaks: tweaks.length,
      appliedTweaks: tweaks.filter((t) => t.applied).length,
      recommendedPending: tweaks.filter((t) => t.recommended && !t.applied).length,
      installedGames: games.filter((g) => g.installed).length,
      junkMb: junk.totalMb,
    },
  };
}

module.exports = {
  performFullScan,
  scanHardware,
  scanTweakStates,
  scanJunk,
  scanStartup,
  computeScores,
  buildSmartInsights,
};
