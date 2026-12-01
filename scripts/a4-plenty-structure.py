"""Restore the written form and two printed multi-rests of That's a Plenty.

Pitch/rhythm comes from the independent final vector audit; this adapter only
adds source-checked form, cue semantics, labels and real measure expansion.
"""
from copy import deepcopy
import hashlib,importlib.util,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.local/a4-python'))
SHA='1f8d28ff5a3ad3b6a98fa1707bb0ad099d98c9434c7cda7740fb78b96d229a26'
SOURCE=Path("C:/Users/willi/Music/Gumbo Jazzband/A4/That's a plenty C.pdf")
BASE=ROOT/'test-results/a4-batch/vector-probe'/SHA[:12]/'audit.json'
OUT=ROOT/'test-results/a4-batch/repaired'/SHA[:12]
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)

def main():
    assert hashlib.sha256(SOURCE.read_bytes()).hexdigest()==SHA
    OUT.mkdir(parents=True,exist_ok=True)
    audit=json.loads(BASE.read_text('utf8'))
    assert audit['counts']['noteheads']==audit['counts']['sourceNoteheadGlyphs']==308
    assert len(audit['measures'])==72 and all(not bar['issues']for bar in audit['measures'])
    original_heads=[event for bar in audit['measures']for event in bar['events']if not event.get('rest')]
    identity=lambda event:(event['symbol'],round(event['x'],4),round(event['y'],4))
    measures=[];removed_chords=[];expansions=[]
    for original in audit['measures']:
        bar=deepcopy(original);old=bar['number'];bar['sourceGeometryNumber']=old
        if old in [56,57]:
            assert len(bar['events'])==1 and bar['events'][0].get('rest')and bar['durationSum']==4
            start,count=(56,16)if old==56 else(72,15)
            for number in range(start,start+count):
                expanded=deepcopy(bar);expanded.update(number=number,printedLabel=str(number),length=4,expectedDuration=4,durationSum=4,issues=[],chords=[],key='Bb')
                expanded['sourceMultiMeasureRest']={'start':start,'count':count,'sourcePage':2,'sourceSystem':4,'sourceGeometryNumber':old}
                for mark in ['repeatStart','repeatEnd','volta','coda','toCoda','daCapo','dalSegno','finalBarline','doubleBarline']:expanded.pop(mark,None)
                if number==56:expanded.update(sectionName='Solo’s op C)',text='16 maten rust (56–71)')
                if number==72:expanded['text']='15 maten rust (72–86)'
                measures.append(expanded)
            removed_chords.extend({'sourceGeometryNumber':old,**chord,'reason':'Solo’s op C) is a section reference, not a C-major chord.'}for chord in bar['chords'])
            expansions.append({'sourceGeometryNumber':old,'page':2,'system':4,'printedCount':count,'from':start,'to':start+count-1})
            continue
        number=old if old<56 else old+29
        bar.update(number=number,printedLabel=str(number),length=4)
        kept=[]
        for chord in bar['chords']:
            invalid=chord['symbol']in['A)','B)','C)','D)','E)']or old==23 and chord['symbol']in['B','A']or old==32 and chord['symbol']in['D','C']
            if invalid:removed_chords.append({'sourceGeometryNumber':old,**chord,'reason':'Section/instrument/break/navigation wording is not a chord.'})
            else:kept.append(chord)
        bar['chords']=kept
        for mark in ['repeatStart','repeatEnd','volta','coda','toCoda','daCapo','dalSegno','finalBarline','doubleBarline','navigationText','repeatAfterJump','sectionLetter','sectionName','text']:bar.pop(mark,None)
        if number==33:bar['key']='F'
        if number in[1,17,34,88]:bar['repeatStart']=True
        if number in[16,32,41,95]:bar['repeatEnd']=2
        if number==16:bar['volta']=[1,2]
        if number in[40,41,92,93,94,95]:bar['volta']=[1]
        if number in[42,43,96,97,98,99,100,101]:bar['volta']=[2]
        # The C/E repeat blocks are newly encountered after the Coda, rather
        # than the already-played A/B repeats skipped on the D.C. return.
        if number in[41,95]:bar['repeatAfterJump']=True
        if number==15:bar.update(toCoda=True,toCodaText='To Coda')
        if number==32:bar.update(daCapo='coda',navigationText='D.C. al Coda')
        if number==33:bar['coda']=True
        if number==101:bar['finalBarline']=True
        if number in[1,17,34,44,88]:bar['sectionLetter']={1:'A',17:'B',34:'C',44:'D',88:'E'}[number]
        if number in[21,25]:bar['text']='Trombone solo'
        if number==23:bar['text']='Break altsax'
        if number==29:bar['text']='Collectief'
        if number==44:bar.update(sectionName='Bas en gitaar niet meespelen',text='Rusten door drums gespeeld')
        if number==87:bar['text']='Laatste maat 2e solo'
        measures.append(bar)
    assert len(measures)==101 and[bar['number']for bar in measures]==list(range(1,102))
    assert sorted(map(identity,original_heads))==sorted(identity(event)for bar in measures for event in bar['events']if not event.get('rest'))
    assert sum(len(bar['chords'])for bar in measures)==49
    assert all(abs(max(event['offset']+event['duration']for event in bar['events'])-4)<1e-7 for bar in measures)
    audit['measures']=measures
    audit['counts'].update(measures=101,closedMeasureClocks=101,rests=sum(event.get('rest',False)for bar in measures for event in bar['events']),chords=49,estimatedChordPositions=0)
    audit['status']='manually-repaired-source-candidate'
    audit['sourceReview']={'sourceGeometryMeasures':72,'writtenMeasures':101,'noteheadsPreserved':308,'sourceChordCount':49,
        'multiRestExpansions':expansions,'removedFalseChords':removed_chords,
        'navigation':{'toCoda':15,'daCapoAlCoda':32,'codaTarget':33},
        'repeatBlocks':[{'start':1,'end':16,'passes':2},{'start':17,'end':32,'passes':2},
                       {'start':34,'end':41,'passes':2,'afterJump':True,'firstEnding':[40,41],'secondEnding':[42,43]},
                       {'start':88,'end':95,'passes':2,'afterJump':True,'firstEnding':[92,95],'secondEnding':[96,101]}],
        'instrumentInstruction':'At section D the source explicitly says bass and guitar do not play. Source melody is retained as a reading/guide part, not silently deleted.',
        'independentReviewRequired':True}
    score=vector.build_score(audit,"That's a Plenty",90)
    score['composer']='Lew Pollack'
    score['parts'][0]['name']='Gedrukte melodie voor gitaar'
    score['recognition'].update(partial=False,sourceVerified=False,reviewRequired=True)
    score['warnings']=[
        'Herstelkandidaat: alle 308 oorspronkelijke nootkoppen en 49 gedrukte akkoordtekens zijn behouden. Onafhankelijke eindcontrole aan beide bronpagina’s blijft vereist.',
        'De gedrukte 16- en 15-matenrust zijn als echte rustmaten 56–71 en 72–86 uitgewerkt; het blad bevat 101 geschreven maten.',
        'Bij D staat expliciet dat bas en gitaar niet meespelen. De oorspronkelijke melodie blijft als lees- en oefengids behouden; volg deze bronaanwijzing bij een banduitvoering.',
        'Nieuwe herhalingen van C en E na de codasprong worden gespeeld; herhalingen op de D.C.-terugweg worden overgeslagen.',
        'Het blad vermeldt geen tempo; 90 BPM is uitsluitend een oefeninstelling.']
    score['sourceVectorAudit']={'status':audit['status'],'counts':audit['counts'],'sourceReview':audit['sourceReview']}
    (OUT/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf8')
    (OUT/'score.json').write_text(json.dumps(score,ensure_ascii=False,indent=2),'utf8')
    lines=[]
    for bar in measures:
        events=[]
        for event in bar['events']:
            pitch='r'if event.get('rest')else event['step']+{-2:'bb',-1:'b',0:'',1:'#',2:'##'}[event.get('alter',0)]+str(event['octave'])
            events.append(f"{pitch}@{event['offset']:g}:{event['duration']:g}"+('~'if event.get('tieStart')else'')+('in'if event.get('tieEnd')else''))
        marks=' '.join(f"{key}={bar[key]}"for key in ['repeatStart','repeatEnd','repeatAfterJump','volta','sectionLetter','sectionName','text','coda','toCoda','daCapo','finalBarline']if key in bar)
        chords=' '.join(f"{chord['symbol']}@{chord['offset']:g}"for chord in bar['chords'])
        lines.append(f"{bar['number']:03d} p{bar['page']}s{bar['system']:02d} {bar['key']} | "+' '.join(events)+f" | {chords} | {marks}")
    (OUT/'review-table.txt').write_text('\n'.join(lines)+'\n','utf8')
    print(json.dumps({'status':audit['status'],'counts':audit['counts'],'output':str(OUT)},ensure_ascii=False))
if __name__=='__main__':main()
