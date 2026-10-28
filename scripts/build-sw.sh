#!/usr/bin/env bash
# Builds the service-worker bundle. `npm run build` produces the ES-module
# bundle for local wrangler use, but the deployable artifact is this SW
# build: the upload path available for deploys sends JS parts with a
# Content-Type the Cloudflare API parses as CommonJS, which rejects the ESM
# bundle, and the SW format needs no module content type. Classes are
# re-declared at global scope in the footer because the IIFE wrapper hides
# the bundled classes from the runtime's DO registration.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH=/tmp/kern-toolchain/node/bin:$PATH
node_modules/.bin/esbuild src/index.ts --bundle --format=iife --global-name=KernNS \
  --platform=neutral --target=es2022 --outfile=dist/index.sw.js --legal-comments=none \
  --footer:js='class KernRepo extends KernNS.KernRepo {}
class KernRegistry extends KernNS.KernRegistry {}
var __kernApp = KernNS.default;
addEventListener("fetch", function (event) {
  event.respondWith(__kernApp.fetch(event.request, {
    REPOS: globalThis.REPOS,
    REGISTRY: globalThis.REGISTRY,
    ADMIN_TOKEN: ADMIN_TOKEN_REDACTED,
  }, event));
});'
echo "built dist/index.sw.js"
