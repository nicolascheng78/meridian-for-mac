# Meridian website

The published site is in `docs/`. GitHub Pages serves it from `main` at [the public project URL](https://nicolascheng78.github.io/meridian-for-mac/). All asset paths and downloads are relative. Pages needs no package installation, build command, secret, database or application server. The website uses local fonts under their included licenses. It has no analytics script or remote fonts. Like other hosts, GitHub processes HTTP requests for the files it serves.

The demo, clock and example reports use fictional data. The Mac app handles tunnels, SSH, exit checks and optional DeepSeek requests. The website only simulates the controls. Keep all credentials out of this project.

## Local checks

From the project root, the following tools can be installed for development with Node.js 24. Python 3.10 or newer runs the packaging and public verification scripts with its standard library.

```sh
npm install --prefix studio --no-save sharp@0.35.5 jsdom@27.4.0 css-tree@3.1.0 playwright@1.62.1
cd studio
npx playwright install chromium webkit
cd ..
node studio/check.cjs
node studio/pages-test.cjs
```

`check.cjs` verifies HTML references, CSS, content security policy hashes, the animated demo controls, guide search and checksums. `pages-test.cjs` temporarily serves the checked-in files on a random port bound to loopback. It exercises the project subdirectory, rejects unexpected destinations, and covers real downloads, keyboard navigation, motion, dialogs and responsive layout in Chromium and WebKit. Use `node studio/pages-test.cjs chromium` to run one engine. Set `CHROMIUM_PATH` for a system binary or `MERIDIAN_SHOTS` for a local Chromium screenshot directory outside the published files.

WebKit testing on Linux cannot verify native macOS app behavior. See the [Mac test record](../docs/downloads/TESTING.txt).

## Editing

- `docs/index.html`, `docs/meridian.css` and `docs/meridian.js` contain the page, styles and browser behavior. Use the original CSS and JS files when editing the offline package and rerun the export step below.
- `node studio/dusk.cjs` draws both panoramas using a seeded vector scene, reflected water and grain. `node studio/tide.cjs` rewrites just the marked vector layer in the homepage. Both use a 1,920 × 1,080 coordinate grid. Keep generated markup between its paired comments.
- `node studio/pages-test.cjs postcard` produces the static social preview using a local, reduced-motion screenshot.
- `node studio/assets.cjs /path/to/release-folder` refreshes the previews, web manual and downloads. Use a trusted release directory with `Meridian/`, `SHA256SUMS.txt` and the verified app, guide and full source files. The website export by itself lacks the unpacked Mac sources. Review notice text, file sizes, version and tests for each release and preserve prior download URLs.
- `python3 studio/package.py` creates `scratch/Meridian-Website.zip` with the hosting files, studio tools and local HTML entry points. Its optional argument is an output ZIP path.

## After publication

Run `python3 studio/verify-live.py` from a checkout matching the deployed revision. This fetches all public site files over HTTPS and compares SHA-256 digests, including both ZIPs. Each run transfers approximately 81 MB. A content mismatch may mean a previous version is still cached. Verify the deployment status and recheck before announcing an update.
