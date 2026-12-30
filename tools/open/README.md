# Runtime data

All runtime files are versioned in Git. Node.js 22.12 or newer and npm suffice to play. Installation runs [checkout.mjs](checkout.mjs), which assembles `public/` from `assets/` and the selected map. It validates the phone map, rejects symbolic links and preserves local changes. Keep editable copies outside generated directories.

| Command | Purpose |
| --- | --- |
| `npm run assets` | Prepare an empty checkout or recognize an installed copy |
| `npm run assets -- --verify` | Verify every installed file against the selected Git sources |
| `npm run assets -- --from ../packs` | On an empty checkout with a matching ZIP manifest, install from local archives and compare their contents to Git |
| `bash tools/open/without-survey.sh ../garua-open` | Create a fresh local root commit from HEAD with the fallback city and no survey directory, remotes, old objects or tags |

If the selected map changes, move your local `public/` aside before running the installer. The export command leaves the original checkout, its remotes and other people's copies intact. Removing material already pushed to a host also requires the owner's intervention on that host, including old tags, releases, forks and cached copies.

The optional [pack builder](packs.mjs) produces deterministic local ZIPs under 600 MiB with a SHA-256 manifest. After building, run `node tools/open/packs.mjs --dist dist --out ../packs --tag v0.5.0`, then verify with `node tools/open/assets.mjs --root ../packs --verify --from ../packs`. Keep all licence notices. The [survey limitations](../../docs/open/DATA.md) also apply to copies in archives.
