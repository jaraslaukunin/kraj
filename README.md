<p align="center">
  <img src="assets/mark.png" width="64" height="64" alt="Знак Kraj">
</p>

<h1 align="center">Kraj</h1>

<p align="center">Браузер на Chromium с рабочими пространствами и локальным профилем.</p>

<p align="center">
  <a href="https://kraj.jaraslau.dev/"><img alt="Скачать Kraj" src="https://img.shields.io/badge/скачать-Kraj-36519f?style=flat-square"></a>
  <a href="https://github.com/jaraslaukunin/kraj/releases"><img alt="Версии Kraj" src="https://img.shields.io/github/v/release/jaraslaukunin/kraj?include_prereleases&style=flat-square"></a>
  <a href=".github/workflows/windows-release.yml"><img alt="Проверки Windows" src="https://github.com/jaraslaukunin/kraj/actions/workflows/windows-release.yml/badge.svg"></a>
</p>

<img src="assets/kraj-window.webp" alt="Окно Kraj с боковыми вкладками, поиском и быстрыми ссылками" width="100%">

## возможности

- четыре компоновки вкладок, рабочие пространства и палитра команд `⌘K` / `Ctrl+K`
- русский, беларусский и английский интерфейс, темы и перенос закладок через HTML
- локальные пароли и карты с шифрованием средствами ОС
- просмотр PDF, отложенные PDF-вложения для веб-чатов, включая сервисы по своему HTTPS-адресу, и отдельная отправка через OpenAI API
- загрузки с временными файлами `.krdownload` и системное назначение браузером по умолчанию

## скачать

| платформа           | сборка                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| macOS Apple Silicon | [DMG](https://github.com/jaraslaukunin/kraj/releases/download/v0.4.7/Kraj-0.4.7-arm64.dmg)         |
| Windows x64         | [EXE](https://github.com/jaraslaukunin/kraj/releases/download/v0.4.7/Kraj-0.4.7-windows-x64.exe)   |
| Windows ARM64       | [EXE](https://github.com/jaraslaukunin/kraj/releases/download/v0.4.7/Kraj-0.4.7-windows-arm64.exe) |

на [сайте Kraj](https://kraj.jaraslau.dev/) есть выбор сборки по платформе и инструкции по первому запуску.

## запуск из исходников

нужен Node.js 22.21+, 24 или 26.

```sh
git clone https://github.com/jaraslaukunin/kraj.git
cd kraj/browser
npm ci
npm run dev
```

`npm run check` проверяет типы, линт и модульные тесты. `npm run test:desktop` проверяет приложение в Electron. команды сборки и детали профиля описаны в [руководстве проекта](browser/README.md).

код приложения, тесты и конфигурация сборки находятся в [browser/](browser/). сайт загрузки находится в корне репозитория. [архитектура](browser/ARCHITECTURE.md) · [дизайн](browser/DESIGN.md) · [выпуски](https://github.com/jaraslaukunin/kraj/releases)
