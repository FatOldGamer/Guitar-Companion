"""Prepare original-source crops for an independent unresolved-bow review.

Only reads source audits and original render copies. No music model is changed.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'test-results/a4-batch'
OUT = BASE / 'curves-review'
OUT.mkdir(exist_ok=True)
ready = json.loads((BASE/'ready/manifest.json').read_text(encoding='utf8'))
inventory = json.loads((BASE/'inventory/manifest.json').read_text(encoding='utf8'))
sources = {s['sha256'][:12]:s for s in inventory['files']}
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 17)
small = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 14)
panels = []
records = {}
for source in ready['sources']:
    if not source['uncertainty']['unresolvedCurves']:
        continue
    sha = source['id']
    original = sources[sha]
    audit = json.loads((BASE/'ready'/sha/'audit.json').read_text(encoding='utf8'))
    marks = audit.get('curvedMarks', [])
    records[sha] = {'name':source['name'], 'sourcePdf':original['source'], 'curves':[]}
    for n, mark in enumerate(marks, 1):
        page, system = mark['page'], mark['system']
        curve = mark['curve']
        pg = original['pages'][page-1]
        image = Image.open(BASE/'inventory/sources'/original['id']/f'page-{page:02}.png').convert('RGB')
        sx, sy = image.width/pg['widthPt'], image.height/pg['heightPt']
        left, right = max(0, curve['x0']-35), min(pg['widthPt'], curve['x1']+35)
        bottom, top = curve['y0']-45, curve['y1']+45
        crop = image.crop((int(left*sx),int((pg['heightPt']-top)*sy),int(right*sx),int((pg['heightPt']-bottom)*sy)))
        scale = max(1, min(3, 820/crop.width))
        crop = crop.resize((int(crop.width*scale),int(crop.height*scale)))
        canvas = Image.new('RGB', (860, crop.height+66),'#fff')
        draw = ImageDraw.Draw(canvas)
        draw.text((9,4),f'{sha} / {n} — {source["name"]}',font=font,fill='#111')
        draw.text((9,28),f'page {page}, system {system}, curve {curve["x0"]:.1f}–{curve["x1"]:.1f}, y {curve["y0"]:.1f}–{curve["y1"]:.1f}',font=small,fill='#444')
        ox=(860-crop.width)//2
        canvas.paste(crop,(ox,60))
        draw = ImageDraw.Draw(canvas)
        draw.rectangle((ox+(curve['x0']-left)*sx*scale,60+(top-curve['y1'])*sy*scale,
                        ox+(curve['x1']-left)*sx*scale,60+(top-curve['y0'])*sy*scale),outline='#d44',width=2)
        filename = f'{sha}-{n:02}.png'
        canvas.save(OUT/filename)
        panels.append((filename, canvas))
        bars = [m for m in audit['measures'] if m['page']==page and m['system']==system and m['right']>=curve['x0']-10 and m['left']<=curve['x1']+10]
        events = [{'bar':m['number'],**{k:e.get(k) for k in ['x','y','step','alter','octave','writtenMidi','offset','duration','tieStart','tieEnd','rest']}}
                  for m in bars for e in m['events'] if curve['x0']-25<=e['x']<=curve['x1']+25]
        records[sha]['curves'].append({'id':n,'mark':mark,'bars':[b['number']for b in bars],'events':events,'crop':filename})

for i in range(0,len(panels),8):
    group=panels[i:i+8]
    h=sum(max(group[j][1].height,group[j+1][1].height if j+1<len(group)else 0) for j in range(0,len(group),2))
    sheet=Image.new('RGB',(1720,h),'#ddd')
    y=0
    for j in range(0,len(group),2):
        sheet.paste(group[j][1],(0,y))
        if j+1<len(group):sheet.paste(group[j+1][1],(860,y))
        y+=max(group[j][1].height,group[j+1][1].height if j+1<len(group)else 0)
    sheet.save(OUT/f'sheet-{i//8+1:02}.png')
(OUT/'evidence.json').write_text(json.dumps(records,indent=2,ensure_ascii=False),encoding='utf8')
print(json.dumps({'sources':len(records),'curves':len(panels),'sheets':(len(panels)+7)//8,'out':str(OUT)}))
