const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { runPS, runPSJson, normalizeArray, escapePSString } = require('./psRunner.cjs');

const DATA_DIR = path.join(os.homedir(), 'AppData', 'Roaming', 'DinacoBoost');
const CUSTOM_GAMES_FILE = path.join(DATA_DIR, 'custom-games.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadCustomGames() {
  try {
    if (!fs.existsSync(CUSTOM_GAMES_FILE)) return [];
    const data = JSON.parse(fs.readFileSync(CUSTOM_GAMES_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveCustomGame(entry) {
  ensureDataDir();
  const list = loadCustomGames();
  const id = `custom_${Date.now()}`;
  const clean = {
    id,
    name: entry.name || path.basename(entry.exePath, '.exe'),
    genre: entry.genre || 'Пользовательская игра',
    engine: 'Custom',
    accentColor: '#00D4FF',
    exePath: entry.exePath,
    exeName: path.basename(entry.exePath),
    launchUri: null,
    launchOptions: '',
    fpsGainEstimate: '+8–22% стабильности 1% low',
    isCustom: true,
    recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_game_dvr_off', 'net_nagle_off', 'input_mouse_raw'],
    inGameRecommendations: [
      { setting: 'Режим экрана', value: 'Эксклюзивный полный экран', note: 'Минимальный input lag и обход буферизации DWM.' },
      { setting: 'Вертикальная синхронизация', value: 'Выкл (или G-Sync/FreeSync)', note: 'Убирает задержку вывода кадров.' },
      { setting: 'Тени и объёмный туман', value: 'Низко / Средне', note: 'Максимальный прирост FPS при минимальной потере чёткости.' },
      { setting: 'Nvidia Reflex / Anti-Lag', value: 'Вкл + Boost', note: 'Если поддерживается игрой — резко снижает задержку.' },
    ],
  };
  list.push(clean);
  fs.writeFileSync(CUSTOM_GAMES_FILE, JSON.stringify(list, null, 2), 'utf8');
  return clean;
}

const GAME_PROFILES = [
  {
    id: 'fortnite',
    name: 'Fortnite',
    genre: 'Battle Royale / Шутер',
    engine: 'Unreal Engine 5',
    accentColor: '#00D4FF',
    exeNames: ['FortniteClient-Win64-Shipping.exe'],
    matchKeywords: ['fortnite'],
    steamAppId: null,
    launchOptions: '-lanplay -NOSPLASH -USEALLAVAILABLECORES -malloc=system -HIGH',
    fpsGainEstimate: '+25–48% FPS / 1% Low',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_mpo_disable', 'gpu_hags', 'gpu_fso_disable', 'gpu_game_dvr_off', 'net_nagle_off', 'net_throttling_off', 'input_mouse_raw'],
    getInGameTips: (hw) => [
      { setting: 'Режим рендеринга', value: 'Performance Mode (Производительность)', note: `На ${hw.gpu?.shortName || 'вашем GPU'} даёт максимальный FPS и чистую видимость.` },
      { setting: 'Дальность прорисовки', value: 'Эпическая / Высокая', note: 'Критично для видимости игроков и построек.' },
      { setting: 'Текстуры и сетки (Meshes)', value: (hw.gpu?.vramGb || 6) <= 6 ? 'Низкие' : 'Высокие', note: `С учётом ${hw.gpu?.vramGb || 6} ГБ VRAM избегаем подгрузок.` },
      { setting: 'Тени, Lumen и Nanite', value: 'Выключено', note: 'Главный источник просадок в эндгейме.' },
      { setting: 'NVIDIA Reflex Low Latency', value: hw.gpu?.vendor === 'NVIDIA' ? 'Вкл + Boost' : 'Выкл', note: 'Снижает задержку клик-выстрел на 15–30%.' },
    ],
  },
  {
    id: 'cs2',
    name: 'Counter-Strike 2',
    genre: 'Тактический шутер',
    engine: 'Source 2',
    accentColor: '#FFB020',
    exeNames: ['cs2.exe'],
    matchKeywords: ['counter-strike 2', 'cs2'],
    steamAppId: '730',
    launchOptions: '-novid -nojoy +fps_max 0 +cl_forcepreload 1',
    fpsGainEstimate: '+18–35% FPS / плавный frame-time',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_priority_separation', 'cpu_core_parking', 'gpu_game_dvr_off', 'gpu_fso_disable', 'net_nagle_off', 'input_mouse_raw', 'input_accessibility_keys'],
    getInGameTips: (hw) => [
      { setting: 'Сглаживание MSAA', value: (hw.gpu?.vramGb || 6) <= 6 ? 'CMAA2 / 2x MSAA' : '4x MSAA', note: 'Оптимальный баланс чёткости моделей и FPS.' },
      { setting: 'Глобальные тени', value: 'Высокое (Динамические)', note: 'Нужны, чтобы видеть тени соперников за углом.' },
      { setting: 'Детализация моделей и частиц', value: 'Низко', note: 'Меньше просадок в дымах и при молотове.' },
      { setting: 'NVIDIA Reflex', value: hw.gpu?.vendor === 'NVIDIA' ? 'Включено' : 'Выкл', note: 'В CS2 режим «Вкл» стабильнее по 1% low.' },
      { setting: 'Boost Player Contrast', value: 'Включено', note: 'Значительно улучшает читаемость противников.' },
    ],
  },
  {
    id: 'valorant',
    name: 'Valorant',
    genre: 'Тактический шутер',
    engine: 'Unreal Engine 4',
    accentColor: '#FF4560',
    exeNames: ['VALORANT-Win64-Shipping.exe'],
    matchKeywords: ['valorant'],
    steamAppId: null,
    launchOptions: 'Высокий приоритет + отключение FSO и GameDVR',
    fpsGainEstimate: '+15–28% стабильности',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_core_parking', 'gpu_hags', 'gpu_mpo_disable', 'net_nagle_off', 'net_throttling_off', 'input_mouse_raw'],
    getInGameTips: (hw) => [
      { setting: 'Многопоточный рендеринг', value: (hw.cpu?.cores || 4) >= 4 ? 'Включено' : 'Выкл', note: `Использует все ${hw.cpu?.cores || 4} ядра ${hw.cpu?.shortName || 'CPU'}.` },
      { setting: 'Материалы, текстуры, UI', value: 'Низко', note: 'Максимально чистая картинка и быстрая подгрузка.' },
      { setting: 'Сглаживание и фильтрация', value: 'MSAA 2x / 4x анизотропная', note: 'Без нагрузки на ваш GPU.' },
      { setting: 'NVIDIA Reflex', value: hw.gpu?.vendor === 'NVIDIA' ? 'Вкл + Boost' : 'Выкл', note: 'Снижает input lag в дуэлях.' },
    ],
  },
  {
    id: 'roblox',
    name: 'Roblox',
    genre: 'Песочница / Платформа',
    engine: 'Roblox Engine',
    accentColor: '#00E5FF',
    exeNames: ['RobloxPlayerBeta.exe'],
    matchKeywords: ['roblox'],
    steamAppId: null,
    launchOptions: 'Высокий приоритет GPU + снятие ограничений фона',
    fpsGainEstimate: '+20–40% плавности',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_game_mode', 'gpu_game_dvr_off', 'gpu_mpo_disable', 'ram_bg_apps_off', 'net_nagle_off'],
    getInGameTips: () => [
      { setting: 'Качество графики', value: 'Вручную (Manual): 3–6', note: 'Избегает автоматических скачков качества во время игры.' },
      { setting: 'Режим полноэкранный', value: 'F11 (Full Screen)', note: 'Снижает задержку вывода по сравнению с окном.' },
      { setting: 'Ограничитель кадров', value: '144–240 FPS (под герцовку)', note: 'Стабильный frame-time без лишнего нагрева.' },
    ],
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    genre: 'Песочница / Выживание',
    engine: 'Java / Bedrock',
    accentColor: '#10E588',
    exeNames: ['javaw.exe', 'Minecraft.Windows.exe'],
    matchKeywords: ['minecraft', 'legacy launcher', 'tlauncher', 'prism'],
    steamAppId: null,
    launchOptions: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -Xmx4G',
    fpsGainEstimate: '+30–60% FPS с Sodium/G1GC',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_priority_separation', 'ram_paging_executive', 'ram_sysmain_off', 'storage_last_access', 'gpu_game_mode'],
    getInGameTips: (hw) => [
      { setting: 'Выделение ОЗУ (JVM)', value: (hw.ram?.totalGb || 16) >= 16 ? '4–6 ГБ (не больше!)' : '3–4 ГБ', note: 'Слишком много RAM усиливает паузы сборщика мусора Java.' },
      { setting: 'Моды оптимизации', value: 'Sodium + Lithium + FerriteCore', note: 'Ускоряют рендер чанков в 2–4 раза.' },
      { setting: 'Прорисовка (Render Distance)', value: '10–14 чанков', note: `Оптимально для ${hw.cpu?.shortName || 'CPU'}.` },
    ],
  },
  {
    id: 'apex',
    name: 'Apex Legends',
    genre: 'Battle Royale',
    engine: 'Source (Custom)',
    accentColor: '#FF4560',
    exeNames: ['r5apex.exe'],
    matchKeywords: ['apex legends', 'r5apex'],
    steamAppId: '1172470',
    launchOptions: '-dev -novid +fps_max 190 -high',
    fpsGainEstimate: '+20–32% FPS',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_mpo_disable', 'gpu_fso_disable', 'net_nagle_off', 'input_mouse_raw'],
    getInGameTips: (hw) => [
      { setting: 'Бюджет потоковой передачи текстур', value: (hw.gpu?.vramGb || 6) <= 6 ? '3–4 ГБ (Low/Medium)' : '6–8 ГБ', note: `Безопасный порог для ${hw.gpu?.vramGb || 6} ГБ VRAM.` },
      { setting: 'Объёмное освещение и тени', value: 'Выкл / Низко', note: 'Даёт +15–20% FPS в открытых локациях.' },
      { setting: 'NVIDIA Reflex', value: hw.gpu?.vendor === 'NVIDIA' ? 'Вкл + Boost' : 'Выкл', note: 'Мгновенная реакция на трекинг.' },
    ],
  },
  {
    id: 'gtav',
    name: 'Grand Theft Auto V',
    genre: 'Экшен / Открытый мир',
    engine: 'RAGE',
    accentColor: '#10E588',
    exeNames: ['GTA5.exe', 'GTA5_Enhanced.exe'],
    matchKeywords: ['grand theft auto v', 'gta v', 'gta5'],
    steamAppId: '271590',
    launchOptions: '-nobattleye -norestrictions -percentvidmem 95',
    fpsGainEstimate: '+15–28% FPS',
    recommendedSystemTweaks: ['power_ultimate', 'ram_paging_executive', 'gpu_hags', 'gpu_mmcss_games', 'storage_last_access', 'net_nagle_off'],
    getInGameTips: (hw) => [
      { setting: 'Качество травы (Grass)', value: 'Стандарт / Высоко', note: '«Очень высоко» сжирает до 30% FPS.' },
      { setting: 'MSAA', value: 'Выкл (включить FXAA)', note: 'На 6 ГБ VRAM даёт огромный прирост кадров.' },
      { setting: 'Населённость / разнообразие', value: '50–70%', note: `Снижает нагрузку на ${hw.cpu?.shortName || 'процессор'} в городе.` },
    ],
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk 2077',
    genre: 'RPG / Открытый мир',
    engine: 'REDengine 4',
    accentColor: '#FFB020',
    exeNames: ['Cyberpunk2077.exe'],
    matchKeywords: ['cyberpunk 2077'],
    steamAppId: '1091500',
    launchOptions: '--launcher-skip',
    fpsGainEstimate: '+18–40% с DLSS/FSR',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_mpo_disable', 'gpu_mmcss_games', 'ram_sysmain_off', 'storage_trim'],
    getInGameTips: (hw) => [
      { setting: 'Апскейлинг', value: hw.gpu?.vendor === 'NVIDIA' ? 'DLSS Качество / Баланс' : 'FSR 2.1/3 Качество', note: `Обязательно для ${hw.gpu?.shortName || 'GPU'}.` },
      { setting: 'Объёмный туман и облака', value: 'Средне', note: '+15–25% FPS без заметного ухудшения картинки.' },
      { setting: 'Плотность толпы', value: (hw.cpu?.cores || 4) <= 4 ? 'Низкая' : 'Средняя', note: `Разгрузит ${hw.cpu?.cores || 4} ядра CPU в центре города.` },
    ],
  },
  {
    id: 'dota2',
    name: 'Dota 2',
    genre: 'MOBA',
    engine: 'Source 2',
    accentColor: '#FF4560',
    exeNames: ['dota2.exe'],
    matchKeywords: ['dota 2'],
    steamAppId: '570',
    launchOptions: '-novid -high -dx11 -map dota -nojoy',
    fpsGainEstimate: '+15–25% в тимфайтах',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_priority_separation', 'gpu_game_mode', 'net_nagle_off', 'net_throttling_off'],
    getInGameTips: () => [
      { setting: 'Render API', value: 'DirectX 11', note: 'Наиболее стабильный frame-time на большинстве систем.' },
      { setting: 'Эффекты воды, тени, туман', value: 'Низко / Выкл', note: 'Исключает просадки в массовых драках.' },
      { setting: 'Compute Shaders', value: 'Включено', note: 'Ускоряет рендер на современных GPU.' },
    ],
  },
  {
    id: 'rust',
    name: 'Rust',
    genre: 'Выживание / PvP',
    engine: 'Unity',
    accentColor: '#FFB020',
    exeNames: ['RustClient.exe'],
    matchKeywords: ['rust'],
    steamAppId: '252490',
    launchOptions: '-gc.buffer 4096 -window-mode exclusive -high',
    fpsGainEstimate: '+22–38% плавности',
    recommendedSystemTweaks: ['power_ultimate', 'ram_paging_executive', 'ram_bg_apps_off', 'ram_sysmain_off', 'storage_trim', 'net_nagle_off'],
    getInGameTips: (hw) => [
      { setting: 'Garbage Collection Buffer', value: (hw.ram?.totalGb || 16) >= 16 ? '4096 МБ' : '2048 МБ', note: 'Резко снижает микрофризы сборки мусора Unity.' },
      { setting: 'Качество теней и травы', value: 'Минимум', note: 'Критически важно для FPS и видимости игроков.' },
      { setting: 'Объекты и дальность прорисовки', value: '1000–1500', note: `Оптимально под ${hw.cpu?.shortName || 'CPU'} и ${hw.ram?.totalGb || 16} ГБ ОЗУ.` },
    ],
  },
  {
    id: 'warzone',
    name: 'Call of Duty: Warzone',
    genre: 'Battle Royale / Шутер',
    engine: 'IW 9.0',
    accentColor: '#10E588',
    exeNames: ['cod.exe', 'ModernWarfare.exe'],
    matchKeywords: ['call of duty', 'warzone', 'modern warfare'],
    steamAppId: '1938090',
    launchOptions: 'Высокий приоритет + VRAM target 0.70',
    fpsGainEstimate: '+18–30% FPS',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_mpo_disable', 'gpu_game_dvr_off', 'ram_bg_apps_off', 'net_nagle_off'],
    getInGameTips: (hw) => [
      { setting: 'Видеопамять (VRAM Scale Target)', value: (hw.gpu?.vramGb || 6) <= 6 ? '65–70%' : '80%', note: 'Убирает статтеры переполнения видеопамяти.' },
      { setting: 'Апскейлинг', value: hw.gpu?.vendor === 'NVIDIA' ? 'DLSS Производительность / FidelityFX CAS' : 'FSR 2 / CAS', note: 'Повышает чёткость и FPS одновременно.' },
      { setting: 'Стриминг текстур по требованию', value: 'Минимальный / Выкл', note: 'Снижает пинг и лаги диска.' },
    ],
  },
  {
    id: 'pubg',
    name: 'PUBG: Battlegrounds',
    genre: 'Battle Royale',
    engine: 'Unreal Engine 4',
    accentColor: '#FFB020',
    exeNames: ['TslGame.exe'],
    matchKeywords: ['pubg', 'battlegrounds'],
    steamAppId: '578080',
    launchOptions: '-USEALLAVAILABLECORES -malloc=system -high',
    fpsGainEstimate: '+20–34% FPS',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_core_parking', 'gpu_fso_disable', 'gpu_game_dvr_off', 'net_nagle_off', 'input_mouse_raw'],
    getInGameTips: () => [
      { setting: 'DirectX версия', value: 'DirectX 11 Enhanced', note: 'Лучшая стабильность 1% low на системах среднего класса.' },
      { setting: 'Текстуры / Сглаживание / Дальность', value: 'Средне / Высоко / Средне', note: 'Остальное — «Очень низко» для киберспорта.' },
      { setting: 'Резкость (Sharpen)', value: 'Включено', note: 'Улучшает видимость силуэтов вдали.' },
    ],
  },
  {
    id: 'overwatch2',
    name: 'Overwatch 2',
    genre: 'Геройский шутер',
    engine: 'Proprietary',
    accentColor: '#00D4FF',
    exeNames: ['Overwatch.exe'],
    matchKeywords: ['overwatch'],
    steamAppId: '2357570',
    launchOptions: '--tank_WorkerThreadCount 4',
    fpsGainEstimate: '+15–25% отклика',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_fso_disable', 'net_nagle_off', 'input_mouse_raw'],
    getInGameTips: (hw) => [
      { setting: 'Динамическое масштабирование', value: 'Выкл (100%)', note: 'Фиксированная резкость прицела.' },
      { setting: 'Качество моделей / эффектов', value: 'Низко', note: 'Чёткая видимость в командных боях.' },
      { setting: 'NVIDIA Reflex', value: hw.gpu?.vendor === 'NVIDIA' ? 'Вкл + Boost' : 'Выкл', note: 'Минимальный input lag.' },
    ],
  },
  {
    id: 'r6s',
    name: 'Rainbow Six Siege',
    genre: 'Тактический шутер',
    engine: 'AnvilNext 2.0',
    accentColor: '#007CF0',
    exeNames: ['RainbowSix.exe', 'RainbowSix_Vulkan.exe'],
    matchKeywords: ['rainbow six', 'siege'],
    steamAppId: '359550',
    launchOptions: 'Запуск в режиме Vulkan / DX11 с высоким приоритетом',
    fpsGainEstimate: '+18–30% FPS',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_game_dvr_off', 'gpu_fso_disable', 'net_nagle_off', 'input_mouse_raw'],
    getInGameTips: () => [
      { setting: 'Тени (Shadows)', value: 'Средние', note: 'Видны тени врагов при минимальных потерях FPS.' },
      { setting: 'LOD / Детализация объектов', value: 'Высоко', note: 'Без всплывания объектов на дистанции.' },
      { setting: 'Антиалиасинг', value: 'Выкл / T-AA (резкость 80%)', note: 'Максимальный FPS в перестрелках.' },
    ],
  },
  {
    id: 'eldenring',
    name: 'Elden Ring',
    genre: 'Action RPG',
    engine: 'FromSoftware Engine',
    accentColor: '#FFB020',
    exeNames: ['eldenring.exe'],
    matchKeywords: ['elden ring'],
    steamAppId: '1245620',
    launchOptions: 'Отключение парковки ядер и оптимизация шейдерного кэша',
    fpsGainEstimate: 'Устранение статтеров 1% Low',
    recommendedSystemTweaks: ['power_ultimate', 'cpu_core_parking', 'gpu_mpo_disable', 'gpu_hags', 'storage_trim'],
    getInGameTips: () => [
      { setting: 'Трассировка лучей', value: 'Выключено', note: 'Резко стабилизирует 60 FPS.' },
      { setting: 'Объёмное качество и тени', value: 'Средне', note: 'Убирает просадки при смене погоды и локаций.' },
      { setting: 'Размер кэша шейдеров GPU', value: '10 ГБ / Неограниченно (в панели драйвера)', note: 'Критически уменьшает фризы загрузки.' },
    ],
  },
  {
    id: 'lol',
    name: 'League of Legends',
    genre: 'MOBA',
    engine: 'Custom',
    accentColor: '#00D4FF',
    exeNames: ['League of Legends.exe'],
    matchKeywords: ['league of legends'],
    steamAppId: null,
    launchOptions: 'Закрытие клиента во время игры + низкая задержка сети',
    fpsGainEstimate: '+15–25% стабильности',
    recommendedSystemTweaks: ['power_ultimate', 'gpu_game_mode', 'net_nagle_off', 'net_throttling_off', 'ram_bg_apps_off'],
    getInGameTips: () => [
      { setting: 'Закрывать клиент во время игры', value: 'Включено (в настройках лаунчера)', note: 'Освобождает до 800 МБ ОЗУ и 10% CPU.' },
      { setting: 'Тени', value: 'Выкл / Низко', note: 'Чище визуал в файтах.' },
      { setting: 'Режим сглаживания', value: 'Выкл', note: 'Мгновенный отклик камеры.' },
    ],
  },
];

function parseSteamLibraries() {
  const results = [];
  const candidateRoots = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Steam',
    'D:\\Steam',
    'D:\\SteamLibrary',
    'E:\\Steam',
    'E:\\SteamLibrary',
  ];
  const libPaths = new Set();

  for (const root of candidateRoots) {
    const vdf = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(vdf)) {
      libPaths.add(path.join(root, 'steamapps'));
      try {
        const text = fs.readFileSync(vdf, 'utf8');
        const matches = text.matchAll(/"path"\s+"([^"]+)"/g);
        for (const m of matches) {
          const p = m[1].replace(/\\\\/g, '\\');
          const sa = path.join(p, 'steamapps');
          if (fs.existsSync(sa)) libPaths.add(sa);
        }
      } catch {}
    } else if (fs.existsSync(path.join(root, 'steamapps'))) {
      libPaths.add(path.join(root, 'steamapps'));
    }
  }

  for (const sa of libPaths) {
    try {
      const files = fs.readdirSync(sa).filter((f) => f.startsWith('appmanifest_') && f.endsWith('.acf'));
      for (const f of files) {
        try {
          const content = fs.readFileSync(path.join(sa, f), 'utf8');
          const appid = (content.match(/"appid"\s+"(\d+)"/) || [])[1];
          const name = (content.match(/"name"\s+"([^"]+)"/) || [])[1];
          const installdir = (content.match(/"installdir"\s+"([^"]+)"/) || [])[1];
          const fullInstall = installdir ? path.join(sa, 'common', installdir) : null;
          if (name && fullInstall && fs.existsSync(fullInstall)) {
            results.push({
              source: 'Steam',
              appId: appid,
              name,
              installPath: fullInstall,
            });
          }
        } catch {}
      }
    } catch {}
  }
  return results;
}

async function getSteamPathFromRegistry() {
  try {
    const res = await runPSJson(`
      $p = (Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam' -Name SteamPath -ErrorAction SilentlyContinue).SteamPath
      @{ path = if ($p) { [string]$p } else { '' } } | ConvertTo-Json -Compress
    `, { path: '' }, { timeout: 4000 });
    return res?.path ? res.path.replace(/\//g, '\\') : null;
  } catch {
    return null;
  }
}

function findLargestGameExe(dir, maxDepth = 3) {
  if (!dir || !fs.existsSync(dir)) return null;
  const ignoreRe = /unins|crash|report|redist|setup|install|helper|updater|cef|launcher|easyanticheat|battleye|vc_redist|dxsetup/i;
  let best = null;
  let bestSize = 0;
  const stack = [{ p: dir, d: 0 }];
  let visited = 0;
  while (stack.length > 0 && visited < 300) {
    const { p, d } = stack.pop();
    visited++;
    let entries = [];
    try { entries = fs.readdirSync(p, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const full = path.join(p, e.name);
      if (e.isFile() && e.name.toLowerCase().endsWith('.exe') && !ignoreRe.test(e.name)) {
        try {
          const sz = fs.statSync(full).size;
          if (sz > bestSize) {
            bestSize = sz;
            best = full;
          }
        } catch {}
      } else if (e.isDirectory() && d < maxDepth && !e.name.startsWith('.') && e.name !== 'node_modules') {
        stack.push({ p: full, d: d + 1 });
      }
    }
  }
  return best;
}

function findJavaExeForMinecraft() {
  const roots = [
    path.join(os.homedir(), 'AppData', 'Roaming', '.tlauncher', 'starter', 'jre_default'),
    path.join(os.homedir(), 'AppData', 'Roaming', '.tlauncher', 'legacy', 'Minecraft', 'jre'),
    path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft', 'runtime'),
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Java',
  ];
  let best = null;
  let bestMtime = 0;
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const found = findExeInDir(root, ['javaw.exe'], 5);
    if (found) {
      try {
        const m = fs.statSync(found).mtimeMs;
        if (m > bestMtime) {
          bestMtime = m;
          best = found;
        }
      } catch {}
    }
  }
  return best;
}

function findMinecraftInstall() {
  const mcDir = path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft');
  const tlDir = path.join(os.homedir(), 'AppData', 'Roaming', '.tlauncher');
  const prismDir = path.join(os.homedir(), 'AppData', 'Roaming', 'PrismLauncher');
  const modrinthDir = path.join(os.homedir(), 'AppData', 'Roaming', 'ModrinthApp');
  const lunarDir = path.join(os.homedir(), '.lunarclient');
  const badlionDir = path.join(os.homedir(), 'AppData', 'Roaming', 'Badlion Client');

  const baseDir = [mcDir, tlDir, prismDir, modrinthDir, lunarDir, badlionDir].find((c) => fs.existsSync(c));
  if (!baseDir) return null;

  const launcherPaths = [
    path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft', 'TLauncher.exe'),
    path.join(os.homedir(), 'AppData', 'Roaming', '.tlauncher', 'legacy', 'Minecraft', 'LL.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Legacy Launcher', 'Legacy Launcher.exe'),
    'C:\\Program Files (x86)\\Minecraft Launcher\\MinecraftLauncher.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'PrismLauncher', 'prismlauncher.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Modrinth App', 'Modrinth App.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'lunarclient', 'Lunar Client.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Badlion Client', 'Badlion Client.exe'),
  ];
  const foundLauncher = launcherPaths.find((p) => fs.existsSync(p)) || null;
  const javaExe = findJavaExeForMinecraft();
  const exePath = javaExe || foundLauncher;
  if (!exePath) return null;

  return {
    source: 'Minecraft',
    name: 'Minecraft',
    installPath: baseDir,
    exePath,
    launchExe: foundLauncher,
  };
}

function findNursultanMinecraft() {
  const results = [];
  const base = 'C:\\Nursultan\\versions';
  if (!fs.existsSync(base)) return results;
  try {
    const entries = fs.readdirSync(base, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const vDir = path.join(base, e.name);
      const files = fs.readdirSync(vDir, { withFileTypes: true });
      for (const f of files) {
        if (!f.isFile() || !f.name.toLowerCase().endsWith('.exe')) continue;
        const full = path.join(vDir, f.name);
        try {
          if (fs.statSync(full).size > 10 * 1024 * 1024) {
            results.push({
              source: 'Minecraft',
              name: `Minecraft · Nursultan`,
              profileId: 'minecraft',
              installPath: vDir,
              exePath: full,
            });
            break;
          }
        } catch {}
      }
    }
  } catch {}
  return results;
}

function findShippingExe(dir, maxDepth = 4) {
  if (!dir || !fs.existsSync(dir)) return null;
  const badRe = /uninstallhelper|crashreport|unrealeditor|_eac_eos|_be\.exe|bootstrapper/i;
  const stack = [{ p: dir, d: 0 }];
  let visited = 0;
  let best = null;
  let bestSize = 0;
  while (stack.length > 0 && visited < 450) {
    const { p, d } = stack.pop();
    visited++;
    let entries = [];
    try { entries = fs.readdirSync(p, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const full = path.join(p, e.name);
      if (e.isFile() && /-win64-shipping\.exe$/i.test(e.name) && !badRe.test(e.name)) {
        try {
          const sz = fs.statSync(full).size;
          if (sz > bestSize) {
            bestSize = sz;
            best = full;
          }
        } catch {}
      } else if (e.isDirectory() && d < maxDepth && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== 'Engine') {
        stack.push({ p: full, d: d + 1 });
      }
    }
  }
  return best;
}

function findUnityExeInDir(dir, maxDepth = 2) {
  if (!dir || !fs.existsSync(dir)) return null;
  const badRe = /unitycrashhandler|unins|crash|report|setup|install|updater/i;
  const stack = [{ p: dir, d: 0 }];
  let visited = 0;
  while (stack.length > 0 && visited < 120) {
    const { p, d } = stack.pop();
    visited++;
    let entries = [];
    try { entries = fs.readdirSync(p, { withFileTypes: true }); } catch { continue; }
    const hasUnityDll = entries.some((e) => e.isFile() && e.name.toLowerCase() === 'unityplayer.dll');
    if (hasUnityDll) {
      let best = null;
      let bestSize = 0;
      for (const e of entries) {
        if (e.isFile() && e.name.toLowerCase().endsWith('.exe') && !badRe.test(e.name)) {
          const full = path.join(p, e.name);
          try {
            const sz = fs.statSync(full).size;
            if (sz > 1024 * 1024 && sz > bestSize) {
              bestSize = sz;
              best = full;
            }
          } catch {}
        }
      }
      if (best) return best;
    }
    if (d < maxDepth) {
      for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') {
          stack.push({ p: path.join(p, e.name), d: d + 1 });
        }
      }
    }
  }
  return null;
}

function scanEpicGameFolders() {
  const results = [];
  const roots = ['C:\\Program Files\\Epic Games', 'D:\\Epic Games', 'E:\\Epic Games'];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    let dirs = [];
    try { dirs = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const d of dirs) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      const fullDir = path.join(root, d.name);
      let exe = findShippingExe(fullDir, 4);
      if (!exe) {
        const candidate = findLargestGameExe(fullDir, 3);
        if (candidate) {
          try {
            if (fs.statSync(candidate).size > 5 * 1024 * 1024) exe = candidate;
          } catch {}
        }
      }
      if (exe && fs.existsSync(exe)) {
        results.push({
          source: 'Epic Games',
          name: d.name,
          installPath: fullDir,
          exePath: exe,
        });
      }
    }
  }
  return results;
}

function scanExtraGameFolders() {
  const results = [];
  const skipNames = new Set([
    'windows', 'program files', 'program files (x86)', 'programdata', 'users',
    'perflogs', '$recycle.bin', 'system volume information', 'recovery', 'temp',
    'inetpub', 'msi', 'gamesave', 'hana-packages', 'ei site', 'looksmax project',
    'telegrium', 'wallpeper enge', 'ldplayer', 'mvp', 'hitbox', 'skinplus',
    'активатор', '_minersearchlogs', 'nursultan', 'riot games', 'epic games',
    'steam', 'steamlibrary', 'documents and settings', 'config.msi', 'msocache',
  ]);
  const explicitContainers = [
    'C:\\Games', 'D:\\Games', 'E:\\Games',
    'C:\\Program Files\\EA Games',
    'C:\\XboxGames',
    'C:\\Program Files (x86)\\Ubisoft\\Ubisoft Game Launcher\\games',
    'C:\\Program Files (x86)\\GOG Galaxy\\Games',
    'D:\\SteamLibrary\\steamapps\\common',
    'E:\\SteamLibrary\\steamapps\\common',
  ];
  const driveRoots = ['C:\\', 'D:\\', 'E:\\'];
  const candidateDirs = [];

  for (const dr of driveRoots) {
    if (!fs.existsSync(dr)) continue;
    let entries = [];
    try { entries = fs.readdirSync(dr, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('$')) continue;
      if (skipNames.has(e.name.toLowerCase())) continue;
      candidateDirs.push({ folderName: e.name, fullPath: path.join(dr, e.name), isContainerChild: false });
    }
  }

  for (const c of explicitContainers) {
    if (!fs.existsSync(c)) continue;
    let entries = [];
    try { entries = fs.readdirSync(c, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      if (skipNames.has(e.name.toLowerCase())) continue;
      candidateDirs.push({ folderName: e.name, fullPath: path.join(c, e.name), isContainerChild: true });
    }
  }

  for (const cand of candidateDirs) {
    const shipExe = findShippingExe(cand.fullPath, 4);
    if (shipExe) {
      const baseName = path.basename(shipExe);
      const isFortnite = /^FortniteClient-Win64-Shipping\.exe$/i.test(baseName);
      if (isFortnite) {
        results.push({
          source: 'Локальная сборка',
          name: `Fortnite (${cand.folderName})`,
          profileId: 'fortnite',
          installPath: cand.fullPath,
          exePath: shipExe,
        });
      } else {
        const cleanTitle = baseName.replace(/-Win64-Shipping\.exe$/i, '').replace(/[_-]+/g, ' ').trim();
        results.push({
          source: cand.isContainerChild ? 'Диск' : 'Unreal Engine',
          name: cand.folderName.length >= 2 ? cand.folderName : cleanTitle,
          installPath: cand.fullPath,
          exePath: shipExe,
        });
      }
      continue;
    }

    const unityExe = findUnityExeInDir(cand.fullPath, 2);
    if (unityExe) {
      results.push({
        source: 'Unity',
        name: cand.folderName,
        installPath: cand.fullPath,
        exePath: unityExe,
      });
    }
  }

  return results;
}

function parseEpicManifests() {
  const results = [];
  const manifestDir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  if (!fs.existsSync(manifestDir)) return results;
  try {
    const files = fs.readdirSync(manifestDir).filter((f) => f.endsWith('.item'));
    for (const f of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(manifestDir, f), 'utf8'));
        if (data.DisplayName && data.InstallLocation) {
          const exePath = data.LaunchExecutable
            ? path.join(data.InstallLocation, data.LaunchExecutable)
            : null;
          results.push({
            source: 'Epic Games',
            name: data.DisplayName,
            installPath: data.InstallLocation,
            exePath: exePath && fs.existsSync(exePath) ? exePath : null,
            launchUri: data.CatalogNamespace && data.CatalogItemId && data.AppName
              ? `com.epicgames.launcher://apps/${data.CatalogNamespace}%3A${data.CatalogItemId}%3A${data.AppName}?action=launch&silent=true`
              : null,
          });
        }
      } catch {}
    }
  } catch {}
  return results;
}

function findRobloxExe() {
  const bases = [
    path.join(os.homedir(), 'AppData', 'Local', 'Roblox', 'Versions'),
    'C:\\Program Files (x86)\\Roblox\\Versions',
    'C:\\Program Files\\Roblox\\Versions',
  ];
  let candidates = [];
  for (const base of bases) {
    if (!fs.existsSync(base)) continue;
    try {
      const dirs = fs.readdirSync(base)
        .map((d) => ({ full: path.join(base, d), exe: path.join(base, d, 'RobloxPlayerBeta.exe') }))
        .filter((x) => fs.existsSync(x.exe));
      candidates.push(...dirs);
    } catch {}
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    try { return fs.statSync(b.exe).mtimeMs - fs.statSync(a.exe).mtimeMs; } catch { return 0; }
  });
  return candidates[0]?.exe || null;
}

function findRiotGames() {
  const found = [];
  const installsFile = 'C:\\ProgramData\\Riot Games\\RiotClientInstalls.json';
  if (fs.existsSync(installsFile)) {
    try {
      const valRoots = ['C:\\Riot Games\\VALORANT\\live', 'D:\\Riot Games\\VALORANT\\live'];
      for (const r of valRoots) {
        const exe = path.join(r, 'ShooterGame', 'Binaries', 'Win64', 'VALORANT-Win64-Shipping.exe');
        if (fs.existsSync(exe)) {
          found.push({ source: 'Riot', name: 'Valorant', installPath: r, exePath: exe });
        }
      }
      const lolRoots = ['C:\\Riot Games\\League of Legends', 'D:\\Riot Games\\League of Legends'];
      for (const r of lolRoots) {
        const exe = path.join(r, 'Game', 'League of Legends.exe');
        if (fs.existsSync(exe)) {
          found.push({ source: 'Riot', name: 'League of Legends', installPath: r, exePath: exe });
        }
      }
    } catch {}
  }
  return found;
}

function findExeInDir(dir, targetNames, maxDepth = 4) {
  if (!dir || !fs.existsSync(dir)) return null;
  const targets = targetNames.map((n) => n.toLowerCase());
  const stack = [{ p: dir, d: 0 }];
  let visited = 0;
  while (stack.length > 0 && visited < 400) {
    const { p, d } = stack.pop();
    visited++;
    let entries = [];
    try {
      entries = fs.readdirSync(p, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isFile() && targets.includes(e.name.toLowerCase())) {
        return path.join(p, e.name);
      }
    }
    if (d < maxDepth) {
      for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') {
          stack.push({ p: path.join(p, e.name), d: d + 1 });
        }
      }
    }
  }
  return null;
}

async function readGameOptimizationStates(games) {
  const valid = games.filter((g) => g.exePath);
  if (valid.length === 0) return {};

  const script = `
    $gpuPrefs = Get-ItemProperty 'HKCU:\\SOFTWARE\\Microsoft\\DirectX\\UserGpuPreferences' -ErrorAction SilentlyContinue
    $compat = Get-ItemProperty 'HKCU:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers' -ErrorAction SilentlyContinue
    $map = @{}
    ${valid
      .map((g) => {
        const ep = escapePSString(g.exePath);
        const en = escapePSString(g.exeName || path.basename(g.exePath));
        const id = escapePSString(g.id);
        return `
          $gp = if ($gpuPrefs) { $gpuPrefs.'${ep}' } else { $null }
          $cp = if ($compat) { $compat.'${ep}' } else { $null }
          $ifeoPath = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\${en}\\PerfOptions'
          $cpuP = if (Test-Path $ifeoPath) { (Get-ItemProperty $ifeoPath -Name CpuPriorityClass -ErrorAction SilentlyContinue).CpuPriorityClass } else { $null }
          $map['${id}'] = @{
            gpuHighPerf = ($gp -match 'GpuPreference=2')
            disableFso = ($cp -match 'DISABLEDXMAXIMIZEDWINDOWEDMODE')
            highPriorityIfeo = ($cpuP -eq 3)
          }
        `;
      })
      .join('\n')}
    $map | ConvertTo-Json -Compress -Depth 4
  `;
  return (await runPSJson(script, {}, { timeout: 8000 })) || {};
}

async function discoverGames(hardware) {
  const regSteam = await getSteamPathFromRegistry();
  const steamGames = parseSteamLibraries();
  if (regSteam && fs.existsSync(path.join(regSteam, 'steamapps', 'libraryfolders.vdf'))) {
    // Parse extra Steam library folders if registry SteamPath was outside defaults
    try {
      const text = fs.readFileSync(path.join(regSteam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
      const matches = text.matchAll(/"path"\s+"([^"]+)"/g);
      for (const m of matches) {
        const sa = path.join(m[1].replace(/\\\\/g, '\\'), 'steamapps');
        if (!fs.existsSync(sa)) continue;
        const files = fs.readdirSync(sa).filter((f) => f.startsWith('appmanifest_') && f.endsWith('.acf'));
        for (const f of files) {
          const content = fs.readFileSync(path.join(sa, f), 'utf8');
          const appid = (content.match(/"appid"\s+"(\d+)"/) || [])[1];
          const name = (content.match(/"name"\s+"([^"]+)"/) || [])[1];
          const installdir = (content.match(/"installdir"\s+"([^"]+)"/) || [])[1];
          const fullInstall = installdir ? path.join(sa, 'common', installdir) : null;
          if (name && fullInstall && fs.existsSync(fullInstall) && !steamGames.some((s) => s.appId === appid)) {
            steamGames.push({ source: 'Steam', appId: appid, name, installPath: fullInstall });
          }
        }
      }
    } catch {}
  }

  const epicGames = parseEpicManifests();
  const epicFolderGames = scanEpicGameFolders();
  const extraFolderGames = scanExtraGameFolders();
  const nursultanGames = findNursultanMinecraft();
  const riotGames = findRiotGames();
  const robloxExe = findRobloxExe();
  const minecraft = findMinecraftInstall();
  const customGames = loadCustomGames();

  // Only genuinely verified installed games on disk (ZERO desktop substring guessing!)
  const discovered = [...steamGames, ...epicGames, ...epicFolderGames, ...extraFolderGames, ...nursultanGames, ...riotGames];
  if (robloxExe) {
    discovered.push({
      source: 'Roblox',
      name: 'Roblox',
      installPath: path.dirname(robloxExe),
      exePath: robloxExe,
      launchUri: 'roblox-player:',
    });
  }
  if (minecraft && minecraft.exePath) {
    discovered.push(minecraft);
  }

  const nonGameRe = /steamworks common redistributables|wallpaper engine|proton|redistributable|runtime|directx|vcredist/i;
  const results = [];
  const seenExe = new Set();
  const makeSlug = (s) => String(s || 'game').toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '_').replace(/^_|_$/g, '');

  for (const d of discovered) {
    if (nonGameRe.test(d.name)) continue;

    // Match profile explicitly or by keyword/appId
    const prof = GAME_PROFILES.find((p) => {
      if (d.profileId && p.id === d.profileId) return true;
      if (p.steamAppId && d.appId === p.steamAppId) return true;
      const dn = d.name.toLowerCase();
      return p.matchKeywords.some((kw) => dn === kw || dn.includes(kw));
    }) || null;

    let exePath = d.exePath || null;
    if (!exePath && d.installPath) {
      if (prof) exePath = findExeInDir(d.installPath, prof.exeNames);
      if (!exePath) exePath = findLargestGameExe(d.installPath);
    }
    if (!exePath || !fs.existsSync(exePath)) continue;

    const normExe = path.resolve(exePath).toLowerCase();
    if (seenExe.has(normExe)) continue;
    seenExe.add(normExe);

    if (prof) {
      const isPrimaryMatch = d.name.toLowerCase() === prof.name.toLowerCase();
      const id = isPrimaryMatch ? prof.id : `${prof.id}_${makeSlug(d.name)}`;
      const launchUri = d.launchUri || (d.source === 'Steam' && prof.steamAppId ? `steam://rungameid/${prof.steamAppId}` : null);
      results.push({
        id,
        name: isPrimaryMatch ? prof.name : d.name,
        genre: prof.genre,
        engine: prof.engine,
        accentColor: prof.accentColor,
        installed: true,
        source: d.source,
        iconKey: prof.id,
        exePath,
        exeName: path.basename(exePath),
        launchExe: d.launchExe || null,
        launchUri,
        launchOptions: prof.launchOptions,
        fpsGainEstimate: prof.fpsGainEstimate,
        recommendedSystemTweaks: prof.recommendedSystemTweaks,
        inGameRecommendations: prof.getInGameTips(hardware || {}),
        isCustom: false,
        optimizations: {
          gpuHighPerf: false,
          disableFso: false,
          highPriorityIfeo: false,
        },
      });
    } else {
      const slug = `${d.source}_${d.appId || d.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      results.push({
        id: slug,
        name: d.name,
        genre: `Игра (${d.source})`,
        engine: d.source,
        accentColor: '#2dd4bf',
        installed: true,
        source: d.source,
        exePath,
        exeName: path.basename(exePath),
        launchExe: d.launchExe || null,
        launchUri: d.launchUri || (d.source === 'Steam' && d.appId ? `steam://rungameid/${d.appId}` : null),
        launchOptions: '',
        fpsGainEstimate: '+8–20% плавности',
        recommendedSystemTweaks: ['power_ultimate', 'gpu_hags', 'gpu_game_dvr_off', 'net_nagle_off', 'input_mouse_raw'],
        inGameRecommendations: [
          { setting: 'Режим экрана', value: 'Полный экран', note: 'Минимальная задержка вывода кадров.' },
          { setting: 'Вертикальная синхронизация', value: 'Выкл', note: 'Снижает input lag.' },
          { setting: 'Тени и объёмный туман', value: 'Низко / Средне', note: 'Высокий прирост FPS.' },
        ],
        isCustom: false,
        optimizations: {
          gpuHighPerf: false,
          disableFso: false,
          highPriorityIfeo: false,
        },
      });
    }
  }

  for (const cg of customGames) {
    if (!cg.exePath || !fs.existsSync(cg.exePath)) continue;
    const normExe = path.resolve(cg.exePath).toLowerCase();
    if (seenExe.has(normExe)) continue;
    seenExe.add(normExe);
    results.push({
      ...cg,
      installed: true,
      source: 'Своя',
      optimizations: {
        gpuHighPerf: false,
        disableFso: false,
        highPriorityIfeo: false,
      },
    });
  }

  const states = await readGameOptimizationStates(results);
  for (const g of results) {
    if (states[g.id]) {
      g.optimizations = {
        gpuHighPerf: !!states[g.id].gpuHighPerf,
        disableFso: !!states[g.id].disableFso,
        highPriorityIfeo: !!states[g.id].highPriorityIfeo,
      };
    }
  }

  return results;
}

async function optimizeGame(payload) {
  const { exePath, exeName, gpuHighPerf, disableFso, highPriorityIfeo } = payload || {};
  if (!exePath && !exeName) {
    return { ok: false, error: 'Не указан путь к .exe файлу игры' };
  }
  const ep = escapePSString(exePath || '');
  const en = escapePSString(exeName || (exePath ? path.basename(exePath) : ''));
  const lines = [];

  if (exePath) {
    lines.push(`
      $gpPath = 'HKCU:\\SOFTWARE\\Microsoft\\DirectX\\UserGpuPreferences'
      if (!(Test-Path $gpPath)) { New-Item -Path $gpPath -Force | Out-Null }
      ${gpuHighPerf ? `Set-ItemProperty -Path $gpPath -Name '${ep}' -Type String -Value 'GpuPreference=2;' -Force` : `Remove-ItemProperty -Path $gpPath -Name '${ep}' -ErrorAction SilentlyContinue`}
    `);
    lines.push(`
      $cpPath = 'HKCU:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers'
      if (!(Test-Path $cpPath)) { New-Item -Path $cpPath -Force | Out-Null }
      ${disableFso ? `Set-ItemProperty -Path $cpPath -Name '${ep}' -Type String -Value '~ DISABLEDXMAXIMIZEDWINDOWEDMODE HIGHDPIAWARE' -Force` : `Remove-ItemProperty -Path $cpPath -Name '${ep}' -ErrorAction SilentlyContinue`}
    `);
  }

  let ifeoAdminWarn = false;
  if (en) {
    lines.push(`
      $ifeoPath = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\${en}\\PerfOptions'
      try {
        ${highPriorityIfeo
          ? `if (!(Test-Path $ifeoPath)) { New-Item -Path $ifeoPath -Force -ErrorAction Stop | Out-Null }
             Set-ItemProperty -Path $ifeoPath -Name 'CpuPriorityClass' -Type DWord -Value 3 -Force -ErrorAction Stop
             Set-ItemProperty -Path $ifeoPath -Name 'IoPriority' -Type DWord -Value 3 -Force -ErrorAction Stop`
          : `if (Test-Path $ifeoPath) { Remove-Item -Path $ifeoPath -Recurse -Force -ErrorAction Stop }`
        }
        'IFEO_OK'
      } catch {
        'IFEO_ADMIN_REQUIRED'
      }
    `);
  }

  const res = await runPS(lines.join('\n'), { timeout: 10000 });
  if (res.stdout.includes('IFEO_ADMIN_REQUIRED') && highPriorityIfeo) {
    ifeoAdminWarn = true;
  }

  return {
    ok: true,
    ifeoAdminWarn,
    message: ifeoAdminWarn
      ? 'Настройки GPU и FSO применены. Для высокого приоритета CPU (IFEO) перезапустите Dinaco Boost от имени администратора.'
      : 'Оптимизации игры успешно применены!',
  };
}

async function revertGame(payload) {
  return optimizeGame({
    exePath: payload?.exePath,
    exeName: payload?.exeName,
    gpuHighPerf: false,
    disableFso: false,
    highPriorityIfeo: false,
  });
}

async function boostAndLaunch(payload) {
  const { exePath, launchExe, launchUri } = payload || {};
  // Trim RAM safely & set active scheme before launching
  const { trimRam } = require('./tweakEngine.cjs');
  const ramRes = await trimRam();

  let launched = false;
  if (launchUri) {
    try {
      const { shell } = require('electron');
      await shell.openExternal(launchUri);
      launched = true;
    } catch {
      launched = false;
    }
  } else {
    const targetExe = launchExe && fs.existsSync(launchExe) ? launchExe : exePath;
    if (targetExe && fs.existsSync(targetExe)) {
      spawn(targetExe, [], { cwd: path.dirname(targetExe), detached: true, stdio: 'ignore' }).unref();
      launched = true;
    }
  }

  return {
    ok: launched,
    ramFreedMb: ramRes.freedMb || 0,
    message: launched
      ? `Очищено ${ramRes.freedMb || 0} МБ ОЗУ — игра запущена в игровом режиме!`
      : `Очищено ${ramRes.freedMb || 0} МБ ОЗУ, но путь запуска игры не найден.`,
  };
}

module.exports = {
  discoverGames,
  optimizeGame,
  revertGame,
  boostAndLaunch,
  saveCustomGame,
  loadCustomGames,
};
