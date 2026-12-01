"""Repair28 source symbols after viewing all original crops and contexts.

Separate volta/tuplet digits are not chord extensions. Literal shorthand is
preserved explicitly and only resolved with a documented musical reading.
"""
import copy
import json
from collections import defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch';OUT=BASE/'source-enriched'
originals=json.loads((BASE/'chord-symbol-review/evidence.json').read_text(encoding='utf8'))
by_source=defaultdict(list)
for item in originals:by_source[item['id']].append(item)
reviews=[]
for sha,items in by_source.items():
    folder=OUT/sha
    score=json.loads((folder/'score.json').read_text(encoding='utf8'))
    audit=json.loads((folder/'audit.json').read_text(encoding='utf8'))
    overlay=json.loads((folder/'overlay.json').read_text(encoding='utf8'))
    before_notes=[copy.deepcopy(part['notes'])for part in score['parts']]
    updates=[]
    for item in items:
        old,number=item['symbol'],item['measure']
        offset=item['beat']-score['measures'][number-1]['start']
        source_literal=None
        kind='source-glyph-separation'
        evidence='The extra1/2 is a separate printed ending number, or3 belongs to a printed rhythmic triplet. Original source crop individually viewed; the unrelated digit is not part of the chord.'
        if sha=='cea53bcffbd8':
            resolved='G+7';offset=2;kind='lost-printed-prefix'
            evidence='Original second page at21/29/45 clearly prints Eb6 followed by G+7. The G+ prefix was lost. Full symbol at21 spans PDFx375.8–395.88, whose centre385.84 aligns with the source eighth on offset2 (head centre≈385.7); matching phrases29/45 have the same placement.'
        elif sha=='e7160c703cf1':
            resolved='C7';source_literal='7';kind='explicit-context-reading'
            evidence='The original literally prints only7 at22. Resolve as C7 for this practice version by the parallel source eight-bar phrase:10Bb11D712G7…14C715F7, then18Bb19D720G7…22[7]23F7. This is an explicitly chosen ii7–V7 reading, not a claim that C is printed.'
        elif sha=='38f8c243e2b6':
            resolved='C+7';kind='lost-printed-prefix'
            evidence='Original measures3/11/27 visibly print C+7 over the half-note onset. The C+ prefix was lost by text extraction; the printed7 is not an isolated chord.'
        elif sha=='8ef77dda97eb':
            resolved='A+7';kind='lost-printed-prefix'
            evidence='Original43 visibly prints F then A+7 above the quarter at offset2; the A+ prefix was lost.'
        elif sha=='1002b7d2b5a1'and number==37:
            resolved='C7';offset=2;kind='lost-printed-prefix'
            evidence='Original last-time ending37 prints Gm over its first eighth-note and C7 over its second-half quarter-triplet. Only the7 survived; restore C7 at2 and the separate missing Gm at0.'
        else:
            resolved={'Eb73':'Eb7','Bb73':'Bb7','C73':'C7','C27':'C7','G1m':'Gm','F27':'F7',
                      'F1':'F','F2':'F','Fmaj73':'Fmaj7','Bb2':'Bb'}.get(old)
            if old in ['A1','A2']:
                resolved='Ab'
                evidence='The original clearly prints A-flat next to the separate ending number1/2 (Just a gigolo24; Madame32/33). The flat is real and must be restored; the ending digit is not an extension.'
            if not resolved:raise ValueError(f'Unreviewed source symbol {sha} {old}')
        source_literal=source_literal or resolved
        beat=score['measures'][number-1]['start']+offset
        candidates=[(part,index,c)for part in score['parts']for index,c in enumerate(part['chords'])
                    if(c['symbol']==old and abs(c['beat']-item['beat'])<1e-6)or
                    (c.get('sourceResolution',{}).get('recognizedSymbolBefore')==old and
                     c.get('sourceResolution',{}).get('sourceMeasure')==number)]
        if len(candidates)!=1:raise ValueError(f'Cannot identify native repair target {sha} {item}: {len(candidates)}')
        part,index,chord=candidates[0]
        prior={'symbol':old,'beat':item['beat']}
        record={'id':sha,'sourceMeasure':number,'recognizedSymbolBefore':old,'sourceSymbol':source_literal,
                'resolvedSymbol':resolved,'offset':offset,'beat':beat,'classification':kind,
                'evidence':evidence,'sourceCrop':item['sourceCrop']}
        chord.update(symbol=resolved,beat=beat,sourceSymbol=source_literal,resolvedSymbol=resolved,sourceResolution=record)
        updates.append({'partId':part['id'],'before':prior,'after':copy.deepcopy(chord),'review':record})
        matches=[c for c in audit['measures'][number-1]['chords']
                 if c['symbol']==old or(c.get('sourceResolution',{}).get('recognizedSymbolBefore')==old)]
        if len(matches)!=1:raise ValueError('Audit symbol target not unique')
        matches[0].update(symbol=resolved,offset=offset,sourceSymbol=source_literal,resolvedSymbol=resolved,sourceResolution=record)
        reviews.append(record)
    added=[]
    if sha=='1002b7d2b5a1':
        bar=score['measures'][36]
        if not any(c['symbol']=='Gm'and abs(c['beat']-bar['start'])<1e-6 for c in score['parts'][0]['chords']):
            record={'symbol':'Gm','beat':bar['start'],'sourceSymbol':'Gm',
                    'sourceResolution':{'sourceMeasure':37,'classification':'missing-printed-chord-restored',
                                        'evidence':'The original last-time bracket explicitly begins with Gm, then C7. Gm was missing entirely from the extracted native harmony.'}}
            score['parts'][0]['chords'].append(record);added.append({'partId':score['parts'][0]['id'],'chord':record})
        restored=next(c for c in score['parts'][0]['chords']if c['symbol']=='Gm'and abs(c['beat']-bar['start'])<1e-6)
        if not added:added.append({'partId':score['parts'][0]['id'],'chord':copy.deepcopy(restored)})
        audit['measures'][36]['chords']=[c for c in audit['measures'][36]['chords']if
            c.get('sourceResolution',{}).get('classification')!='missing-printed-chord-restored']
        audit['measures'][36]['chords'].append({'symbol':'Gm','offset':0,'estimated':False,
                'sourceOriginalMeasure':37,'sourceSymbol':'Gm',
                'sourceResolution':copy.deepcopy(restored['sourceResolution']),
                'sourceEvidence':'Visually restored from original measure37; no artificial glyph geometry was generated.',
                'sourceCrop':next(i['sourceCrop']for i in items if i['measure']==37)})
    for part in score['parts']:part['chords'].sort(key=lambda c:c['beat'])
    for bar in audit['measures']:bar['chords'].sort(key=lambda c:c['offset'])
    if any(part['notes']!=before for part,before in zip(score['parts'],before_notes)):raise ValueError('Symbol review changed notes')
    if sha=='e7160c703cf1':
        warning='Basin Street Blues maat22 drukt alleen7. Voor deze oefenversie is C7 gekozen op grond van de parallelle bronfrase en daaropvolgende F7; de oorspronkelijke bronspelling7 blijft in het controlerapport bewaard.'
        if warning not in score['warnings']:score['warnings'].append(warning)
        score['recognition']['reviewRequired']=True
    overlay['chordSymbolUpdates']=updates
    if added:overlay['chordsAddedFromOriginal']=added
    audit['sourceChordSymbolReview']=[r for r in reviews if r['id']==sha]
    audit['counts']['chords']=sum(len(bar.get('chords',[]))for bar in audit['measures'])
    score['sourceChordSymbolReview']=audit['sourceChordSymbolReview']
    for name,value in [('score',score),('audit',audit),('overlay',overlay)]:
        (folder/f'{name}.json').write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8')
report={'kind':'original-source-chord-symbol-review','positions':reviews,
        'summary':{'symbolsReviewed':len(reviews),'printedMissingChordsRestored':1,
                   'explicitContextReadings':sum(r['classification']=='explicit-context-reading'for r in reviews)},
        'method':'Every original symbol crop was visually read. Lost printed prefixes and separate rhythmic/ending numerals are distinguished from genuine source shorthand. Native pitches/durations were not changed.'}
(BASE/'chord-symbol-review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(report['summary']))
