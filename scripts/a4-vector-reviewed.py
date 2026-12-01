"""Source-specific corrections after reading the printed final systems.

Every duration below comes from visible note/rest glyphs, not padding or a
guessed full-bar rhythm. These reviews do not assert full harmony verification.
"""
import importlib.util
import json
import copy
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)
PATCHES={
 'A Porters Love Song To A Chamberlmaid C.pdf':{'length':2,'text':{43:'Several times',45:'Last time'},'variable':True},
 "Alexander's ragtime bandC.pdf":{'length':2,'volta':{48:[1],49:[2]}},
 'Bourbon Street Parade C.pdf':{'length':1,'volta':{37:[1],38:[2]}},
 'Did you mean it C.pdf':{'length':3,'volta':{43:[1],44:[1],45:[2],46:[2]},'text':{45:'Last time'}},
 "I'm alone because I love you C.pdf":{'length':2,'volta':{40:[1],41:[2]}},
 'Madame Becassine C.pdf':{'length':.5},
 'Mama Inez C.pdf':{'length':3,'text':{37:'Several times',39:'Last time'},'variable':True},
 'Struttin with some bbq C.pdf':{'length':1.5,'volta':{43:[1],44:[1],45:[2],46:[2]}},
 'Thats my home C.pdf':{'length':3,'text':{36:'Several times',37:'Last time'},'variable':True},
 'Blues my naughty sweetie gives to me C.pdf':{'bars':{25:2,26:2},'note':'Gedrukte korte versafsluiting en opmaat naar het chorus blijven elk twee tellen.'},
 'Cuban Pete C.pdf':{'length':3},
 'Darktown strutters ball C.pdf':{'length':2},
 'Do you know what it means C.pdf':{'length':3,'volta':{36:[1],37:[2]}},
 'Second line C.pdf':{'length':2,'volta':{34:[1],35:[2]},'quarterTriplets':[1]},
 'Some of these days C.pdf':{'bars':{8:3},'note':'De gedrukte intro-afsluiting in maat 8 bevat drie kwartnoten; er is geen extra rust toegevoegd.'},
 'muskrat ramble C.pdf':{'multiRest':{9:4},'note':'Het gedrukte H-rustteken met 4 staat voor vier echte rustmaten (9–12). De volgende bronregel begint bij 13.'},
 'georgia on my mind C.pdf':{'unscaleTuplets':[31],'note':'Het cijfer 3 tussen de systemen hoort bij maat 27, niet bij maat 31. Maat 31 bevat een kwart rust, twee achtsten en twee kwarten.'},
 'I want you tonight C.pdf':{'unscaleTuplets':[42],'note':'Het cijfer 3 boven het laatste systeem hoort bij de voorgaande regel. Maat 42 bevat twee zestienden, een achtste die aan een halve is gebonden en een kwart rust.'},
}

manifest=json.loads((ROOT/'test-results/a4-batch/vector/manifest.json').read_text(encoding='utf8'))
review=[]
requested=set(sys.argv[1:])
for entry in manifest:
    if entry['name'] not in PATCHES:continue
    if requested and entry['sha256'][:12]not in requested:continue
    patch=PATCHES[entry['name']]
    audit=json.loads((ROOT/entry['auditPath']).read_text(encoding='utf8'))
    for number in patch.get('quarterTriplets',[]):
        bar=audit['measures'][number-1]
        for event in bar['events']:
            if event.get('rest'):continue
            event.update(duration=2/3,writtenDuration=1,tuplet={'actual':3,'normal':2})
            event['evidence']['sourceTupletReview']='Two printed quarter-triplet brackets span six simultaneous dyad attacks in the first measure.'
        onset=vector.assign_clock(bar['events']);bar['durationSum']=round(onset,5);bar['exactDurationSum']=onset
        if abs(onset-bar['expectedDuration'])>1e-6:raise ValueError('Reviewed printed quarter triplets do not fill the measure')
        bar['issues']=[issue for issue in bar['issues']if issue!='measure-clock-mismatch']
    for number in patch.get('unscaleTuplets',[]):
        bar=audit['measures'][number-1]
        for event in bar['events']:
            if event.get('tuplet'):
                event['duration']=event.pop('writtenDuration');event.pop('tuplet')
                event['evidence']['sourceTupletReview']='Printed numeral belongs to the preceding system, not this measure.'
        onset=vector.assign_clock(bar['events']);bar['durationSum']=round(onset,5);bar['exactDurationSum']=onset
        if abs(onset-bar['expectedDuration'])>1e-6:raise ValueError(f"Reviewed unscaled clock invalid: {entry['name']} {number}")
        bar['issues']=[issue for issue in bar['issues']if issue!='measure-clock-mismatch']
    if patch.get('unscaleTuplets'):
        for bar in audit['measures']:
            for event in bar['events']:
                event.pop('tieStart',None);event.pop('tieEnd',None)
        vector.resolve_ties(audit)
        audit['counts']['tieStarts']=sum(bool(e.get('tieStart'))for b in audit['measures']for e in b['events'])
        audit['counts']['tieEnds']=sum(bool(e.get('tieEnd'))for b in audit['measures']for e in b['events'])
    final=audit['measures'][-1]
    if 'length'in patch:
        if abs(final['durationSum']-patch['length'])>1e-5:
            raise ValueError(f"Source geometry changed: {entry['name']} {final['durationSum']}")
        final['length']=patch['length'];final['issues']=[]
        final['shortMeasureEvidence']='source-final-system-visually-reviewed; only the printed notes/rests are counted'
    for number,length in patch.get('bars',{}).items():
        bar=audit['measures'][number-1]
        if abs(bar['durationSum']-length)>1e-5:raise ValueError(f"Source bar changed {entry['name']} {number}")
        bar['length']=length;bar['issues']=[];bar['shortMeasureEvidence']='source-system-visually-reviewed; explicit printed note/rest durations'
    if patch.get('multiRest'):
        expanded=[];audit['sourcePhysicalMeasureCount']=len(audit['measures'])
        for original in audit['measures']:
            count=patch['multiRest'].get(original['number'],1)
            for offset in range(count):
                bar=copy.deepcopy(original);bar['sourcePhysicalMeasure']=original['number'];bar['number']=len(expanded)+1
                if count>1:
                    bar['length']=bar['expectedDuration'];bar['durationSum']=bar['expectedDuration'];bar['issues']=[]
                    bar['events']=[{'symbol':'\uf0b7','rest':True,'duration':bar['expectedDuration'],'offset':0,'issues':[],
                                   'evidence':{'printedMultimeasureRestCount':count,'expandedRestIndex':offset+1}}]
                    if offset<count-1:
                        for field in ['finalBarline','doubleBarline','repeatEnd','fine','toCoda','daCapo','dalSegno']:bar.pop(field,None)
                    if offset:
                        for field in ['repeatStart','coda','segno','sectionName','sectionLetter','text']:bar.pop(field,None)
                expanded.append(bar)
        audit['measures']=expanded;final=expanded[-1]
        audit['counts']['measures']=len(expanded);audit['counts']['rests']=sum(e.get('rest',False)for b in expanded for e in b['events'])
    for number,passes in patch.get('volta',{}).items():audit['measures'][number-1]['volta']=passes
    for number,text in patch.get('text',{}).items():audit['measures'][number-1]['text']=text
    audit['counts']['closedMeasureClocks']=sum(not bar['issues'] for bar in audit['measures'])
    audit['status']='pitch-and-rhythm-candidate' if all(not bar['issues'] for bar in audit['measures']) else 'partial'
    audit['sourceReview']={'sourcePassageVisuallyInspected':True,'finalWrittenDuration':patch.get('length'),
       'emptyPaddingRestsAdded':False,'reviewImages':'test-results/a4-batch/vector-review/ending-sheet-1.png .. ending-sheet-3.png',
       'numberedEndingGroupsReviewed':patch.get('volta',{}),'variableEndingRounds':bool(patch.get('variable')),
       'printedShortBars':patch.get('bars',{}),'multimeasureRestExpanded':patch.get('multiRest',{}),
       'sourceTupletOwnershipReviewed':patch.get('unscaleTuplets',[]),'printedQuarterTripletsReviewed':patch.get('quarterTriplets',[])}
    score=vector.build_score(audit)
    score['sourceReview']=audit['sourceReview']
    if 'length'in patch:score['warnings'].append(f"De laatste maat duurt volgens de gedrukte noten en rusten {patch['length']:g} tellen. Er zijn geen extra rusten toegevoegd.")
    if patch.get('note'):score['warnings'].append(patch['note'])
    if patch.get('variable'):
        score['warnings'].append('De bron noemt Several times en Last time zonder vast herhaalaantal. De letterlijke aanwijzingen zijn behouden; het aantal rondes vraagt nog een keuze.')
    folder=ROOT/'test-results/a4-batch/repaired'/entry['sha256'][:12]
    folder.mkdir(parents=True,exist_ok=True)
    (folder/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf8')
    (folder/'score.json').write_text(json.dumps(score,ensure_ascii=False,indent=2),encoding='utf8')
    review.append({'source':entry['name'],'sha256':entry['sha256'],'counts':audit['counts'],'lastMeasure':final['number'],
                   'lastDuration':patch.get('length'),'status':audit['status']})
report_path=ROOT/'test-results/a4-batch/vector-review/short-endings-reviewed.json'
if requested and report_path.exists():
    prior=json.loads(report_path.read_text(encoding='utf8'));updated={entry['sha256']:entry for entry in prior}
    updated.update({entry['sha256']:entry for entry in review});review=list(updated.values())
report_path.write_text(json.dumps(review,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(review,ensure_ascii=False))
