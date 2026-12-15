#!/usr/bin/env python3
"""Stage 2: acquire immutable source snapshots. Never publish raw files to Pages."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request
import urllib.error
import http.client
import urllib.parse

ROOT = Path(__file__).resolve().parents[2]
LOCK = Path(__file__).with_name("sources.json")
MAX_API = 256 * 1024 * 1024

def git(cwd, *args):
    return subprocess.check_output(["git", "-C", str(cwd), *args], timeout=1200)

def matches(path, source):
    prefix = source["include"]
    return (path.startswith(prefix) if prefix.endswith("/") else path == prefix) and (
        not source.get("extensions") or Path(path).suffix in source["extensions"])

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return {"size": path.stat().st_size, "sha256": h.hexdigest()}

def json_write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def git_snapshot(source, dest):
    dest.mkdir()
    with tempfile.TemporaryDirectory(prefix="ffxiv-source-") as tmp:
        work = Path(tmp)
        assert re.fullmatch(r"[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+", source["repo"])
        assert re.fullmatch(r"[0-9a-f]{40}", source["commit"])
        git(work, "init", "-q")
        git(work, "remote", "add", "origin", "https://github.com/" + source["repo"] + ".git")
        git(work, "config", "remote.origin.promisor", "true")
        git(work, "config", "remote.origin.partialclonefilter", "blob:none")
        git(work, "fetch", "--depth=1", "--filter=blob:none", "origin", source["commit"])
        if source["paths"]:
            git(work, "sparse-checkout", "init", "--cone")
            git(work, "sparse-checkout", "set", "--", *source["paths"])
        git(work, "checkout", "--detach", "FETCH_HEAD")
        commit = git(work, "rev-parse", "HEAD").decode().strip()
        if commit != source["commit"]:
            raise ValueError("commit mismatch")
        entries = git(work, "ls-tree", "-r", "-z", "HEAD").decode().split("\0")
        wanted = []
        for entry in filter(None, entries):
            meta, name = entry.split("\t", 1)
            mode, kind, oid = meta.split()
            license_file = "/" not in name and name.upper().startswith(("LICENSE", "COPYING", "NOTICE"))
            if kind == "blob" and mode in ("100644", "100755") and (matches(name, source) or license_file):
                wanted.append((name, oid, license_file))
        count = sum(not license_file for _, _, license_file in wanted)
        if count != source["expected"]:
            raise ValueError(f"inventory mismatch: {count} != {source['expected']}")
        records = []
        for name, oid, license_file in wanted:
            p = work / name
            if not p.is_file() or p.is_symlink():
                raise ValueError("missing or nonregular file: " + name)
            out = dest / name
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, out)
            records.append({"path": name, "gitBlob": oid, **digest(out), "license": license_file})
        return {"commit": commit, "files": records, "status": "PASS", "dataFiles": count,
                "bytes": sum(r["size"] for r in records)}

def rows(payload):
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict) and isinstance(payload.get("results"), list):
        return payload["results"]
    raise ValueError("unexpected API response shape")

def fetch_api(source, dest):
    dest.mkdir()
    return retry_api(source, dest)

def retry_api(source, dest, attempts=3, sleep=time.sleep):
    for attempt in range(1, attempts+1):
        try:
            return fetch_api_once(source, dest)
        except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.IncompleteRead) as exc:
            if isinstance(exc, urllib.error.HTTPError) and exc.code not in (408, 429, 500, 502, 503, 504):
                raise
            print(f"API {source['id']} attempt {attempt}/{attempts}: {type(exc).__name__}: {str(exc)[:500]}", flush=True)
            if attempt==attempts:
                raise
            delay=5*attempt
            if isinstance(exc, urllib.error.HTTPError) and exc.headers:
                retry_after=exc.headers.get("Retry-After","")
                if retry_after.isdigit():
                    if int(retry_after)>120: raise
                    delay=max(delay,int(retry_after))
            sleep(delay)

def fetch_api_once(source, dest):
    host = urllib.parse.urlsplit(source["url"]).hostname
    if host not in ("ffxivcollect.com", "universalis.app"):
        raise ValueError("unexpected API host")
    request = urllib.request.Request(source["url"], headers={"User-Agent": "Patolusia-FFXIV-source-snapshot/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=90) as response:
        if urllib.parse.urlsplit(response.geturl()).hostname != host:
            raise ValueError("unexpected redirect")
        body = response.read(MAX_API + 1)
    if len(body) > MAX_API:
        raise ValueError("API response too large")
    payload = json.loads(body)
    records = rows(payload)
    if not records:
        raise ValueError("empty API response")
    if isinstance(payload, dict):
        total = payload.get("count", payload.get("total"))
        if payload.get("next") or (isinstance(total, int) and total > len(records)):
            raise ValueError("paginated/incomplete response; endpoint requires adapter")
    path = dest / "response.json"
    path.write_bytes(body)
    return {"status": "PASS", "url": source["url"], "records": len(records), "files": [{"path":"response.json", **digest(path)}]}

def verify(directory):
    manifest = json.loads((directory / "manifest.json").read_text())
    for source in manifest["sources"]:
        if source["status"] != "PASS":
            continue
        for record in source["files"]:
            p = directory / source["id"] / record["path"]
            if p.is_symlink() or digest(p) != {k: record[k] for k in ("size", "sha256")}:
                raise ValueError("snapshot checksum mismatch: " + str(p))
    return manifest

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    output = args.output.resolve()
    if args.verify:
        print(verify(output)["status"])
        return
    if output.exists():
        raise SystemExit("output already exists; choose a new snapshot directory")
    # Keep raw source data outside the tracked app directory and Pages publication.
    if output == ROOT or ROOT in output.parents:
        raise SystemExit("snapshot must be outside the repository")
    output.parent.mkdir(parents=True, exist_ok=True)
    lock = json.loads(LOCK.read_text())
    manifest = {"schema": 1, "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "lockSha256": digest(LOCK)["sha256"], "sources": []}
    with tempfile.TemporaryDirectory(prefix=".ffxiv-staging-", dir=output.parent) as tmp:
        staging = Path(tmp)
        for source in lock["sources"] + lock["api"]:
            print("Acquiring", source["id"], flush=True)
            try:
                result = git_snapshot(source, staging / source["id"]) if "repo" in source else fetch_api(source, staging / source["id"])
            except Exception as exc:
                result = {"status": "FAIL", "error": str(exc)[:1000], "files": []}
                print(f"Source {source['id']} ({'required' if source.get('required', True) else 'optional'}) FAIL: {type(exc).__name__}: {str(exc)[:1000]}", flush=True)
                shutil.rmtree(staging / source["id"], ignore_errors=True)
            manifest["sources"].append({"id": source["id"], "required": source.get("required", True), **result})
            if "url" in source:
                time.sleep(1)
        local = staging / "patolusia"
        local.mkdir()
        records = []
        for name in lock["local"]:
            dest = local / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, dest)
            records.append({"path": name, **digest(dest)})
        manifest["sources"].append({"id": "patolusia", "required": True, "status": "PASS",
                                    "commit": git(ROOT, "rev-parse", "HEAD").decode().strip(), "files": records})
        manifest["status"] = "FAIL" if any(r["status"] != "PASS" and r["required"] for r in manifest["sources"]) else (
            "PARTIAL" if any(r["status"] != "PASS" for r in manifest["sources"]) else "PASS")
        json_write(staging / "manifest.json", manifest)
        verify(staging)
        args.report.parent.mkdir(parents=True, exist_ok=True)
        json_write(args.report, manifest)
        os.replace(staging, output)
    print("Snapshot:", output, manifest["status"])
    if manifest["status"] == "FAIL":
        raise SystemExit(1)

if __name__ == "__main__":
    main()
