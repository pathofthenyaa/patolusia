#!/usr/bin/env python3
"""Snapshot official Lodestone headlines for the same-origin home screen."""
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

FEED = "https://na.finalfantasyxiv.com/lodestone/news/news.xml"
OUTPUT = Path(__file__).resolve().parents[2] / "ffxiv-tools/data/news.json"


def main():
    request = Request(FEED, headers={"User-Agent": "FFXIV-Tools-News/2.0"})
    with urlopen(request, timeout=20) as response:
        xml = response.read(2_000_001)
    if len(xml) > 2_000_000:
        raise ValueError("News feed exceeds size limit")
    root = ET.fromstring(xml)
    items = []
    entries = root.findall(".//item") + root.findall(".//{http://www.w3.org/2005/Atom}entry")
    for entry in entries:
        atom = entry.tag.endswith("}entry")
        title = ((entry.findtext("{http://www.w3.org/2005/Atom}title") if atom else entry.findtext("title")) or "").strip()
        links = entry.findall("{http://www.w3.org/2005/Atom}link") if atom else []
        link = (next((node.get("href", "") for node in links if node.get("rel", "alternate") == "alternate"), "") if atom else entry.findtext("link") or "").strip()
        url = urlparse(link)
        if not title or not link or url.scheme != "https" or url.hostname != "na.finalfantasyxiv.com" or not url.path.startswith("/lodestone/"):
            continue
        if any(existing["url"] == link for existing in items):
            continue
        items.append({"title": title[:240], "url": link})
        if len(items) == 8:
            break
    if not items:
        raise ValueError("Official news feed has no valid entries")
    now = datetime.now(timezone.utc)
    if OUTPUT.exists():
        old = json.loads(OUTPUT.read_text(encoding="utf-8"))
        last = datetime.fromisoformat(old.get("generatedAt", "").replace("Z", "+00:00"))
        if old.get("items") == items and (now - last).total_seconds() < 12 * 3600:
            return
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps({"schema": 1, "generatedAt": now.isoformat().replace("+00:00", "Z"), "items": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
