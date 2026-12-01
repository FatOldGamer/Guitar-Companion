"""Complete source reference for the exact three-page Weary Blues PDF.

Uses independently labelled original outline glyphs and geometry. Repairs are
explicit, local, source-backed and retain all 519 written heads, including horn
stacks and the octave passage. This script never consumes OMR note events.
"""
from copy import deepcopy
import hashlib,importlib.util,json,sys
from pathlib import Path
from types import SimpleNamespace
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.local/a4-python'))
import pdfplumber
SOURCE=Path('C:/Users/willi/Music/Gumbo Jazzband/A4/Weary blues C.pdf')
SHA='19d35941c1c004dc96609c2dafc94495fb099a90dc0e2cb4fa0b10386c902c3e'
OUT=ROOT/'test-results/a4-batch/repaired'/SHA[:12]
EVIDENCE=ROOT/'test-results/a4-batch/weary-source/symbol-evidence.json'
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)

# Every printed chord, independently read from all three source pages. Entries
# remain literal, including the F (without 7) in 52 and E dim in 58/74/106.
CHORDS={5:[(0,'Bb')],7:[(0,'F')],9:[(0,'C7')],11:[(0,'F'),(2,'Bb')],12:[(0,'F')],13:[(0,'F')],
14:[(0,'F')],18:[(0,'Bb')],20:[(0,'F')],22:[(0,'C7')],24:[(0,'F')],
31:[(0,'Bb')],33:[(0,'F')],35:[(0,'C7')],37:[(0,'F')],39:[(0,'F')],41:[(0,'F7')],42:[(0,'Bb')],
43:[(0,'F')],44:[(0,'F7')],45:[(0,'F')],46:[(0,'F7')],47:[(0,'Bb')],48:[(0,'F7')],49:[(0,'Bb')],
51:[(0,'Bb')],52:[(0,'F')],53:[(0,'Bb')],55:[(0,'G7')],57:[(0,'Cm')],58:[(0,'Edim')],
59:[(0,'Bb')],60:[(0,'F7')],61:[(0,'Bb')],63:[(0,'Bb')],64:[(0,'F7')],65:[(0,'Bb')],
68:[(0,'F7')],69:[(0,'Bb')],71:[(0,'G7')],73:[(0,'Cm')],74:[(0,'Edim')],75:[(0,'Bb')],76:[(0,'F7')],77:[(0,'Bb')],
93:[(0,'Bb')],95:[(0,'Bb')],96:[(0,'F7')],97:[(0,'Bb')],100:[(0,'F7')],101:[(0,'Bb')],
103:[(0,'G7')],105:[(0,'Cm')],106:[(0,'Edim')],107:[(0,'Bb')],108:[(0,'F7')],109:[(0,'Bb')],110:[(0,'Bb')]}
SECTIONS={1:('', 'Intro'),5:('A',''),14:('B',''),27:('C','Zie intro'),31:('D',''),39:('E','Tp'),
          47:('F','Tp · As · Tb'),63:('G','As'),79:('G','Trb'),95:('G','Coll')}
TEXT={1:'Tp · As p · Tb p',2:'As p · Tp · Tb p',3:'As p · Tp · Tb p · Trombone break (maten 3–4)',
      16:'2e × trombone break (maten 16–17)',20:'2e × alt sax break (maten 20–21)',
      29:'Trombone break (maten 29–30)',79:'14 maten rust (79–92)'}

def main():
    assert hashlib.sha256(SOURCE.read_bytes()).hexdigest()==SHA
    OUT.mkdir(parents=True,exist_ok=True)
    supplement=json.loads(EVIDENCE.read_text('utf8'))['files'][0]
    original_open=pdfplumber.open
    masks=[]
    def source_open(*args,**kwargs):
        pdf=original_open(*args,**kwargs)
        for page_index,page in enumerate(pdf.pages):
            boxes=[item['bounds']for item in supplement['pages'][page_index]['symbols']]
            remaining=[];removed=0
            for curve in page.curves:
                y0,y1=page.height-curve['y1'],page.height-curve['y0']
                if any(box[0]-.03<=curve['x0']and curve['x1']<=box[2]+.03 and box[1]-.03<=y0 and y1<=box[3]+.03 for box in boxes):removed+=1
                else:remaining.append(curve)
            page.objects['curve']=remaining
            masks.append({'page':page_index+1,'identifiedGlyphContoursExcludedFromBeams':removed})
        return pdf
    vector.pdfplumber=SimpleNamespace(open=source_open)
    audit=vector.extract(SOURCE,supplement)
    (OUT/'raw-source-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf8')
    assert audit['counts']['noteheads']==519
    original_heads=deepcopy([event for bar in audit['measures']for event in bar['events']if not event.get('rest')])
    source_bars=audit['measures']
    phantom=next((bar for bar in source_bars if bar['page']==1 and bar['system']==11 and not bar['events']),None)
    repairs=[{'kind':'exclude-glyph-contours-from-staves-and-beams','reason':'Filled text-letter polygons and accidental contours are not musical beams or extra measure boundaries.'}]
    if phantom:
        repairs.append({'kind':'remove-nonmusical-key-cancellation-slot','sourceNumber':phantom['number'],'page':1,'system':11,'bounds':[phantom['left'],phantom['right']],
              'reason':'The two cancellation flats after measure 46 introduce the next system key, not an empty measure.'})
    measures=[];next_number=1;multi_inserted=False
    for bar in source_bars:
        if bar is phantom:continue
        bar=deepcopy(bar);old=bar['number']
        bar['sourceGeometryNumber']=old
        if bar['page']==2 and bar['system']==8 and not multi_inserted:
            assert next_number==79
            for rest_number in range(79,93):
                measures.append({'number':rest_number,'printedLabel':str(rest_number),'page':2,'system':8,
                    'left':bar['left'],'right':246.1,'key':'Bb','clef':'G','meter':[4,4],'length':4,'expectedDuration':4,'durationSum':4,'issues':[],
                    'events':[{'rest':True,'symbol':'\uf0b7','offset':0,'duration':4,'issues':[],
                               'evidence':{'printedMultiMeasureRest':14,'startMeasure':79,'endMeasure':92}}],
                    'chords':[],'sourceMultiMeasureRest':{'start':79,'count':14}})
            bar['left']=246.1
            next_number=93;multi_inserted=True
            repairs.append({'kind':'expand-printed-multimeasure-rest','page':2,'system':8,'count':14,'measures':[79,92],
                            'digits':[item for item in supplement['pages'][1]['symbols']if item['cluster']in[92,93]],
                            'reason':'Printed 79 plus the rest count 14 leads to 93, 94, and the next printed anchor 95.'})
        number=next_number;next_number+=1
        bar['number']=number;bar['printedLabel']=str(number);bar['length']=4
        if number==55:
            assert len(bar['events'])==3 and all(event['symbol']=='\uf077'for event in bar['events'])
            for event in bar['events']:event['offset']=0;event['duration']=4
            repairs.append({'kind':'displaced-whole-note-stack','measure':55,'reason':'The side-displaced G4 head belongs to the same simultaneous horn chord as F4 and B-flat4.'})
        if number==58:
            assert len(bar['events'])==5 and all(event['symbol']=='\uf0fa'for event in bar['events'][:3])
            for event in bar['events'][:3]:event['duration']=3;event['offset']=0;event['evidence']['dots']=1
            for index,event in enumerate(bar['events'][3:]):event['offset']=3+index*.5
            repairs.append({'kind':'single-dot-per-horn-voice','measure':58,'reason':'Three half-note heads each have one augmentation dot; an adjacent voice dot is not a second dot on the upper note.'})
        if number==93:
            for written in [62,74]:
                before=next(event for event in bar['events']if event.get('writtenMidi')==written and event['offset']==1.5)
                after=next(event for event in bar['events']if event.get('writtenMidi')==written and event['offset']==2)
                before['tieStart']=True;after['tieEnd']=True
            repairs.append({'kind':'two-octave-ties','measure':93,'reason':'The two visible tie curves connect the second and third D4/D5 eighth-note pair.'})
        for mark in ['repeatStart','repeatEnd','volta','finalBarline','doubleBarline']:bar.pop(mark,None)
        bar['chords']=[{'offset':beat,'symbol':symbol,'estimated':False,'sourceEvidence':'independent three-page visual chord reading'}for beat,symbol in CHORDS.get(number,[])]
        if number in [1,14]:bar['repeatStart']=True
        if number in [12,25]:bar['repeatEnd']=2;bar['volta']=[1]
        if number in [13,26]:bar['volta']=[2]
        if number==110:bar['finalBarline']=True
        if number in SECTIONS:
            letter,name=SECTIONS[number]
            if letter:bar['sectionLetter']=letter
            if name:bar['sectionName']=name
        if number in TEXT:bar['text']=TEXT[number]
        # Time is independently established by the actual written stem groups.
        bar['durationSum']=round(max(event['offset']+event['duration']for event in bar['events']),8)
        assert abs(bar['durationSum']-4)<1e-7,(number,bar['durationSum'])
        assert not any(event['issues']for event in bar['events']),(number,bar['events'])
        bar['issues']=[]
        measures.append(bar)
    assert len(measures)==110
    assert [bar['number']for bar in measures]==list(range(1,111))
    audit['measures']=measures
    audit['counts'].update(measures=110,closedMeasureClocks=110,
        rests=sum(event.get('rest',False)for bar in measures for event in bar['events']),
        chords=sum(len(bar['chords'])for bar in measures),
        tieStarts=sum(bool(event.get('tieStart'))for bar in measures for event in bar['events']),
        tieEnds=sum(bool(event.get('tieEnd'))for bar in measures for event in bar['events']),estimatedChordPositions=0)
    assert audit['counts']['chords']==59
    assert audit['counts']['tieStarts']==audit['counts']['tieEnds']==29
    assert sum(not event.get('rest')for bar in measures for event in bar['events'])==519
    identity=lambda event:(event['symbol'],round(event['x'],4),round(event['y'],4))
    assert sorted(map(identity,original_heads))==sorted(identity(event)for bar in measures for event in bar['events']if not event.get('rest'))
    assert all(bar['key']==('F'if bar['number']<=46 else'Bb')for bar in measures)
    audit['status']='manually-repaired-source-candidate'
    audit['sourceReview']={'noteheads':519,'writtenMeasures':110,'sourceMultiRest':{'start':79,'end':92,'count':14},
        'keyChange':{'measure':47,'from':'F','to':'Bb'},'printedChordCount':59,'tieCount':29,'independentReviewRequired':True,
        'repairs':repairs,'glyphCurveMasks':masks,'outlineSemantics':str(EVIDENCE)}
    score=vector.build_score(audit,'Weary Blues',90)
    score['composer']='Artie Matthews · Mort Greene · Georges Cates'
    score['parts'][0]['name']='Alle gedrukte stemmen voor gitaar'
    score['recognition'].update(partial=False,sourceVerified=False,reviewRequired=True)
    score['warnings']=[
        'Brongetrouwe herstelkandidaat: alle 519 gedrukte nootkoppen en hornstapels zijn behouden. Onafhankelijke eindcontrole aan de drie bronpagina’s is nog vereist.',
        'De genoteerde 14-matenrust is uitgewerkt als echte rustmaten 79–92. Het stuk telt 110 geschreven maten.',
        'De twee herhalingen met eerste en tweede einde, instrumentaanwijzingen en breaks op de tweede keer zijn overgenomen.',
        'Het blad vermeldt geen tempo; 90 BPM is uitsluitend een oefeninstelling.']
    score['sourceVectorAudit']={'status':audit['status'],'counts':audit['counts'],'sourceReview':audit['sourceReview']}
    (OUT/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf8')
    (OUT/'score.json').write_text(json.dumps(score,ensure_ascii=False,indent=2),'utf8')
    def describe(event):
        if event.get('rest'):return f"r@{event['offset']:g}:{event['duration']:g}"
        pitch=event['step']+{-2:'bb',-1:'b',0:'',1:'#',2:'##'}[event.get('alter',0)]+str(event['octave'])
        return f"{pitch}@{event['offset']:g}:{event['duration']:g}"+('~'if event.get('tieStart')else'')+('in'if event.get('tieEnd')else'')
    lines=[]
    for bar in measures:
        marks=' '.join(f"{key}={bar[key]}"for key in ['repeatStart','repeatEnd','volta','sectionLetter','sectionName','text','finalBarline']if key in bar)
        chords=' '.join(f"{item['symbol']}@{item['offset']:g}"for item in bar['chords'])
        lines.append(f"{bar['number']:03d} p{bar['page']}s{bar['system']:02d} {bar['key']} | "+' '.join(map(describe,bar['events']))+f" | {chords} | {marks}")
    (OUT/'review-table.txt').write_text('\n'.join(lines)+'\n','utf8')
    print(json.dumps({'status':audit['status'],'counts':audit['counts'],'output':str(OUT)},ensure_ascii=False))
if __name__=='__main__':main()
