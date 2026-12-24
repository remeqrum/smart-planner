# Smart Planner

Личное десктопное приложение для Windows: календарь, задачи, привычки и раздел «Здоровье» (тренировки, питание, замеры тела). Работает полностью офлайн, все данные хранятся на этом компьютере.

Сделано на Tauri 2 (оболочка окна на Rust) и React + TypeScript (интерфейс). Данные лежат в базе SQLite.

## Что нужно установить один раз

| Программа | Зачем | Как проверить |
|---|---|---|
| Node.js (LTS) | запуск интерфейса и сборка | `node --version` |
| Rust (через rustup) | сборка оболочки приложения | `rustc --version` |
| Microsoft C++ Build Tools, набор «Desktop development with C++» | компилятор, нужен Rust на Windows | наличие «Visual Studio Build Tools» в списке программ |
| WebView2 | движок, который показывает интерфейс | уже есть в Windows 10 и 11 |

Установка через winget (PowerShell):

```powershell
winget install --id OpenJS.NodeJS.LTS
```

```powershell
winget install --id Microsoft.VisualStudio.BuildTools --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

```powershell
winget install --id Rustlang.Rustup
```

После установки откройте новое окно терминала, чтобы обновился PATH. Среда разработки занимает около 10-15 ГБ.

## Первый запуск

В папке проекта:

```powershell
npm install
```

Скачивает библиотеки JavaScript в папку `node_modules`. Нужно один раз и после изменения `package.json`.

```powershell
npm run tauri dev
```

Запускает приложение в режиме разработки. Первый запуск долгий (5-10 минут), потому что компилируется Rust-часть, дальше быстрее. Изменения в интерфейсе подхватываются без перезапуска.

Если PowerShell пишет «выполнение сценариев отключено в этой системе», вызывайте `npm.cmd` вместо `npm` (например, `npm.cmd run tauri dev`) или разрешите локальные сценарии один раз для своей учётной записи:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Другие команды

| Команда | Что делает |
|---|---|
| `npm test` | запускает автотесты |
| `npm run dev` | только интерфейс в браузере на http://localhost:1420; данные живут в памяти, пока сервер запущен |
| `npm run build` | проверяет типы и собирает интерфейс |
| `npm run tauri build` | собирает готовый установщик .exe в `src-tauri/target/release/bundle/` |

## Где лежат данные

База: `%APPDATA%\dev.smartplanner.desktop\smart-planner.db`

Файлы, прикреплённые к задачам: папка `attachments` рядом с базой. Приложение хранит там копии, исходные файлы не трогает.

Чтобы начать с чистого листа, закройте приложение полностью (значок рядом с часами, правая кнопка мыши, «Выйти») и удалите этот файл. Структура базы создаётся заново при следующем запуске.

## Структура проекта

```
src/                  интерфейс (React + TypeScript)
  app/                каркас: навигация, разделы, окна редактирования
  components/         общие компоненты
  features/           экраны по разделам (today, health, settings, ...)
  data/               доступ к базе: только через репозитории
  i18n/               переводы RU и EN
  settings/           настройки приложения (значения по умолчанию берутся из системы)
  theme/              каталог тем: стили, палитры, светлый и тёмный режим
  styles/index.css    шрифты, скругления и тени для каждого стиля
dev/                  вспомогательная база в памяти для браузера и тестов
src-tauri/            оболочка на Rust
  migrations/         SQL-миграции базы
  src/lib.rs          подключение плагинов и миграций
  src/background.rs   трей, работа в фоне, запуск вместе с Windows
  src/attachments.rs  файлы, прикреплённые к задачам
```
