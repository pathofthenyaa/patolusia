# FFXIV Tools — offline database contract

Status: required acceptance criteria; not yet implemented or accepted.

## Scope

After an explicit initial installation, the static catalogues, searches and relations must work without network access: Hunts, FATE catalogue, Gathering, Vistas, Treasure, Duty, Blue Magic, Armoury, Item Finder, Housing and Craft Planner. Market quotes, live market searches and other genuinely live data remain online-only. Never present stale prices as current. Hunts/FATE catalogue data is not live spawn tracking. Alarm evaluation and Eorzea time/weather computations run locally while the app is active; OS/browser background execution is not guaranteed.

Map recognition, icons, maps and glamour previews require their respective local assets; availability must be shown accurately. Optional large assets may be managed as separate offline packs. Full offline mode includes a locally available SQLite WASM runtime and its companion files, app modules, CSS and worker code; no CDN runtime dependency after installation.

## Data ownership and updates

- Immutable versioned game data and user-generated data (lists, favorites, alarms, completion, settings) are separate stores.
- Retain the last working dataset until its replacement has been fully downloaded, verified against the manifest (byte length and SHA-256), schema-checked, opened and validated. Never overwrite the active file in place. A failed/interrupted update leaves it usable.
- One active database version per worker/session; coordinate updates across tabs. Close databases before replacing or deleting their OPFS files.
- Keep a manifest with schema version, dataset version, source snapshot hash, size, SHA-256 and compatible app/runtime version. The manifest and artifact are delivered through trusted same-origin HTTPS. A checksum alone is not a signature.
- Store the database in OPFS; request persistent storage where supported, handle quota errors and browser eviction gracefully. No promise of permanent storage.
- Do not publish raw datasets, derived databases or third-party assets before redistribution terms have been reviewed. Local development builds can use the existing verified source acquisition pipeline.

## Acceptance gates (stages 5–9)

1. Complete initial installation; reload offline from a cold browser start and open each supported static module. Test Android, iOS and desktop independently.
2. Compare results and relationships against legacy data; test search, filters, saved selections and cross-module navigation without network.
3. Interrupt download, corrupt bytes, mismatch schema, exhaust quota, and simulate concurrent tabs. Confirm the previous usable version and all user data survive.
4. Disable network for Marketboard/price lookup. Show a clear unavailable state, no indefinite loading and no misleading prices.
5. Check maps/icons/models that are installed versus missing; no hidden network dependency for an advertised installed offline pack.
6. Confirm update and rollback paths; only remove legacy indexes after regression and offline acceptance.
7. Verify alarms while app is active, including time change and resume; state browser background limitations explicitly.

The isolated Android diagnostic passed SQLite/OPFS. Production installation, runtime caching, asset packs, migration and offline acceptance are outstanding.

## Runtime staging and cache (development integration)

- Stage the pinned npm package with `node scripts/ffxiv-db/stage_runtime.mjs PACKAGE_DIRECTORY ffxiv-tools/db-dev/vendor/sqlite-wasm`. The output is a runtime-only directory, including upstream notices and the SHA-256 inventory; the script refuses to overwrite an existing output.
- The settings panel's explicit Check operation prepares the verified runtime cache from the same-origin directory. A completion marker is written only after every asset has been checked and cached. The service worker serves completed runtime files from a separate versioned cache that survives normal application-cache revisions. No automatic CDN fallback.
- Browser CI uses the staged runtime and the production runtime-cache fetch route, without putting the runtime in the generic test precache. This is still a private development test, not deployment or mobile acceptance.
- The runtime directory and database are not yet deployed to the public site. Review distribution terms before publishing; do not include game data in the runtime package. An activated compatible service worker is required for offline runtime reads.
