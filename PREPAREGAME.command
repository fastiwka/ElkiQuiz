#!/bin/zsh
cd -P -- "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null && [[ -x /Applications/ChatGPT.app/Contents/Resources/node ]]; then
  export PATH="/Applications/ChatGPT.app/Contents/Resources:$PATH"
fi
if ! command -v node >/dev/null; then
  echo 'Установите Node.js LTS с https://nodejs.org/ и снова запустите PREPAREGAME.command.'
  exit 1
fi

if ! node pack.cjs --if-changed; then
  echo 'Не удалось подготовить игру. Проверьте сообщение выше.'
  exit 1
fi

if ! open "$PWD/Ёлки-квиз.html"; then
  echo 'Игра собрана. Откройте Ёлки-квиз.html вручную.'
  exit 1
fi
