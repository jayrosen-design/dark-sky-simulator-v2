"""Freeze the Dark Sky data package so a result can be reproduced later (JAY-26).

    python -m pipeline.baseline           rebuild offline in a temp folder, compare it with the shipped package, and write
                                          docs/baseline/manifest.json (about a minute)
    python -m pipeline.baseline --check   compare the shipped package with the manifest (instant)

The rebuild has no network access, so a missing input stops it instead of being fetched or replaced quietly.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import platform
import subprocess
import sys
import tempfile
from importlib import metadata
from pathlib import Path

from ingest.common import RAW

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "dark-sky" / "data"
MANIFEST = ROOT / "docs" / "baseline" / "manifest.json"


def digest(p: Path) -> str:
    """SHA-256 of a file. engine.json is hashed without its build date, and text without Windows line endings."""
    b = p.read_bytes()
    if p.name == "engine.json":
        e = json.loads(b)
        e.pop("built")
        b = json.dumps(e, sort_keys=True).encode()
    elif p.suffix in (".yaml", ".csv"):
        b = b.replace(b"\r\n", b"\n")
    return hashlib.sha256(b).hexdigest()


def package(folder: Path) -> dict[str, str]:
    return {p.name: digest(p) for p in sorted(folder.iterdir()) if p.is_file()}


def drift(expected: dict[str, str], actual: dict[str, str]) -> list[str]:
    return [f"{k}: {'missing' if k not in actual else 'not in the manifest' if k not in expected else 'changed'}"
            for k in sorted(set(expected) | set(actual)) if expected.get(k) != actual.get(k)]


def rebuild(out: Path) -> set[Path]:
    """Build into `out` with the network blocked; return the raw files the build opened."""
    import requests

    from . import build
    opened: set[Path] = set()

    def hook(event, args):
        if event == "open" and isinstance(args[0], (str, Path)):
            p = Path(args[0])
            if RAW in p.parents:
                opened.add(p)

    def offline(method, url, *_, **__):
        raise RuntimeError(f"an input is not cached, and a baseline build must not fetch it: {url}")

    sys.addaudithook(hook)
    saved = requests.request, build.OUT
    requests.request, build.OUT = offline, out
    try:
        build.main()
    finally:
        requests.request, build.OUT = saved
    return opened


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.rstrip()


def main():
    shipped = package(DATA)
    if "--check" in sys.argv:
        bad = drift(json.loads(MANIFEST.read_text(encoding="utf-8"))["package"], shipped)
        print("\n".join(bad) or "The shipped package matches the baseline.")
        sys.exit(bool(bad))
    with tempfile.TemporaryDirectory() as tmp:
        inputs = rebuild(Path(tmp))
        bad = drift(shipped, package(Path(tmp)))
    if bad:
        sys.exit("The rebuild does not reproduce the shipped package:\n" + "\n".join(bad))
    e = json.loads((DATA / "engine.json").read_text(encoding="utf-8"))
    # The app's own package output and this manifest change with every build, so they don't count as uncommitted source.
    dirty = [s[3:] for s in git("status", "--porcelain").splitlines() if not s[3:].startswith(("web/public/", "docs/baseline/"))]
    m = {
        "frozen": datetime.date.today().isoformat(),
        "status": "draft: built from uncommitted changes, so the commit alone does not reproduce it" if dirty else "frozen",
        "commit": git("rev-parse", "HEAD"), "uncommitted": dirty,
        "build": {"version": e["version"], "mode": e["mode"], "built": e["built"],
                  "mode_note": "VIIRS radiance places private light" if e["mode"] == "viirs" else "Census housing places private light; VIIRS not loaded"},
        "data_status": e["data_status"], "grids": e["grids"],
        "python": platform.python_version(),
        "packages": {k: metadata.version(k) for k in ("numpy", "scipy", "shapely", "lightgbm", "tifffile")},
        "seed": {p.relative_to(ROOT).as_posix(): digest(p) for d in ("seed", "counties") for p in sorted((ROOT / d).rglob("*")) if p.is_file()},
        "inputs": {p.relative_to(RAW).as_posix(): {"fetched": datetime.date.fromtimestamp(p.stat().st_mtime).isoformat(), "bytes": p.stat().st_size,
                                                    "sha256": digest(p)} for p in sorted(inputs)},
        "package": shipped,
    }
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(m, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Reproduced {len(shipped)} files from {len(inputs)} cached inputs. Wrote {MANIFEST.relative_to(ROOT)} ({m['status']}).")


if __name__ == "__main__":
    main()
