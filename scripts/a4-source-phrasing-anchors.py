"""Expose source-verified phrasing endpoints without inventing tied notes."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
reviews=json.loads((BASE/'curves-review.json').read_text(encoding='utf8'))['sources']
DEFINITIONS={
 '193c4f9b325c':[(1,'slur',(13,.75,66),(13,1,67))],
 'c6f336b6faef':[(1,'slur',(2,.5,65),(2,.75,67)),(2,'open-source-bow',(20,.75,67),None)],
 '2d3ec76a6d5a':[(1,'slur',(42,.75,73),(42,1,72))],
 '2b4b70ceca1a':[(1,'slur',(38,0,63),(38,1,65))],
 '112b50223ea7':[(1,'open-source-bow',(2,2,67),None),(2,'open-source-bow',(10,2,67),None),(3,'open-source-bow',(26,2,67),None)],
 'acccfeac10d4':[(1,'open-source-bow',(32,0,65),None)],
}
sources=[]
for sha,definitions in DEFINITIONS.items():
    score=json.loads((BASE/'source-enriched'/sha/'score.json').read_text(encoding='utf8'))
    def anchor(spec):
        number,offset,written=spec
        beat=score['measures'][number-1]['start']+offset
        matches=[(part,index,note)for part in score['parts']for index,note in enumerate(part['notes'])
                 if abs(note['beat']-beat)<1e-6 and note.get('sourceWrittenMidi',note['midi']+12)==written]
        if len(matches)!=1:raise ValueError(f'Uncertain source phrasing endpoint {sha}: {spec} matches{len(matches)}')
        part,index,note=matches[0]
        return {'sourceMeasure':number,'sourceOffset':offset,'sourceWrittenMidi':written,
                'partId':part['id'],'noteIndex':index,'beat':beat,'duration':note['duration'],'midi':note['midi']}
    markers=[]
    for curve_id,kind,start,end in definitions:
        curve=next(c for c in reviews[sha]['curves']if c['id']==curve_id)
        marker={'id':f'source-phrasing-{sha}-{curve_id}','type':kind,'from':anchor(start),
                'to':anchor(end)if end else None,'sourcePage':curve['page'],'sourceSystem':curve['system'],
                'sourceCurveBounds':curve['bounds'],'evidence':curve['evidence'],'sourceCrop':curve['sourceCrop'],
                'affectsPitchOrDuration':False}
        if end is None:
            marker.update(openSource=True,releaseDurationNotPrinted=True,
                          interpretation='Preserve the visible open bow; there is no second source note to tie to. Do not extend playback by an invented duration.')
        markers.append(marker)
    sources.append({'id':sha,'name':reviews[sha]['name'],'markers':markers})
report={'kind':'original-source-phrasing-anchors','sources':sources,
        'summary':{'sources':len(sources),'slurs':sum(m['type']=='slur'for s in sources for m in s['markers']),
                   'openSourceBows':sum(m['type']=='open-source-bow'for s in sources for m in s['markers'])},
        'repeatJumpTie':'ee5fc505e29e measure33→2 is separately documented in curves-review.json and sourceRepeatTieReview; it must not become a false linear tie.'}
(BASE/'source-phrasing-overlays.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(report['summary']))
