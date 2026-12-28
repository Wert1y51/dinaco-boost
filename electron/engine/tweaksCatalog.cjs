const CATEGORY_META = [
  { id: 'cpu', label: 'CPU и питание', short: 'CPU', description: 'Планы питания, парковка ядер, кванты потоков и троттлинг' },
  { id: 'gpu', label: 'GPU и DirectX', short: 'GPU', description: 'HAGS, MPO, Game Mode, MMCSS, DVR и драйверные оптимизации' },
  { id: 'ram', label: 'ОЗУ и ядро', short: 'ОЗУ', description: 'Управление памятью, SysMain, svchost и фоновые приложения' },
  { id: 'storage', label: 'Накопители и ФС', short: 'Диски', description: 'TRIM, NTFS, индексация поиска и кэш файловой системы' },
  { id: 'network', label: 'Сеть и пинг', short: 'Сеть', description: 'Алгоритм Нагла, TCP-стек, DNS, QoS и отключение троттлинга' },
  { id: 'privacy', label: 'Приватность и службы', short: 'Службы', description: 'Телеметрия, трекеры, автоустановки и лишние фоновые службы' },
  { id: 'input', label: 'Отклик и ввод', short: 'Ввод', description: 'Сырой ввод мыши 1:1, задержки меню, анимации и клавиатура' },
];

const ACTIVE_NICS_PS = `
  $physGuids = @(Get-NetAdapter -Physical | Where-Object {
    $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|TAP|ZeroTier|Hamachi|Virtual|VPN|Hyper-V|VMware|Loopback'
  } | ForEach-Object { $_.InterfaceGuid })
`;

const TWEAKS = [
  // ===================== CPU & POWER (7) =====================
  {
    id: 'power_ultimate',
    category: 'cpu',
    title: 'Схема питания «Максимальная производительность»',
    description: 'Активирует скрытый серверный профиль Ultimate Performance для мгновенного отклика частот CPU без микролагов переключения состояний.',
    technicalDetail: 'powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 && powercfg -setactive',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `$a = (powercfg /getactivescheme) -join ' '; ($a -match 'e9a42b02|Максимальная производительность|Ultimate Performance')`,
    applyScript: `
      $existing = powercfg /list | Select-String -Pattern 'Максимальная производительность|Ultimate Performance' | Select-Object -First 1
      if ($existing -and ($existing.Line -match '([0-9a-fA-F-]{36})')) {
        $guid = $matches[1]
      } else {
        $dup = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 | Out-String
        if ($dup -match '([0-9a-fA-F-]{36})') { $guid = $matches[1] }
      }
      if ($guid) { powercfg -setactive $guid | Out-Null; 'OK' } else { powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | Out-Null; 'OK' }
    `,
    revertScript: `powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e | Out-Null; 'OK'`,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 100,
      reason: `Критически важно для ${hw.cpu?.shortName || 'процессора'} — устраняет просадки boost-частот и улучшает 1% low FPS.`,
    }),
  },
  {
    id: 'cpu_power_throttling',
    category: 'cpu',
    title: 'Отключить Power Throttling',
    description: 'Запрещает Windows искусственно занижать частоту и приоритет фоновых или игровых процессов ради экономии энергии.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling → PowerThrottlingOff = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Name PowerThrottlingOff).PowerThrottlingOff -eq 1`,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'PowerThrottlingOff' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling'
      if (Test-Path $p) { Remove-ItemProperty -Path $p -Name 'PowerThrottlingOff' -ErrorAction SilentlyContinue }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: hw.cpu?.vendor === 'Intel' ? 92 : 85,
      reason: hw.cpu?.vendor === 'Intel'
        ? 'На процессорах Intel 12+ поколения предотвращает агрессивный сброс частот планировщиком Windows.'
        : 'Убирает искусственное ограничение производительности CPU от планировщика питания.',
    }),
  },
  {
    id: 'cpu_priority_separation',
    category: 'cpu',
    title: 'Игровые кванты CPU (Win32PrioritySeparation)',
    description: 'Переключает планировщик Windows на короткие фиксированные кванты с максимальным приоритетом активного окна игры (0x26 / 38).',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl → Win32PrioritySeparation = 38 (0x26)',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl' -Name Win32PrioritySeparation).Win32PrioritySeparation -eq 38`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl' -Name 'Win32PrioritySeparation' -Type DWord -Value 38 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl' -Name 'Win32PrioritySeparation' -Type DWord -Value 2 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: (hw.cpu?.cores || 8) <= 6 ? 95 : 84,
      reason: (hw.cpu?.cores || 8) <= 6
        ? `Для ${hw.cpu?.cores}-ядерного CPU приоритет активного окна ощутимо снижает статтеры от фоновых задач.`
        : 'Уменьшает задержку реакции системы и стабилизирует frame-time активной игры.',
    }),
  },
  {
    id: 'cpu_core_parking',
    category: 'cpu',
    title: 'Отключить парковку ядер CPU',
    description: 'Удерживает 100% ядер активными (от сети), чтобы игра не ждала пробуждения спящих ядер в пиковые сцены.',
    technicalDetail: 'powercfg -setacvalueindex scheme_current sub_processor CPMINCORES 100',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current sub_processor CPMINCORES) -join ' '
      ($out -match '0x00000064')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current sub_processor CPMINCORES 100 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current sub_processor CPMINCORES 5 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: (hw.cpu?.cores || 8) <= 6 ? 94 : 80,
      reason: (hw.cpu?.cores || 8) <= 6
        ? `У ${hw.cpu?.shortName || 'CPU'} ${hw.cpu?.cores} физических ядра — все должны быть готовы без задержки.`
        : 'Предотвращает задержки пробуждения ядер во время резких нагрузок.',
    }),
  },
  {
    id: 'usb_selective_suspend',
    category: 'cpu',
    title: 'Отключить выборочное отключение USB',
    description: 'Не даёт Windows усыплять USB-контроллеры — устраняет джиттер опроса мыши 1000+ Гц, микроотвалы гарнитуры и клавиатуры.',
    technicalDetail: 'powercfg -setacvalueindex scheme_current 2a737441-... 48e6b7a6-... 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226) -join ' '
      ($out -match '0x00000000')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 1 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 76,
      reason: 'Стабильный polling rate для игровых мышей, клавиатур и USB-звуковых карт.',
    }),
  },
  {
    id: 'disable_hibernation',
    category: 'cpu',
    title: 'Отключить гибернацию (освободить SSD)',
    description: 'Удаляет скрытый файл hiberfil.sys (экономит ~6–12 ГБ на системном диске) и снижает износ SSD-накопителя при выключениях.',
    technicalDetail: 'powercfg /h off',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `!(Test-Path 'C:\\hiberfil.sys') -and ((Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power' -Name HibernateEnabled).HibernateEnabled -eq 0)`,
    applyScript: `powercfg /h off | Out-Null; 'OK'`,
    revertScript: `powercfg /h on | Out-Null; 'OK'`,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: hw.storage?.hasSsd ? 74 : 50,
      reason: hw.storage?.hasSsd
        ? `Освободит несколько ГБ на ${hw.storage?.primaryName || 'SSD'} (размер ${hw.ram?.totalGb || 16} ГБ ОЗУ).`
        : 'Освободит место на системном диске.',
    }),
  },
  {
    id: 'pcie_link_state',
    category: 'cpu',
    title: 'Отключить энергосбережение шины PCIe',
    description: 'Отключает режим ASPM на линии PCI Express для стабильной пропускной способности видеокарты и NVMe-накопителя.',
    technicalDetail: 'powercfg -setacvalueindex scheme_current sub_pciexpress ee12f906-d277-404b-b6da-e5fa1a576df5 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current sub_pciexpress ee12f906-d277-404b-b6da-e5fa1a576df5) -join ' '
      ($out -match '0x00000000')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current sub_pciexpress ee12f906-d277-404b-b6da-e5fa1a576df5 0 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current sub_pciexpress ee12f906-d277-404b-b6da-e5fa1a576df5 1 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: 72,
      reason: `Максимум стабильности канала PCIe для ${hw.gpu?.shortName || 'видеокарты'}.`,
    }),
  },

  // ===================== GPU & DIRECTX (9) =====================
  {
    id: 'gpu_hags',
    category: 'gpu',
    title: 'Аппаратное планирование GPU (HAGS)',
    description: 'Переносит управление видеопамятью с процессора на саму видеокарту — снижает нагрузку на CPU и задержку кадра в современных играх.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers → HwSchMode = 2',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name HwSchMode).HwSchMode -eq 2`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -Type DWord -Value 2 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -Type DWord -Value 1 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD',
      priority: 97,
      reason: `${hw.gpu?.shortName || 'Дискретный GPU'} поддерживает HAGS — разгрузит ${hw.cpu?.shortName || 'CPU'} в играх DX12/Vulkan.`,
    }),
  },
  {
    id: 'gpu_mpo_disable',
    category: 'gpu',
    title: 'Отключить Multi-Plane Overlay (MPO)',
    description: 'Знаменитый фикс Windows 11/10 против микрофризов, мерцаний, подтормаживаний alt-tab и статтеров при работе браузера/Discord поверх игры.',
    technicalDetail: 'HKLM\\SOFTWARE\\Microsoft\\Windows\\Dwm → OverlayTestMode = 5',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Dwm' -Name OverlayTestMode).OverlayTestMode -eq 5`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Dwm'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'OverlayTestMode' -Type DWord -Value 5 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Dwm'
      if (Test-Path $p) { Remove-ItemProperty -Path $p -Name 'OverlayTestMode' -ErrorAction SilentlyContinue }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.os?.isWin11 || hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD',
      priority: 96,
      reason: hw.os?.isWin11
        ? `Рекомендуется для ${hw.os.caption} + ${hw.gpu?.shortName || 'GPU'}: официально рекомендовано NVIDIA для устранения статтеров.`
        : 'Убирает конфликты композитора DWM при переключении окон и стриминге.',
    }),
  },
  {
    id: 'gpu_game_mode',
    category: 'gpu',
    title: 'Включить Игровой режим Windows',
    description: 'Приоритизирует ресурсы CPU/GPU под запущенную игру и приостанавливает установку обновлений и фоновые задачи.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\GameBar → AutoGameModeEnabled = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar' -Name AutoGameModeEnabled).AutoGameModeEnabled -eq 1`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\GameBar'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'AutoGameModeEnabled' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p -Name 'AllowAutoGameMode' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\Software\\Microsoft\\GameBar'
      if (Test-Path $p) { Set-ItemProperty -Path $p -Name 'AutoGameModeEnabled' -Type DWord -Value 0 -Force }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 88,
      reason: 'Безопасный базовый буст Windows, работает без перезагрузки и прав администратора.',
    }),
  },
  {
    id: 'gpu_game_dvr_off',
    category: 'gpu',
    title: 'Отключить Xbox Game DVR и фоновую запись',
    description: 'Выключает скрытый захват экрана Xbox Game Bar, освобождая ресурсы видеокодека NVENC/AMF, VRAM и CPU.',
    technicalDetail: 'GameDVR_Enabled = 0, AppCaptureEnabled = 0, AllowGameDVR = 0',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\System\\GameConfigStore' -Name GameDVR_Enabled).GameDVR_Enabled -eq 0 -and (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Name AppCaptureEnabled).AppCaptureEnabled -eq 0`,
    applyScript: `
      $p1 = 'HKCU:\\System\\GameConfigStore'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'GameDVR_Enabled' -Type DWord -Value 0 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR'
      if (!(Test-Path $p2)) { New-Item -Path $p2 -Force | Out-Null }
      Set-ItemProperty -Path $p2 -Name 'AppCaptureEnabled' -Type DWord -Value 0 -Force
      $p3 = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR'
      try {
        if (!(Test-Path $p3)) { New-Item -Path $p3 -Force -ErrorAction Stop | Out-Null }
        Set-ItemProperty -Path $p3 -Name 'AllowGameDVR' -Type DWord -Value 0 -Force -ErrorAction Stop
      } catch {}
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Name 'AppCaptureEnabled' -Type DWord -Value 1 -Force
      try { Remove-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR' -Name 'AllowGameDVR' -ErrorAction SilentlyContinue } catch {}
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 95,
      reason: hw.gpu?.vramGb && hw.gpu.vramGb <= 6
        ? `Экономит драгоценную видеопамять на ${hw.gpu.shortName} (${hw.gpu.vramGb} ГБ VRAM) и убирает лишнюю нагрузку.`
        : 'Убирает фоновый захват экрана и улучшает плавность кадров.',
    }),
  },
  {
    id: 'gpu_mmcss_games',
    category: 'gpu',
    title: 'Максимальный приоритет MMCSS для игр',
    description: 'Настраивает мультимедийный планировщик Windows (MMCSS) на высший приоритет GPU, CPU и дискового ввода-вывода для игровых потоков.',
    technicalDetail: 'HKLM\\...\\Multimedia\\SystemProfile\\Tasks\\Games → GPU Priority=8, Priority=6, Scheduling=High',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $g = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'
      ($g.'GPU Priority' -eq 8 -and $g.Priority -eq 6 -and $g.'Scheduling Category' -eq 'High')
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'GPU Priority' -Type DWord -Value 8 -Force
      Set-ItemProperty -Path $p -Name 'Priority' -Type DWord -Value 6 -Force
      Set-ItemProperty -Path $p -Name 'Scheduling Category' -Type String -Value 'High' -Force
      Set-ItemProperty -Path $p -Name 'SFIO Priority' -Type String -Value 'High' -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'
      Set-ItemProperty -Path $p -Name 'GPU Priority' -Type DWord -Value 8 -Force
      Set-ItemProperty -Path $p -Name 'Priority' -Type DWord -Value 2 -Force
      Set-ItemProperty -Path $p -Name 'Scheduling Category' -Type String -Value 'Medium' -Force
      Set-ItemProperty -Path $p -Name 'SFIO Priority' -Type String -Value 'Normal' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 90,
      reason: 'Повышает приоритет игрового рендеринга и звука относительно системного фона.',
    }),
  },
  {
    id: 'gpu_fso_disable',
    category: 'gpu',
    title: 'Отключить оптимизацию во весь экран (FSO)',
    description: 'Включает настоящий эксклюзивный полноэкранный режим для DX11/старых игр, снижая input lag и количество буферизованных кадров.',
    technicalDetail: 'HKCU\\System\\GameConfigStore → GameDVR_FSEBehaviorMode = 2',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\System\\GameConfigStore' -Name GameDVR_FSEBehaviorMode).GameDVR_FSEBehaviorMode -eq 2`,
    applyScript: `
      $p = 'HKCU:\\System\\GameConfigStore'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'GameDVR_FSEBehaviorMode' -Type DWord -Value 2 -Force
      Set-ItemProperty -Path $p -Name 'GameDVR_HonorUserFSEBehaviorMode' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p -Name 'GameDVR_DXGIHonorFSEWindowsCompatible' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p -Name 'GameDVR_EFSEFeatureFlags' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\System\\GameConfigStore'
      Set-ItemProperty -Path $p -Name 'GameDVR_FSEBehaviorMode' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p -Name 'GameDVR_HonorUserFSEBehaviorMode' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p -Name 'GameDVR_DXGIHonorFSEWindowsCompatible' -Type DWord -Value 0 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 82,
      reason: 'Полезно для соревновательных шутеров (CS2, Fortnite, Valorant, Apex) для минимального input lag.',
    }),
  },
  {
    id: 'gpu_tdr_delay',
    category: 'gpu',
    title: 'Увеличить таймаут GPU (TdrDelay = 10s)',
    description: 'Защищает от вылетов драйвера видеокарты при тяжёлой компиляции шейдеров или интенсивной нагрузке в играх.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers → TdrDelay = 10',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name TdrDelay).TdrDelay -eq 10`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'TdrDelay' -Type DWord -Value 10 -Force
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'TdrDelay' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: false,
      priority: 55,
      reason: 'Предотвращает редкие краши видеодрайвера при длительной компиляции шейдеров.',
    }),
  },
  {
    id: 'gpu_nvidia_telemetry',
    category: 'gpu',
    title: 'Отключить телеметрию драйвера NVIDIA',
    description: 'Останавливает службу NvTelemetryContainer и отключает задачи сбора данных NVIDIA GeForce Experience в фоне.',
    technicalDetail: 'Stop/Disable NvTelemetryContainer + Scheduled Tasks NvTm*',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $svc = Get-Service -Name 'NvTelemetryContainer' -ErrorAction SilentlyContinue
      if (!$svc) { $true } else { $svc.StartType -eq 'Disabled' }
    `,
    applyScript: `
      $svc = Get-Service -Name 'NvTelemetryContainer' -ErrorAction SilentlyContinue
      if ($svc) {
        Stop-Service -Name 'NvTelemetryContainer' -Force -ErrorAction SilentlyContinue
        Set-Service -Name 'NvTelemetryContainer' -StartupType Disabled -ErrorAction SilentlyContinue
      }
      Get-ScheduledTask -TaskName 'NvTm*' -ErrorAction SilentlyContinue | Disable-ScheduledTask -ErrorAction SilentlyContinue | Out-Null
      'OK'
    `,
    revertScript: `
      $svc = Get-Service -Name 'NvTelemetryContainer' -ErrorAction SilentlyContinue
      if ($svc) { Set-Service -Name 'NvTelemetryContainer' -StartupType Automatic -ErrorAction SilentlyContinue }
      Get-ScheduledTask -TaskName 'NvTm*' -ErrorAction SilentlyContinue | Enable-ScheduledTask -ErrorAction SilentlyContinue | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.gpu?.vendor === 'NVIDIA',
      priority: hw.gpu?.vendor === 'NVIDIA' ? 83 : 10,
      reason: hw.gpu?.vendor === 'NVIDIA'
        ? `Обнаружена ${hw.gpu.shortName} — отключение телеметрии NVIDIA убирает лишнюю активность диска и сети.`
        : 'Актуально только для видеокарт NVIDIA.',
    }),
  },
  {
    id: 'gpu_vendor_latency',
    category: 'gpu',
    title: 'Тюнинг задержки видеодрайвера (NVIDIA / AMD)',
    description: 'Автоматически применяет безопасный профиль низких задержек: отключает лишнюю преэмпцию DMA / ULPS энергосбережения под вашего вендора GPU.',
    technicalDetail: 'NVIDIA: GraphicsDrivers\\Scheduler\\EnablePreemption=0 | AMD: EnableUlps=0',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $sched = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Scheduler' -Name EnablePreemption).EnablePreemption -eq 0
      $ulps = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\00*' -Name EnableUlps -ErrorAction SilentlyContinue | Where-Object { $_.EnableUlps -eq 0 }
      ($sched -or [bool]$ulps)
    `,
    applyScript: `
      $gpuName = (Get-CimInstance Win32_VideoController | Select-Object -First 1).Name
      if ($gpuName -match 'NVIDIA') {
        $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Scheduler'
        if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
        Set-ItemProperty -Path $p -Name 'EnablePreemption' -Type DWord -Value 0 -Force
      } else {
        Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\00*' -Name EnableUlps -ErrorAction SilentlyContinue | ForEach-Object {
          Set-ItemProperty -Path $_.PSPath -Name 'EnableUlps' -Type DWord -Value 0 -Force
        }
      }
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Scheduler'
      if (Test-Path $p) { Remove-ItemProperty -Path $p -Name 'EnablePreemption' -ErrorAction SilentlyContinue }
      Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\00*' -Name EnableUlps -ErrorAction SilentlyContinue | ForEach-Object {
        Set-ItemProperty -Path $_.PSPath -Name 'EnableUlps' -Type DWord -Value 1 -Force
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD',
      priority: 79,
      reason: `Персональный твик задержки очереди кадров для ${hw.gpu?.vendor || 'GPU'}.`,
    }),
  },

  // ===================== RAM & KERNEL (6) =====================
  {
    id: 'ram_paging_executive',
    category: 'ram',
    title: 'Держать ядро Windows в оперативной памяти',
    description: 'Запрещает выгружать драйверы и ядро ОС в файл подкачки на диск, заметно ускоряя отклик системы и переключения.',
    technicalDetail: 'HKLM\\...\\Memory Management → DisablePagingExecutive = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name DisablePagingExecutive).DisablePagingExecutive -eq 1`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name 'DisablePagingExecutive' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name 'DisablePagingExecutive' -Type DWord -Value 0 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: (hw.ram?.totalGb || 0) >= 12,
      priority: 81,
      reason: `У вас ${hw.ram?.totalGb || 16} ГБ ОЗУ — этого достаточно, чтобы ядро всегда работало на скорости RAM.`,
    }),
  },
  {
    id: 'ram_bg_apps_off',
    category: 'ram',
    title: 'Запретить работу фоновых UWP-приложений',
    description: 'Отключает скрытую работу встроенных приложений Microsoft Store в фоне, освобождая ОЗУ и такты процессора.',
    technicalDetail: 'BackgroundAccessApplications → GlobalUserDisabled = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' -Name GlobalUserDisabled).GlobalUserDisabled -eq 1`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'GlobalUserDisabled' -Type DWord -Value 1 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search'
      if (!(Test-Path $p2)) { New-Item -Path $p2 -Force | Out-Null }
      Set-ItemProperty -Path $p2 -Name 'BackgroundAppGlobalToggle' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' -Name 'GlobalUserDisabled' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search' -Name 'BackgroundAppGlobalToggle' -Type DWord -Value 1 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: (hw.ram?.totalGb || 16) <= 16 ? 91 : 78,
      reason: (hw.ram?.totalGb || 16) <= 16
        ? `При ${hw.ram?.totalGb} ГБ ОЗУ каждый сэкономленный гигабайт напрямую снижает своппинг в играх.`
        : 'Освобождает фоновые ресурсы CPU и сети.',
    }),
  },
  {
    id: 'ram_sysmain_off',
    category: 'ram',
    title: 'Отключить службу SysMain (Superfetch)',
    description: 'На SSD-накопителях предзагрузка SysMain не нужна и только зря занимает ОЗУ и создаёт лишние операции записи.',
    technicalDetail: 'Stop-Service SysMain; Set-Service SysMain -StartupType Disabled',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $s = Get-Service -Name 'SysMain' -ErrorAction SilentlyContinue
      if (!$s) { $true } else { $s.StartType -eq 'Disabled' }
    `,
    applyScript: `
      Stop-Service -Name 'SysMain' -Force -ErrorAction SilentlyContinue
      Set-Service -Name 'SysMain' -StartupType Disabled -ErrorAction SilentlyContinue
      'OK'
    `,
    revertScript: `
      Set-Service -Name 'SysMain' -StartupType Automatic -ErrorAction SilentlyContinue
      Start-Service -Name 'SysMain' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.storage?.hasSsd,
      priority: hw.storage?.hasSsd ? 89 : 20,
      reason: hw.storage?.hasSsd
        ? `Ваш диск ${hw.storage?.primaryName} — это SSD: SysMain замедляет систему и расходует ОЗУ впустую.`
        : 'На обычном HDD лучше оставить SysMain включённым.',
    }),
  },
  {
    id: 'ram_svchost_split',
    category: 'ram',
    title: 'Оптимизировать группировку svchost под объём ОЗУ',
    description: 'Подстраивает параметр SvcHostSplitThresholdInKB точно под вашу установленную память — уменьшает количество процессов и накладные расходы.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control → SvcHostSplitThresholdInKB = RAM_KB',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $ramKb = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1KB)
      $cur = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control' -Name SvcHostSplitThresholdInKB).SvcHostSplitThresholdInKB
      ($cur -ge ($ramKb * 0.9))
    `,
    applyScript: `
      $ramKb = [uint32][math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1KB)
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control' -Name 'SvcHostSplitThresholdInKB' -Type DWord -Value $ramKb -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control' -Name 'SvcHostSplitThresholdInKB' -Type DWord -Value 3670016 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: (hw.ram?.totalGb || 0) >= 8,
      priority: 77,
      reason: `Автоматически калибруется под ваши ${hw.ram?.totalGb || 16} ГБ ОЗУ.`,
    }),
  },
  {
    id: 'ram_prefetch_tune',
    category: 'ram',
    title: 'Оптимизировать Prefetcher для SSD',
    description: 'Отключает устаревшее кэширование Prefetch/Superfetch, снижая фоновую нагрузку на SATA/NVMe SSD.',
    technicalDetail: 'Memory Management\\PrefetchParameters → EnablePrefetcher=0, EnableSuperfetch=0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management\\PrefetchParameters' -Name EnablePrefetcher).EnablePrefetcher -eq 0`,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management\\PrefetchParameters'
      Set-ItemProperty -Path $p -Name 'EnablePrefetcher' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p -Name 'EnableSuperfetch' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management\\PrefetchParameters'
      Set-ItemProperty -Path $p -Name 'EnablePrefetcher' -Type DWord -Value 3 -Force
      Set-ItemProperty -Path $p -Name 'EnableSuperfetch' -Type DWord -Value 3 -Force
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.storage?.hasSsd,
      priority: hw.storage?.hasSsd ? 70 : 15,
      reason: hw.storage?.hasSsd
        ? 'Снижает лишние циклы чтения/записи на вашем SSD.'
        : 'Не рекомендуется для HDD.',
    }),
  },
  {
    id: 'ram_clear_pagefile_off',
    category: 'ram',
    title: 'Быстрое завершение работы (ClearPageFile = 0)',
    description: 'Гарантирует, что Windows не тратит время на полную перезапись файла подкачки при каждом выключении или перезагрузке.',
    technicalDetail: 'Memory Management → ClearPageFileAtShutdown = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name ClearPageFileAtShutdown).ClearPageFileAtShutdown -eq 0`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name 'ClearPageFileAtShutdown' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -Name 'ClearPageFileAtShutdown' -Type DWord -Value 0 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 50,
      reason: 'Ускоряет перезагрузку и выключение ПК.',
    }),
  },

  // ===================== STORAGE & FILESYSTEM (6) =====================
  {
    id: 'storage_trim',
    category: 'storage',
    title: 'Включить аппаратный TRIM для SSD',
    description: 'Поддерживает максимальную скорость записи SSD и продлевает ресурс ячеек памяти за счёт своевременной очистки удалённых блоков.',
    technicalDetail: 'fsutil behavior set DisableDeleteNotify 0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `((fsutil behavior query DisableDeleteNotify) -join ' ') -match '= 0'`,
    applyScript: `fsutil behavior set DisableDeleteNotify 0 | Out-Null; 'OK'`,
    revertScript: `fsutil behavior set DisableDeleteNotify 0 | Out-Null; 'OK'`,
    matchHardware: (hw) => ({
      recommended: !!hw.storage?.hasSsd,
      priority: 87,
      reason: hw.storage?.hasSsd ? `Обязательно для здоровья и скорости ${hw.storage?.primaryName}.` : 'Актуально только для SSD.',
    }),
  },
  {
    id: 'storage_last_access',
    category: 'storage',
    title: 'Отключить обновление даты последнего доступа NTFS',
    description: 'Избавляет файловую систему от лишних операций записи при каждом открытии файла или текстуры в игре.',
    technicalDetail: 'fsutil behavior set disablelastaccess 1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `((fsutil behavior query disablelastaccess) -join ' ') -match '=\\s*1|DISABLED'`,
    applyScript: `fsutil behavior set disablelastaccess 1 | Out-Null; 'OK'`,
    revertScript: `fsutil behavior set disablelastaccess 2 | Out-Null; 'OK'`,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 73,
      reason: 'Ускоряет подгрузку ресурсов игр и уменьшает износ диска.',
    }),
  },
  {
    id: 'storage_8dot3',
    category: 'storage',
    title: 'Отключить устаревшие имена файлов 8.3 (DOS)',
    description: 'Ускоряет работу каталогов с тысячами игровых файлов, отключая создание коротких псевдонимов эпохи MS-DOS.',
    technicalDetail: 'fsutil behavior set disable8dot3 1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `((fsutil behavior query disable8dot3) -join ' ') -match 'state is:\\s*1|DISABLED on all volumes|=\\s*1'`,
    applyScript: `fsutil behavior set disable8dot3 1 | Out-Null; 'OK'`,
    revertScript: `fsutil behavior set disable8dot3 2 | Out-Null; 'OK'`,
    matchHardware: () => ({
      recommended: true,
      priority: 64,
      reason: 'Полезно для больших игровых директорий (Unreal Engine, Steam, Minecraft).',
    }),
  },
  {
    id: 'storage_ntfs_mem',
    category: 'storage',
    title: 'Расширить кэш метаданных NTFS в ОЗУ',
    description: 'Увеличивает пул оперативной памяти для таблиц NTFS, ускоряя чтение и загрузку уровней.',
    technicalDetail: 'fsutil behavior set memoryusage 2',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `((fsutil behavior query memoryusage) -join ' ') -match '=\s*2'`,
    applyScript: `fsutil behavior set memoryusage 2 | Out-Null; 'OK'`,
    revertScript: `fsutil behavior set memoryusage 1 | Out-Null; 'OK'`,
    matchHardware: (hw) => ({
      recommended: (hw.ram?.totalGb || 0) >= 12,
      priority: 68,
      reason: `С ${hw.ram?.totalGb || 16} ГБ ОЗУ можно ускорить файловые операции без ущерба для игр.`,
    }),
  },
  {
    id: 'storage_wsearch_off',
    category: 'storage',
    title: 'Отключить индексацию поиска Windows (WSearch)',
    description: 'Останавливает фоновое сканирование диска, которое вызывает внезапные просадки скорости и микрофризы в играх.',
    technicalDetail: 'Stop-Service WSearch; Set-Service WSearch -StartupType Disabled',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $s = Get-Service -Name 'WSearch' -ErrorAction SilentlyContinue
      if (!$s) { $true } else { $s.StartType -eq 'Disabled' }
    `,
    applyScript: `
      Stop-Service -Name 'WSearch' -Force -ErrorAction SilentlyContinue
      Set-Service -Name 'WSearch' -StartupType Disabled -ErrorAction SilentlyContinue
      'OK'
    `,
    revertScript: `
      Set-Service -Name 'WSearch' -StartupType Automatic -ErrorAction SilentlyContinue
      Start-Service -Name 'WSearch' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 75,
      reason: `Убирает фоновые спайки чтения/записи на ${hw.storage?.primaryName || 'системном диске'}.`,
    }),
  },
  {
    id: 'storage_write_cache',
    category: 'storage',
    title: 'Отключить автозапуск Контроля памяти',
    description: 'Запрещает Windows автоматически запускать фоновую очистку и сканирование диска во время игровых сессий.',
    technicalDetail: 'HKCU\\...\\StorageSense\\Parameters\\StoragePolicy → 01 = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\StorageSense\\Parameters\\StoragePolicy' -Name '01').'01' -eq 0`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\StorageSense\\Parameters\\StoragePolicy'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name '01' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\StorageSense\\Parameters\\StoragePolicy'
      if (Test-Path $p) { Set-ItemProperty -Path $p -Name '01' -Type DWord -Value 1 -Force }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 52,
      reason: 'В Dinaco Boost вы сами контролируете очистку кэшей без фоновых сканирований.',
    }),
  },

  // ===================== NETWORK & PING (7) =====================
  {
    id: 'net_throttling_off',
    category: 'network',
    title: 'Отключить троттлинг сети (NetworkThrottlingIndex)',
    description: 'Убирает лимит Windows на обработку сетевых пакетов во время мультимедиа/игр и снижает резерв системы до 10%.',
    technicalDetail: 'Multimedia\\SystemProfile → NetworkThrottlingIndex=0xFFFFFFFF, SystemResponsiveness=10',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $sp = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
      ($sp.NetworkThrottlingIndex -eq 4294967295 -or $sp.NetworkThrottlingIndex -eq -1) -and ($sp.SystemResponsiveness -le 10)
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
      Set-ItemProperty -Path $p -Name 'NetworkThrottlingIndex' -Type DWord -Value 0xFFFFFFFF -Force
      Set-ItemProperty -Path $p -Name 'SystemResponsiveness' -Type DWord -Value 10 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
      Set-ItemProperty -Path $p -Name 'NetworkThrottlingIndex' -Type DWord -Value 10 -Force
      Set-ItemProperty -Path $p -Name 'SystemResponsiveness' -Type DWord -Value 20 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 96,
      reason: 'Убирает задержки обработки игровых UDP/TCP пакетов и стабилизирует пинг.',
    }),
  },
  {
    id: 'net_nagle_off',
    category: 'network',
    title: 'Отключить алгоритм Нагла (TCPNoDelay)',
    description: 'Отправляет сетевые пакеты мгновенно, без ожидания склейки. Применяется только к физическим сетевым картам (VPN не затрагиваются!).',
    technicalDetail: 'Interfaces\\<PhysicalNIC> → TcpAckFrequency=1, TCPNoDelay=1, TcpDelAckTicks=0',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      ${ACTIVE_NICS_PS}
      if ($physGuids.Count -eq 0) { $false } else {
        $ok = $true
        foreach ($g in $physGuids) {
          $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\$g"
          $v = Get-ItemProperty -Path $p -ErrorAction SilentlyContinue
          if ($v.TcpAckFrequency -ne 1 -or $v.TCPNoDelay -ne 1) { $ok = $false }
        }
        $ok
      }
    `,
    applyScript: `
      ${ACTIVE_NICS_PS}
      foreach ($g in $physGuids) {
        $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\$g"
        if (Test-Path $p) {
          Set-ItemProperty -Path $p -Name 'TcpAckFrequency' -Type DWord -Value 1 -Force
          Set-ItemProperty -Path $p -Name 'TCPNoDelay' -Type DWord -Value 1 -Force
          Set-ItemProperty -Path $p -Name 'TcpDelAckTicks' -Type DWord -Value 0 -Force
        }
      }
      'OK'
    `,
    revertScript: `
      ${ACTIVE_NICS_PS}
      foreach ($g in $physGuids) {
        $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\$g"
        if (Test-Path $p) {
          Remove-ItemProperty -Path $p -Name 'TcpAckFrequency' -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $p -Name 'TCPNoDelay' -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $p -Name 'TcpDelAckTicks' -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 94,
      reason: `Калибруется под ваш адаптер ${hw.network?.primaryName || 'Ethernet/Wi-Fi'} без вмешательства в VPN-туннели.`,
    }),
  },
  {
    id: 'net_qos_off',
    category: 'network',
    title: 'Снять резерв 20% канала (QoS)',
    description: 'Убирает системный лимит Windows, который может резервировать до 20% пропускной способности сети.',
    technicalDetail: 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched → NonBestEffortLimit = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched' -Name NonBestEffortLimit).NonBestEffortLimit -eq 0`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'NonBestEffortLimit' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched' -Name 'NonBestEffortLimit' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 69,
      reason: 'Освобождает весь канал для онлайн-игр и загрузок.',
    }),
  },
  {
    id: 'net_delivery_opt',
    category: 'network',
    title: 'Отключить P2P-раздачу обновлений Windows',
    description: 'Запрещает Windows использовать ваш интернет-канал для раздачи файлов обновлений другим компьютерам.',
    technicalDetail: 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization → DODownloadMode = 0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization' -Name DODownloadMode).DODownloadMode -eq 0`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'DODownloadMode' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization' -Name 'DODownloadMode' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 82,
      reason: 'Исключает внезапные скачки пинга из-за фоновой отдачи обновлений.',
    }),
  },
  {
    id: 'net_tcp_optimize',
    category: 'network',
    title: 'Оптимизация глобального TCP-стека Windows',
    description: 'Включает RSS (многопоточную обработку сети) и отключает ECN/timestamps/RTO-задержки для минимального сетевого джиттера.',
    technicalDetail: 'netsh int tcp set global rss=enabled ecncapability=disabled timestamps=disabled',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (netsh int tcp show global) -join ' '
      ($out -match 'ECN Capability\\s*:\\s*disabled|Возможность ECN\\s*:\\s*отключено') -and ($out -match 'timestamps\\s*:\\s*disabled|метки времени.*:\\s*отключено')
    `,
    applyScript: `
      netsh int tcp set global autotuninglevel=normal | Out-Null
      netsh int tcp set global rss=enabled | Out-Null
      netsh int tcp set global ecncapability=disabled | Out-Null
      netsh int tcp set global timestamps=disabled | Out-Null
      netsh int tcp set global nonsackrttresiliency=disabled | Out-Null
      netsh int tcp set global initialRto=2000 | Out-Null
      'OK'
    `,
    revertScript: `
      netsh int tcp set global autotuninglevel=normal | Out-Null
      netsh int tcp set global rss=enabled | Out-Null
      netsh int tcp set global ecncapability=default | Out-Null
      netsh int tcp set global timestamps=default | Out-Null
      netsh int tcp set global initialRto=3000 | Out-Null
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 85,
      reason: 'Оптимальные игровые параметры Windows TCP/IP для стабильного соединения.',
    }),
  },
  {
    id: 'net_dns_cloudflare',
    category: 'network',
    title: 'Быстрый игровой DNS Cloudflare (1.1.1.1)',
    description: 'Переключает физический сетевой адаптер на сверхбыстрый DNS Cloudflare (1.1.1.1 / 1.0.0.1) для ускорения резолва игровых серверов.',
    technicalDetail: 'Set-DnsClientServerAddress -ServerAddresses ("1.1.1.1","1.0.0.1")',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $nic = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' } | Select-Object -First 1
      if (!$nic) { $false } else {
        $dns = (Get-DnsClientServerAddress -InterfaceIndex $nic.ifIndex -AddressFamily IPv4).ServerAddresses
        ($dns -contains '1.1.1.1')
      }
    `,
    applyScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        Set-DnsClientServerAddress -InterfaceIndex $n.ifIndex -ServerAddresses @('1.1.1.1','1.0.0.1')
      }
      Clear-DnsClientCache | Out-Null
      'OK'
    `,
    revertScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        Set-DnsClientServerAddress -InterfaceIndex $n.ifIndex -ResetServerAddresses
      }
      Clear-DnsClientCache | Out-Null
      'OK'
    `,
    matchHardware: () => ({
      recommended: false,
      priority: 62,
      reason: 'Опционально: быстрее стандартных DNS провайдеров (откат возвращает DHCP).',
    }),
  },
  {
    id: 'net_adapter_eee_off',
    category: 'network',
    title: 'Отключить энергосбережение сетевой карты (EEE)',
    description: 'Отключает Energy-Efficient Ethernet и Green Ethernet на физическом адаптере, исключая микропаузы пакетов.',
    technicalDetail: 'Set-NetAdapterAdvancedProperty -RegistryKeyword *EEE / *GreenEthernet = 0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $nic = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' } | Select-Object -First 1
      if (!$nic) { $false } else {
        $p = Get-NetAdapterAdvancedProperty -Name $nic.Name -RegistryKeyword '*EEE','EEELinkAdvertisement','EnableGreenEthernet' -ErrorAction SilentlyContinue
        if (!$p) { $false } else { ($p | Where-Object { $_.RegistryValue -eq '0' }).Count -gt 0 }
      }
    `,
    applyScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        foreach ($kw in @('*EEE','EEELinkAdvertisement','EnableGreenEthernet','PowerSavingMode','*InterruptModeration')) {
          Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword $kw -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    revertScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        foreach ($kw in @('*EEE','EEELinkAdvertisement','EnableGreenEthernet','*InterruptModeration')) {
          Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword $kw -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.network?.primaryName?.toLowerCase().includes('ethernet') || hw.network?.primaryName?.toLowerCase().includes('intel'),
      priority: 86,
      reason: `Снижает аппаратную задержку NIC (${hw.network?.primaryName || 'Ethernet'}).`,
    }),
  },

  // ===================== PRIVACY & SERVICES (7) =====================
  {
    id: 'priv_telemetry_off',
    category: 'privacy',
    title: 'Отключить телеметрию Windows и DiagTrack',
    description: 'Минимизирует сбор диагностических данных Microsoft и отключает фоновые службы DiagTrack / dmwappushservice.',
    technicalDetail: 'AllowTelemetry = 0 + Disable DiagTrack & dmwappushservice',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $s = Get-Service -Name 'DiagTrack' -ErrorAction SilentlyContinue
      $reg = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' -Name AllowTelemetry).AllowTelemetry -eq 0
      ($reg -and (!$s -or $s.StartType -eq 'Disabled'))
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'AllowTelemetry' -Type DWord -Value 0 -Force
      foreach ($svc in @('DiagTrack','dmwappushservice')) {
        Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue
        Set-Service -Name $svc -StartupType Disabled -ErrorAction SilentlyContinue
      }
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' -Name 'AllowTelemetry' -ErrorAction SilentlyContinue
      foreach ($svc in @('DiagTrack','dmwappushservice')) {
        Set-Service -Name $svc -StartupType Automatic -ErrorAction SilentlyContinue
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 93,
      reason: 'Сразу снижает фоновые обращения к диску, сети и повышает приватность.',
    }),
  },
  {
    id: 'priv_ads_tracking',
    category: 'privacy',
    title: 'Отключить рекламный ID и трекинг запусков',
    description: 'Выключает отслеживание запускаемых программ, рекламный идентификатор Windows и журнал активности.',
    technicalDetail: 'AdvertisingInfo\\Enabled=0, Start_TrackProgs=0, PublishUserActivities=0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name Enabled).Enabled -eq 0`,
    applyScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'Enabled' -Type DWord -Value 0 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'
      Set-ItemProperty -Path $p2 -Name 'Start_TrackProgs' -Type DWord -Value 0 -Force
      $p3 = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System'
      try {
        if (!(Test-Path $p3)) { New-Item -Path $p3 -Force | Out-Null }
        Set-ItemProperty -Path $p3 -Name 'PublishUserActivities' -Type DWord -Value 0 -Force
      } catch {}
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'Start_TrackProgs' -Type DWord -Value 1 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 66,
      reason: 'Безопасный твик приватности без прав администратора.',
    }),
  },
  {
    id: 'priv_start_bing_off',
    category: 'privacy',
    title: 'Убрать веб-поиск Bing из меню «Пуск»',
    description: 'Поиск в меню «Пуск» начинает работать мгновенно локально, без отправки каждого нажатия клавиши в интернет.',
    technicalDetail: 'DisableSearchBoxSuggestions=1, BingSearchEnabled=0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search' -Name BingSearchEnabled).BingSearchEnabled -eq 0`,
    applyScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'BingSearchEnabled' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p1 -Name 'CortanaConsent' -Type DWord -Value 0 -Force
      $p2 = 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer'
      if (!(Test-Path $p2)) { New-Item -Path $p2 -Force | Out-Null }
      Set-ItemProperty -Path $p2 -Name 'DisableSearchBoxSuggestions' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search' -Name 'BingSearchEnabled' -Type DWord -Value 1 -Force
      Remove-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 71,
      reason: 'Моментальный отклик поиска и меньше сетевых запросов в фоне.',
    }),
  },
  {
    id: 'priv_consumer_apps',
    category: 'privacy',
    title: 'Блокировать автоустановку промо-приложений',
    description: 'Запрещает Windows автоматически загружать TikTok, Spotify, советы и промо-плитки без вашего спроса.',
    technicalDetail: 'CloudContent → DisableWindowsConsumerFeatures = 1, DisableSoftLanding = 1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent' -Name DisableWindowsConsumerFeatures).DisableWindowsConsumerFeatures -eq 1`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'DisableWindowsConsumerFeatures' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p -Name 'DisableSoftLanding' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent'
      Remove-ItemProperty -Path $p -Name 'DisableWindowsConsumerFeatures' -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path $p -Name 'DisableSoftLanding' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 65,
      reason: 'Сохраняет систему чистой от нежелательных фоновых установок.',
    }),
  },
  {
    id: 'priv_services_trim',
    category: 'privacy',
    title: 'Отключить ненужные системные службы',
    description: 'Безопасно отключает редко используемые службы: Карты (MapsBroker), Факс, Удалённый реестр, RetailDemo и отчёты об ошибках (WerSvc).',
    technicalDetail: 'Disable: MapsBroker, Fax, RemoteRegistry, RetailDemo, WerSvc',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $svcs = @('MapsBroker','RemoteRegistry','RetailDemo','WerSvc') | ForEach-Object { Get-Service -Name $_ -ErrorAction SilentlyContinue } | Where-Object { $_ }
      if ($svcs.Count -eq 0) { $true } else { ($svcs | Where-Object { $_.StartType -ne 'Disabled' }).Count -eq 0 }
    `,
    applyScript: `
      foreach ($s in @('MapsBroker','Fax','RemoteRegistry','RetailDemo','WerSvc')) {
        $obj = Get-Service -Name $s -ErrorAction SilentlyContinue
        if ($obj) {
          Stop-Service -Name $s -Force -ErrorAction SilentlyContinue
          Set-Service -Name $s -StartupType Disabled -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    revertScript: `
      foreach ($s in @('MapsBroker','WerSvc')) {
        Set-Service -Name $s -StartupType Manual -ErrorAction SilentlyContinue
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 72,
      reason: 'Уменьшает число фоновых служб без риска для игр, Xbox, звука или сети.',
    }),
  },
  {
    id: 'priv_error_reporting',
    category: 'privacy',
    title: 'Отключить отчёты об ошибках Windows',
    description: 'Отключает зависания и всплывающие окна Windows Error Reporting после вылетов программ или игр.',
    technicalDetail: 'HKLM\\SOFTWARE\\Microsoft\\Windows\\Windows Error Reporting → Disabled = 1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Windows Error Reporting' -Name Disabled).Disabled -eq 1`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Windows Error Reporting'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'Disabled' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Windows Error Reporting' -Name 'Disabled' -Type DWord -Value 0 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 58,
      reason: 'Исключает генерацию тяжёлых дампов и фоновую отправку ошибок.',
    }),
  },
  {
    id: 'priv_copilot_widgets',
    category: 'privacy',
    title: 'Отключить виджеты новостей и советы экрана блокировки',
    description: 'Скрывает фоновый процесс виджетов WebView2 с панели задач и отключает рекламные подсказки на экране блокировки.',
    technicalDetail: 'TaskbarDa=0, RotatingLockScreenOverlayEnabled=0, SubscribedContent-338389Enabled=0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name TaskbarDa).TaskbarDa -eq 0`,
    applyScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'SubscribedContent-338389Enabled' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p1 -Name 'RotatingLockScreenOverlayEnabled' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p1 -Name 'SystemPaneSuggestionsEnabled' -Type DWord -Value 0 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'
      try { Set-ItemProperty -Path $p2 -Name 'TaskbarDa' -Type DWord -Value 0 -Force } catch {}
      'OK'
    `,
    revertScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager'
      Set-ItemProperty -Path $p1 -Name 'SubscribedContent-338389Enabled' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p1 -Name 'RotatingLockScreenOverlayEnabled' -Type DWord -Value 1 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'
      try { Set-ItemProperty -Path $p2 -Name 'TaskbarDa' -Type DWord -Value 1 -Force } catch {}
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.os?.isWin11,
      priority: hw.os?.isWin11 ? 80 : 60,
      reason: 'Убирает фоновый процесс виджетов (экономит 150–300 МБ ОЗУ).',
    }),
  },

  // ===================== INPUT LAG & UI (5) =====================
  {
    id: 'input_mouse_raw',
    category: 'input',
    title: 'Отключить акселерацию мыши (1:1 Raw Input)',
    description: 'Выключает «повышенную точность установки указателя» для честного, линейного прицеливания 1:1 и стабильной мышечной памяти.',
    technicalDetail: 'HKCU\\Control Panel\\Mouse → MouseSpeed=0, MouseThreshold1=0, MouseThreshold2=0',
    impact: 'critical',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `
      $m = Get-ItemProperty 'HKCU:\\Control Panel\\Mouse'
      ($m.MouseSpeed -eq '0' -and $m.MouseThreshold1 -eq '0' -and $m.MouseThreshold2 -eq '0')
    `,
    applyScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -Type String -Value '0' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold1' -Type String -Value '0' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold2' -Type String -Value '0' -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -Type String -Value '1' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold1' -Type String -Value '6' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold2' -Type String -Value '10' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 92,
      reason: 'Базовый стандарт киберспорта для точной наводки в шутерах.',
    }),
  },
  {
    id: 'input_menu_delay',
    category: 'input',
    title: 'Мгновенный отклик меню и закрытие программ',
    description: 'Убирает искусственную задержку раскрытия контекстных меню (400 мс → 0 мс) и ускоряет завершение зависших приложений.',
    technicalDetail: 'Control Panel\\Desktop → MenuShowDelay=0, WaitToKillAppTimeout=2000, AutoEndTasks=1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop' -Name MenuShowDelay).MenuShowDelay -eq '0'`,
    applyScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'MenuShowDelay' -Type String -Value '0' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'WaitToKillAppTimeout' -Type String -Value '2000' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'AutoEndTasks' -Type String -Value '1' -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'MenuShowDelay' -Type String -Value '400' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'WaitToKillAppTimeout' -Type String -Value '5000' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'AutoEndTasks' -Type String -Value '0' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 74,
      reason: 'Система ощущается заметно более резкой и отзывчивой.',
    }),
  },
  {
    id: 'input_visual_fx',
    category: 'input',
    title: 'Отключить прозрачность и анимации окон',
    description: 'Разгружает композитор DWM и GPU от эффектов Mica/Acrylic-прозрачности и анимации сворачивания окон.',
    technicalDetail: 'EnableTransparency = 0, WindowMetrics\\MinAnimate = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name EnableTransparency).EnableTransparency -eq 0`,
    applyScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name 'EnableTransparency' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -Name 'MinAnimate' -Type String -Value '0' -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name 'EnableTransparency' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -Name 'MinAnimate' -Type String -Value '1' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: false,
      priority: 60,
      reason: 'Максимальный фокус на FPS и плавность DWM при alt-tab.',
    }),
  },
  {
    id: 'input_accessibility_keys',
    category: 'input',
    title: 'Отключить залипание клавиш (Shift ×5)',
    description: 'Навсегда убирает сворачивание игры при 5-кратном нажатии Shift или удержании клавиш в напряжённых матчах.',
    technicalDetail: 'StickyKeys=506, ToggleKeys=58, Keyboard Response=122',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Control Panel\\Accessibility\\StickyKeys' -Name Flags).Flags -eq '506'`,
    applyScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\StickyKeys' -Name 'Flags' -Type String -Value '506' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\ToggleKeys' -Name 'Flags' -Type String -Value '58' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\Keyboard Response' -Name 'Flags' -Type String -Value '122' -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\StickyKeys' -Name 'Flags' -Type String -Value '510' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\ToggleKeys' -Name 'Flags' -Type String -Value '62' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Accessibility\\Keyboard Response' -Name 'Flags' -Type String -Value '126' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 83,
      reason: 'Спасает от случайного сворачивания игр на самом важном моменте.',
    }),
  },
  {
    id: 'input_keyboard_speed',
    category: 'input',
    title: 'Максимальная скорость отклика клавиатуры',
    description: 'Устанавливает минимальную задержку перед повтором клавиши (0) и максимальную скорость повтора (31).',
    technicalDetail: 'HKCU\\Control Panel\\Keyboard → KeyboardDelay=0, KeyboardSpeed=31',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `
      $k = Get-ItemProperty 'HKCU:\\Control Panel\\Keyboard'
      ($k.KeyboardDelay -eq '0' -and $k.KeyboardSpeed -eq '31')
    `,
    applyScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Keyboard' -Name 'KeyboardDelay' -Type String -Value '0' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Keyboard' -Name 'KeyboardSpeed' -Type String -Value '31' -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Keyboard' -Name 'KeyboardDelay' -Type String -Value '1' -Force
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Keyboard' -Name 'KeyboardSpeed' -Type String -Value '31' -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 67,
      reason: 'Улучшает мгновенность реакции при вводе и спаме клавиш.',
    }),
  },

  // ===================== HONE-CLASS PRO TWEAKS (+4) =====================
  {
    id: 'cpu_timer_bcd',
    category: 'cpu',
    title: 'Фиксированный системный таймер (BCD Edit)',
    description: 'Отключает динамический тик ядра (disabledynamictick) и включает стабильный таймер платформы — выравнивает frame-time и 1% low FPS в шутерах.',
    technicalDetail: 'bcdedit /set disabledynamictick yes && bcdedit /set useplatformtick yes',
    impact: 'critical',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $b = (bcdedit /enum '{current}') -join ' '
      ($b -match 'disabledynamictick\\s+Yes')
    `,
    applyScript: `
      bcdedit /set disabledynamictick yes | Out-Null
      bcdedit /set useplatformtick yes | Out-Null
      'OK'
    `,
    revertScript: `
      bcdedit /deletevalue disabledynamictick | Out-Null
      bcdedit /deletevalue useplatformtick | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: true,
      priority: 91,
      reason: `Снижает разброс времени кадра на ${hw.cpu?.shortName || 'CPU'} в соревновательных играх.`,
    }),
  },
  {
    id: 'sys_fast_startup_off',
    category: 'ram',
    title: 'Отключить быстрый запуск Windows (Fast Startup)',
    description: 'Обеспечивает чистую инициализацию ядра и драйверов видеокарты при каждом включении ПК без накопленных задержек гибернации.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power → HiberbootEnabled = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power' -Name HiberbootEnabled).HiberbootEnabled -eq 0`,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'HiberbootEnabled' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power'
      if (Test-Path $p) { Set-ItemProperty -Path $p -Name 'HiberbootEnabled' -Type DWord -Value 1 -Force }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.storage?.hasSsd,
      priority: 76,
      reason: 'На SSD ПК и так включается за секунды, зато драйверы всегда стартуют с чистого листа.',
    }),
  },
  {
    id: 'gpu_gamebar_writer_off',
    category: 'gpu',
    title: 'Отключить фоновый процесс GameBarPresenceWriter',
    description: 'Убирает автоматический запуск службы оверлея Game Bar при старте игр — освобождает CPU и устраняет редкие микрофризы при альт-табе.',
    technicalDetail: 'HKLM\\SOFTWARE\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.Gaming.GameBar.PresenceServer.Internal.PresenceWriter → ActivationType = 0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.Gaming.GameBar.PresenceServer.Internal.PresenceWriter' -Name ActivationType).ActivationType -eq 0`,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.Gaming.GameBar.PresenceServer.Internal.PresenceWriter'
      if (Test-Path $p) {
        Set-ItemProperty -Path $p -Name 'ActivationType' -Type DWord -Value 0 -Force
      }
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.Gaming.GameBar.PresenceServer.Internal.PresenceWriter'
      if (Test-Path $p) {
        Set-ItemProperty -Path $p -Name 'ActivationType' -Type DWord -Value 1 -Force
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 86,
      reason: 'Реально выключает фоновую инъекцию Xbox Game Bar в процессы игр.',
    }),
  },
  {
    id: 'net_dns_flush_tune',
    category: 'network',
    title: 'Оптимизация DNS-кэша и отключение Task Offload',
    description: 'Сбрасывает устаревшие маршруты DNS/ARP и отключает проблемный offload фрагментации пакетов в драйвере TCP/IP.',
    technicalDetail: 'ipconfig /flushdns && netsh int ip set global taskoffload=disabled',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (netsh int ip show global) -join ' '
      ($out -match 'Task Offload.*disabled|разгрузка задач.*отключено')
    `,
    applyScript: `
      ipconfig /flushdns | Out-Null
      netsh int ip set global taskoffload=disabled | Out-Null
      'OK'
    `,
    revertScript: `
      netsh int ip set global taskoffload=enabled | Out-Null
      'OK'
    `,
    matchHardware: () => ({
      recommended: false,
      priority: 63,
      reason: 'Помогает при нестабильном пинге и потере пакетов в онлайн-играх.',
    }),
  },

  // ===================== PRO GAMING PACK (+17) =====================
  {
    id: 'cpu_boost_aggressive',
    category: 'cpu',
    title: 'Агрессивный режим Turbo Boost CPU',
    description: 'Включает мгновенный выход ядер на максимальную boost-частоту при всплеске игровой нагрузки (PERFBOOSTMODE = 2).',
    technicalDetail: 'powercfg -setacvalueindex scheme_current sub_processor PERFBOOSTMODE 2',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current sub_processor be337238-0d82-4146-a960-4f3749d470c7) -join ' '
      ($out -match '0x00000002')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current sub_processor be337238-0d82-4146-a960-4f3749d470c7 2 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current sub_processor be337238-0d82-4146-a960-4f3749d470c7 1 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: 88,
      reason: `Быстрый буст частот для ${hw.cpu?.shortName || 'CPU'} в напряжённых сценах.`,
    }),
  },
  {
    id: 'cpu_min_state_100',
    category: 'cpu',
    title: 'Фиксировать минимальное состояние CPU 100%',
    description: 'Удерживает высокую частоту процессора от сети без задержек на разгон при переходе из простоя в экшен.',
    technicalDetail: 'powercfg -setacvalueindex scheme_current sub_processor PROCTHROTTLEMIN 100',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current sub_processor PROCTHROTTLEMIN) -join ' '
      ($out -match '0x00000064')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current sub_processor PROCTHROTTLEMIN 100 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current sub_processor PROCTHROTTLEMIN 5 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: 86,
      reason: 'На настольном ПК убирает микропаузы переключения P-state частот.',
    }),
  },
  {
    id: 'cpu_dpc_timer_resolution',
    category: 'cpu',
    title: 'Глобальное разрешение таймера (0.5 мс запросы)',
    description: 'Включает поддержку точных запросов разрешения таймера на уровне ядра Windows 11 — снижает разброс времени кадра и аудио-задержку.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel → GlobalTimerResolutionRequests = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel' -Name GlobalTimerResolutionRequests -ErrorAction SilentlyContinue).GlobalTimerResolutionRequests -eq 1`,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'GlobalTimerResolutionRequests' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel' -Name 'GlobalTimerResolutionRequests' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.os?.isWin11,
      priority: hw.os?.isWin11 ? 90 : 50,
      reason: 'Критически улучшает стабильность frame-time на Windows 11.',
    }),
  },
  {
    id: 'gpu_windowed_opt',
    category: 'gpu',
    title: 'Оптимизация игр в окне (DX11 Flip Model)',
    description: 'Включает современный Flip Model для игр в окне и без рамки — снижает задержку вывода и убирает лишнюю копию кадра DWM.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences → DirectXUserGlobalSettings: SwapEffectUpgradeEnable=1;',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences' -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings) -match 'SwapEffectUpgradeEnable=1'`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      $cur = [string](Get-ItemProperty $p -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings
      if ($cur -match 'SwapEffectUpgradeEnable=\\d+') { $next = $cur -replace 'SwapEffectUpgradeEnable=\\d+', 'SwapEffectUpgradeEnable=1' }
      else { $next = ($cur.TrimEnd(';') + ';SwapEffectUpgradeEnable=1;').TrimStart(';') }
      Set-ItemProperty -Path $p -Name 'DirectXUserGlobalSettings' -Type String -Value $next -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'
      $cur = [string](Get-ItemProperty $p -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings
      if ($cur) {
        $next = ($cur -replace 'SwapEffectUpgradeEnable=\\d+;?', '').TrimStart(';')
        Set-ItemProperty -Path $p -Name 'DirectXUserGlobalSettings' -Type String -Value $next -Force
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 89,
      reason: 'Безопасный буст для игр в окне/без рамки (Roblox, Fortnite, Valorant, Minecraft).',
    }),
  },
  {
    id: 'gpu_vrr_enable',
    category: 'gpu',
    title: 'Оптимизация переменной частоты (VRR / G-Sync)',
    description: 'Включает системную поддержку Variable Refresh Rate для плавных кадров без разрывов на мониторах 120–240+ Гц.',
    technicalDetail: 'DirectXUserGlobalSettings: VRROptimizeEnable=1;',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences' -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings) -match 'VRROptimizeEnable=1'`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      $cur = [string](Get-ItemProperty $p -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings
      if ($cur -match 'VRROptimizeEnable=\\d+') { $next = $cur -replace 'VRROptimizeEnable=\\d+', 'VRROptimizeEnable=1' }
      else { $next = ($cur.TrimEnd(';') + ';VRROptimizeEnable=1;').TrimStart(';') }
      Set-ItemProperty -Path $p -Name 'DirectXUserGlobalSettings' -Type String -Value $next -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'
      $cur = [string](Get-ItemProperty $p -Name DirectXUserGlobalSettings -ErrorAction SilentlyContinue).DirectXUserGlobalSettings
      if ($cur) {
        $next = ($cur -replace 'VRROptimizeEnable=\\d+;?', '').TrimStart(';')
        Set-ItemProperty -Path $p -Name 'DirectXUserGlobalSettings' -Type String -Value $next -Force
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: (hw.display?.refreshHz || 0) >= 120,
      priority: (hw.display?.refreshHz || 0) >= 120 ? 84 : 45,
      reason: (hw.display?.refreshHz || 0) >= 120
        ? `Ваш монитор работает на ${hw.display.refreshHz} Гц — VRR убирает рваность кадров.`
        : 'Актуально для мониторов с высокой герцовкой и G-Sync/FreeSync.',
    }),
  },
  {
    id: 'gpu_dwm_anim_off',
    category: 'gpu',
    title: 'Отключить Aero Peek и кэш миниатюр DWM',
    description: 'Убирает фоновый рендер предпросмотра окон Aero Peek, гибернацию эскизов и жест «тряски окон» Aero Shake.',
    technicalDetail: 'DWM\\EnableAeroPeek=0, AlwaysHibernateThumbnails=0, DisallowShaking=1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\DWM' -Name EnableAeroPeek -ErrorAction SilentlyContinue).EnableAeroPeek -eq 0) -and ((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name DisallowShaking -ErrorAction SilentlyContinue).DisallowShaking -eq 1)`,
    applyScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\Windows\\DWM'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'EnableAeroPeek' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p1 -Name 'AlwaysHibernateThumbnails' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'DisallowShaking' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\DWM' -Name 'EnableAeroPeek' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\DWM' -Name 'AlwaysHibernateThumbnails' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'DisallowShaking' -Type DWord -Value 0 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 68,
      reason: 'Лёгкая разгрузка композитора DWM и памяти без потери красоты интерфейса.',
    }),
  },
  {
    id: 'ram_memory_compression_off',
    category: 'ram',
    title: 'Отключить сжатие памяти (Memory Compression)',
    description: 'Запрещает Windows тратить такты CPU на сжатие и распаковку страниц ОЗУ — снижает статтеры на системах от 16 ГБ RAM.',
    technicalDetail: 'Disable-MMAgent -MemoryCompression',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $m = Get-MMAgent -ErrorAction SilentlyContinue
      if (!$m) { $false } else { -not $m.MemoryCompression }
    `,
    applyScript: `Disable-MMAgent -MemoryCompression -ErrorAction Stop; 'OK'`,
    revertScript: `Enable-MMAgent -MemoryCompression -ErrorAction Stop; 'OK'`,
    matchHardware: (hw) => ({
      recommended: (hw.ram?.totalGb || 0) >= 15,
      priority: (hw.ram?.totalGb || 0) >= 15 ? 87 : 30,
      reason: (hw.ram?.totalGb || 0) >= 15
        ? `С вашими ${hw.ram.totalGb} ГБ ОЗУ сжатие только отнимает время у ${hw.cpu?.shortName || 'процессора'}.`
        : 'На ПК с ≤8 ГБ ОЗУ лучше оставить включённым.',
    }),
  },
  {
    id: 'ram_page_combining_off',
    category: 'ram',
    title: 'Отключить объединение страниц ОЗУ (Page Combining)',
    description: 'Выключает фоновое сканирование одинаковых страниц памяти, устраняя лишние пики нагрузки на CPU во время игры.',
    technicalDetail: 'Disable-MMAgent -PageCombining',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $m = Get-MMAgent -ErrorAction SilentlyContinue
      if (!$m) { $false } else { -not $m.PageCombining }
    `,
    applyScript: `Disable-MMAgent -PageCombining -ErrorAction Stop; 'OK'`,
    revertScript: `Enable-MMAgent -PageCombining -ErrorAction Stop; 'OK'`,
    matchHardware: (hw) => ({
      recommended: (hw.ram?.totalGb || 0) >= 15,
      priority: 72,
      reason: 'Снижает фоновую нагрузку диспетчера памяти Windows.',
    }),
  },
  {
    id: 'ram_ndu_off',
    category: 'ram',
    title: 'Отключить драйвер NDU (фикс утечки Non-Paged Pool)',
    description: 'Выключает службу Network Data Usage Monitor, известную утечками оперативной памяти при долгих игровых и сетевых сессиях.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\Ndu → Start = 4',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Ndu' -Name Start -ErrorAction SilentlyContinue).Start -eq 4`,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Ndu' -Name 'Start' -Type DWord -Value 4 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Ndu' -Name 'Start' -Type DWord -Value 2 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 79,
      reason: 'Устраняет постепенное разрастание невыгружаемого пула ОЗУ.',
    }),
  },
  {
    id: 'storage_mft_zone',
    category: 'storage',
    title: 'Расширить зону MFT на NTFS (mftzone = 2)',
    description: 'Резервирует увеличенный непрерывный участок таблицы файлов MFT, уменьшая фрагментацию при установке и обновлении игр.',
    technicalDetail: 'fsutil behavior set mftzone 2',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `((fsutil behavior query mftzone) -join ' ') -match '=\\s*2|:\\s*2'`,
    applyScript: `fsutil behavior set mftzone 2 | Out-Null; 'OK'`,
    revertScript: `fsutil behavior set mftzone 1 | Out-Null; 'OK'`,
    matchHardware: () => ({
      recommended: true,
      priority: 65,
      reason: 'Быстрее работа с большими библиотеками игр и кэшем шейдеров.',
    }),
  },
  {
    id: 'storage_disk_timeout_off',
    category: 'storage',
    title: 'Запретить усыпление дисков (DISKIDLE = 0)',
    description: 'Не даёт Windows отключать питание накопителей во время простоя — убирает зависания на 1–3 секунды при обращении к диску.',
    technicalDetail: 'powercfg -setacvalueindex scheme_current sub_disk DISKIDLE 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $out = (powercfg /query scheme_current sub_disk DISKIDLE) -join ' '
      ($out -match '0x00000000')
    `,
    applyScript: `
      powercfg -setacvalueindex scheme_current sub_disk DISKIDLE 0 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    revertScript: `
      powercfg -setacvalueindex scheme_current sub_disk DISKIDLE 1200 | Out-Null
      powercfg -setactive scheme_current | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop,
      priority: 74,
      reason: 'Мгновенный отклик накопителей без задержек на пробуждение.',
    }),
  },
  {
    id: 'net_dns_cache_tune',
    category: 'network',
    title: 'Ускорить локальный DNS-кэш Windows',
    description: 'Хранит успешные адреса игровых серверов в памяти до 24 часов и не кэширует неудачные DNS-ответы.',
    technicalDetail: 'Dnscache\\Parameters → MaxCacheTtl=86400, MaxNegativeCacheTtl=0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $d = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\Parameters' -ErrorAction SilentlyContinue
      ($d.MaxCacheTtl -eq 86400 -and $d.MaxNegativeCacheTtl -eq 0)
    `,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\Parameters'
      Set-ItemProperty -Path $p -Name 'MaxCacheTtl' -Type DWord -Value 86400 -Force
      Set-ItemProperty -Path $p -Name 'MaxNegativeCacheTtl' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\Parameters'
      Remove-ItemProperty -Path $p -Name 'MaxCacheTtl' -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path $p -Name 'MaxNegativeCacheTtl' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 70,
      reason: 'Ускоряет повторное подключение к серверам и лаунчерам.',
    }),
  },
  {
    id: 'net_tcp_heuristics_off',
    category: 'network',
    title: 'Отключить эвристику окна TCP',
    description: 'Запрещает Windows автоматически урезать окно приёма TCP при кратковременных потерях пакетов.',
    technicalDetail: 'netsh int tcp set heuristics disabled',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `((netsh int tcp show heuristics) -join ' ') -match 'disabled|отключено'`,
    applyScript: `netsh int tcp set heuristics disabled | Out-Null; 'OK'`,
    revertScript: `netsh int tcp set heuristics default | Out-Null; 'OK'`,
    matchHardware: () => ({
      recommended: true,
      priority: 76,
      reason: 'Стабильнее пропускная способность и ниже микро-скачки пинга.',
    }),
  },
  {
    id: 'priv_edge_bg_off',
    category: 'privacy',
    title: 'Отключить фоновую работу и автозапуск Edge',
    description: 'Запрещает Microsoft Edge держать процессы в ОЗУ после закрытия и ускоряет чистый старт системы.',
    technicalDetail: 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge → BackgroundModeEnabled=0, StartupBoostEnabled=0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $e = Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge' -ErrorAction SilentlyContinue
      ($e.BackgroundModeEnabled -eq 0 -and $e.StartupBoostEnabled -eq 0)
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'BackgroundModeEnabled' -Type DWord -Value 0 -Force
      Set-ItemProperty -Path $p -Name 'StartupBoostEnabled' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge'
      Remove-ItemProperty -Path $p -Name 'BackgroundModeEnabled' -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path $p -Name 'StartupBoostEnabled' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 81,
      reason: 'Освобождает до 300–600 МБ ОЗУ от скрытых процессов браузера.',
    }),
  },
  {
    id: 'priv_copilot_policy_off',
    category: 'privacy',
    title: 'Отключить Windows Copilot в фоне',
    description: 'Полностью отключает встроенного ИИ-ассистента Windows 11, чтобы он не нагружал систему и панель задач.',
    technicalDetail: 'HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot → TurnOffWindowsCopilot = 1',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot' -Name TurnOffWindowsCopilot -ErrorAction SilentlyContinue).TurnOffWindowsCopilot -eq 1`,
    applyScript: `
      $p = 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'TurnOffWindowsCopilot' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      Remove-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot' -Name 'TurnOffWindowsCopilot' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.os?.isWin11,
      priority: hw.os?.isWin11 ? 78 : 20,
      reason: 'Меньше фонового WebView2 и чище интерфейс Windows 11.',
    }),
  },
  {
    id: 'input_mouse_queue_size',
    category: 'input',
    title: 'Уменьшить буфер ввода мыши и клавиатуры (32)',
    description: 'Снижает размер очереди событий драйверов mouclass/kbdclass со 100 до 32 — уменьшает задержку обработки кликов и движений мыши.',
    technicalDetail: 'mouclass\\Parameters\\MouseDataQueueSize=32, kbdclass\\Parameters\\KeyboardDataQueueSize=32',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $m = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters' -Name MouseDataQueueSize -ErrorAction SilentlyContinue).MouseDataQueueSize
      $k = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\kbdclass\\Parameters' -Name KeyboardDataQueueSize -ErrorAction SilentlyContinue).KeyboardDataQueueSize
      ($m -eq 32 -and $k -eq 32)
    `,
    applyScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters' -Name 'MouseDataQueueSize' -Type DWord -Value 32 -Force
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\kbdclass\\Parameters' -Name 'KeyboardDataQueueSize' -Type DWord -Value 32 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters' -Name 'MouseDataQueueSize' -Type DWord -Value 100 -Force
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\kbdclass\\Parameters' -Name 'KeyboardDataQueueSize' -Type DWord -Value 100 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 85,
      reason: 'Классический киберспортивный твик для более резкой мыши и клавиатуры.',
    }),
  },
  {
    id: 'input_audio_ducking_off',
    category: 'input',
    title: 'Запретить приглушение звука игр (Audio Ducking)',
    description: 'Не даёт Windows автоматически снижать громкость игры при звонках в Discord или запуске голосовых приложений.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Multimedia\\Audio → UserDuckingPreference = 3',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Multimedia\\Audio' -Name UserDuckingPreference -ErrorAction SilentlyContinue).UserDuckingPreference -eq 3`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\Multimedia\\Audio'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'UserDuckingPreference' -Type DWord -Value 3 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Multimedia\\Audio' -Name 'UserDuckingPreference' -Type DWord -Value 1 -Force
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 69,
      reason: 'Шаги и звуки в игре всегда слышно на 100% громкости при общении в Discord.',
    }),
  },
  {
    id: 'bios_vbs_hvci_off',
    category: 'cpu',
    title: 'Отключить VBS и изоляцию ядра (HVCI)',
    description: 'Выключает виртуализацию безопасности Windows (VBS/HVCI) и гипервизор на старте ОС. Может дать +5–15% FPS и заметно снизить задержку на игровых ПК. Снижает уровень изоляции системы.',
    technicalDetail: 'DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity\\Enabled=0 && bcdedit /set hypervisorlaunchtype off',
    impact: 'critical',
    risk: 'advanced',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $dg = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity' -Name Enabled -ErrorAction SilentlyContinue
      $b = (bcdedit /enum '{current}') -join ' '
      (($dg.Enabled -eq 0) -or ($b -match 'hypervisorlaunchtype\\s+Off'))
    `,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'Enabled' -Type DWord -Value 0 -Force
      $dg = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard'
      if (!(Test-Path $dg)) { New-Item -Path $dg -Force | Out-Null }
      Set-ItemProperty -Path $dg -Name 'EnableVirtualizationBasedSecurity' -Type DWord -Value 0 -Force
      bcdedit /set hypervisorlaunchtype off | Out-Null
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity'
      if (Test-Path $p) { Set-ItemProperty -Path $p -Name 'Enabled' -Type DWord -Value 1 -Force }
      $dg = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard'
      if (Test-Path $dg) { Set-ItemProperty -Path $dg -Name 'EnableVirtualizationBasedSecurity' -Type DWord -Value 1 -Force }
      bcdedit /set hypervisorlaunchtype auto | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.flags?.vbsEnabled,
      priority: hw.flags?.vbsEnabled ? 84 : 20,
      reason: hw.flags?.vbsEnabled
        ? 'На вашем ПК сейчас активна VBS — отключение освободит резерв производительности CPU в играх.'
        : 'Дополнительный уровень безопасности (можно оставить включённым, если FPS устраивает).',
    }),
  },
  // ===================== v1.1 REAL PERFORMANCE PACK (+11 → 80) =====================
  {
    id: 'gpu_msi_mode',
    category: 'gpu',
    title: 'MSI Mode для видеокарты (прерывания PCIe)',
    description: 'Переключает видеокарту на Message Signaled Interrupts (MSISupported = 1) вместо устаревших общих прерываний. Снижает DPC-латентность и микрофризы.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Enum\\PCI\\<GPU>\\Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties → MSISupported = 1',
    impact: 'critical',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $gpu = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.PNPDeviceID -match '^PCI\\\\VEN_(10DE|1002)' } | Select-Object -First 1
      if (!$gpu) { $false } else {
        $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$($gpu.PNPDeviceID)\\Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties"
        (Get-ItemProperty -Path $p -Name MSISupported -ErrorAction SilentlyContinue).MSISupported -eq 1
      }
    `,
    applyScript: `
      $gpus = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.PNPDeviceID -match '^PCI\\\\VEN_(10DE|1002)' }
      foreach ($g in $gpus) {
        $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$($g.PNPDeviceID)\\Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties"
        if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
        Set-ItemProperty -Path $p -Name 'MSISupported' -Type DWord -Value 1 -Force
      }
      'OK'
    `,
    revertScript: `
      $gpus = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.PNPDeviceID -match '^PCI\\\\VEN_(10DE|1002)' }
      foreach ($g in $gpus) {
        $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$($g.PNPDeviceID)\\Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties"
        if (Test-Path $p) { Set-ItemProperty -Path $p -Name 'MSISupported' -Type DWord -Value 0 -Force }
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD',
      priority: hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD' ? 96 : 30,
      reason: hw.gpu?.shortName
        ? `Снижает задержку прерываний шины PCIe для ${hw.gpu.shortName}.`
        : 'Актуально для дискретных видеокарт NVIDIA/AMD.',
    }),
  },
  {
    id: 'gpu_nvidia_p0_power',
    category: 'gpu',
    title: 'Фиксация состояния питания GPU (P0 / без ASPM)',
    description: 'Отключает агрессивный сброс частот в простое (DisableDynamicPstate = 1) и энергосбережение шины ASPM (EnableAspm = 0) для стабильных 1% low FPS.',
    technicalDetail: 'Display Class Key → DisableDynamicPstate = 1, EnableAspm = 0',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $keys = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^\\d{4}$' }
      $found = $false
      foreach ($k in $keys) {
        $prop = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
        if ($prop.DriverDesc -match 'NVIDIA|GeForce|Radeon|AMD' -and $prop.DisableDynamicPstate -eq 1) { $found = $true }
      }
      $found
    `,
    applyScript: `
      $keys = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^\\d{4}$' }
      foreach ($k in $keys) {
        $prop = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
        if ($prop.DriverDesc -match 'NVIDIA|GeForce|Radeon|AMD') {
          Set-ItemProperty -Path $k.PSPath -Name 'DisableDynamicPstate' -Type DWord -Value 1 -Force
          Set-ItemProperty -Path $k.PSPath -Name 'EnableAspm' -Type DWord -Value 0 -Force
        }
      }
      'OK'
    `,
    revertScript: `
      $keys = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^\\d{4}$' }
      foreach ($k in $keys) {
        $prop = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
        if ($prop.DriverDesc -match 'NVIDIA|GeForce|Radeon|AMD') {
          Remove-ItemProperty -Path $k.PSPath -Name 'DisableDynamicPstate' -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $k.PSPath -Name 'EnableAspm' -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !hw.isLaptop && (hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD'),
      priority: !hw.isLaptop && (hw.gpu?.vendor === 'NVIDIA' || hw.gpu?.vendor === 'AMD') ? 82 : 25,
      reason: hw.isLaptop
        ? 'На ноутбуках повышает нагрев и расход батареи — оставлено опционально.'
        : `Убирает микропросадки частот при резких сценах на ${hw.gpu?.shortName || 'GPU'}.`,
    }),
  },
  {
    id: 'cpu_mitigations_spectre',
    category: 'cpu',
    title: 'Отключить митигации Spectre / Meltdown',
    description: 'Отключает программные патчи безопасности от уязвимостей спекулятивного выполнения. Может ускорить I/O и CPU на 2–8% в играх. Снижает защиту от атак по сторонним каналам.',
    technicalDetail: 'Memory Management → FeatureSettingsOverride = 3, FeatureSettingsOverrideMask = 3',
    impact: 'high',
    risk: 'advanced',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $p = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -ErrorAction SilentlyContinue
      ($p.FeatureSettingsOverride -eq 3 -and $p.FeatureSettingsOverrideMask -eq 3)
    `,
    applyScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management'
      Set-ItemProperty -Path $p -Name 'FeatureSettingsOverride' -Type DWord -Value 3 -Force
      Set-ItemProperty -Path $p -Name 'FeatureSettingsOverrideMask' -Type DWord -Value 3 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management'
      Remove-ItemProperty -Path $p -Name 'FeatureSettingsOverride' -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path $p -Name 'FeatureSettingsOverrideMask' -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: false,
      priority: 40,
      reason: `Продвинутый твик для ${hw.cpu?.shortName || 'CPU'} — используйте только на личном игровом ПК.`,
    }),
  },
  {
    id: 'cpu_mmcss_nolazy',
    category: 'cpu',
    title: 'Отключить ленивый режим MMCSS (AlwaysOn)',
    description: 'Заставляет планировщик мультимедиа Windows (MMCSS) постоянно работать в активном режиме без пауз переключения приоритетов игровых и аудио-потоков.',
    technicalDetail: 'Multimedia\\SystemProfile → NoLazyMode = 1, AlwaysOn = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $p = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -ErrorAction SilentlyContinue
      ($p.NoLazyMode -eq 1 -and $p.AlwaysOn -eq 1)
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'NoLazyMode' -Type DWord -Value 1 -Force
      Set-ItemProperty -Path $p -Name 'AlwaysOn' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
      if (Test-Path $p) {
        Remove-ItemProperty -Path $p -Name 'NoLazyMode' -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path $p -Name 'AlwaysOn' -ErrorAction SilentlyContinue
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 86,
      reason: 'Держит стабильный приоритет потоков игры и звука без периодических задержек.',
    }),
  },
  {
    id: 'ram_bits_store_manual',
    category: 'ram',
    title: 'Ручной BITS и запрет автозагрузок Store',
    description: 'Переводит фоновую службу передачи BITS в ручной режим и отключает скрытое автообновление приложений Microsoft Store во время игры.',
    technicalDetail: 'Set-Service BITS Manual && Policies\\WindowsStore → AutoDownload = 2',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $svc = Get-Service BITS -ErrorAction SilentlyContinue
      $st = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\WindowsStore' -Name AutoDownload -ErrorAction SilentlyContinue).AutoDownload
      (($svc.StartType -eq 'Manual') -and ($st -eq 2))
    `,
    applyScript: `
      Set-Service -Name BITS -StartupType Manual -ErrorAction SilentlyContinue
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\WindowsStore'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'AutoDownload' -Type DWord -Value 2 -Force
      'OK'
    `,
    revertScript: `
      Set-Service -Name BITS -StartupType AutomaticDelayedStart -ErrorAction SilentlyContinue
      $p = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\WindowsStore'
      if (Test-Path $p) { Remove-ItemProperty -Path $p -Name 'AutoDownload' -ErrorAction SilentlyContinue }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 72,
      reason: 'Исключает внезапные загрузки обновлений Store, нагружающих SSD и пинг.',
    }),
  },
  {
    id: 'storage_defrag_sched_off',
    category: 'storage',
    title: 'Отключить фоновую дефрагментацию по расписанию',
    description: 'Выключает задачу планировщика ScheduledDefrag, чтобы Windows не запускала обслуживание диска в фоне посреди матча (ручной TRIM сохраняется).',
    technicalDetail: 'Disable-ScheduledTask \\Microsoft\\Windows\\Defrag\\ScheduledDefrag',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $t = Get-ScheduledTask -TaskPath '\\Microsoft\\Windows\\Defrag\\' -TaskName 'ScheduledDefrag' -ErrorAction SilentlyContinue
      ($t -and $t.State -eq 'Disabled')
    `,
    applyScript: `
      Disable-ScheduledTask -TaskPath '\\Microsoft\\Windows\\Defrag\\' -TaskName 'ScheduledDefrag' -ErrorAction SilentlyContinue | Out-Null
      'OK'
    `,
    revertScript: `
      Enable-ScheduledTask -TaskPath '\\Microsoft\\Windows\\Defrag\\' -TaskName 'ScheduledDefrag' -ErrorAction SilentlyContinue | Out-Null
      'OK'
    `,
    matchHardware: (hw) => ({
      recommended: !!hw.storage?.hasSsd,
      priority: hw.storage?.hasSsd ? 74 : 45,
      reason: hw.storage?.hasSsd
        ? 'На SSD дефрагментация по расписанию не нужна и лишь создаёт лишние операции записи.'
        : 'Убирает внезапную нагрузку на диск во время игр.',
    }),
  },
  {
    id: 'net_flow_control_off',
    category: 'network',
    title: 'Отключить Flow Control и PME на сетевой карте',
    description: 'Выключает управление потоком (*FlowControl) и Wake-события PME на физическом адаптере, устраняя пауз-фреймы и всплески пинга.',
    technicalDetail: 'Set-NetAdapterAdvancedProperty -RegistryKeyword *FlowControl / EnablePME = 0',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $nic = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' } | Select-Object -First 1
      if (!$nic) { $false } else {
        $p = Get-NetAdapterAdvancedProperty -Name $nic.Name -RegistryKeyword '*FlowControl','EnablePME' -ErrorAction SilentlyContinue
        if (!$p) { $false } else { ($p | Where-Object { $_.RegistryValue -eq '0' }).Count -gt 0 }
      }
    `,
    applyScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        foreach ($kw in @('*FlowControl','EnablePME')) {
          Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword $kw -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    revertScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword '*FlowControl' -RegistryValue 3 -NoRestart -ErrorAction SilentlyContinue
        Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword 'EnablePME' -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 81,
      reason: 'Не трогает Radmin/Tailscale; убирает микропаузы Ethernet при обмене игровыми пакетами.',
    }),
  },
  {
    id: 'net_lso_off',
    category: 'network',
    title: 'Отключить Large Send Offload v2 (LSO)',
    description: 'Отключает объединение исходящих TCP-пакетов (*LsoV2IPv4 / *LsoV2IPv6) на физической сетевой карте — пакеты уходят сразу без буферизации.',
    technicalDetail: 'Set-NetAdapterAdvancedProperty -RegistryKeyword *LsoV2IPv4 / *LsoV2IPv6 = 0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: true,
    requiresReboot: false,
    checkScript: `
      $nic = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' } | Select-Object -First 1
      if (!$nic) { $false } else {
        $p = Get-NetAdapterAdvancedProperty -Name $nic.Name -RegistryKeyword '*LsoV2IPv4','*LsoV2IPv6' -ErrorAction SilentlyContinue
        if (!$p) { $false } else { ($p | Where-Object { $_.RegistryValue -eq '0' }).Count -gt 0 }
      }
    `,
    applyScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        foreach ($kw in @('*LsoV2IPv4','*LsoV2IPv6')) {
          Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword $kw -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    revertScript: `
      $nics = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Radmin|Tailscale|Virtual|VPN' }
      foreach ($n in $nics) {
        foreach ($kw in @('*LsoV2IPv4','*LsoV2IPv6')) {
          Set-NetAdapterAdvancedProperty -Name $n.Name -RegistryKeyword $kw -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
        }
      }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 75,
      reason: 'Снижает джиттер исходящих игровых пакетов на гигабитных адаптерах.',
    }),
  },
  {
    id: 'priv_gamebar_tips_off',
    category: 'privacy',
    title: 'Отключить привязку Game Bar и советы Windows',
    description: 'Отключает перехват кнопки геймпада Xbox Game Bar, рекламные уведомления Проводника и фоновые подсказки Microsoft.',
    technicalDetail: 'GameBar\\UseNexusForGameBarEnabled=0, ShowSyncProviderNotifications=0, SubscribedContent-310093Enabled=0',
    impact: 'medium',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `
      $gb = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar' -Name UseNexusForGameBarEnabled -ErrorAction SilentlyContinue).UseNexusForGameBarEnabled
      $ex = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name ShowSyncProviderNotifications -ErrorAction SilentlyContinue).ShowSyncProviderNotifications
      ($gb -eq 0 -and $ex -eq 0)
    `,
    applyScript: `
      $p1 = 'HKCU:\\Software\\Microsoft\\GameBar'
      if (!(Test-Path $p1)) { New-Item -Path $p1 -Force | Out-Null }
      Set-ItemProperty -Path $p1 -Name 'UseNexusForGameBarEnabled' -Type DWord -Value 0 -Force
      $p2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'
      if (!(Test-Path $p2)) { New-Item -Path $p2 -Force | Out-Null }
      Set-ItemProperty -Path $p2 -Name 'ShowSyncProviderNotifications' -Type DWord -Value 0 -Force
      $p3 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager'
      if (!(Test-Path $p3)) { New-Item -Path $p3 -Force | Out-Null }
      Set-ItemProperty -Path $p3 -Name 'SubscribedContent-310093Enabled' -Type DWord -Value 0 -Force
      'OK'
    `,
    revertScript: `
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'UseNexusForGameBarEnabled' -Type DWord -Value 1 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'ShowSyncProviderNotifications' -Type DWord -Value 1 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-310093Enabled' -Type DWord -Value 1 -Force -ErrorAction SilentlyContinue
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 68,
      reason: 'Работает без прав администратора; убирает лишние оверлеи и уведомления.',
    }),
  },
  {
    id: 'priv_onedrive_sync_off',
    category: 'privacy',
    title: 'Отключить фоновую синхронизацию OneDrive',
    description: 'Запрещает личному клиенту OneDrive загружать и скачивать файлы в фоне во время игр — убирает скачки пинга и нагрузку на SSD.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\OneDrive → DisablePersonalSync = 1',
    impact: 'high',
    risk: 'safe',
    requiresAdmin: false,
    requiresReboot: false,
    checkScript: `(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\OneDrive' -Name DisablePersonalSync -ErrorAction SilentlyContinue).DisablePersonalSync -eq 1`,
    applyScript: `
      $p = 'HKCU:\\Software\\Microsoft\\OneDrive'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'DisablePersonalSync' -Type DWord -Value 1 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKCU:\\Software\\Microsoft\\OneDrive'
      if (Test-Path $p) { Set-ItemProperty -Path $p -Name 'DisablePersonalSync' -Type DWord -Value 0 -Force }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 77,
      reason: 'Избавляет от внезапных фризов SSD и забитого аплоада во время онлайн-игр.',
    }),
  },
  {
    id: 'input_csrss_high_prio',
    category: 'input',
    title: 'Повышенный приоритет подсистемы ввода (csrss)',
    description: 'Назначает процессу csrss.exe высокий приоритет CPU и I/O, ускоряя обработку прерываний мыши, клавиатуры и оконных сообщений.',
    technicalDetail: 'IFEO\\csrss.exe\\PerfOptions → CpuPriorityClass = 3, IoPriority = 3',
    impact: 'high',
    risk: 'moderate',
    requiresAdmin: true,
    requiresReboot: true,
    checkScript: `
      $p = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\csrss.exe\\PerfOptions' -ErrorAction SilentlyContinue
      ($p.CpuPriorityClass -eq 3 -and $p.IoPriority -eq 3)
    `,
    applyScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\csrss.exe\\PerfOptions'
      if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
      Set-ItemProperty -Path $p -Name 'CpuPriorityClass' -Type DWord -Value 3 -Force
      Set-ItemProperty -Path $p -Name 'IoPriority' -Type DWord -Value 3 -Force
      'OK'
    `,
    revertScript: `
      $p = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\csrss.exe\\PerfOptions'
      if (Test-Path $p) { Remove-Item -Path $p -Recurse -Force -ErrorAction SilentlyContinue }
      'OK'
    `,
    matchHardware: () => ({
      recommended: true,
      priority: 85,
      reason: 'Заметно стабилизирует отклик мыши и клавиатуры при высокой загрузке процессора.',
    }),
  },
];

const BOOST_PRESETS = [
  {
    id: 'esports',
    title: 'Киберспорт',
    subtitle: 'Минимальный input lag, сырой ввод мыши 1:1 и стабильный пинг',
    accent: 'teal',
    tag: '−Input Lag',
    tweakIds: [
      'cpu_priority_separation',
      'cpu_core_parking',
      'cpu_timer_bcd',
      'cpu_dpc_timer_resolution',
      'cpu_mmcss_nolazy',
      'gpu_fso_disable',
      'gpu_windowed_opt',
      'gpu_game_dvr_off',
      'gpu_gamebar_writer_off',
      'gpu_msi_mode',
      'net_nagle_off',
      'net_throttling_off',
      'net_adapter_eee_off',
      'net_flow_control_off',
      'net_lso_off',
      'net_tcp_heuristics_off',
      'input_mouse_raw',
      'input_mouse_queue_size',
      'input_csrss_high_prio',
      'input_accessibility_keys',
      'input_keyboard_speed',
      'input_audio_ducking_off',
    ],
  },
  {
    id: 'max_fps',
    title: 'Максимум FPS',
    subtitle: 'Раскрытие частот CPU/GPU, MSI Mode, HAGS, MPO, MMCSS и VRR',
    accent: 'sky',
    tag: '+FPS & 1% Low',
    tweakIds: [
      'power_ultimate',
      'cpu_boost_aggressive',
      'cpu_min_state_100',
      'cpu_power_throttling',
      'cpu_core_parking',
      'cpu_priority_separation',
      'cpu_mmcss_nolazy',
      'pcie_link_state',
      'gpu_msi_mode',
      'gpu_nvidia_p0_power',
      'gpu_hags',
      'gpu_mpo_disable',
      'gpu_game_mode',
      'gpu_game_dvr_off',
      'gpu_mmcss_games',
      'gpu_windowed_opt',
      'gpu_vrr_enable',
      'gpu_vendor_latency',
      'ram_paging_executive',
      'ram_memory_compression_off',
    ],
  },
  {
    id: 'debloat',
    title: 'Чистая Windows',
    subtitle: 'Отключение телеметрии, Copilot, OneDrive, Store и лишних служб',
    accent: 'emerald',
    tag: '−ОЗУ и фон',
    tweakIds: [
      'ram_bg_apps_off',
      'ram_sysmain_off',
      'ram_prefetch_tune',
      'ram_memory_compression_off',
      'ram_page_combining_off',
      'ram_ndu_off',
      'ram_bits_store_manual',
      'storage_wsearch_off',
      'storage_defrag_sched_off',
      'storage_last_access',
      'storage_8dot3',
      'storage_mft_zone',
      'priv_telemetry_off',
      'priv_ads_tracking',
      'priv_start_bing_off',
      'priv_consumer_apps',
      'priv_services_trim',
      'priv_copilot_widgets',
      'priv_copilot_policy_off',
      'priv_gamebar_tips_off',
      'priv_onedrive_sync_off',
      'priv_edge_bg_off',
      'priv_error_reporting',
    ],
  },
  {
    id: 'ultimate',
    title: 'Полный пакет',
    subtitle: 'Все безопасные системные параметры разом',
    accent: 'amber',
    tag: 'Всё сразу',
    tweakIds: TWEAKS.filter((t) => t.risk === 'safe' || t.id === 'gpu_fso_disable' || t.id === 'cpu_timer_bcd' || t.id === 'ram_ndu_off' || t.id === 'gpu_msi_mode' || t.id === 'input_csrss_high_prio').map((t) => t.id),
  },
];

function getPublicTweakMeta(tweak, hw) {
  const match = hw ? tweak.matchHardware(hw) : { recommended: false, priority: 50, reason: '' };
  return {
    id: tweak.id,
    category: tweak.category,
    title: tweak.title,
    description: tweak.description,
    technicalDetail: tweak.technicalDetail,
    impact: tweak.impact,
    risk: tweak.risk,
    requiresAdmin: tweak.requiresAdmin,
    requiresReboot: tweak.requiresReboot,
    recommended: !!match.recommended,
    priority: match.priority || 50,
    hardwareReason: match.reason || '',
  };
}

function getTweakById(id) {
  return TWEAKS.find((t) => t.id === id) || null;
}

module.exports = {
  CATEGORY_META,
  TWEAKS,
  BOOST_PRESETS,
  getPublicTweakMeta,
  getTweakById,
};
