"""Source-geometry candidates for individual visual review, never automatic OMR approval."""
import json,re,sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.local/a4-python'))
import pymupdf
from PIL import Image,ImageDraw

OUT=ROOT/'test-results/a4-batch/volta-review'
INV=ROOT/'test-results/a4-batch/inventory'


def main():
    OUT.mkdir(exist_ok=True)
    manifest=json.loads((INV/'manifest.json').read_text(encoding='utf8'))['files']
    existing=json.loads((ROOT/'test-results/a4-batch/source-form-overrides.json').read_text(encoding='utf8'))
    records={}
    for source in manifest:
        sha=source['sha256'][:12]
        if sha in existing:continue
        auditpath=ROOT/'test-results/a4-batch/vector'/sha/'audit.json'
        if not auditpath.exists():continue
        audit=json.loads(auditpath.read_text(encoding='utf8'))
        doc=pymupdf.open(source['source']);found=[];crops=[]
        for pi,page in enumerate(doc):
            labels=[]
            for block in page.get_text('dict')['blocks']:
                for line in block.get('lines',[]):
                    for sp in line['spans']:
                        txt=sp['text'].strip()
                        if re.fullmatch(r'[12](?:[.,]\s*[12])*[.,]',txt):
                            labels.append({'text':txt,'bounds':list(sp['bbox'])})
            if not labels:continue
            for system in audit['pages'][pi]['systems']:
                staff=system['staff']; top=page.rect.height-staff['top'];bars=[b for b in audit['measures']if b['page']==pi+1 and b['system']==system['system']]
                brackets=[]
                for path in page.get_drawings():
                    bbox=path['rect']
                    if path['type']!='s' or not 1<=len(path['items'])<=5 or not all(item[0]=='l' for item in path['items']):continue
                    if bbox.width<25 or not 2<bbox.height<20 or not top-45<bbox.y0<top-3:continue
                    horizontal=[item for item in path['items']if abs(item[1].y-item[2].y)<.1 and abs(item[1].x-item[2].x)>25]
                    if not horizontal:continue
                    h=max(horizontal,key=lambda z:abs(z[1].x-z[2].x));x0,x1=sorted([h[1].x,h[2].x]);y=h[1].y
                    if not any(abs(item[1].x-item[2].x)<.1 and abs(item[1].y-item[2].y)>2 for item in path['items']):continue
                    selected=[b for b in bars if min(x1,b['right'])-max(x0,b['left'])>max(6,(b['right']-b['left'])*.16)]
                    nearby=[l for l in labels if x0-5<l['bounds'][0]<x0+40 and y-5<l['bounds'][1]<top+5]
                    brackets.append({'bounds':[round(v,3)for v in[x0,bbox.y0,x1,bbox.y1]],'label':nearby[0]['text']if nearby else None,
                        'measures':[b['number']for b in selected], 'printedLabels':[b.get('printedLabel')for b in selected],
                        'geometry':[[[round(i[1].x,2),round(i[1].y,2)],[round(i[2].x,2),round(i[2].y,2)]]for i in path['items']]})
                if not brackets:continue
                found.append({'page':pi+1,'system':system['system'],'bars':[b['number']for b in bars],'printedFirst':system.get('printedFirstMeasure'),'brackets':brackets,
                              'sourcePage':source['pages'][pi]['render']})
                img=Image.open(source['pages'][pi]['render']).convert('RGB');scale=img.width/page.rect.width
                crop=img.crop((0,max(0,round((top-45)*scale)),img.width,min(img.height,round((top+55)*scale))))
                label=f"{source['name']} | page {pi+1}, system {system['system']} | bars {', '.join(str(b['number'])for b in bars)}"
                labeled=Image.new('RGB',(crop.width,crop.height+28),'white');labeled.paste(crop,(0,28));ImageDraw.Draw(labeled).text((8,6),label,fill='black');crops.append(labeled)
        if not found:continue
        sheet=Image.new('RGB',(max(im.width for im in crops),sum(im.height for im in crops)),'white');cy=0
        for im in crops:sheet.paste(im,(0,cy));cy+=im.height
        sheetpath=OUT/(sha+'.png');sheet.save(sheetpath)
        records[sha]={'name':source['name'],'sourceSha256':source['sha256'],'reviewImage':str(sheetpath),'systems':found}
    (OUT/'proposals.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
    for sha,r in records.items():print(sha,r['name'],[(s['page'],s['system'],[(b['label'],b['measures'])for b in s['brackets']])for s in r['systems']])
    print('TOTAL',len(records))


if __name__=='__main__':main()
