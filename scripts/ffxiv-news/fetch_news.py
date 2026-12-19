#!/usr/bin/env python3
"""Snapshot public Lodestone news categories and article text for FFXIV Tools."""
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

BASE = "https://na.finalfantasyxiv.com"
OUTPUT = Path(__file__).resolve().parents[2] / "ffxiv-tools/data/news.json"
CATEGORIES = (("topics", "/lodestone/topics/"), ("notices", "/lodestone/news/category/1"),
              ("maintenance", "/lodestone/news/category/2"), ("updates", "/lodestone/news/category/3"),
              ("status", "/lodestone/news/category/4"))
ICONS = {"info": "notices", "maintenance": "maintenance", "update": "updates",
         "obstacle": "status", "topics": "topics"}


def fetch(path):
    url = urljoin(BASE, path)
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != "na.finalfantasyxiv.com" or not parsed.path.startswith("/lodestone/"):
        raise ValueError("Invalid Lodestone URL")
    request = Request(url, headers={"User-Agent": "FFXIV-Tools-News/2.0"})
    with urlopen(request, timeout=20) as response:
        raw = response.read(2_000_001)
    if len(raw) > 2_000_000:
        raise ValueError("Lodestone page exceeds size limit")
    return raw.decode("utf-8", errors="replace")


def clean(markup):
    markup = re.sub(r"<(?:br|/p|/div|/li|/h[1-6])\b[^>]*>", "\n", markup, flags=re.I)
    markup = re.sub(r"<(?:script|style)\b[^>]*>.*?</(?:script|style)>", "", markup, flags=re.I | re.S)
    return re.sub(r"\n{3,}", "\n\n", html.unescape(re.sub(r"<[^>]*>", "", markup))).strip()


def extract(page, category):
    pattern = r'<li class="news__list(?:--topics[^"]*)?"[^>]*>(.*?)(?=<li class="news__list|</ul>|$)'
    for block in re.findall(pattern, page, re.S):
        title_match = re.search(r'<p class="news__list--title"[^>]*>(.*?)</p>', block, re.S)
        if not title_match:
            continue
        anchor = re.search(r'<a\b[^>]*href="([^"]+)"[^>]*', title_match.group(1) if category == "topics" else block[:500], re.S)
        if not anchor:
            continue
        url = urljoin(BASE, html.unescape(anchor.group(1)))
        parsed = urlparse(url)
        expected = "/lodestone/topics/detail/" if category == "topics" else "/lodestone/news/detail/"
        if parsed.hostname != "na.finalfantasyxiv.com" or not parsed.path.startswith(expected):
            continue
        title = clean(title_match.group(1))[:240]
        if not title:
            continue
        cls = re.search(r'ic__(info|maintenance|update|obstacle)--list', block[:500])
        actual = ICONS.get(cls.group(1), category) if cls else category
        tag_match = re.search(r'<span class="news__list--tag"[^>]*>(.*?)</span>', title_match.group(1), re.S)
        epoch = re.search(r"ldst_strftime\((\d{10}),", block[:1600])
        date_match = re.search(r'<time\b[^>]*>.*?<span[^>]*>([^<]+)</span>', block[:1000], re.S)
        date = datetime.fromtimestamp(int(epoch.group(1)), timezone.utc).strftime("%m/%d/%Y") if epoch else (clean(date_match.group(1)) if date_match else "")
        banner = re.search(r'<div class="news__list--banner"[^>]*>.*?<p[^>]*>(.*?)</p>', block, re.S)
        image = re.search(r'<img\b[^>]*src="([^"]+)"', block[:1800]) if category == "topics" else None
        image_url = html.unescape(image.group(1)) if image else ""
        if urlparse(image_url).hostname not in ("img.finalfantasyxiv.com", "lds-img.finalfantasyxiv.com"):
            image_url = ""
        yield {"id": parsed.path.rstrip("/").split("/")[-1], "title": title, "url": url,
               "category": actual, "tag": clean(tag_match.group(1))[:40] if tag_match else "",
               "date": date,
               "image": image_url, "body": clean(banner.group(1))[:4000] if banner else ""}


def main():
    items = {}
    for category, path in CATEGORIES:
        page = fetch(path)
        found = list(extract(page, category))
        if not found:
            raise ValueError("No news in " + category)
        for item in found[:8]:
            items.setdefault(item["id"], item)
    if not items:
        raise ValueError("No Lodestone news")
    for item in items.values():
        if item["category"] == "topics":
            continue
        try:
            page = fetch(item["url"])
            body = re.search(r'<div class="news__detail__wrapper"[^>]*>(.*?)</div>', page, re.S)
            if body:
                item["body"] = clean(body.group(1))[:12000]
        except Exception:
            pass
    values = list(items.values())
    values.sort(key=lambda x: datetime.strptime(x["date"], "%m/%d/%Y") if re.fullmatch(r"\d{2}/\d{2}/\d{4}", x["date"]) else datetime.min, reverse=True)
    now = datetime.now(timezone.utc)
    if OUTPUT.exists():
        old = json.loads(OUTPUT.read_text(encoding="utf-8"))
        last = datetime.fromisoformat(old.get("generatedAt", "").replace("Z", "+00:00"))
        if old.get("schema") == 2 and old.get("items") == values and (now - last).total_seconds() < 12 * 3600:
            return
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps({"schema": 2, "generatedAt": now.isoformat().replace("+00:00", "Z"), "items": values}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
