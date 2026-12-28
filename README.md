# Dinaco Boost

Лёгкий и быстрый оптимизатор ПК и игр для Windows с глубоким сканированием железа, 68 обратимыми системными параметрами и автообновлениями через GitHub Releases.

## Возможности
- **Глубокое сканирование железа** (CPU + кэш L2/L3, GPU + VRAM + драйвер, дисплей/Гц, ОЗУ Dual Channel, здоровье SSD, флаги ядра HAGS / Game Mode / VBS).
- **68 обратимых оптимизаций** + 4 готовых профиля (`Киберспорт`, `Максимум FPS`, `Чистая Windows`, `Полный пакет`) и полный откат.
- **Умный поиск игр** (Steam, Epic Games, Riot, Roblox, Minecraft / Nursultan, локальные UE/Unity сборки) с официальными иконками.
- **Встроенные инструменты**: очистка мусора и шейдер-кэша, автозагрузка, мониторинг ресурсов, тест мыши (Гц + дабл-клик), матрица пинга до игровых серверов (TCP RTT + джиттер).
- **Command Palette (`Ctrl+K`)**, горячие клавиши **`Ctrl+1..5`**, живой **Игровой режим** в шапке окна.
- **Живые интерактивные WebGL-темы**: `Liquid Silk`, `Solar Eclipse`, `Glacier Pearl`, `Pure OLED`.
- **Автообновления** прямо из приложения через GitHub Releases.

## Разработка
```bash
npm install
npm run typecheck
npm run build
```

## Обновление и релизы
Релизы публикуются на [GitHub Releases](https://github.com/Wert1y51/dinaco-boost/releases) с архивом `dinaco-boost-update.zip` (содержит `dist/`, `electron/`, `assets/`, `package.json`).
