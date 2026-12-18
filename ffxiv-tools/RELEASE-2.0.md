# FFXIV Tools — final release 2.0 backlog

Status: active. Owner revised the implementation order on 2026-12-18.

## User requirements (2026-12-15)

- Offline-first: everything technically possible must work offline, including static searches, details, photos, maps, recognition dependencies and 3D assets after their installation. Only genuinely live information, external destinations and updates require internet; document unavoidable technical/licensing exceptions. See `DB-OFFLINE.md`. This is a release gate, not a feature deferred until after 2.0.
- Home screen: remove the module tiles; retain Favorites and their existing saved selections.
- Add a News ("Newsy") section on the home screen, fetching news from the official FINAL FANTASY XIV website. News must always be the first section at the top of the home screen, above Favorites.
- News cards must show the Lodestone icon and category tag associated with each article. Tapping a news item opens a new article page inside FFXIV Tools, without leaving the application for Lodestone.
- Settings: provide two left-navigation display modes: the existing behavior, and an always-visible collapsed icon-only rail.
- Refresh the color palette across FFXIV Tools so the interface feels livelier and less gloomy.
- At stage 1, set FFXIV Tools and all module-facing versions to 2.0; final acceptance follows stage 3.

## Proposed acceptance details (implementation decisions, not additional user requirements)

- All existing modules remain reachable via navigation. Persist the selected navigation mode; ensure it works on phone and desktop and icons have accessible names.
- Prefer an official feed or supported source; verify availability, language/region, redistribution terms and browser access before choosing an implementation. Show the original Lodestone source as attribution on the internal article page; keep the primary news tap inside FFXIV Tools. Handle loading, empty, failed and offline states; do not show cached news as current.
- Preserve user favorites, settings, lists, alarms and progress during the update. Verify PWA update/cache behavior and version labels across FFXIV Tools. Do not reset SQLite schema/dataset versions or other internal protocol versions to 2.0 merely for branding.
- Proposed visual direction: retain Neko UI Kit consistency and theme selection, use a more expressive coordinated accent palette, distinguish interactive and selected states clearly, and maintain readable contrast in light and dark themes. Exact palette to be agreed during the final UI pass.
- No changes to unrelated Patolusia tools.
- Final release requires regression tests, offline acceptance and consistent 2.0 user-facing version labels.

## Revised implementation order (2026-12-18)

1. Transition to 2.0. Make SQLite authoritative for static data and disconnect unnecessary external catalogue sources. Retain genuinely live services and explicit update/import paths. Preserve installed packs and user state. Implement the home/navigation/theme requirements above.
2. Add new functionality directly on SQLite: Achievements, Emotes, Chocobo Bardings, Titles, Facewear and Triple Triad Cards in Collections; Blue Mage as a separate new module. Existing five Collections categories remain. No transitional legacy implementation.
3. Audit graphics across the complete 2.0 scope, reuse installed assets and exact local game icons, fill missing graphics, verify offline pack reads and Treasure recognition. Dresser models remain deferred as previously agreed.

Version 2.0 is the development baseline, not a claim of final acceptance. Verify static offline reads, update behavior, regression tests and device acceptance before irreversible legacy cleanup. Record coverage gaps and retain source attribution. Do not publish private game asset packs.
