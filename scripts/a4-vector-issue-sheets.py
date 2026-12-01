import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1]
names=['Blues my naughty sweetie gives to me C.pdf','Cuban Pete C.pdf','Darktown strutters ball C.pdf',
 'Do you know what it means C.pdf','georgia on my mind C.pdf','I want you tonight C.pdf','muskrat ramble C.pdf',
 'Second line C.pdf','Some of these days C.pdf',"That's a plenty C.pdf"]
mf=json.loads((ROOT/'test-results/a4-batch/vector/manifest.json').read_text(encoding='utf8'))
iv=json.loads((ROOT/'test-results/a4-batch/inventory/manifest.json').read_text(encoding='utf8'))
sources={f['sha256']:f for f in iv['files']}
output=ROOT/'test-results/a4-batch/vector-review';output.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',18)
items=[]
for entry in mf:
    if entry['name']not in names:continue
    a=json.loads((ROOT/entry['auditPath']).read_text(encoding='utf8'));file=sources[entry['sha256']]
    selections={ (b['page'],b['system']) for b in a['measures']if b['issues'] }
    for page,row in sorted(selections):
        system=a['pages'][page-1]['systems'][row-1]
        im=Image.open(ROOT/'test-results/a4-batch/inventory/sources'/file['id']/f'page-{page:02d}.png').convert('RGB')
        h=file['pages'][page-1]['heightPt'];scale=im.height/h
        top=int((h-system['staff']['top']-43)*scale);bottom=int((h-system['staff']['bottom']+32)*scale)
        crop=im.crop((0,max(0,top),im.width,min(im.height,bottom)))
        canvas=Image.new('RGB',(crop.width,crop.height+45),'white')
        issues=[f"{b['number']}={b['durationSum']}"for b in a['measures']if b['page']==page and b['system']==row and b['issues']]
        ImageDraw.Draw(canvas).text((10,5),entry['name']+' | '+','.join(issues),font=font,fill='black')
        canvas.paste(crop,(0,45));name=file['id']+f'-issue-p{page}-s{row}.png';canvas.save(output/name);items.append((name,canvas))
for start in range(0,len(items),4):
    group=items[start:start+4];w=max(im.width for _,im in group);h=max(im.height for _,im in group)
    sheet=Image.new('RGB',(w*2,h*2),'#ddd')
    for i,(_,im)in enumerate(group):sheet.paste(im,((i%2)*w,(i//2)*h))
    sheet.save(output/f'issue-sheet-{start//4+1}.png')
print(json.dumps([name for name,_ in items]))
