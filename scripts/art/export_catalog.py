"""Export the selected transparent catalog art for the web and iOS."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]


def write_webp(source, target, width, budget):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".webp", dir=target.parent) as temp:
        args = ["cwebp", "-quiet", "-m", "4", "-alpha_q", "100",
                "-resize", str(width), str(width), "-q", "88"]
        subprocess.run([*args, str(source), "-o", temp.name], check=True)
        if Path(temp.name).stat().st_size > budget:
            subprocess.run([*args, "-size", str(budget), str(source), "-o", temp.name], check=True)
        data = Path(temp.name).read_bytes()
    with Image.open(BytesIO(data)) as check:
        if check.size != (width, width) or "A" not in check.mode:
            raise ValueError(f"Invalid transparent WebP: {target}")
    if len(data) > budget:
        raise ValueError(f"{target.name} exceeds {budget} bytes at {width}px")
    target.write_bytes(data)
    return {"w": width, "h": width, "bytes": len(data), "sha": hashlib.sha256(data).hexdigest()}


def export(review, bundle):
    catalog = json.loads((ROOT / "data/bugs.json").read_text())
    slugs = {bug["slug"] for bug in catalog}
    report = json.loads((review / "catalog-manifest.json").read_text())
    verified = {row["slug"]: row["sha256"] for row in report["assets"]}
    if verified.keys() != slugs or len(verified) != len(catalog):
        raise ValueError("The artwork manifest does not cover the catalog exactly.")
    target = ROOT / "public/bugs/v2"
    bundle.mkdir(parents=True, exist_ok=True)
    with ZipFile(review / "catalog-draft-pngs.zip") as archive, tempfile.TemporaryDirectory() as work:
        variants = set(archive.namelist())

        def export_slug(slug):
            source = Path(work) / f"{slug}.png"
            original = archive.read(f"png/{slug}.png")
            if hashlib.sha256(original).hexdigest() != verified[slug]:
                raise ValueError(f"Artwork mismatch for {slug}")
            alternate = f"alternatives/{slug}.png"
            selected = original
            if alternate in variants:
                evidence = json.loads((review / "halo-retries" / slug / "evidence.json").read_text())
                selected = archive.read(alternate)
                if hashlib.sha256(selected).hexdigest() != evidence["candidate_sha256"]:
                    raise ValueError(f"Alternative artwork mismatch for {slug}")
            source.write_bytes(selected)
            with Image.open(source) as image:
                if image.size != (1024, 1024) or image.mode != "RGBA":
                    raise ValueError(f"Invalid source artwork for {slug}")
            for width, budget in ((256, 40_000), (512, 78_000), (1024, 155_000)):
                asset = target / str(width) / f"{slug}.webp"
                sizes = write_webp(source, asset, width, budget)
                if width == 512:
                    (bundle / asset.name).write_bytes(asset.read_bytes())
            return slug, sizes

        with ThreadPoolExecutor(max_workers=6) as workers:
            bugs = dict(workers.map(export_slug, sorted(slugs)))
    manifest = {"version": "gouache-v2-1", "bugs": bugs}
    (target / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Exported {len(bugs)} specimens at 256, 512, and 1024 pixels; bundled 512px in iOS.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("review", type=Path)
    parser.add_argument("bundle", type=Path)
    args = parser.parse_args()
    export(args.review, args.bundle)
