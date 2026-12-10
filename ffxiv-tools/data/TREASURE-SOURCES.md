# Treasure Maps – first iteration

Teamcraft MIT, pinned source 10df8f61cf94791a32526d6032e405284d68e8ae: treasures.json, maps.json, places.json, items.json, loot-sources.json (see existing TEAMCRAFT-LICENSE.txt). Game assets belong to Square Enix. Map textures fetched from XIVAPI. Raw coordinates drive crop templates; in-game coordinates drive marker placement. Loot IDs are source associations, not guaranteed drops or probabilities. No reward UI yet.

Initial release: manual catalogue, terrain and coordinate browser, local photo matching on manually adjusted crop. Similarity is not probability. No validated real-photo accuracy yet. First download requires network and CORS; textures are cached opportunistically. Future: perspective correction and automatic crop, actual device acceptance, dungeon/reward/source catalogue, Market/Collections links, favorites, trip planner, history and live camera. No separate image uploads or paid API.
