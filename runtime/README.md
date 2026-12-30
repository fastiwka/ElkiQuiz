# Компоненты локального сервера

В архиве игры есть всё для запуска без установки и без обращения к npm. В Windows x64 используется оригинальный node.exe. На Mac скрипт распаковывает подходящий бинарный файл во временную папку на время работы сервера.

- Node.js 24.24.0 из [официального дистрибутива](https://nodejs.org/dist/v24.24.0/). Проверены [контрольные суммы](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt) архивов win-x64.zip, darwin-arm64.tar.gz и darwin-x64.tar.gz. Для macOS файлы bin/node упакованы командой `gzip -n -c`. Лицензия в [LICENSE-node.txt](LICENSE-node.txt).
- [ws](ws/LICENSE) 8.23.4 и [qrcode-terminal](qrcode-terminal/LICENSE) 0.12.0 из package-lock.json. Используются index.js, lib и package.json из ws и vendor/QRCode из qrcode-terminal. При смене версий обновите эти копии и лицензии.
