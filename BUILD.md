# Goose Verse

Open `index.html` directly, or serve this folder at `/goose-verse/`. Only the self-contained HTML is needed at runtime. Keep the source with the page in the repository for future edits. No service, CDN, network fetch or build on Pages is required.

## Build on Linux x86-64

Run in this directory with Node.js 24.24.0, npm, curl, GNU coreutils and tar. Compile the scene with [mewhhaha/goose-to-wasm v2026.6-23](https://github.com/mewhhaha/goose-to-wasm/releases/download/v2026.6-23/goose-to-wasm-v2026.6-23-linux-x64.tar.gz) and bundle the browser files. The downloaded SDK and node_modules are local build tools.

```sh
set -eu
sdk=$(mktemp -d)
curl -fLsS 'https://github.com/mewhhaha/goose-to-wasm/releases/download/v2026.6-23/goose-to-wasm-v2026.6-23-linux-x64.tar.gz' -o "$sdk/compiler.tar.gz"
echo "53a0b3e3e104bd6852d681755c4246b6ef960a91c3e1cae66d7a8abcff6bf557  $sdk/compiler.tar.gz" | sha256sum -c -
tar -xzf "$sdk/compiler.tar.gz" -C "$sdk"
"$sdk/goose-to-wasm-v2026.6-23-linux-x64/bin/goosew" scene.goose --library -O2 -o scene.wasm
npm install --no-save --ignore-scripts --no-audit --no-fund three@0.174.0 esbuild@0.28.2
node pack.mjs
sha256sum scene.wasm index.html
```

Expected SHA-256 for the original inputs

```
8e00cfdd906efb0ca22373918cdc0a3d758d246f2300a4ed90749bfd67704282  scene.wasm
8a8b66b7b2fa4c96b8fbf514ac3a718c9017034e25f9b2385f0f6f66d95d965b  index.html
```

## What to edit

* `scene.goose` compiles to `scene.wasm`. Goose computes the swimming path, head and scarf movement, camera orbit, bank and target, mountain heights, neck profile and wake. The host supplies sine and cosine to Goose. No I/O is required.
* `view.js` maps native scroll to a fraction between zero and one, passes it to the Wasm exports and uses Three.js to tessellate, shade and draw the scene in WebGL 2. It redraws on demand. Canvas resolution is capped at 1.5 device pixels per CSS pixel and two million pixels overall.
* `template.html` holds the accessible navigation, directory, CSS, subset fonts and font licenses. Update the public links there.
* `wide.webp`, `square.webp` and `tall.webp` are opening renders for reduced motion, disabled scripting or unavailable graphics. They are checked-in inputs. To refresh after an art change, open the new page at scroll zero in Chromium at 1600 × 1000, 1050 × 1200 and 780 × 1688 respectively. Wait for `html.live`, hide `nav,h1,.enter,.stage:after` with `display:none!important`, capture each viewport as WebP and rerun the packer.
* `pack.mjs` bundles Three.js with its `THREE-LICENSE.txt`, the browser code, WebAssembly bytes and posters into `index.html`. Rerun it after edits. Changes made directly to the generated page will be overwritten.

## Preview

Serve the parent folder with `python3 -m http.server 8080 --bind 127.0.0.1` and visit http://127.0.0.1:8080/goose-verse/. Check the animated camera by scrolling halfway through the first screen. Tab to Projects and press Enter, then use Back to top. With reduced motion enabled, expect a single still hero followed by the same directory.
