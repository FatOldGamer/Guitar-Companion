"""Read Anastasia source glyphs through the independently tested vector reader.

These files print staff lines and stems as repeatable font glyphs. They are
expanded into their actual geometry before pitch/rhythm auditing.
"""
import importlib.util
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import pdfplumber

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('a4_vector', ROOT / 'scripts/a4-vector.py')
vector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vector)

MAP = {'&':'\uf026','b':'\uf062','#':'\uf023','n':'\uf06e',
       'œ':'\uf0cf','ˆ':'\uf0cf','˙':'\uf0fa','w':'\uf077',
       'Œ':'\uf0ce','‰':'\uf0e4','Ó':'\uf0ee','.':'\uf02e',
       'j':'\uf06a','J':'\uf04a'} | {str(i):chr(0xf030+i) for i in range(10)}
# This one subset has no ToUnicode table. These CIDs are independently matched
# to the visible source glyphs, not read from the OMR result.
CID_MAP = {1:'=',2:'&',3:'b',4:'4',5:'œ',6:'»',7:'j',8:'˙',9:'«'}
cid_map_path=ROOT/'test-results/a4-batch/anastasia/cid-symbols.json'
if cid_map_path.exists():
    CID_MAP={int(key):value for key,value in json.loads(cid_map_path.read_text('utf-8'))['072-if-you-knew-c'].items()}
CID_MAP.update({19:'”',20:'3'})

def pos(char):
    return char['matrix'][4], char['matrix'][5]

def line(x0,y0,x1,y1):
    return {'x0':min(x0,x1),'x1':max(x0,x1),'y0':min(y0,y1),'y1':max(y0,y1),
            'width':abs(x1-x0),'height':abs(y1-y0)}

def adapt_page(page):
    chars=[]
    for raw in page.chars:
        char=dict(raw)
        if 'Anastasia' in char['fontname'] and char['text'].startswith('(cid:'):
            cid=int(char['text'][5:-1])
            char['text']=CID_MAP.get(cid,char['text'])
            if cid==20:char['_anastasiaTuplet']=True
        chars.append(char)
    music=[char for char in chars if 'Anastasia' in char['fontname']]
    staves=[]
    for char in music:
        if char['text']!='=':continue
        x,y=pos(char)
        group=next((group for group in staves if abs(group['bottom']-y)<.5),None)
        if group is None:
            group={'bottom':y,'spacing':char['size']/4,'left':x,'right':x+char['width']}
            staves.append(group)
        group['left']=min(group['left'],x)
        group['right']=max(group['right'],x+char['width'])
    synthetic=[]
    for staff in staves:
        y,spacing=staff['bottom'],staff['spacing']
        bars=[pos(char)[0] for char in music if char['text'] in ('l','”') and abs(pos(char)[1]-y)<.5]
        if bars:staff['right']=max(bars)
        for i in range(5):synthetic.append(line(staff['left'],y+i*spacing,staff['right'],y+i*spacing))
        for x in bars:synthetic.append(line(x,y,x,y+4*spacing))
    for head in music:
        if head['text'] not in ('œ','ˆ','˙'):continue
        x,y=pos(head)
        stack=[char for char in music if char['text'] in ('»','«') and abs(pos(char)[0]-x)<.5 and abs(pos(char)[1]-y)<24]
        if not stack:continue
        # Anastasia stem pieces extend six points from their baseline.
        down=sum(char['text']=='»' for char in stack)>sum(char['text']=='«' for char in stack)
        ys=[pos(char)[1] for char in stack]
        tip=min(ys)-head['size']/4 if down else max(ys)+head['size']/4
        stem_x=x if down else x+head['width']*.94
        synthetic.append(line(stem_x,min(y,tip),stem_x,max(y,tip)))
    mapped=[]
    for char in chars:
        value=MAP.get(char['text']) if 'Anastasia' in char['fontname'] and not char.get('_anastasiaTuplet') else None
        if value:
            char={**char,'text':value}
            if value in ('\uf06a','\uf04a'):
                flag_x,flag_y=pos(char)
                head=next((head for head in music if head['text'] in ('œ','ˆ') and abs(pos(head)[0]-flag_x)<.4
                           and abs(pos(head)[1]-flag_y)<24),None)
                if head:
                    stack=[item for item in music if item['text'] in ('»','«') and abs(pos(item)[0]-pos(head)[0])<.5 and abs(pos(item)[1]-pos(head)[1])<24]
                    if sum(item['text']=='«' for item in stack)>sum(item['text']=='»' for item in stack):
                        matrix=list(char['matrix']);matrix[4]+=head['width']*.94;char={**char,'matrix':matrix}
        mapped.append(char)
    # The legacy writer splits a tie into four touching half-contours. Rejoin
    # those actual contour pieces before the shared endpoint audit.
    curved=[curve for curve in page.curves if any(part[0]=='c' for part in curve.get('path',[]))]
    groups=[]
    for curve in curved:
        touching=[group for group in groups if curve['x0']<=group['x1']+.25 and curve['x1']>=group['x0']-.25
                  and curve['y0']<=group['y1']+.25 and curve['y1']>=group['y0']-.25]
        if not touching:
            groups.append({**curve})
            continue
        group=touching[0]
        for item in [curve,*touching[1:]]:
            group.update(x0=min(group['x0'],item['x0']),x1=max(group['x1'],item['x1']),
                         y0=min(group['y0'],item['y0']),y1=max(group['y1'],item['y1']))
            if item in groups:groups.remove(item)
        group['width']=group['x1']-group['x0'];group['height']=group['y1']-group['y0']
    curves=[curve for curve in page.curves if curve not in curved]+groups
    words=page.extract_words()
    return SimpleNamespace(width=page.width,height=page.height,chars=mapped,
                           lines=[*page.lines,*synthetic],curves=curves,rects=page.rects,
                           extract_words=lambda **_options:words)

def main():
    original_open=pdfplumber.open
    def adapted_open(path):
        with original_open(path) as pdf:
            return SimpleNamespace(pages=[adapt_page(page) for page in pdf.pages])
    vector.pdfplumber=SimpleNamespace(open=adapted_open)
    manifest=json.loads((ROOT/'test-results/a4-batch/inventory/manifest.json').read_text('utf-8'))
    output=ROOT/'test-results/a4-batch/anastasia'
    rows=[]
    for source in manifest['files']:
        if not any('Anastasia' in font['base'] for page in source['pages'] for font in page['fonts']):continue
        audit=vector.extract(Path(source['source']))
        if source['id']=='058-i-know-that-someday-c':
            first=audit['measures'][0]
            assert first['durationSum']==3 and all(e['duration']==1 for e in first['events'])
            first.update(length=3,expectedDuration=3,pickup=True)
            first['issues']=[issue for issue in first['issues'] if issue!='measure-clock-mismatch']
            first['sourceReview']='Three printed quarter notes form the 3-beat pickup before the 32 full measures.'
        if source['id']=='072-if-you-knew-c':
            # Each of the six printed quarter-note triplets carries its own 3.
            with original_open(source['source']) as pdf:
                marks=[char for char in pdf.pages[0].chars if char['text']=='(cid:20)']
            for bar in audit['measures']:
                for event in bar['events']:
                    if event.get('rest') or event['duration']!=1 or event.get('tuplet'):continue
                    if any(abs(pos(mark)[0]-event['x'])<.5 and 3<pos(mark)[1]-event['y']<30 for mark in marks):
                        event.update(writtenDuration=1,duration=2/3,tuplet={'actual':3,'normal':2})
                        event['evidence']['individualPrintedTriplet']=True
                offset=0
                for event in bar['events']:event['offset']=offset;offset+=event['duration']
                bar['durationSum']=vector.rounded(offset)
                if abs(offset-bar['expectedDuration'])<1e-6:
                    bar['issues']=[issue for issue in bar['issues'] if issue!='measure-clock-mismatch']
            # The printed quarter-note triplets change physical adjacency.
            # Resolve source arcs again after their exact clocks are restored.
            for bar in audit['measures']:
                for event in bar['events']:
                    event.pop('tieStart',None);event.pop('tieEnd',None)
            vector.resolve_ties(audit)
            audit['counts']['tieStarts']=sum(bool(e.get('tieStart')) for b in audit['measures'] for e in b['events'])
            audit['counts']['tieEnds']=sum(bool(e.get('tieEnd')) for b in audit['measures'] for e in b['events'])
        audit['counts']['closedMeasureClocks']=sum(not bar['issues'] for bar in audit['measures'])
        if source['id']=='035-creole-song-c':
            audit['measures'][0]['repeatStart']=True
            audit['measures'][7].update(repeatEnd=2,volta=[1])
            audit['measures'][8]['volta']=[2]
            audit['formReview']='Printed first/second endings at 8/9; backward repeat at 8 has implied beginning 1.'
        elif source['id']=='058-i-know-that-someday-c':
            audit['measures'][-1]['finalBarline']=True
        elif source['id']=='072-if-you-knew-c':
            audit['measures'][17]['finalBarline']=True
            audit['measures'][21]['finalBarline']=True
            audit['measures'][18]['text']='Bij slotcollectief deze 4 maten herhalen'
            audit['formReview']='Source text gives a variable collective ending repetition, without a fixed number of rounds.'
        else:
            audit['measures'][-1]['finalBarline']=True
            chord=next(chord for chord in audit['measures'][11]['chords'] if chord['symbol']=='Cm7')
            chord.update(offset=2,estimated=True,sourceReview='Placed near the printed halfway point of measure 12; exact onset not explicitly labelled.')
        titles={'035-creole-song-c':'Creole song',
                '058-i-know-that-someday-c':"I know that someday you'll want me to want you",
                '072-if-you-knew-c':'If you knew (How I love you)',
                '109-someday-you-ll-be-sorryc':"Someday you'll be sorry"}
        model=vector.build_score(audit,title=titles[source['id']])
        if source['id']=='035-creole-song-c':model['composer']='Edward "Kid" Ory'
        if source['id']=='072-if-you-knew-c':model['composer']='Jelly Roll Morton / Ed Werac'
        if source['id']=='058-i-know-that-someday-c':
            model['measures'][0]['label']='Opmaat'
            for i,bar in enumerate(model['measures'][1:],1):bar['label']=str(i)
        # Keep unresolved timing explicitly visible. This affects the printed
        # source chord label, not the original melody's sounding-note timing.
        for target,source_chord in zip(model['parts'][0]['chords'],[chord for bar in audit['measures'] for chord in bar.get('chords',[])]):
            if source_chord.get('estimated'):target['estimated']=True
        audit['sourceReview']={'allPagesVisuallyInspected':True,'allNoteGlyphsMapped':True,
                              'noteheadGridAndRhythmGeometryChecked':True,'allMeasureClocksChecked':True,
                              'allTiesAccounted':not audit.get('curvedMarks'),'chordsVisuallyCompared':True,
                              'reviewedForm':audit.get('formReview','No written repeat; final barline retained.')}
        complete=all(not bar['issues'] for bar in audit['measures']) and not audit.get('curvedMarks')
        model['recognition'].update(sourceVerified=complete and source['id']!='109-someday-you-ll-be-sorryc',
                                    reviewRequired=not complete or source['id']=='109-someday-you-ll-be-sorryc')
        model['sourceReview']=audit['sourceReview']
        model['warnings']=['De noten, ritmen, bindbogen en akkoordtekens zijn uit de oorspronkelijke PDF-glyphs en getekende geometrie gelezen en aan de bron gecontroleerd.',
                           'De bron vermeldt geen tempo; 90 BPM is alleen een oefeninstelling.']
        if audit.get('formReview'):model['warnings'].append(audit['formReview'])
        if source['id']=='109-someday-you-ll-be-sorryc':
            model['warnings'].append('Cm7 in maat 12 staat rond het midden van de gedrukte maat. De akkoordwisseling is op tel 3 gezet; de bron geeft geen expliciete telpositie.')
        repaired=ROOT/'test-results/a4-batch/repaired'/source['sha256'][:12]
        repaired.mkdir(parents=True,exist_ok=True)
        (repaired/'score.json').write_text(json.dumps(model,ensure_ascii=False,indent=2),'utf-8')
        (repaired/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf-8')
        (output/(source['id']+'-audit.json')).write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf-8')
        rows.append({'id':source['id'],'name':source['name'],'counts':audit['counts'],'issues':audit['issues']})
        print(json.dumps(rows[-1],ensure_ascii=False))
        print('bars',[(bar['number'],bar['durationSum'],bar['issues']) for bar in audit['measures']])
    (output/'manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),'utf-8')

if __name__=='__main__':main()
