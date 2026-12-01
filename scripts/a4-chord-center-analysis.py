"""Locate actual printed whole-symbol alignment against timed source events.

This addresses a demonstrated PDF convention: wide chord symbols are centered
as a whole above a note/rest. Using only the root letter shifts wide qualities
left, sometimes even into the preceding measure. Unanchored symbols remain
for musical reading; no regular horizontal time grid is fabricated.
"""
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch';OUT=BASE/'chord-timing-review'
evidence=json.loads((OUT/'evidence.json').read_text(encoding='utf8'))
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',15)
records=[];panels=[]
for row in evidence:
    a=json.loads((BASE/'ready'/row['id']/'audit.json').read_text(encoding='utf8'))
    bar=a['measures'][row['measure']-1]
    system=a['pages'][row['page']-1]['systems'][row['system']-1]
    spacing=system['staff']['spacing']
    rowbars=[b for b in a['measures']if b['page']==row['page']and b['system']==row['system']]
    for ci,chord in enumerate(bar['chords']):
        center=(chord['x']+chord['right'])/2
        target=next((b for b in rowbars if b['left']<=center<b['right']),None)
        candidates=[]
        if target:
            for event in target['events']:
                if 'x'in event:
                    candidates.append((abs(event['x']+event['width']/2-center),event))
        nearest=min(candidates,key=lambda pair:pair[0])if candidates else None
        exact=nearest and nearest[0]<=spacing*.55
        rec={'id':row['id'],'sourceIndex':row['sourceIndex'],'name':row['name'],
             'sourceMeasure':row['measure'],'sourceChordIndex':ci,'symbol':chord['symbol'],
             'previousOffset':chord['offset'],'previousEstimated':chord.get('estimated',False),
             'sourceFullSymbolCenterX':center,'sourceRootCenterX':chord.get('rootCenterX'),
             'sourcePage':row['page'],'sourceSystem':row['system'],'crop':row['crop'],
             'status':'printed-note-alignment'if exact else'needs-musical-reading',
             'targetMeasure':target['number']if exact else row['measure'],
             'offset':nearest[1]['offset']if exact else chord['offset'],
             'alignmentResidualPt':nearest[0]if nearest else None,
             'sourceEvent':nearest[1]if exact else None}
        if exact:
            rec['evidence']='The centre of the complete printed chord symbol aligns with this independently timed source note/rest (within 0.55 staff spaces); the root-letter centre alone is offset by the width of the quality.'
        records.append(rec)
    pending=[r for r in records if r['id']==row['id']and r['sourceMeasure']==row['measure']and r['previousEstimated']and r['status']=='needs-musical-reading']
    if pending:
        canvas=Image.open(OUT/row['crop']).convert('RGB');draw=ImageDraw.Draw(canvas)
        caption='UNANCHORED: '+', '.join(f'{r["sourceChordIndex"]}:{r["symbol"]}@{r["previousOffset"]:g}'for r in pending)
        draw.rectangle((0,242,650,265),fill='#ffe4bc');draw.text((5,244),caption[:85],font=font,fill='black')
        panels.append(canvas)
for i in range(0,len(panels),18):
    group=panels[i:i+18];sheet=Image.new('RGB',(1950,265*((len(group)+2)//3)),'#ddd')
    for j,panel in enumerate(group):sheet.paste(panel,(j%3*650,j//3*265))
    sheet.save(OUT/f'unanchored-{i//18+1:02}.png')
(OUT/'center-analysis.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
est=[r for r in records if r['previousEstimated']]
print(json.dumps({'allReviewedBarChordSymbols':len(records),'previouslyEstimated':len(est),
                  'nowSourceEventAnchored':sum(r['status']=='printed-note-alignment'for r in est),
                  'stillUnanchored':sum(r['status']!='printed-note-alignment'for r in est),
                  'unanchoredMeasures':len(panels),'sheets':(len(panels)+17)//18,
                  'concreteAlignmentChanges':sum(r['status']=='printed-note-alignment'and (r['targetMeasure']!=r['sourceMeasure']or abs(r['offset']-r['previousOffset'])>1e-5)for r in records)}))
