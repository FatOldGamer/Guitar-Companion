"""Preserve the printed backwards repeat tie as a visible source annotation.

Do not set a linear tie flag: the next written ending starts on another pitch.
The current renderer/player cannot represent this backwards tie exactly.
"""
import copy
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
SHA='ee5fc505e29e'
OUT=BASE/'repaired'/SHA
IN=OUT if (OUT/'score.json').exists()else BASE/'ready'/SHA
score=json.loads((IN/'score.json').read_text(encoding='utf8'))
audit=json.loads((IN/'audit.json').read_text(encoding='utf8'))
before=copy.deepcopy(score['parts'])
bar=score['measures'][32]
text='Bindboog bij herhaling naar maat 2'
if text not in bar.get('text',''):
    bar['text']=' · '.join(filter(None,[bar.get('text'),text]))
warning='De bron bindt de laatste C van maat 33 bij herhaling aan de eerste C van maat 2. Deze sprongbindboog is als tekst bewaard; de huidige voorbeeldweergave en MIDI/oefenweergave geven de articulatie bij die terugsprong nog niet exact weer. "Several times" bepaalt geen vast aantal herhalingen.'
score.setdefault('warnings',[])
if warning not in score['warnings']:score['warnings'].append(warning)
score.setdefault('recognition',{}).update(sourceVerified=False,reviewRequired=True)
record={
 'kind':'source-verified-repeat-jump-tie',
 'sourceMeasure':33,'sourceOffset':3.5,'targetMeasure':2,'targetOffset':0,
 'sourceWrittenMidi':72,'soundingGuitarMidi':60,
 'evidence':'Original PDF page 1, last system: open tie over repeat-end after the last C5 eighth; repeat target begins with C5 half. The following written last-time ending is F4, so no ordinary linear tie is valid.',
 'nativeTreatment':'Visible measure annotation; pitches, durations, and all note tie flags left unchanged.',
 'rendererAndPlaybackLimitation':True,
 'sourceCrop':'curves-review/ee5fc505e29e-01.png',
}
audit['sourceRepeatTieReview']=record
score['sourceRepeatTieReview']=record
if score['parts']!=before:raise ValueError('The source annotation must not change any musical notes')
OUT.mkdir(parents=True,exist_ok=True)
for name,value in [('score',score),('audit',audit)]:
    (OUT/f'{name}.json').write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8')
review=json.loads((BASE/'curves-review.json').read_text(encoding='utf8'))
review['sources'][SHA]['nativeRepair']=record
(BASE/'curves-review.json').write_text(json.dumps(review,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'source':SHA,'measures':len(score['measures']),'notesUnchanged':True,'annotationMeasure':33,'reviewRequired':True}))
