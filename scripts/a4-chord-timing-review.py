"""Prepare source-measure evidence for every previously estimated chord.

No harmonic positions are changed by this preparation step. Captions expose
the existing guess, while original notation and independently timed notes
remain visible for musical reading.
"""
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
OUT=BASE/'chord-timing-review';OUT.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',16)
small=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',13)
ready=json.loads((BASE/'ready/manifest.json').read_text(encoding='utf8'))
inventory=json.loads((BASE/'inventory/manifest.json').read_text(encoding='utf8'))
sources={s['sha256'][:12]:s for s in inventory['files']}
panels=[];records=[]
for entry in ready['sources']:
    if not entry['uncertainty']['estimatedChordPositions']:continue
    sha=entry['id'];source=sources[sha]
    audit=json.loads((BASE/'ready'/sha/'audit.json').read_text(encoding='utf8'))
    for bar in audit['measures']:
        estimated=[(i,c)for i,c in enumerate(bar.get('chords',[]))if c.get('estimated')]
        if not estimated:continue
        page,system=bar['page'],bar['system']
        pg=source['pages'][page-1]
        staff=audit['pages'][page-1]['systems'][system-1]['staff']
        original=Image.open(BASE/'inventory/sources'/source['id']/f'page-{page:02}.png').convert('RGB')
        sx,sy=original.width/pg['widthPt'],original.height/pg['heightPt']
        left,right=max(0,bar['left']-5),min(pg['widthPt'],bar['right']+5)
        bottom=staff['bottom']-13
        top=max([staff['top']+35]+[c['y']+c['sourceText'][0]['size']+4 for c in bar['chords']])
        crop=original.crop((int(left*sx),int((pg['heightPt']-top)*sy),int(right*sx),int((pg['heightPt']-bottom)*sy)))
        scale=min(3,620/crop.width,175/crop.height)
        crop=crop.resize((int(crop.width*scale),int(crop.height*scale)))
        canvas=Image.new('RGB',(650,265),'white');draw=ImageDraw.Draw(canvas)
        draw.text((7,2),f'{source["index"]} {sha}  m{bar["number"]}  p{page}s{system}',font=font,fill='black')
        draw.text((7,23),source['name'][:68],font=small,fill='#444')
        caption=' | '.join(f'{"?"if c.get("estimated")else ""}{c["symbol"]}@{c["offset"]:g}'for c in bar['chords'])
        draw.text((7,41),caption[:94],font=small,fill='#b32d00')
        ox=(650-crop.width)//2;canvas.paste(crop,(ox,63))
        draw=ImageDraw.Draw(canvas)
        for c in bar['chords']:
            if c.get('estimated'):
                x=ox+(c['rootCenterX']-left)*sx*scale
                y=63+(top-c['y'])*sy*scale
                draw.line((x,y+4,x,y+14),fill='#d00',width=2)
        # Note-onset ticks are a reference in the caption, not a fabricated
        # regular horizontal music grid.
        ons=[]
        for e in bar['events']:
            if not any(abs(e['offset']-old)<1e-5 for old in ons):ons.append(e['offset'])
        draw.text((7,242),'Source event onsets: '+','.join(f'{x:g}'for x in ons)[:77],font=small,fill='#225d86')
        filename=f'{sha}-m{bar["number"]:03}.png';canvas.save(OUT/filename)
        panels.append((filename,canvas))
        records.append({'id':sha,'sourceIndex':source['index'],'name':source['name'],'measure':bar['number'],
                        'page':page,'system':system,'bounds':[left,bottom,right,top],
                        'crop':filename,'chords':bar['chords'],'events':bar['events'],
                        'estimatedIndices':[i for i,c in estimated]})
for i in range(0,len(panels),18):
    group=panels[i:i+18];sheet=Image.new('RGB',(1950,265*((len(group)+2)//3)),'#ddd')
    for j,(name,canvas)in enumerate(group):sheet.paste(canvas,(j%3*650,j//3*265))
    sheet.save(OUT/f'sheet-{i//18+1:02}.png')
(OUT/'evidence.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'sources':len(set(r['id']for r in records)),'measures':len(records),
                  'chordPositions':sum(len(r['estimatedIndices'])for r in records),'sheets':(len(records)+17)//18}))
