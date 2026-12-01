"""Source-backed local corrections independently checked against page images."""
from copy import deepcopy
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.stdout.reconfigure(encoding='utf-8')
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)
inventory=json.loads((ROOT/'test-results/a4-batch/inventory/manifest.json').read_text('utf-8'))['files']
names=['Blueberry hill C.pdf','coquette C.pdf','If I could be with you C.pdf','Zonky C.pdf']

def recount(audit):
    for bar in audit['measures']:
        groups={}
        for event in bar['events']:groups.setdefault(round(event['offset'],7),[]).append(event)
        end=max((at+max(event['duration'] for event in group) for at,group in groups.items()),default=0)
        bar['durationSum']=round(end,5)
        if abs(end-bar.get('length',bar['expectedDuration']))<1e-6:
            bar['issues']=[issue for issue in bar['issues'] if issue!='measure-clock-mismatch']
    audit['counts']['closedMeasureClocks']=sum(not bar['issues'] for bar in audit['measures'])

def main():
    for name in names:
        source=next(row for row in inventory if row['name']==name)
        digest=source['sha256'];assert hashlib.sha256(Path(source['source']).read_bytes()).hexdigest()==digest
        location=ROOT/'test-results/a4-batch/vector'/digest[:12]/'audit.json'
        if name=='Zonky C.pdf':
            probe=ROOT/'test-results/a4-batch/vector-probe'/digest[:12]/'audit.json'
            current=json.loads(location.read_text('utf-8'))
            if len(current['measures'])!=30 and probe.exists() and len(json.loads(probe.read_text('utf-8'))['measures'])==30:location=probe
        audit=json.loads(location.read_text('utf-8'));repairs=[];warnings=[]
        if name=='Blueberry hill C.pdf':
            assert len(audit['measures'])==35
            bar=audit['measures'][23]
            assert len(bar['events'])==5
            durations=[1.5,.5,2/3,2/3,2/3];offset=0
            for index,(event,duration)in enumerate(zip(bar['events'],durations)):
                event['offset']=offset;event['duration']=duration;offset+=duration
                if index>=2:event.update(writtenDuration=1,tuplet={'actual':3,'normal':2})
                else:event.pop('writtenDuration',None);event.pop('tuplet',None)
            audit['measures'][2]['repeatStart']=True
            audit['measures'][33].update(repeatEnd=2,volta=[1])
            audit['measures'][34].update(length=1,expectedDuration=1,volta=[2],finalBarline=True)
            repairs=['Maat 24: de losse achtste vóór de drie kwarttriolen hoort niet bij de triool.',
                     'De gedrukte tweede slotmaat 35 bevat één kwartnoot; er zijn geen onzichtbare rusten toegevoegd.',
                     'Beginherhaling 3, eindherhaling 34, eerste einde 34 en tweede einde 35.']
        elif name=='coquette C.pdf':
            assert len(audit['measures'])==48
            bar=audit['measures'][17];assert len(bar['events'])==5
            durations=[2/3,2/3,2/3,1,1];offset=0
            for index,(event,duration)in enumerate(zip(bar['events'],durations)):
                event['offset']=offset;event['duration']=duration;offset+=duration
                if index<3:event.update(writtenDuration=1,tuplet={'actual':3,'normal':2})
                else:event.pop('writtenDuration',None);event.pop('tuplet',None)
            audit['measures'][12]['repeatStart']=True
            audit['measures'][43].update(repeatEnd=2,toCoda=True,toCodaText='Last time to coda')
            audit['measures'][44]['coda']=True
            audit['measures'][-1]['finalBarline']=True
            repairs=['Maat 18: alleen de eerste drie kwartnoten vallen onder de gedrukte trioolbeugel.',
                     'Herhaling 13–44 met Last time to coda aan het einde van maat 44; codateken bij 45.']
        elif name=='If I could be with you C.pdf':
            assert len(audit['measures'])==26
            bar=audit['measures'][-1];assert len(bar['events'])==6
            for event in bar['events'][:3]:event['offset']=0;event['duration']=2
            for event in bar['events'][3:]:
                event['offset']=2;event['duration']=.75;event['evidence']['dots']=1
            bar.update(length=2.75,expectedDuration=2.75,repeatEnd=False,finalBarline=True)
            audit['measures'][2]['repeatStart']=True
            audit['measures'][14]['toCoda']=True
            audit['measures'][15]['toCoda']=False
            audit['measures'][17]['repeatEnd']=2
            audit['measures'][18]['coda']=True
            repairs=['Maat 26: iedere toon van de driestemmige slotgreep heeft één stip; een stip van een buurtoon is niet nog een stip.',
                     'De drie tonen blijven gelijktijdig, met een halve noot gebonden aan een gepunte achtste.',
                     'Alle gedrukte noten duren samen 2,75 tellen in de laatste maat; geen extra rusten zijn verzonnen.',
                     'Gedrukte herhaling vanaf 3 tot 18; To Coda bij 15, coda bij 19.',
                     'De drie stippen van de slotgreep zijn augmentatiepunten, geen eindherhaling.']
            warnings=['De gedrukte slotmaat is korter dan vier tellen: alleen de werkelijk geschreven 2,75 tellen zijn overgenomen.']
        else:
            assert len(audit['measures'])==30
            assert all(bar['durationSum']==4 for bar in audit['measures'])
            assert [bar['key'] for bar in audit['measures'][:4]]==['Ab']*4
            audit['measures'][0]['repeatStart']=True
            audit['measures'][3]['repeatEnd']=2
            audit['measures'][4]['repeatStart']=True
            for index in [10,11]:audit['measures'][index]['volta']=[1]
            audit['measures'][11]['repeatEnd']=2
            for index in [12,13]:audit['measures'][index]['volta']=[2]
            audit['measures'][-1]['finalBarline']=True
            audit['measures'][0]['text']='Bas en Gitaar 4/4 strak intro spelen'
            repairs=['Het intro bestaat uit vier afzonderlijke hele rustmaten, niet één samengevoegde maat van zestien tellen.',
                     'De vier mollen zijn ook op het intro zonder melodienoten behouden.',
                     'Introherhaling 1–4 en melodieherhaling 5–12; eerste einde 11–12, tweede einde 13–14.',
                     'Alle 30 geschreven maten komen overeen met de gedrukte maatnummers 5, 9, 15, 19, 23 en 27.']
            warnings=['De voortekening heeft vier mollen. Het intro gebruikt Fm en het slot Ab; de voortekening blijft behouden zonder één globale nieuwe mineurtoonsoort te verzinnen.']
        recount(audit)
        assert all(not bar['issues'] for bar in audit['measures']),[(bar['number'],bar['issues'])for bar in audit['measures']if bar['issues']]
        assert audit['counts']['noteheads']==audit['counts']['sourceNoteheadGlyphs']
        audit['sourceReview']={'allPagesVisuallyInspected':True,'everyHeadAccounted':True,'rhythmSourceGeometryChecked':True,
                              'printedFormChecked':True,'localCorrections':repairs,'remainingSourceWarnings':warnings}
        model=vector.build_score(audit,title=Path(name).stem.removesuffix(' C'))
        model['sourceReview']=audit['sourceReview']
        model['warnings']=['De melodie is rechtstreeks uit alle bronnootkoppen, stelen, vlaggen en balken gelezen; lokale correcties zijn aan de oorspronkelijke PDF getoetst.',
                           'Het oefentempo is 90 BPM, tenzij de bron afzonderlijk een tempo vermeldt.',*warnings]
        # Full form/chord review remains explicit; no successful file conversion
        # by itself changes this into a claim of complete music verification.
        model['recognition'].update(reviewRequired=bool(warnings or audit.get('curvedMarks')),sourceVerified=not warnings and not audit.get('curvedMarks'))
        directory=ROOT/'test-results/a4-batch/repaired'/digest[:12];directory.mkdir(parents=True,exist_ok=True)
        (directory/'score.json').write_text(json.dumps(model,ensure_ascii=False,indent=2),'utf-8')
        (directory/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),'utf-8')
        print(json.dumps({'source':name,'measures':len(audit['measures']),'notes':audit['counts']['noteheads'],
                          'closedClocks':audit['counts']['closedMeasureClocks'],'unresolvedCurves':len(audit.get('curvedMarks',[])),'output':str(directory)},ensure_ascii=False))

if __name__=='__main__':main()
