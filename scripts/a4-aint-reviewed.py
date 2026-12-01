"""Apply the independently inspected Aint source's missing meter/triplet form.

Does not replace pitches, add rest padding, or assert a blanket full-note review.
"""
import copy,importlib.util,json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)
SHA='cea53bcffbd8'
target=ROOT/'test-results/a4-batch/repaired'/SHA
audit=json.loads((ROOT/'test-results/a4-batch/vector'/SHA/'audit.json').read_text(encoding='utf8'))
assert len(audit['measures'])==53
assert audit['counts']['noteheads']==audit['counts']['sourceNoteheadGlyphs']==230
review=json.loads((ROOT/'test-results/a4-batch/source-form-overrides.json').read_text(encoding='utf8'))[SHA]
before=[e.get('writtenMidi')for b in audit['measures']for e in b['events']if not e.get('rest')]
for number in [2,52]:
    bar=audit['measures'][number-1]
    assert len(bar['events'])==12 and all(not e.get('rest') and e['symbol']=='\uf0cf' for e in bar['events'])
    for i,event in enumerate(bar['events']):
        event['duration']=1/3;event['writtenDuration']=.5;event['offset']=i/3
        event['tuplet']={'actual':3,'normal':2}
        event['rhythmEvidence']='Original source prints four consecutive groups of three beamed eighth-note triplets; individual page and enlarged source context reviewed.'
    bar['durationSum']=4.0
for bar in audit['measures']:
    assert abs(bar['durationSum']-4)<1e-6,(bar['number'],bar['durationSum'])
    assert all(issue=='measure-clock-mismatch'for issue in bar['issues'])
    bar['meter']=[4,4];bar['expectedDuration']=4;bar['length']=4;bar['issues']=[]
    bar['meterEvidence']='No printed signature; inferred 4/4 from all53 full measure clocks, with explicit triplet evidence in2/52.'
for page in audit['pages']:
    for system in page['systems']:
        system['meter']=[4,4];system['issues']=[i for i in system['issues']if i.get('kind')!='unknown-meter']
for correction in review['measures']:
    audit['measures'][correction['number']-1].update(copy.deepcopy(correction['marks']))
audit['issues']=[i for i in audit['issues']if i.get('kind')!='unknown-meter']
assert not audit['issues']
assert before==[e.get('writtenMidi')for b in audit['measures']for e in b['events']if not e.get('rest')]
audit['counts']['closedMeasureClocks']=53
audit['status']='source-repaired-pitch-and-rhythm-candidate'
audit['sourceReview']={'sourcePassagesVisuallyInspected':True,'pagesReviewed':[1,2],
    'corrections':['inferred4/4; no printed signature','all12 eighth triplets in2/52','repeat19-50 and first ending49-50','literal unnumbered last-time TRP break51-53'],
    'allSourceHeadsAccounted':True,'sourceNoteheadCount':230,'pitchSequenceUnchanged':True,
    'unresolved':review['unresolved']+['Four source harmony onsets remain geometrically estimated; do not describe those beat positions as independently verified.']}
score=vector.build_score(audit,title="Ain't Misbehavin'")
score['warnings']=["De bron drukt geen maatsoort af; 4/4 volgt uit alle complete bronmaten.",
    "Maten2 en52 bevatten elk vier achtstentriolen; hun geschreven ritme is aan de bron hersteld.",
    "Intro - Verse - stay in Chorus: het aantal live chorus-rondes is niet gedrukt. Twee herhalingen is een oefenstandaard.",
    "Last time after collective TRP break is letterlijk behouden; de slotbeugel51-53 is ongenummerd.",
    "Vier akkoordposities zijn op basis van brongeometrie geschat en vragen nog muzikale controle."]
score['origin']['sourceReview']=audit['sourceReview']
target.mkdir(exist_ok=True)
(target/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf8')
(target/'score.json').write_text(json.dumps(score,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'directory':str(target),'measures':53,'noteheads':230,'closedClocks':53,'notes':len(score['parts'][0]['notes']),'chords':len(score['parts'][0]['chords'])}))
