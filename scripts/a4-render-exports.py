"""Render every exported page and make labelled layout-review contact sheets."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
from PIL import Image,ImageDraw,ImageFont

sys.stdout.reconfigure(encoding='utf-8')
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--exports',default=str(root/'test-results/a4-batch/exports'))
parser.add_argument('--output',default=str(root/'test-results/a4-batch/export-renders'))
parser.add_argument('--select',default='')
parser.add_argument('--ids',default='')
args=parser.parse_args()
exports=Path(args.exports);output=Path(args.output);output.mkdir(parents=True,exist_ok=True)
report=json.loads((exports/'manifest.json').read_text('utf-8'))
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',15)
manifest=[]
for source in report['sources']:
    if args.select and args.select.lower() not in source['source']['name'].lower():continue
    if args.ids and source['source']['id'] not in args.ids.split(','):continue
    for part in source['parts']:
        if not part.get('files',{}).get('pdf'):continue
        pdf=exports/source['source']['id']/part['files']['pdf']
        directory=output/source['source']['id']/pdf.stem;directory.mkdir(parents=True,exist_ok=True)
        prefix=directory/'page'
        subprocess.run([shutil.which('pdftoppm'),'-r','85','-png',str(pdf),str(prefix)],check=True,capture_output=True)
        images=sorted(directory.glob('page-*.png'))
        for start in range(0,len(images),6):
            chosen=images[start:start+6]
            canvas=Image.new('RGB',(1050,840),'#dce2dd');draw=ImageDraw.Draw(canvas)
            for position,filename in enumerate(chosen):
                image=Image.open(filename).convert('RGB');image.thumbnail((340,375))
                x=position%3*350+(350-image.width)//2;y=position//3*420+32
                canvas.paste(image,(x,y));draw.text((position%3*350+8,position//3*420+7),f'Pagina {start+position+1}',fill='black',font=font)
            contact=directory/f'contact-{start//6+1:02d}.jpg';canvas.save(contact,quality=90)
        manifest.append({'source':source['source'],'part':part['partName'],'pdf':str(pdf),'pages':len(images),
                         'images':[str(path) for path in images],'contacts':[str(path) for path in sorted(directory.glob('contact-*.jpg'))]})
        (output/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf-8')
        print(json.dumps({'name':source['source']['name'],'part':part['partName'],'pages':len(images)},ensure_ascii=False),flush=True)
