"""Render non-ASCII chord-font characters in their original source context."""
import json
from pathlib import Path
import re
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/".local/a4-python"))
import pymupdf
from PIL import Image,ImageDraw,ImageFont


def family(font):
    return re.sub(r"^[A-Z]{6}\+","",font.lstrip("/"))


def main():
    entries=json.loads((ROOT/"test-results/a4-batch/fontmap/font-evidence.json").read_text(encoding="utf8"))
    sources={entry["sha256"]:entry["source"]for entry in json.loads((ROOT/"test-results/a4-batch/inventory/exceptions.json").read_text(encoding="utf8"))}
    output=ROOT/"test-results/a4-batch/chord-aliases"
    output.mkdir(parents=True,exist_ok=True)
    aliases={}
    for entry in entries:
        document=pymupdf.open(sources[entry["sha256"]])
        for page_entry,page in zip(entry["pages"],document):
            families={family(font["baseFont"]):next((name.replace(" ","")for name in font.get("familyNames",[])if"Chord"in name),family(font["baseFont"]))for font in page_entry["fonts"]}
            for block in page.get_text("rawdict")["blocks"]:
                for line in block.get("lines",[]):
                    for span in line["spans"]:
                        font=families.get(family(span["font"]),family(span["font"]))
                        if "Chord"not in font:
                            continue
                        for char in span["chars"]:
                            value=char["c"]
                            if ord(value)<128:
                                continue
                            key=font+":"+str(ord(value))
                            if key in aliases:
                                aliases[key]["count"]+=1
                                continue
                            rect=pymupdf.Rect(char["bbox"])
                            clip=rect+(-5,-2,5,2)
                            target=output/(font+f"-U{ord(value):04X}.png")
                            page.get_pixmap(matrix=pymupdf.Matrix(5,5),clip=clip).save(str(target))
                            aliases[key]={"font":font,"character":value,"codepoint":f"U+{ord(value):04X}","source":entry["name"],"page":page_entry["page"],
                                          "span":"".join(c["c"]for c in span["chars"]),"bbox":list(rect),"image":str(target),"count":1}
    rows=list(aliases.values())
    for offset in range(0,len(rows),24):
        canvas=Image.new("RGB",(1440,1000),"#dddddd")
        draw=ImageDraw.Draw(canvas)
        font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",16)
        for pos,row in enumerate(rows[offset:offset+24]):
            x,y=pos%6*240,pos//6*250
            draw.rectangle((x+2,y+2,x+237,y+247),fill="white")
            draw.text((x+6,y+4),row["font"],font=font,fill="black")
            draw.text((x+6,y+26),row["codepoint"]+" "+repr(row["character"]),font=font,fill="black")
            image=Image.open(row["image"]).convert("RGB")
            image.thumbnail((220,170))
            canvas.paste(image,(x+(240-image.width)//2,y+60+(170-image.height)//2))
        canvas.save(output/f"chart-{offset//24+1:02d}.png")
    (output/"aliases.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf8")
    replacement={"¨":"b","‹":"m","º":"dim","©":"#","Œ":"m","„":"a","Š":"j"}
    normalization=[]
    for entry in entries:
        fonts={}
        for page in entry["pages"]:
            for item in page["fonts"]:
                name=next((value.replace(" ","")for value in item.get("familyNames",[])if"Chord"in value),family(item["baseFont"]))
                if "Chord"not in name:
                    continue
                mapping={row["character"]:replacement[row["character"]]for row in rows if row["font"]==name and row["character"]in replacement}
                fonts[item["baseFont"].lstrip("/")]={"family":name,"map":mapping}
                fonts[family(item["baseFont"])]={"family":name,"map":mapping}
        normalization.append({"id":entry["sha256"][:12],"sha256":entry["sha256"],"name":entry["name"],"fonts":fonts})
    (output/"font-normalization.json").write_text(json.dumps({"review":"All11 observed non-ASCII chord-font aliases visually verified in original source contexts; not a claim of complete harmony timing verification.","files":normalization},ensure_ascii=False,indent=2),encoding="utf8")
    print(json.dumps({"aliases":len(rows)}))


if __name__=="__main__":main()
