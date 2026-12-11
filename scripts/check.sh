#!/bin/sh
set -eu
for f in hub.js shared/*.js games/*/game.js games/wordfall/main.js; do
  echo "checking $f"
  node --check "$f"
done
npm test
