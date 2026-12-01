"""Read Weary's printed outline paths using the visually labelled corpus glyphs.

The PDF is outlined vector music, not a scan. No OMR pitches or durations are
used by this source-evidence adapter. Unmatched outlines remain explicit.
"""
import importlib.util,json,sys
from collections import Counter,defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.local/a4-python'))
import pymupdf
from PIL import Image,ImageDraw,ImageFont
spec=importlib.util.spec_from_file_location('a4_outline',ROOT/'scripts/a4-outline.py')
outline=importlib.util.module_from_spec(spec);spec.loader.exec_module(outline)
BASE=ROOT/'test-results/a4-batch/outlines-tolerant'
OUT=ROOT/'test-results/a4-batch/weary-source'
SOURCE=Path('C:/Users/willi/Music/Gumbo Jazzband/A4/Weary blues C.pdf')
SHA='19d35941c1c004dc96609c2dafc94495fb099a90dc0e2cb4fa0b10386c902c3e'
MUSIC={1:('treble-clef','\uf026'),2:('flat','\uf062'),3:('meter-four','\uf034'),4:('dot','\uf02e'),
       5:('whole-head','\uf077'),6:('filled-head','\uf0cf'),9:('eighth-rest','\uf0e4'),
       10:('up-eighth-flag','\uf06a'),14:('quarter-rest','\uf0ce'),17:('down-eighth-flag','\uf04a'),
       20:('whole-rest','\uf0b7'),27:('natural','\uf06e'),31:('half-head','\uf0fa'),94:('sharp','\uf023')}
TEXT={8:'5',11:'B',12:'F',13:'9',15:'C',16:'7',18:'1',19:'.',21:'2',22:'.',24:'1',25:'4',26:'8',28:'2',29:'7',30:'3',33:'3',
      36:'A',37:'r',38:'t',39:'i',40:'e',41:'M',42:'a',43:'h',44:'w',45:'s',46:',',47:'o',48:'G',49:'n',50:'g',51:'©',
      52:'W',53:'W',54:'W',55:'.',56:'G',57:'U',58:'M',59:'B',60:'O',61:'J',62:'A',63:'Z',64:'N',65:'D',66:'.',67:'L',
      68:'1',69:'9',70:'5',71:'W',72:'y',73:'b',74:'U',75:'[',76:'2',77:'X',78:'m',79:'k',80:']',81:'p',82:'T',83:')',
      84:'D',85:'E',86:'Z',87:'m',88:'d',89:'i',90:'6',92:'1',93:'4',96:'S',97:'0',98:'3'}
def main():
    OUT.mkdir(parents=True,exist_ok=True)
    clusters=json.loads((BASE/'clusters.json').read_text('utf8'))['clusters']
    labels=json.loads((BASE/'symbol-evidence.json').read_text('utf8'))['clusterLabels']
    candidates=defaultdict(list)
    for cluster in clusters:
        if str(cluster['id'])in labels:candidates[cluster['shape']['ops']].append(cluster)
    document=pymupdf.open(SOURCE)
    record={'id':SHA[:12],'name':SOURCE.name,'sha256':SHA,'pages':[]}
    local_clusters=[];local_groups=defaultdict(list)
    for page_index,page in enumerate(document):
        events=[];unknown=[];lines=[]
        for drawing_index,drawing in enumerate(page.get_drawings()):
            rect=drawing['rect'];ops=[item[0] for item in drawing['items']]
            if (set(ops)=={'l'}and len(ops)<=4)or ops==['re']:
                if rect.width>50 and rect.height<.8:
                    y=page.rect.height-(rect.y0+rect.y1)/2
                    lines.append({'x0':rect.x0,'x1':rect.x1,'y0':y,'y1':y,'width':rect.width,'height':0})
                elif rect.width<.8 and rect.height>5:
                    x=(rect.x0+rect.x1)/2
                    lines.append({'x0':x,'x1':x,'y0':page.rect.height-rect.y1,'y1':page.rect.height-rect.y0,'width':0,'height':rect.height})
            if drawing['type']not in ['f','fs']or drawing.get('fill')is None or min(drawing['fill'])>.2:continue
            shape=outline.normalized(drawing)
            if not shape or shape['ops']=='cc' or rect.width/rect.height>8:continue
            if set(shape['ops'])=={'l'}and(len(shape['ops'])<=4 or max(rect.width/rect.height,rect.height/rect.width)>30):continue
            matches=[candidate for candidate in candidates[shape['ops']]if outline.resembles(shape,candidate['shape'])]
            if not matches:
                cluster=next((candidate for candidate in local_groups[shape['ops']]if outline.resembles(shape,candidate['shape'])),None)
                if cluster is None:
                    cluster={'id':len(local_clusters)+1,'shape':shape,'count':0,'sample':{'page':page_index+1,'drawing':drawing_index},'width':rect.width,'height':rect.height}
                    local_clusters.append(cluster);local_groups[shape['ops']].append(cluster)
                    outline.glyph_png(drawing,OUT/f"glyph-{cluster['id']:03d}.png")
                cluster['count']+=1
                if cluster['id']in MUSIC:
                    semantic,symbol=MUSIC[cluster['id']];label={'semantic':semantic,'symbol':symbol};match=cluster
                elif cluster['id']in TEXT:
                    label={'semantic':'source-text','symbol':TEXT[cluster['id']]};match=cluster
                else:
                    unknown.append({'drawing':drawing_index,'bounds':list(rect),'cluster':cluster['id'],'ops':shape['ops'],'width':rect.width,'height':rect.height});continue
            else:
                meanings={labels[str(candidate['id'])]['semantic']for candidate in matches}
                if len(meanings)>1:
                    unknown.append({'drawing':drawing_index,'bounds':list(rect),'ambiguousMeanings':list(meanings)});continue
                match=matches[0];label=labels[str(match['id'])]
            x=rect.x1 if label['semantic'].startswith('down-')else rect.x0
            y=page.rect.height-(rect.y0+rect.y1)/2
            # This outline face's bulb centre differs from the corpus face.
            # The printed F-key B-flat aligns exactly at this baseline.
            if label['semantic']=='flat':y=page.rect.height-(rect.y1-rect.height*.347)
            size=20;font='weary-source-outline'
            if label['semantic']=='source-text':
                character=label['symbol'];font='weary-source-text'
                descender=character in 'gjpqy';ascender=character.isupper()or character.isdigit()or character in 'bdfhklt[]()'
                y=page.rect.height-rect.y1+(rect.height*.24 if descender else 0)
                size=rect.height/(.72 if ascender else .75 if descender else .54)
            events.append({'symbol':label['symbol'],'semantic':label['semantic'],'x':x,'y':y,'width':rect.width,'height':rect.height,
                           'size':size,'font':font,'cluster':match['id'],'sourceDrawing':drawing_index,'bounds':list(rect),
                           'sourceEvidence':'visually reviewed outline corpus glyph matched to exact original PDF path'})
        record['pages'].append({'page':page_index+1,'width':page.rect.width,'height':page.rect.height,'symbols':events,'geometryLines':lines,'unlabelledPaths':unknown})
        print(json.dumps({'page':page_index+1,'symbols':dict(Counter(event['semantic']for event in events)),'unlabelled':len(unknown)},ensure_ascii=True))
    (OUT/'symbol-evidence.json').write_text(json.dumps({'files':[record]},ensure_ascii=False,indent=2),'utf8')
    (OUT/'unknown-paths.json').write_text(json.dumps([{'page':page['page'],'paths':page['unlabelledPaths']}for page in record['pages']],ensure_ascii=False,indent=2),'utf8')
    (OUT/'clusters.json').write_text(json.dumps(local_clusters,ensure_ascii=False,indent=2),'utf8')
    font=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',16)
    for offset in range(0,len(local_clusters),70):
        canvas=Image.new('RGB',(1260,1190),'#e8e8e8');draw=ImageDraw.Draw(canvas)
        for position,cluster in enumerate(local_clusters[offset:offset+70]):
            x,y=position%10*126,position//10*170
            draw.rectangle((x+2,y+2,x+123,y+167),fill='white')
            draw.text((x+6,y+4),f"#{cluster['id']} n={cluster['count']}",font=font,fill='black')
            glyph=Image.open(OUT/f"glyph-{cluster['id']:03d}.png").convert('RGB');glyph.thumbnail((110,110))
            canvas.paste(glyph,(x+(126-glyph.width)//2,y+30+(110-glyph.height)//2))
            draw.text((x+5,y+145),f"{cluster['width']:.1f}x{cluster['height']:.1f}",font=font,fill='#333')
        canvas.save(OUT/f'chart-{offset//70+1:02d}.png')
    print(json.dumps({'localClusters':len(local_clusters)}))
if __name__=='__main__':main()
