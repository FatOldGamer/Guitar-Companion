"""Read-only source inventory and source-page renders for the A4 music corpus.

This records evidence, not a claim that note recognition is correct. Originals
are opened read-only. Output paths are always inside the configured workdir.
"""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader
from pypdf.generic import ContentStream


def clean(value):
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:100]


def fonts_in(resources, seen=None):
    seen = seen or set()
    fonts = []
    if resources is None:
        return fonts
    resources = resources.get_object()
    for key, ref in resources.get("/Font", {}).get_object().items() if resources.get("/Font") else []:
        font = ref.get_object()
        fonts.append({"resource": str(key), "base": str(font.get("/BaseFont", "")),
                      "subtype": str(font.get("/Subtype", "")), "toUnicode": "/ToUnicode" in font})
    for ref in resources.get("/XObject", {}).get_object().values() if resources.get("/XObject") else []:
        obj = ref.get_object()
        key = (getattr(ref, "idnum", id(obj)), getattr(ref, "generation", 0))
        if key in seen:
            continue
        seen.add(key)
        if obj.get("/Subtype") == "/Form":
            fonts.extend(fonts_in(obj.get("/Resources"), seen))
    return fonts


def image_sizes(resources, seen=None):
    seen = seen or set()
    images = []
    if resources is None:
        return images
    resources = resources.get_object()
    for name, ref in resources.get("/XObject", {}).get_object().items() if resources.get("/XObject") else []:
        obj = ref.get_object()
        key = (getattr(ref, "idnum", id(obj)), getattr(ref, "generation", 0))
        if key in seen:
            continue
        seen.add(key)
        if obj.get("/Subtype") == "/Image":
            images.append({"name": str(name), "width": obj.get("/Width"), "height": obj.get("/Height")})
        elif obj.get("/Subtype") == "/Form":
            images.extend(image_sizes(obj.get("/Resources"), seen))
    return images


def inspect_file(index, path, output):
    file_id = f"{index:03d}-{clean(path.stem)}"
    directory = output / "sources" / file_id
    directory.mkdir(parents=True, exist_ok=True)
    content = path.read_bytes()
    entry = {"id": file_id, "index": index, "name": path.name, "source": str(path),
             "sha256": hashlib.sha256(content).hexdigest(), "bytes": len(content), "pages": [], "errors": []}
    try:
        pdf = PdfReader(path, strict=False)
        entry["metadata"] = {str(k): str(v) for k, v in (pdf.metadata or {}).items()}
        entry["encrypted"] = pdf.is_encrypted
        for number, page in enumerate(pdf.pages, 1):
            spans = []
            def visitor(text, cm, tm, font, fontsize):
                if text.strip():
                    # The raw transform is retained so another audit can use it.
                    spans.append({"text": text, "cm": [float(x) for x in cm], "tm": [float(x) for x in tm],
                                  "font": str((font or {}).get("/BaseFont", "")), "size": float(fontsize)})
            text = page.extract_text(visitor_text=visitor)
            operations = ContentStream(page.get_contents(), pdf).operations
            ops = Counter(op.decode("ascii", errors="replace") for _, op in operations)
            fonts = fonts_in(page.get("/Resources"))
            images = image_sizes(page.get("/Resources"))
            pua = Counter(char for char in text if 0xE000 <= ord(char) <= 0xF8FF)
            text_operations = sum(ops[key] for key in ["Tj", "TJ", "'", '"'])
            paths = sum(ops[key] for key in ["m", "l", "c", "re"])
            scan = bool(images) and text_operations < 20 and paths < 100
            classification = "scan" if scan else "vector" if text_operations >= 20 or paths >= 100 else "mixed-or-unknown"
            page_info = {"page": number, "widthPt": float(page.mediabox.width), "heightPt": float(page.mediabox.height),
                         "rotation": page.get("/Rotate", 0), "classification": classification,
                         "fonts": fonts, "images": images, "operators": dict(ops), "textCharacters": len(text),
                         "privateUseGlyphs": {f"U+{ord(char):04X}": count for char, count in pua.items()},
                         "text": text, "spanEvidence": str(directory / f"page-{number:02d}-text.json"),
                         "render": str(directory / f"page-{number:02d}.png")}
            (directory / f"page-{number:02d}-text.json").write_text(json.dumps(spans, ensure_ascii=False, indent=2), encoding="utf8")
            entry["pages"].append(page_info)
        entry["pageCount"] = len(pdf.pages)
        entry["classifications"] = sorted(set(page["classification"] for page in entry["pages"]))
    except Exception as error:
        entry["errors"].append(f"{type(error).__name__}: {error}")
    (directory / "source-inventory.json").write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding="utf8")
    return entry


def render_file(entry, executable, dpi):
    if entry["errors"]:
        return entry
    for page in entry["pages"]:
        target = Path(page["render"])
        prefix = target.with_suffix("")
        command = [str(executable), "-r", str(dpi), "-f", str(page["page"]), "-singlefile", "-png", entry["source"], str(prefix)]
        result = subprocess.run(command, capture_output=True, text=True, timeout=180,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if result.returncode or not target.is_file():
            entry["errors"].append(f"Render page {page['page']}: {result.stderr[-1000:]}")
        else:
            with Image.open(target) as image:
                page["renderPixels"] = list(image.size)
            page["renderSha256"] = hashlib.sha256(target.read_bytes()).hexdigest()
    return entry


def contact_sheets(entries, output):
    pages = [(entry, page) for entry in entries for page in entry["pages"] if Path(page["render"]).is_file()]
    font_path = Path("C:/Windows/Fonts/segoeui.ttf")
    font = ImageFont.truetype(str(font_path), 18) if font_path.exists() else ImageFont.load_default(size=18)
    small = ImageFont.truetype(str(font_path), 14) if font_path.exists() else ImageFont.load_default(size=14)
    result = []
    width, height = 1260, 1950
    for offset in range(0, len(pages), 6):
        canvas = Image.new("RGB", (width, height), "#e7e7e7")
        draw = ImageDraw.Draw(canvas)
        draw.text((15, 7), f"A4 broncontrole - pagina's {offset + 1}-{min(offset + 6, len(pages))} / {len(pages)}", fill="black", font=font)
        items = []
        for position, (entry, page) in enumerate(pages[offset:offset+6]):
            column, row = position % 2, position // 2
            x, y = column * 630 + 10, row * 635 + 45
            title = f"{entry['index']:03d} {entry['name']}"
            if len(title) > 58:
                title = title[:55] + "..."
            draw.text((x, y), title, fill="black", font=small)
            draw.text((x, y+19), f"pagina {page['page']}/{entry['pageCount']} | {page['classification']}", fill="#555555", font=small)
            with Image.open(page["render"]) as image:
                image = image.convert("RGB")
                image.thumbnail((610, 590))
                canvas.paste(image, (x + (610-image.width)//2, y+40))
            items.append({"id": entry["id"], "name": entry["name"], "page": page["page"], "render": page["render"]})
        destination = output / "contact-sheets" / f"sources-{offset//6+1:02d}.jpg"
        destination.parent.mkdir(parents=True, exist_ok=True)
        canvas.save(destination, quality=93)
        result.append({"image": str(destination), "pages": items})
    (output / "contact-sheets.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf8")
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=Path("C:/Users/willi/Music/Gumbo Jazzband/A4"))
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "test-results/a4-batch/inventory")
    parser.add_argument("--pdftoppm", type=Path, default=Path(shutil.which("pdftoppm") or "pdftoppm"))
    parser.add_argument("--dpi", type=int, default=120)
    parser.add_argument("--no-render", action="store_true")
    parser.add_argument("--reuse", action="store_true", help="Reuse a completed source manifest for rendering")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    files = sorted((path for path in args.source.iterdir() if path.is_file() and path.suffix.lower() == ".pdf"), key=lambda path: path.name.casefold())
    existing = args.output / "manifest.json"
    entries = json.loads(existing.read_text(encoding="utf8"))["files"] if args.reuse and existing.exists() else [inspect_file(index, path, args.output) for index, path in enumerate(files, 1)]
    report = {"sourceDirectory": str(args.source), "fileCount": len(entries), "pageCount": sum(len(entry["pages"]) for entry in entries),
              "classificationCounts": dict(Counter(page["classification"] for entry in entries for page in entry["pages"])),
              "files": entries}
    report_path = args.output / "manifest.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
    print(json.dumps({key: value for key, value in report.items() if key != "files"}, ensure_ascii=False), flush=True)
    if not args.no_render:
        with ThreadPoolExecutor(max_workers=4) as pool:
            futures = {pool.submit(render_file, entry, args.pdftoppm, args.dpi): entry for entry in entries}
            count = 0
            for future in as_completed(futures):
                future.result()
                count += 1
                if count % 10 == 0 or count == len(entries):
                    print(f"RENDER {count}/{len(entries)}", flush=True)
        report["contactSheets"] = contact_sheets(entries, args.output)
    report["errors"] = [{"id": entry["id"], "errors": entry["errors"]} for entry in entries if entry["errors"]]
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
    print(f"DONE {report_path}; errors={len(report['errors'])}", flush=True)


if __name__ == "__main__":
    main()
