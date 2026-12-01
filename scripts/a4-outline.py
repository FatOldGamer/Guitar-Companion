"""Cluster exact vector-music outlines for visual semantic decoding.

Translation and uniform point-size changes are normalized; the actual PDF
paths, bounds and occurrence indices stay available as independent evidence.
No music event is emitted until its cluster has been visually assigned.
"""
from __future__ import annotations
from collections import Counter
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/".local/a4-python"))
import pymupdf
from PIL import Image, ImageDraw, ImageFont


def normalized(drawing):
    rect=drawing["rect"]
    width,height=rect.width,rect.height
    if width<=0.02 or height<=0.02:
        return None
    ops=[]
    values=[]
    scale=max(width,height)
    for item in drawing["items"]:
        op=item[0]
        if op not in ["l","c"]:
            return None
        ops.append(op)
        for point in item[1:]:
            values.extend([(point.x-rect.x0)/scale,(point.y-rect.y0)/scale])
    return {"ops":"".join(ops),"aspect":width/height,"values":values}


def resembles(a,b):
    return a["ops"]==b["ops"] and abs(math.log(a["aspect"]/b["aspect"]))<0.08 and max(abs(x-y)for x,y in zip(a["values"],b["values"]))<0.06


def glyph_png(drawing,output):
    rect=drawing["rect"]
    width,height=rect.width,rect.height
    scale=min(60/max(width,.01),60/max(height,.01))
    page_width,page_height=width*scale+12,height*scale+12
    document=pymupdf.open()
    page=document.new_page(width=page_width,height=page_height)
    shape=page.new_shape()
    def point(p):
        return pymupdf.Point((p.x-rect.x0)*scale+6,(p.y-rect.y0)*scale+6)
    for item in drawing["items"]:
        if item[0]=="l":
            shape.draw_line(point(item[1]),point(item[2]))
        elif item[0]=="c":
            shape.draw_bezier(*(point(p) for p in item[1:]))
    shape.finish(color=None,fill=(0,0,0),closePath=drawing.get("closePath",False),even_odd=drawing.get("even_odd",False))
    shape.commit()
    page.get_pixmap(matrix=pymupdf.Matrix(2,2)).save(str(output))
    document.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--inventory",type=Path,default=ROOT/"test-results/a4-batch/inventory/exceptions.json")
    parser.add_argument("--output",type=Path,default=ROOT/"test-results/a4-batch/outlines")
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    entries=json.loads(args.inventory.read_text(encoding="utf8"))
    omitted=["Baby brown","Weary blues","Creole Song","I know that someday","If you knew","Someday you'll"]
    entries=[entry for entry in entries if not any(entry["name"].startswith(name)for name in omitted)]
    clusters=[]
    groups={}
    files=[]
    for entry in entries:
        document=pymupdf.open(entry["source"])
        record={"name":entry["name"],"sha256":entry["sha256"],"id":entry["sha256"][:12],"pages":[]}
        for page_index,page in enumerate(document):
            rows=[]
            for index,drawing in enumerate(page.get_drawings()):
                if drawing["type"]not in ["f","fs"]or drawing.get("fill") is None or min(drawing["fill"])>.2:
                    continue
                shape=normalized(drawing)
                if not shape:
                    continue
                rect=drawing["rect"]
                if shape["ops"]=="cc" or rect.width/rect.height>8:
                    continue
                # Rectangular stems, staff lines and beams are geometry rather
                # than music-font glyphs. The vector audit retains those itself.
                if set(shape["ops"])=={"l"}and(len(shape["ops"])<=4 or max(rect.width/rect.height,rect.height/rect.width)>30):
                    continue
                candidates=groups.setdefault(shape["ops"],[])
                cluster=next((candidate for candidate in candidates if resembles(shape,candidate["shape"])),None)
                if cluster is None:
                    cluster={"id":len(clusters)+1,"shape":shape,"count":0,"files":[],"sample":{"source":entry["source"],"page":page_index+1,"drawing":index},
                             "bounds":list(rect),"width":rect.width,"height":rect.height}
                    clusters.append(cluster)
                    candidates.append(cluster)
                    glyph_png(drawing,args.output/f"glyph-{cluster['id']:03d}.png")
                cluster["count"]+=1
                if entry["name"]not in cluster["files"]:
                    cluster["files"].append(entry["name"])
                rows.append({"cluster":cluster["id"],"drawing":index,"bounds":list(rect),"width":rect.width,"height":rect.height})
            record["pages"].append({"page":page_index+1,"paths":rows})
        files.append(record)
    (args.output/"clusters.json").write_text(json.dumps({"clusters":clusters,"files":files},ensure_ascii=False,indent=2),encoding="utf8")
    font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",16)
    for offset in range(0,len(clusters),70):
        canvas=Image.new("RGB",(1260,1200),"#e8e8e8")
        draw=ImageDraw.Draw(canvas)
        for position,cluster in enumerate(clusters[offset:offset+70]):
            x,y=(position%10)*126,(position//10)*170
            draw.rectangle((x+2,y+2,x+123,y+167),fill="white")
            draw.text((x+6,y+4),f"#{cluster['id']} n={cluster['count']}",font=font,fill="black")
            glyph=Image.open(args.output/f"glyph-{cluster['id']:03d}.png").convert("RGB")
            glyph.thumbnail((110,110))
            canvas.paste(glyph,(x+(126-glyph.width)//2,y+30+(110-glyph.height)//2))
            draw.text((x+5,y+145),f"{cluster['width']:.1f}x{cluster['height']:.1f}",font=font,fill="#333333")
        canvas.save(args.output/f"chart-{offset//70+1:02d}.png")
    print(json.dumps({"files":len(files),"clusters":len(clusters),"paths":sum(len(page["paths"])for record in files for page in record["pages"])}))


if __name__=="__main__":
    main()
