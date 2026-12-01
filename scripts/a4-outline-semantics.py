"""Visually reviewed source-symbol labels for the fixed 14-file outline corpus.

These labels were checked against chart-01..04 and source context crops. They
identify written symbols only; rhythm, pitch, measure and form verification are
separate steps performed by the source-vector auditor.
"""
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/".local/a4-python"))
import pymupdf

DIRECTORY=ROOT/"test-results/a4-batch/outlines-tolerant"
GROUPS={
    "filled-head":("\uf0cf",[9,58,91]),
    "half-head":("\uf0fa",[18,57,92,204]),
    "whole-head":("\uf077",[16,32,63,111]),
    "quarter-rest":("\uf0ce",[33,35,60,90,96,155,239]),
    "eighth-rest":("\uf0e4",[24,27,97,157,159,183,207,234]),
    "sixteenth-rest":("\uf0e5",[131,185]),
    "half-rest":("\uf0ee",[186]),
    "whole-rest":("\uf0b7",[150]),
    "up-eighth-flag":("\uf06a",[95,100,109,110,112,114,122,153,208,226,235]),
    "down-eighth-flag":("\uf04a",[15,17,93,98,102,103,104,113,154,156,158]),
    "down-sixteenth-flag":("\uf04b",[25]),
    "up-sixteenth-flag":("\uf06b",[132,184]),
    "flat":("\uf062",[8,50,52,53,54,55,61,89,148,151,152]),
    "natural":("\uf06e",[14,59,62,203,205,206]),
    "sharp":("\uf023",[123,209,210,211,212,217,218,233]),
    "treble-clef":("\uf026",[49,51,88,171,238]),
    "bass-clef":("\uf03f",[7]),
    "coda":("\uf0de",[121,202]),
    "segno":("\uf025",[149]),
}


def main():
    data=json.loads((DIRECTORY/"clusters.json").read_text(encoding="utf8"))
    sources={entry["sha256"]:entry["source"]for entry in json.loads((ROOT/"test-results/a4-batch/inventory/exceptions.json").read_text(encoding="utf8"))}
    labels={}
    for meaning,(symbol,ids)in GROUPS.items():
        for identifier in ids:
            labels[identifier]={"semantic":meaning,"symbol":symbol,"review":"visual glyph chart + source context"}
    for cluster in data["clusters"]:
        if cluster["shape"]["ops"]=="cccc"and max(cluster["width"],cluster["height"])<3:
            labels[cluster["id"]]={"semantic":"dot","symbol":"\uf02e","review":"visual glyph chart"}
    for identifier in [42,47]:
        labels[identifier]={"semantic":"dot","symbol":"\uf02e","review":"visual glyph chart + source repeat context (Inkpen diamond dot)"}
    records=[]
    for record in data["files"]:
        document=pymupdf.open(sources[record["sha256"]])
        output={"id":record["id"],"name":record["name"],"sha256":record["sha256"],"pages":[]}
        for raw in record["pages"]:
            page=document[raw["page"]-1]
            events=[]
            for item in raw["paths"]:
                if item["cluster"]not in labels:
                    continue
                label=labels[item["cluster"]]
                x0,y0,x1,y1=item["bounds"]
                width,height=x1-x0,y1-y0
                x=x1 if label["semantic"].startswith("down-")else x0
                y=page.rect.height-(y0+y1)/2
                if label["semantic"]=="flat":
                    y=page.rect.height-(y1-height*.22)
                events.append({"symbol":label["symbol"],"semantic":label["semantic"],"x":x,"y":y,"width":width,
                               "height":height,"font":"source-outline","size":20,"cluster":item["cluster"],
                               "sourceDrawing":item["drawing"],"bounds":item["bounds"],"sourceEvidence":label["review"]})
            lines=[]
            for drawing in page.get_drawings():
                rect=drawing["rect"]
                ops=[item[0]for item in drawing["items"]]
                if not((set(ops)=={"l"}and len(ops)<=4)or ops==["re"]):
                    continue
                if rect.width>50 and rect.height<.8:
                    y=page.rect.height-(rect.y0+rect.y1)/2
                    lines.append({"x0":rect.x0,"x1":rect.x1,"y0":y,"y1":y,"width":rect.width,"height":0,"source":"filled/stroked horizontal rectangle"})
                elif rect.width<2.4 and rect.height>5:
                    x=(rect.x0+rect.x1)/2
                    lines.append({"x0":x,"x1":x,"y0":page.rect.height-rect.y1,"y1":page.rect.height-rect.y0,"width":0,"height":rect.height,"source":"filled/stroked vertical rectangle"})
            output["pages"].append({"page":raw["page"],"width":page.rect.width,"height":page.rect.height,"symbols":events,"geometryLines":lines,
                                    "unlabelledPaths":[item for item in raw["paths"]if item["cluster"]not in labels]})
        records.append(output)
    result={"scope":"14 exact source PDFs; per-symbol visual labels only, no whole-score verification implied",
            "coordinateSystem":"PDF bottom-left; notehead baseline at its source bbox centre; flat baseline at bulb centre",
            "clusterLabels":{str(key):value for key,value in labels.items()},"files":records}
    (DIRECTORY/"symbol-evidence.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
    print(json.dumps({"files":len(records),"labelledClusters":len(labels),"symbols":sum(len(page["symbols"])for record in records for page in record["pages"]),
                      "geometryLines":sum(len(page["geometryLines"])for record in records for page in record["pages"])}))


if __name__=="__main__":
    main()
