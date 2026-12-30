#!/bin/zsh
set -eu
cd -P -- "$(dirname "$0")"
arch=$(uname -m)
[[ "$arch" != x86_64 ]] || arch=x64
tmp=$(mktemp -d "${TMPDIR:-/tmp}/elki-node.XXXXXXXX")
trap 'rm -f "$tmp/node"; rmdir "$tmp"' EXIT
gzip -dc "runtime/node-darwin-$arch.gz" > "$tmp/node"
chmod 700 "$tmp/node"
export QUIZ_NODE="$tmp/node"
if [[ "${1:-}" == --gui ]]; then
  python3 server.pyw
else
  echo 'Чтобы остановить сервер, закройте это окно.'
  "$QUIZ_NODE" server.cjs --folder --open
fi
