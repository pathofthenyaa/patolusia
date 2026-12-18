# FFXIV Tools — offline database contract

Status: required acceptance criteria; not yet implemented or accepted.

## Scope

Deployment context (user clarification, 2026-12-15): FFXIV Tools is intended for private use by two people, not a public product. Target devices: Samsung Galaxy S24 Ultra (Android) and Apple iPhone 15 Pro (iOS). Both are mandatory real-device acceptance targets for offline installation, storage capacity and persistence, PWA lifecycle, camera/gallery recognition, alarms while active, and supported 3D rendering. Prioritize a simple private installation and maximum offline functionality; no public distribution service or multi-user infrastructure is required. Private intended use is distinct from public access to a repository, Pages site or downloadable package. Where publication is not authorized, keep acquired assets and generated game-data packages local or in an appropriately restricted delivery channel, and consider import from each user's game installation. Existing publication safeguards remain in force.

**User requirement (2026-12-15): everything technically possible must work offline after explicit installation of the relevant data and assets. Offline-first is a release requirement, not merely an optional catalogue feature.**

After an explicit initial installation, the static catalogues, searches and relations must work without network access: Hunts, FATE catalogue, Gathering, Vistas, Treasure, Duty, Blue Magic, Armoury, Item Finder, Housing and Craft Planner. Market Board item discovery, static filters, item details, marketability snapshot and server topology must also work offline. Only genuinely live information (current prices, listings, recent market history, new official news, and any real-time external state), remote destinations and downloading updates require connectivity. Never present stale prices as current. Hunts/FATE catalogue data is not live spawn tracking. Alarm evaluation and Eorzea time/weather computations run locally while the app is active; OS/browser background execution is not guaranteed.

Map recognition, icons, maps and glamour previews require their respective local assets; availability must be shown accurately. Large assets may be managed as separate installable offline packs, but this is a delivery choice, not an exemption from offline functionality. Provide an explicit install-all option where storage and rights permit, per-pack sizes/status, integrity verification, update/rollback, and removal independent of user data. Do not equate browser opportunistic caching with an installed pack.

### Required offline coverage

- Gear & Glamour Browser: local equipment search, all filters, item details, acquisition sources, set membership and photos; no required XIVAPI query for static data.
- Housing, collections, Item Finder, Craft Planner, Gathering, Duty and Market Board: static details, sources, icons, relevant images, maps and cross-module navigation; calculations and user lists remain local. Mark any unavailable live price explicitly.
- Treasure Maps: all coordinates, catalogue, dungeons, rewards, source relations, maps/textures, templates, local recognition algorithms and their complete dependencies for camera/gallery/live recognition; missing assets must be clearly identified and installable. Camera permissions/device limitations are separate from network availability.
- Glamour Dresser: offline model/texture and dye data, compatible local 3D runtime, rendering and supported equipment/race combinations once their assets are installed. This requirement does not assert that unfinished 3D features already work.
- Vistas, Hunts, FATE, alarms, user completion, favorites, routes, trip planner and other local interactions must have no network prerequisite. Display previously cached news only with its last refresh time, never as current.
- Inventory all network requests by module. Classify them as static (replace with local data/assets), genuinely live (explicit offline state), or blocked (document exact licensing, platform, missing source or technical constraint and proposed remedy). A static feature cannot be declared complete solely because its adapter exists or an external image happens to be cached.
- Review rights for every distributable asset. If redistribution is not authorized, investigate permitted local import from user-owned game files or another authorized source; do not silently publish restricted assets or promise availability without verification. Full offline mode includes a locally available SQLite WASM runtime and its companion files, app modules, CSS and worker code; no CDN runtime dependency after installation.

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
4. Disable network for Marketboard/price lookup. Static item search and filters must still work; live pricing/listings show a clear unavailable state, no indefinite loading and no misleading prices.
5. Check maps/icons/photos/models, installed versus missing packs, camera/gallery recognition, and all static searches/details with network blocked from a cold start. Validate both an install-all configuration and individually selected packs, and record any unavoidable exceptions with reasons. No hidden network dependency for an advertised installed offline pack.
6. Confirm update and rollback paths; only remove legacy indexes after regression and offline acceptance.
7. Verify alarms while app is active, including time change and resume; state browser background limitations explicitly.

The isolated Android diagnostic passed SQLite/OPFS. Production installation, runtime caching, asset packs, migration and offline acceptance are outstanding.

## Runtime staging and cache (development integration)

- Stage the pinned npm package with `node scripts/ffxiv-db/stage_runtime.mjs PACKAGE_DIRECTORY ffxiv-tools/db-dev/vendor/sqlite-wasm`. The output is a runtime-only directory, including upstream notices and the SHA-256 inventory; the script refuses to overwrite an existing output.
- The settings panel's explicit Check operation prepares the verified runtime cache from the same-origin directory. A completion marker is written only after every asset has been checked and cached. The service worker serves completed runtime files from a separate versioned cache that survives normal application-cache revisions. No automatic CDN fallback.
- Browser CI uses the staged runtime and the production runtime-cache fetch route, without putting the runtime in the generic test precache. This is still a private development test, not deployment or mobile acceptance.
- The runtime directory and database are not yet deployed to the public site. Review distribution terms before publishing; do not include game data in the runtime package. An activated compatible service worker is required for offline runtime reads.

## Schema 12 development migration

Schema 12 adds equipment dye counts and typed Teamcraft map/place payloads. The unpublished development database uses a separate OPFS/IndexedDB namespace from schema 11: old development files are retained, schema 12 requires a fresh installation. This is not a production schema-upgrade mechanism. User settings, completion and favorites keep their existing storage. Full production upgrade/rollback across schemas remains an acceptance gate. Local item queries and source hydration do not make remote image packs available. Quest issuer/location and unsupported reference namespaces must be completed from verified data before full offline acceptance.

## Static network inventory and private asset packs (stage 1)

| Area | Remaining work after catalogue migration |
| --- | --- |
| FATE, Hunts, Vistas | Offline cold-start and mobile acceptance; no live spawn promise. |
| Gathering, Duty, Finder, Craft, Market | XIVAPI icons; source-reference gaps (including quest issuer/location, missing names); live prices only online; audit cross-module and shell settings. |
| Treasure | Map textures for recognition and location display; icons and dependencies of camera/gallery/worker pipeline. Texture import is wired but real recognition with installed assets remains untested. |
| Gear | Item icons, set/member photos from Armoury Collection; all filters and local references must be tested. |
| Housing | Item icons and ff14housing photographs; local photo identifiers already in SQLite. |
| Collections | FFXIV Collect icons/images; linked Market item metadata still has a network path. |
| Glamour Dresser | Pinned Three.js and model-viewer CDN dependencies, model/texture/dye packs and complete local renderer. |
| Shell | Offline data/asset installation, private delivery, alarm and navigation acceptance, cached news (future). |

Initial private image pack implementation: `.ffpack` is a little-endian uint32 header length, UTF-8 JSON manifest (schema 1, kind, entries with canonical URL, size, SHA-256, MIME) and sequential image bytes. Icons and maps only; no scripts, HTML, JSON APIs, or price data. One file up to 1 GiB of payload, individual assets up to 32 MiB. The browser imports explicitly selected local files, verifies each checksum, stages into a versioned cache and switches the pointer after completion; retains one prior pack, supports cancellation/removal/rollback, independent of user data. Cache status checks manifest-relative entry count, not total game coverage or continuous byte integrity. The service worker resolves supported XIVAPI image requests; Treasure also checks installed textures directly. Other image sources and local 3D libraries are not yet integrated. Browser quota and actual mobile support remain to be tested.

Private build workflow (never commit generated files):

```sh
python3 scripts/ffxiv-db/build_asset_pack.py inventory /private/game.sqlite3 /private/image-inventory.json
python3 scripts/ffxiv-db/build_asset_pack.py build icons /private/image-inventory.json /private/export /private/icons.ffpack
python3 scripts/ffxiv-db/build_asset_pack.py build maps /private/image-inventory.json /private/export /private/maps.ffpack
````
The inventory enumerates normal/high-resolution item and event-item icon paths and canonical Teamcraft map URLs. Supply authorized local image exports at the listed paths first. The builder does not download assets. Missing files fail the build; the inventory does not yet include every special UI icon, collection image or all map variants. A complete inventory and coverage comparison are required before final acceptance. The 1 GiB per-pack cap is provisional: actual sizes/phone quotas determine final partitioning. No asset or generated game database has been published by this change.

## Image packs stage 2

The shared importer and image service-worker route now support five independent kinds: icons, maps, housing, gear, collections. Existing icon/map packages retain the same format and namespace. The asset inventory includes Housing photo candidates (both numbered variants, existence not yet verified), Gear shot and member icon URLs, and Collection icon/image URLs. Unknown URL types are reported explicitly, not treated as covered. The CI count-only report includes candidate counts and unsupported hosts; it publishes no game images or asset URL list. Browser regression uses generated images for each kind, including Unicode Gear paths. Collection-to-Market item metadata uses the installed SQLite reader. Actual source availability, private authorized extraction/acquisition, full coverage, multi-part packs exceeding the provisional 1 GiB limit, photo zoom and mobile acceptance remain open. No game assets have been acquired or published in this stage.

## Dresser runtime preparation

Pinned Three.js 0.179.1 and @google/model-viewer 4.1.0 are staged in a separate same-origin directory, `ffxiv-tools/db-dev/vendor/dresser-runtime/`, from separately installed npm packages (model-viewer's peer dependency differs from the standalone Three version). The stager copies only the identified module dependency closure, the viewer's prebuilt bundle, package metadata and notices. A distinct hash manifest/cache is used; no unverified JavaScript is accepted by the image pack importer. A private Chromium probe exercises module imports, generated self-contained GLB parsing, WebGL drawing and viewer registration with the network disabled. No game model or third-party assets are published. The production Dresser remains unchanged until the runtime probe passes and private delivery is arranged. Further gates: dependency/notice review, actual local viewer rendering and slot/shape UI integration, no required remote decoder or texture requests, saved local model catalogues, and both mobile devices. Compressed GLB extensions needing extra decoders are not part of this initial probe.

## Dresser runtime UI integration

CI 49589094119 verified the local Three.js and Model Viewer runtime probe. Dresser 1.201 now resolves the engine exclusively from the verified same-origin runtime directory/cache, including preview and slot/shape labs. The local runtime status/install action is available in the module; opening a model also attempts runtime preparation when online. Until the pinned runtime files are staged at the private deployment origin, a first-time installation cannot succeed; there is no silent CDN fallback. The supported initial GLB format is self-contained and does not use external decoder extensions (Draco, BasisU, Meshopt). The new acceptance test exercises the actual Dresser page with generated GLB fixtures offline. Game-model library/import pipeline, additional decoders if required, mobile acceptance, and private distribution remain open. The count-only inventory from CI 49589094119 identified 52,674 icons, 1,133 maps, 5,970 housing photos, 18,908 gear images and 476 collection images, plus 4,008 unsupported XIVAPI URLs. These are candidates, not acquired images.

## Image packs stage 3 — multipart and XIVAPI formats

XIVAPI icon assets support PNG, WebP and JPEG, and composed maps support the default or explicitly requested PNG/WebP/JPEG formats. Format remains part of the canonical URL; the inventory does not merge different encodings. FFXIV Collect uses WebP in published API examples. See https://v2.xivapi.com/api/docs and the next count-only CI report for the measured remaining unsupported URLs. This change does not assert that every earlier unsupported URL is now covered.

A single category can now be packaged into multiple .ffpack files. Schema 1 single files remain supported; schema 2 part headers contain a shared SHA-256 set ID, 1-based part index and total part count. The set ID hashes the canonical ordered entries (including URL, size, content hash and MIME); all parts must be selected together, any order, no missing/duplicate parts or duplicate assets, maximum 128 parts, 100,000 assets, 64 GiB total, 1 GiB per part. Install verifies and stages all bytes before switching the category's pointer; cancellation, failure or quota error leaves the previous active pack intact. The UI shows total progress and current part. Actual supported capacity and mobile file-picker behavior remain device-test gates.

Build from authorized locally exported images, using the inventory created earlier:

```sh
python3 scripts/ffxiv-db/build_asset_pack.py build-set icons /private/image-inventory.json /private/export /private/icons-set --part-mib 256
````
Repeat for maps, housing, gear and collections. Select all .ffpack parts of one category simultaneously; do not select the informational set-report.json. A missing candidate remains a blocker for a complete pack; acquisition and source availability are not verified yet. The builder refuses incomplete or changed source files, duplicate assets and an existing destination directory. No real game asset was downloaded or published in this step.

Dresser renovation: user requested that Dresser development be deferred. Retain the completed runtime work, but do not require unfinished Dresser UI acceptance for the remaining catalogue and image-pack work. CI reports the actual UI test as SKIPPED by default; it remains available through the dresser_ui workflow_dispatch flag. The independently tested engine probe remains active. Dresser models and further 3D work are out of this phase.

## Dresser scope clarification — model-independent UI

The owner clarified that the Dresser interface may be developed during renovation, but game models/textures and the actual fitting pipeline are not ready. Dresser 1.202 provides an offline outfit editor using the installed SQLite equipment catalogue, filtered by the selected equipment slot. The existing outfit key and item IDs are preserved, names are hydrated locally, and manual ID selection remains diagnostic-only. The empty preview explicitly indicates that 3D fitting is not yet available; race/gender selections do not imply verified model compatibility. Existing local GLB/slot/Shape Keys laboratories are retained. The model-independent outfit UI is now a mandatory offline browser acceptance check; actual 3D UI acceptance remains optional until the models/renderer work resumes. No game models or textures were acquired or generated by this change.


## Private image export preparation

CI 49595995041 passed the model-independent Dresser outfit test, multipart installation and source retry regression. Updated inventory: 56,681 icons, 1,133 maps, 5,970 housing photos, 18,908 gear photos/icons and 476 collection images (83,168 candidates total); one XIVAPI URL remains unclassified. The count-only report now includes URL path/query patterns for remaining unsupported entries, without publishing image payloads.

`prepare_local_assets.py` prepares an authorized local export for the existing pack builder. It accepts inventory-relative paths or an explicit JSON array of {url,file} associations. XIVAPI icon candidates can also be matched to the exact exported texture path under ui/icon (PNG, WebP or JPEG); normal and high-resolution textures are not substituted for one another. The cache uses the actual MIME type; the preparation script does not transcode images. Missing and malformed files are reported individually, never fabricated. The source and destination must be separate, and the destination must not exist. A coverage report is written even for incomplete exports; the CLI exits with code 2 if candidates are missing, invalid or unclassified. The report is private, not a release artifact or proof of licensing.

```sh
python3 scripts/ffxiv-db/build_asset_pack.py inventory /private/game.sqlite3 /private/image-inventory.json
python3 scripts/ffxiv-db/prepare_local_assets.py /private/image-inventory.json /private/authorized-export /private/prepared-images
python3 scripts/ffxiv-db/build_asset_pack.py build-set icons /private/image-inventory.json /private/prepared-images /private/icons-set --part-mib 256
```

Repeat the final command for each fully covered category. Optional --mapping accepts an explicitly prepared local mapping JSON; --kind limits the preparation to selected categories. Do not treat an incomplete coverage report or a generated fixture as a production asset package. Real image collection and actual export sizes cannot be verified without access to the authorized source files. No raw image data was published.


## Local game icon exporter and probe

The read-only exporter uses pinned Lumina 7.6.1 (.NET SDK 10) to decode the first BGRA mip from each explicitly inventoried `ui/icon/...tex` texture and encode PNG with alpha. No game archive is modified; no game graphics are downloaded by the icon exporter. Source: https://github.com/NotAdam/Lumina/tree/7.6.1. Actual game decoding requires the local installation and remains a device-side acceptance gate.

Run from the root of a current local Patolusia checkout:

```sh
python3 scripts/ffxiv-db/export_assets.py
```

The script discovers common Steam install locations, or accepts `--game /path/to/FINAL FANTASY XIV Online`. Its working directory defaults to ~/FFXIV-Offline-Assets; use --work for a separate directory outside the repository and game installation. An existing local SQLite database can be passed with --db. Otherwise the script acquires the locked metadata sources and builds the core locally. By default it selects 40 distinct game texture paths, deduplicating alternate requested encodings. It creates icon-export-report.json under export/, result-sample.json, a prepared sample directory and, only if every selected icon candidate is present, a sample icon package. Sample packs are not production-complete categories and must not replace an installed production pack.

An optional `--map-samples 3` retrieves up to three composed XIVAPI map images sequentially for the diagnostic, only if permitted by the provider and rights holder. It is not a bulk downloader or an implementation of local map composition. Full icon export is enabled by --full-icons; do not activate a full category if any expected texture is missing. Housing/Gear/Collection photos and complete composed maps still require separate authorized exports. No full image library or game asset is published. CI compiles the exporter and tests the planning code without acquiring game images.


## Production cutover — metadata first, images deferred

The owner requested that metadata installation and module cutover be completed and accepted before adding any graphic package. The completed 56,681-icon export (three parts, 790,883,393 image bytes) is retained locally; no graphics are required for data acceptance.

A private database can now be installed by selecting both manifest.json and game.sqlite3 in the application settings. The files are verified for size, version, SHA-256, SQLite header, source snapshot, integrity and foreign keys before the atomic OPFS pointer changes. A previously active database is retained on failed installation; rollback remains available where a valid previous slot exists. No database or graphic asset has been published. The pinned redistributable SQLite WASM runtime and its notices are staged in the repository by the separate Stage FFXIV SQLite runtime workflow (49642126362, PASS). A successful GitHub commit does not alone prove that the deployed site is updated; verify the live site and service-worker version before device acceptance.

Prepare the local package from the database already built by the icon export (assuming the default export workspace and successful build report):

```sh
cd ~/patolusia
git pull --ff-only
python3 scripts/ffxiv-db/package_db.py --database "$HOME/FFXIV-Offline-Assets/ffxiv-core.sqlite" --build-report "$HOME/FFXIV-Offline-Assets/core-report.json" --output "$HOME/FFXIV-Offline-Assets/dataset"
```

Copy the two package files to each phone. Select both in Settings → Wspólna baza SQLite → Zainstaluj bazę z plików. First-time runtime preparation needs the updated website online; the database file itself is imported locally. After verified activation the application records that SQLite is required, retires the legacy index update UI, stops automatic legacy index update checks and invalidates previously opened module frames after a version change. Missing runtime/database is reported rather than silently reverting through the shared catalogue/item access layer. Legacy code and files are deliberately retained until acceptance. Remaining work: audit module-specific legacy paths and online enrichment, production service-worker cold-start/offline tests, and device acceptance on Samsung S24 Ultra and iPhone 15 Pro with no image pack. Database schema remains 12; release 2.0 is still deferred.


The production cold-start acceptance is now included in CI as verify_production_offline.mjs. It serves the actual checked-out site at a Pages-like subpath, registers the real service worker, prepares only the shipped SQLite runtime, disconnects networking, imports the actual manifest and database via the settings file picker, and opens all 13 modules in fresh pages. In this isolated browser context only, it deletes precached legacy catalogue JSON before checking SQLite sources and local search results. The server never serves the private DB or image packs. This is a new pending acceptance gate; do not claim PASS until the report confirms it. The Treasure-to-tool navigation uses SQLite item metadata when activated. Dresser metadata is included; 3D fitting and image packs remain deferred.


### Production metadata acceptance — CI 49643373034

PASS: actual production service worker on a Pages-like subpath, local file import with the network disabled, 12 legacy catalogue cache entries removed in the isolated test, all 13 module cold-start checks passed, no missing server files, no image packages installed. The separate browser suite also passed local import, rollback, persistence and module-level functional checks. This closes the automated metadata cold-start gate, not exhaustive field-by-field parity or real-device acceptance. Next: install the existing locally built database on Samsung S24 Ultra and iPhone 15 Pro, verify metadata and user-state preservation without image packs, then retire legacy runtime dependencies. Retain the legacy source datasets required by the database builder until their replacement is verified; do not delete user state. Remaining known metadata gaps include Gear quest NPC/location enrichment and Finder RetainerTask labels. Dresser 3D and graphics remain separate.


### Device metadata acceptance and icon phase — 2026-12-15

Owner confirmed installation of s12-70e4a7a75620847b591758479abf2ed7e7a2185f6042b602c1c989ca797d9b8c, 52,801 items, and successful offline use after the requested restart test. Device model and second-device acceptance were not separately confirmed. Do not remove legacy source data or claim iOS acceptance yet.

First graphic acceptance: install the existing three icons-full-set .ffpack files together, verify 56,681 entries, open a module that displays item icons with networking disabled, then return to Settings → Pakiety graficzne offline → Sprawdź odczyty grafik. The service-worker diagnostic counts real routed requests from installed packs, fallback attempts (not necessarily network transfers; browser cache may intervene), and detectable failed fallback requests. Counts reset if the browser restarts the worker, and direct cache reads outside the worker are not counted. These counters do not replace file integrity verification during import. CI adds positive and missing-icon assertions. No other graphic pack is needed for this test.


### Direct graphic container storage

The original per-image Cache Storage writer was too slow on the actual device. It is replaced by the `ffpack-opfs-v1` backend: keep each original .ffpack part byte-for-byte in OPFS and one derived URL-to-part/offset/length/MIME index in Cache Storage. Validate every individual image SHA-256 and signature in bounded batches (up to 32 concurrent hashes), stream contiguous bytes in blocks targeting 4 MiB (single large images may be larger), and activate only after all parts and index are saved. The service worker reads only the requested image byte range with Blob.slice. Existing exported packages require no conversion or re-export. Existing complete legacy per-image caches remain readable; a same-version already-installed package is not automatically migrated. Cancellation retains the active version and removes staging files. Actual import speed and iOS OPFS writable support require device acceptance; no estimated speedup is asserted. CI checks exact original container bytes, rollback, direct reads and no per-image cache entries.


### Icon pack device acceptance — 2026-12-15

PASS reported by the owner: existing full icon set imported in a few seconds using the intact .ffpack OPFS backend; icons work and overall module loading is very fast. CI 49652142190 also passed byte-for-byte container preservation, offline direct reads, multipart rollback, source diagnostics and all 13 metadata cold-start checks. Installation duration is an informal device observation, not a benchmark. Second-device/iOS acceptance is still unconfirmed. Keep original icon export; proceed with map assets using the same container backend.


### Icons — device PASS, 2026-12-15

CI 49652142190 passed intact container storage, direct reads, atomic multipart installation, rollback, diagnostics and production metadata regression. Owner reports that installing the existing full icon set now takes only a few seconds and that the application loads extremely quickly; subsequent functional check confirmed working icons. Timing is a user observation, not an instrumented benchmark. No separate iOS acceptance was reported. Next category: maps, using the same intact-container backend. Local extraction must reproduce the composed map images used by the modules, rather than blindly treating raw map textures as equivalent to XIVAPI output.


### Local map export sample — 2026-12-15

PASS: owner visually accepted all eight composed high-resolution maps. Local exporter report: 1,133 inventoried map URLs, 8 unique maps selected, 8 ready, zero issues, 50,204,898 payload bytes, one sample part; game version 2026.11.25.0000.0000. Full local export can run with `python3 scripts/ffxiv-db/export_maps.py --full`; reuse successful PNG exports, keep native resolution and use original-container OPFS storage. The sample average implies roughly 6.6 GiB if representative, not a measured full size. Allow adequate temporary disk space. Full coverage, package import, offline map decoding and Treasure recognition remain to be accepted.


### Full local map export — 2026-12-15

Owner report confirms 1,126 of 1,133 inventoried map URLs exported (6,424,610,373 image bytes), packaged into 25 original-container parts in `maps-full-partial-set`. Seven textures were missing locally and the targeted XIVAPI recovery returned HTTP 404 for each: c1w1/00, c1w2/00, c1w3/01, c1w4/01, n4fd/00, x6d9/04, x6d9/05. Coverage 99.38%; explicitly partial, not complete. Do not retry unchanged URLs or replace the missing textures with unrelated maps. This accepts the available export, not device installation or module coverage. Next: install all 25 parts together and verify actual map display offline and Treasure recognition separately. Device storage quota and file-picker behavior for the ~5.98 GiB payload remain unverified. Keep icon pack and SQLite active.


### Map pack device display acceptance

Owner confirmed that maps display after installing the 25-part, 1,126-map package. Display acceptance PASS; explicit offline cold-start confirmation and Treasure recognition remain open. No change to source-file placement is required after successful import: original packages are copied into OPFS. Seven unavailable map URLs remain documented; second-device acceptance remains open.


### Map pack offline restart acceptance

Owner confirmed that maps remain visible after restarting the application with internet disconnected. PASS for the installed 25-part map set on the tested device, with seven previously documented unavailable textures. Treasure camera/gallery recognition and second-device acceptance remain separate gates. Next graphic category: Housing photographs (5,970 inventoried image URLs). Unlike game icons and maps, these are external website photographs; obtain them only through an authorized local export or permitted source, not a bulk crawl assumed to be authorized.


### Housing photo export — 2026-12-16

Owner report confirms all 5,970 inventoried URLs processed: 3,367 ready, 2,603 HTTP 404, zero remaining, 246,092,180 payload bytes, one part in `housing-full-partial-set`. Across 2,985 unique photo hashes, 1,550 have both images, 267 only img1, and 1,168 neither. Coverage is 56.4% of URLs and 60.9% of inventoried photo hashes with at least one photo. These counts describe the existing URLs, not all furniture or proof that no alternative photo exists. Do not retry unchanged 404 URLs in bulk. Package built successfully with explicit partial coverage; device import and offline display remain unverified. Next: device acceptance and separately investigate the underlying Housing photo references before any recovery attempt.


### Housing source check and Gear export

Owner manually confirmed two missing Housing photos return 404 and observed that the Lodestone item has its ordinary icon while the Housing catalogue does not list the item. Existing Housing gallery already filters failed images and uses the item icon when no photos load; no UI change necessary for this behavior. Do not retry the 2,603 unchanged missing URLs. This is a spot check, not proof of the reason for every 404. Housing device import/offline display still pending.

Gear inventory previously reported 18,908 candidate URLs. `export_gear.py` uses the existing SQLite inventory, serial requests, 2 s minimum spacing, robots policy checks, same-host restrictions, resume, permanent HTTP 404/410 records, stop on other errors, and the same original-container pack builder. Default sample 40 evenly spaced URLs; `--plan --full` performs no network access; `--full` is explicit. At 2 s per new URL, full export has a minimum 10 h 30 min plus transfers and any source limits. Size and availability unknown until sample. Source privacy policy does not grant bulk-copy permission; use only with authorization and keep photos private. No live Gear export or device acceptance claimed.


### Gear sample — 2026-12-16

Owner report: 40/40 selected images ready, zero unavailable/remaining, 1,180,610 bytes, one complete sample part. Sample acquisition and packaging PASS; no device display acceptance yet. Extrapolation to 18,908 URLs: approximately 558 MB (532 MiB), three 256 MiB parts if representative. Remaining 18,868 URLs require at least 37,736 seconds at 2 s spacing, plus transfers and any source limits. Full run reuses the sample files. Full source coverage and authorization are not established by this sample.


### Gear full export — 2026-12-18

Owner report confirms all 18,908 inventoried URLs processed: 18,903 ready, five HTTP 404, zero remaining, no stop error, 564,814,213 image bytes (~538.65 MiB), three parts in gear-full-partial-set. Coverage 99.97%; this is a successful available-image export with explicit partial coverage, not a complete pack or proof of authorization. Do not retry the five unchanged 404 URLs in bulk. Next: select all three Gear .ffpack parts together in the existing offline graphics settings and verify Gear photo rendering after an offline restart. Housing import/display, Collections images, Treasure recognition and separate iOS acceptance remain outstanding. No graphic payload is committed or published by this documentation update.

### Gear device display acceptance

Owner confirmed Gear graphics display. Removed external image navigation on tap and obsolete zoom cursor; gallery swipe and numbered navigation retained. Offline restart not explicitly confirmed; second-device acceptance remains open.
