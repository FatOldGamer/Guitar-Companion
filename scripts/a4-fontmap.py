"""Extract embedded font/cmap evidence for non-Maestro-encoded A4 PDFs.

Mappings emitted here are evidence candidates. Only manually verified or exact
outline matches are normalized. This never modifies the PDFs.
"""
from __future__ import annotations
import argparse
from collections import Counter, defaultdict
import hashlib
import io
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".local/a4-python"))

from pypdf import PdfReader
from pypdf.generic import ContentStream
import pymupdf
try:
    from fontTools.ttLib import TTFont
except ImportError:
    TTFont = None


def unicode_cmap(font):
    result = {}
    if "/ToUnicode" not in font:
        return result
    text = font["/ToUnicode"].get_object().get_data().decode("latin1")
    for block in re.findall(r"beginbfchar(.*?)endbfchar", text, re.S):
        for src, target in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            try:
                result[int(src, 16)] = bytes.fromhex(target).decode("utf-16-be")
            except (UnicodeError, ValueError):
                pass
    for block in re.findall(r"beginbfrange(.*?)endbfrange", text, re.S):
        for a, b, target in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            first, last, base = int(a,16), int(b,16), int(target,16)
            if last-first > 65536:
                continue
            for code in range(first,last+1):
                try:
                    result[code] = (base+code-first).to_bytes(len(target)//2,"big").decode("utf-16-be")
                except (ValueError, OverflowError, UnicodeError):
                    pass
    return result


def read_usage(page, pdf):
    font = None
    usage = defaultdict(Counter)
    for args, op in ContentStream(page.get_contents(), pdf).operations:
        if op == b"Tf":
            font = str(args[0])
        elif op in (b"Tj", b"TJ") and font:
            chunks = [args[0]] if op == b"Tj" else args[0]
            for chunk in chunks:
                if isinstance(chunk, (str, bytes)):
                    raw = chunk.original_bytes if hasattr(chunk, "original_bytes") else chunk
                    if isinstance(raw, str):
                        raw = raw.encode("latin1",errors="replace")
                    usage[font][raw.hex()] += 1
    return usage


def font_details(data):
    result = {"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest()}
    if not TTFont:
        result["fontToolsAvailable"] = False
        return result
    try:
        font = TTFont(io.BytesIO(data))
        result["familyNames"] = sorted(set(record.toUnicode() for record in font["name"].names if record.nameID in [1,2,4,6])) if "name" in font else []
        result["glyphOrder"] = font.getGlyphOrder()
        result["unitsPerEm"] = font["head"].unitsPerEm if "head" in font else None
        result["cmapTables"] = [{"platform":table.platformID,"encoding":table.platEncID,"format":table.format,
                                 "map":{f"U+{code:04X}": glyph for code,glyph in table.cmap.items()}}
                                for table in font["cmap"].tables] if "cmap" in font else []
    except Exception as error:
        result["fontError"] = f"{type(error).__name__}: {error}"
    return result


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--inventory",type=Path,default=ROOT/"test-results/a4-batch/inventory/exceptions.json")
    parser.add_argument("--output",type=Path,default=ROOT/"test-results/a4-batch/fontmap")
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    entries=json.loads(args.inventory.read_text(encoding="utf8"))
    result=[]
    for entry in entries:
        pdf=PdfReader(entry["source"])
        mupdf=pymupdf.open(entry["source"])
        record={"id":entry["id"],"name":entry["name"],"sha256":entry["sha256"],"pages":[]}
        for index,page in enumerate(pdf.pages):
            fonts=[]
            usage=read_usage(page,pdf)
            xrefs=mupdf[index].get_fonts(full=True)
            for xref in xrefs:
                resource='/'+xref[4]
                font=pdf.get_object(xref[0])
                cmap=unicode_cmap(font)
                key=str(resource)
                details={"resource":key,"baseFont":str(font.get("/BaseFont","")),"subtype":str(font.get("/Subtype","")),
                         "unicodeMap":{str(code):char for code,char in cmap.items()},"rawTextChunks":dict(usage[key])}
                if xref:
                    base,extension,kind,data=mupdf.extract_font(xref[0])
                    details.update(font_details(data))
                    details["extension"]=extension
                    if data:
                        target=args.output/(hashlib.sha256(data).hexdigest()[:20]+"."+extension)
                        if not target.exists():
                            target.write_bytes(data)
                        details["fontPath"]=str(target)
                fonts.append(details)
            record["pages"].append({"page":index+1,"fonts":fonts})
        result.append(record)
    (args.output/"font-evidence.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
    print(json.dumps({"files":len(result),"fontTools":TTFont is not None,
                      "fontPrograms":len(set(font.get("sha256") for record in result for page in record["pages"] for font in page["fonts"]))}))


if __name__=="__main__":
    main()
