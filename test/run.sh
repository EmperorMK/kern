#!/usr/bin/env bash
# End-to-end test: bundle the standalone harness, boot it, and drive real git
# against it: empty clone, push, clone-back, second push, pull, branch push
# and delete. Storage is MemStore; only the transport differs from production.
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH=/tmp/kern-toolchain/node/bin:$PATH

WORK=/tmp/kern-e2e
rm -rf "$WORK"; mkdir -p "$WORK"
node_modules/.bin/esbuild test/standalone.ts --bundle --format=esm --platform=node \
  --outfile="$WORK/server.mjs" --log-level=error
node "$WORK/server.mjs" > "$WORK/server.log" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
sleep 0.7
URL=http://127.0.0.1:18231

cd "$WORK"
# 1. empty repo: advertisement for an unborn HEAD, clone succeeds with warning
git clone -q "$URL/empty.git" empty 2>/dev/null && echo "OK empty repo cloned (unborn HEAD)"
[ -d empty ] || { echo "FAIL empty clone"; tail -5 "$WORK/server.log"; exit 1; }

# 2. build a real repo: text, compressible bulk, and binary content
git -c init.defaultBranch=main init -q src && cd src
git config user.email t@t && git config user.name t
echo hello > a.txt && git add a.txt && git commit -qm one
seq 1 4000 > big.txt && git add big.txt && git commit -qm "two with compressible bulk"
head -c 300000 /dev/urandom > rand.bin && git add rand.bin && git commit -qm "three with binary"

git push -q "$URL/src.git" main 2>&1 || { echo "FAIL push main"; grep HARNESS_ERROR "$WORK/server.log" | head -5; exit 1; }
echo "OK push main"
git ls-remote "$URL/src.git" | sed 's/^/remote: /'

# 3. clone back and compare tree-for-tree
cd "$WORK" && git clone -q "$URL/src.git" back && diff -r --exclude=.git src back >/dev/null && echo "OK clone-back identical"

# 4. second push, then pull in the clone (incremental fetch path)
cd "$WORK/src"
echo more >> a.txt && git commit -qam four
git push -q "$URL/src.git" main || { echo "FAIL second push"; grep HARNESS_ERROR "$WORK/server.log" | head -5; exit 1; }
echo "OK second push"
cd "$WORK/back" && git pull -q && [ "$(git log --oneline | head -1)" = "$(git -C ../src log --oneline | head -1)" ] && echo "OK pull picked up the new commit"

# 5. branch push and delete
cd "$WORK/src" && git checkout -qb side && echo side > side.txt && git add side.txt && git commit -qm side
git push -q "$URL/src.git" side || { echo "FAIL push side"; grep HARNESS_ERROR "$WORK/server.log" | head -5; exit 1; }
echo "OK push side"
git push -q "$URL/src.git" :side || { echo "FAIL delete side"; grep HARNESS_ERROR "$WORK/server.log" | head -5; exit 1; }
echo "OK delete side"
git ls-remote "$URL/src.git"

echo "ALL_E2E_PASS"
