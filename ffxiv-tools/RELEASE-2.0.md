# FFXIV Tools — final release 2.0 backlog

Status: queued; do not implement until the current database migration, production integration, offline/regression acceptance and legacy cleanup are complete.

## User requirements (2026-12-15)

- Offline-first: everything technically possible must work offline, including static searches, details, photos, maps, recognition dependencies and 3D assets after their installation. Only genuinely live information, external destinations and updates require internet; document unavoidable technical/licensing exceptions. See `DB-OFFLINE.md`. This is a release gate, not a feature deferred until after 2.0.
- Home screen: remove the module tiles; retain Favorites and their existing saved selections.
- Add a News ("Newsy") section on the home screen, fetching news from the official FINAL FANTASY XIV website. News must always be the first section at the top of the home screen, above Favorites.
- Settings: provide two left-navigation display modes: the existing behavior, and an always-visible collapsed icon-only rail.
- Refresh the color palette across FFXIV Tools so the interface feels livelier and less gloomy.
- At the end, reset FFXIV Tools and all its module-facing versions to 2.0 as a coordinated release.

## Proposed acceptance details (implementation decisions, not additional user requirements)

- All existing modules remain reachable via navigation. Persist the selected navigation mode; ensure it works on phone and desktop and icons have accessible names.
- Prefer an official feed or supported source; verify availability, language/region, redistribution terms and browser access before choosing an implementation. Link to original articles. Handle loading, empty, failed and offline states; do not show cached news as current.
- Preserve user favorites, settings, lists, alarms and progress during the update. Verify PWA update/cache behavior and version labels across FFXIV Tools. Do not reset SQLite schema/dataset versions or other internal protocol versions to 2.0 merely for branding.
- Proposed visual direction: retain Neko UI Kit consistency and theme selection, use a more expressive coordinated accent palette, distinguish interactive and selected states clearly, and maintain readable contrast in light and dark themes. Exact palette to be agreed during the final UI pass.
- No changes to unrelated Patolusia tools.
- Final release requires regression tests, offline acceptance and consistent 2.0 user-facing version labels.

This file records the queue only; no implementation or release is authorized by its creation ahead of the preceding acceptance gates.
