"""Make readable review sheets of source passages, without editing originals."""
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parents[1]
inventory=json.loads((ROOT/'test-results/a4-batch/inventory/manifest.json').read_text(encoding='utf8'))
manifest=json.loads((ROOT/'test-results/a4-batch/vector/manifest.json').read_text(encoding='utf8'))
sources={f['sha256']:f for f in inventory['files']}
output=ROOT/'test-results/a4-batch/vector-review';output.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',18)
passages=[]
for entry in manifest:
    if not entry.get('counts',{}).get('noteheads'):continue
    audit=json.loads((ROOT/entry['auditPath']).read_text(encoding='utf8'))
    bad=[b for b in audit['measures']if b['issues']]
    if len(bad)!=1 or bad[0] is not audit['measures'][-1] or bad[0]['durationSum']>=bad[0]['expectedDuration']:continue
    bar=bad[0];file=sources[entry['sha256']]
    system=audit['pages'][bar['page']-1]['systems'][bar['system']-1]
    image=Image.open(ROOT/'test-results/a4-batch/inventory/sources'/file['id']/f"page-{bar['page']:02d}.png")
    height=file['pages'][bar['page']-1]['heightPt'];scale=image.height/height
    top=int((height-system['staff']['top']-42)*scale)
    bottom=int((height-system['staff']['bottom']+30)*scale)
    crop=image.crop((0,max(0,top),image.width,min(image.height,bottom))).convert('RGB')
    canvas=Image.new('RGB',(crop.width,crop.height+45),'white')
    ImageDraw.Draw(canvas).text((15,8),f"{file['name']} | last bar {bar['number']}: {bar['durationSum']} / {bar['expectedDuration']}",font=font,fill='black')
    canvas.paste(crop,(0,45));canvas.save(output/(file['id']+'-ending.png'))
    passages.append((file['id'],canvas))
for start in range(0,len(passages),4):
    group=passages[start:start+4];width=max(im.width for _,im in group);height=max(im.height for _,im in group)
    sheet=Image.new('RGB',(width*2,height*2),'#d0d0d0')
    for i,(_,image)in enumerate(group):sheet.paste(image,((i%2)*width,(i//2)*height))
    sheet.save(output/f'ending-sheet-{start//4+1}.png')
print(json.dumps([name for name,_ in passages]))
