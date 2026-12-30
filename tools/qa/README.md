# Local browser tests

These optional tests use a real Chromium session and a local production build. Use a WebGPU-capable machine. From the project root run

```sh
npm ci
npm run build
npm install --no-save --package-lock=false playwright@1.66.1
npx playwright install chromium
node tools/qa/return.mjs normal
node tools/qa/recovery.mjs saves
```

Run one case at a time. The return cases are `normal`, `corrupt`, `blocked` and `quota`. They check the Spanish menus, keyboard navigation and the city cache. The recovery cases are `glass`, `intro`, `travel`, `drive` and `saves`. Each starts in an isolated browser. Playwright and Chromium are optional downloads. Installing them does not need a Cloudflare account.

The launcher serves the local build on loopback. You can set `QA_URL` to your existing local preview origin instead. Use `QA_OUT` for screenshots and reports, `QA_READY` for the startup timeout in seconds and `QA_CHROMIUM` for an existing Chromium executable. Leave these unset to use a temporary output folder and the default Playwright browser.
