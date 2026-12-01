"""Apply source-backed chord timing reviews in the separate enrichment layer.

326 previously estimated positions align with a timed printed note/rest.
110 unanchored positions have been read musically from original PDF crops;
these are explicitly retained as interpretations, not claimed rhythmic proof.
"""
import copy
import json
from collections import Counter,defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch';OUT=BASE/'source-enriched'
analysis=json.loads((BASE/'chord-timing-review/center-analysis.json').read_text(encoding='utf8'))
ready=json.loads((BASE/'ready/manifest.json').read_text(encoding='utf8'))
entries={s['id']:s for s in ready['sources']}
by_source=defaultdict(list)
for record in analysis:by_source[record['id']].append(record)


def manual_reading(record):
    """Every unanchored crop was individually viewed on sheets 1–6."""
    result=copy.deepcopy(record)
    number,index,source=record['sourceMeasure'],record['sourceChordIndex'],record['sourceIndex']
    result.update(status='musically-interpreted',offset=0 if index==0 else 2 if index==1 else 3,
                  evidence='Original measure visually read. Printed chord ordering and the 4/4 quarter-note grid support this explicit harmonic reading; no second written note fixes this change exactly. This remains an interpretation rather than a fabricated note anchor.')
    if source==37 and number==62 and index==1:
        result.update(status='printed-section-reference-not-chord',remove=True,
                      evidence='The C belongs to the printed instruction "Herhaal C met…", referring to the section. It is not an independent chord symbol. Bb is the sole actual harmony in this measure.')
    elif source==63 and number==29 and index==1:
        result.update(targetMeasure=30,offset=0,status='musical-note-reading',
                      evidence='The complete Fm7(b5) symbol is printed over the first notes of the following measure 30; its wide quality had caused the root alone to be allocated to measure29.')
    elif source==120 and number==18 and index==2:
        result.update(targetMeasure=19,offset=0,status='musical-note-reading',
                      evidence='Original full page system16–19: Gm7 is over the first quarter of measure19, followed there by F#dim and C7. It does not belong to the preceding Dm/F#dim measure18.')
    elif source==120 and number==28 and index==1:
        result.update(symbol='Am7(b5)',offset=2,
                      evidence='Original last-time ending literally prints F then Am7(b5) over a whole-note measure. The previous bare "7" lost the root/quality. Half-measure placement is the explicitly chosen musical reading.')
    elif source==51 and number in [7,11]:
        result.update(offset=index,
                      evidence='Four evenly ordered printed symbols F–Bb7–F–Bb7 share one whole-note measure. The chosen harmonic reading is one chord per quarter (0/1/2/3), replacing simultaneous or irregular guesses.')
    elif source==111 and number in [8,24]and index==2:
        result.update(offset=3.5,status='musical-note-reading',
                      evidence='The final Gm6 is printed over the final eighth-note pickup, after the dotted quarter on beat2. The explicit reading follows that last eighth at offset3.5; the old2.5 preceded the printed symbol.')
    return result


def contextual_records(sha,audit,records):
    """Read the companion harmony after a wide symbol moved to next bar."""
    result=[]
    known={(r['sourceMeasure'],r['sourceChordIndex'])for r in records}
    targets={r['targetMeasure']for r in records if r.get('targetMeasure')!=r['sourceMeasure']and not r.get('remove')}
    for number in targets:
        bar=audit['measures'][number-1]
        for ci,chord in enumerate(bar.get('chords',[])):
            if (number,ci)in known:continue
            # In every reviewed recipient the companion symbol is at the
            # second half of the bar, not a simultaneous first chord.
            candidates=[(abs(e['x']+e['width']/2-(chord['x']+chord['right'])/2),e)for e in bar['events']if 'x'in e]
            if not candidates:continue
            distance,event=min(candidates,key=lambda p:p[0])
            if event['offset']!=2:
                raise ValueError(f'Recipient companion needs a new source review: {sha} measure{number}: {chord}')
            result.append({'id':sha,'sourceIndex':records[0]['sourceIndex'],'name':records[0]['name'],
                           'sourceMeasure':number,'sourceChordIndex':ci,'targetMeasure':number,'symbol':chord['symbol'],
                           'previousOffset':chord['offset'],'previousEstimated':chord.get('estimated',False),
                           'offset':2,'status':'musical-note-reading','alignmentResidualPt':distance,
                           'sourcePage':bar['page'],'sourceSystem':bar['system'],
                           'evidence':'The preceding wide symbol belongs to this measure’s first half. This companion is printed by the second-half note (offset2), not at the same onset as the newly restored first chord.'})
    return result


all_reviews=[];source_summaries=[]
for sha,source_records in by_source.items():
    folder=OUT/sha
    # Rebuild harmony from the immutable ready snapshot on every run, while
    # retaining the independently generated beam layer. This makes this
    # source review repeatable after a new collection without double edits.
    beam_score=json.loads((folder/'score.json').read_text(encoding='utf8'))
    score=json.loads((BASE/'ready'/sha/'score.json').read_text(encoding='utf8'))
    audit=json.loads((BASE/'ready'/sha/'audit.json').read_text(encoding='utf8'))
    for part,beam_part in zip(score['parts'],beam_score['parts']):
        if part['id']!=beam_part['id']or len(part['notes'])!=len(beam_part['notes']):
            raise ValueError('Source beam layer no longer matches the ready score')
        for note,beam_note in zip(part['notes'],beam_part['notes']):
            if any(note[k]!=beam_note[k]for k in ['beat','duration','midi']):
                raise ValueError('Source beam note identity no longer matches')
            if 'beams'in beam_note:note['beams']=copy.deepcopy(beam_note['beams'])
    score['sourceBeamReview']=copy.deepcopy(beam_score['sourceBeamReview'])
    before=copy.deepcopy(score)
    decisions=[]
    for rec in source_records:
        if rec['previousEstimated']and rec['status']=='needs-musical-reading':
            decisions.append(manual_reading(rec))
        elif rec['status']=='printed-note-alignment':
            decisions.append(copy.deepcopy(rec))
    decisions+=contextual_records(sha,audit,decisions)
    by_key={(r['sourceMeasure'],r['sourceChordIndex']):r for r in decisions}
    source_index=source_records[0]['sourceIndex']
    # These source contexts were additionally read on the full original page:
    # silent intro/rest bars still have harmonic changes, despite no note onset.
    if source_index in [111,132]:
        for number in (range(1,4)if source_index==111 else range(1,5)):
            for ci,chord in enumerate(audit['measures'][number-1]['chords']):
                rec=by_key.get((number,ci),{'id':sha,'sourceIndex':source_index,'name':entries[sha]['name'],
                    'sourceMeasure':number,'sourceChordIndex':ci,'targetMeasure':number,'symbol':chord['symbol'],
                    'previousOffset':chord['offset'],'previousEstimated':chord.get('estimated',False)})
                rec.update(offset=2*ci,status='musically-interpreted',
                           evidence='The original full page shows two ordered harmonies over each silent 4/4 intro bar. The explicit musical reading is first and third beat (offset0/2); a whole-rest glyph at the centre is not a chord onset.')
                by_key[(number,ci)]=rec
    # Separate ending numbers were never part of these printed chord names.
    for number,ci,printed in ([(45,0,'F')]if source_index==46 else[(26,0,'F')]if source_index==120 else[]):
        chord=audit['measures'][number-1]['chords'][ci]
        rec=by_key.get((number,ci),{'id':sha,'sourceIndex':source_index,'name':entries[sha]['name'],
                'sourceMeasure':number,'sourceChordIndex':ci,'targetMeasure':number,
                'previousOffset':chord['offset'],'previousEstimated':chord.get('estimated',False)})
        rec.update(symbol=printed,offset=0,status='printed-chord-symbol-review',
                   evidence='The original prints chord F beside a separate volta number. That ending number is not a chord extension (old F2/F1).')
        by_key[(number,ci)]=rec
    decisions=list(by_key.values())
    # Stable old chord identity is captured before updates, so sorting/moving a
    # chord cannot make a later edit accidentally target a different event.
    lookup=defaultdict(list)
    for part in score['parts']:
        for ni,chord in enumerate(part['chords']):
            lookup[(round(chord['beat'],6),chord['symbol'])].append((part,ni,chord))
    native_updates=[];new_audit_chords=defaultdict(list);removed=set()
    for record in decisions:
        number,ci=record['sourceMeasure'],record['sourceChordIndex']
        original=audit['measures'][number-1]['chords'][ci]
        key=(round(score['measures'][number-1]['start']+original['offset'],6),original['symbol'])
        candidates=lookup[key]
        if len(candidates)!=1:raise ValueError(f'Nonunique native chord identity {sha} {number}/{ci}: {key} {len(candidates)}')
        part,index,chord=candidates[0]
        update={'partId':part['id'],'chordIndex':index,'before':copy.deepcopy(chord),'review':record}
        if record.get('remove'):
            removed.add((part['id'],index));update['remove']=True
        else:
            chord['beat']=score['measures'][record['targetMeasure']-1]['start']+record['offset']
            chord['symbol']=record['symbol']
            chord['sourceTiming']={k:record[k]for k in ['status','sourceMeasure','sourceChordIndex','targetMeasure','offset','evidence']}
            update['after']=copy.deepcopy(chord)
        native_updates.append(update)
    for part in score['parts']:
        part['chords']=[c for i,c in enumerate(part['chords'])if(part['id'],i)not in removed]
        part['chords'].sort(key=lambda c:c['beat'])
    for number,bar in enumerate(audit['measures'],1):
        for ci,original in enumerate(bar.get('chords',[])):
            record=by_key.get((number,ci))
            if record and record.get('remove'):continue
            chord=copy.deepcopy(original)
            target=record['targetMeasure']if record else number
            if record:
                chord.update(symbol=record['symbol'],offset=record['offset'],
                             estimated=record['status']=='musically-interpreted',timingReview=record,
                             sourceOriginalMeasure=number)
            new_audit_chords[target].append(chord)
    for number,bar in enumerate(audit['measures'],1):
        bar['chords']=sorted(new_audit_chords[number],key=lambda c:c['offset'])
    audit['counts']['estimatedChordPositions']=sum(c.get('estimated',False)for bar in audit['measures']for c in bar.get('chords',[]))
    audit['counts']['chords']=sum(len(bar.get('chords',[]))for bar in audit['measures'])
    prior_count=entries[sha]['uncertainty']['estimatedChordPositions']
    reviewed_previous=[r for r in decisions if r.get('previousEstimated')]
    if len(reviewed_previous)!=prior_count:raise ValueError(f'Not every earlier estimated chord was reviewed: {sha}: {len(reviewed_previous)} != {prior_count}')
    # Only harmony and explicit review metadata may change in this task.
    for part,old in zip(score['parts'],before['parts']):
        if part['notes']!=old['notes']:raise ValueError('Chord review altered notes or source beams')
    if score['measures']!=before['measures']:raise ValueError('Chord review altered measure structure')
    summary={'id':sha,'name':entries[sha]['name'],'previouslyEstimatedReviewed':prior_count,
             'classificationCounts':dict(Counter(r['status']for r in reviewed_previous)),
             'nativeChanges':sum(u.get('remove')or u['after']['beat']!=u['before']['beat']or u['after']['symbol']!=u['before']['symbol']for u in native_updates),
             'printedSymbolsRemoved':len(removed),
             'explicitMusicalInterpretations':sum(r['status']=='musically-interpreted'for r in decisions)}
    audit['sourceChordTimingReview']=summary
    score['sourceChordTimingReview']=summary
    score.setdefault('recognition',{}).update(reviewRequired=True)
    interpretations=summary['explicitMusicalInterpretations']
    if interpretations:
        score.setdefault('warnings',[]).append(f'{interpretations} akkoordwisselingen zijn muzikaal gelezen op het kwartnotenraster. De bron drukt daar geen eigen ritmische aanslag af; de gekozen tellen en bronbeelden staan in het controlerapport.')
    overlay=json.loads((folder/'overlay.json').read_text(encoding='utf8'))
    overlay['chordUpdates']=native_updates
    for name,value in [('score',score),('audit',audit),('overlay',overlay)]:
        (folder/f'{name}.json').write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8')
    all_reviews.extend(decisions);source_summaries.append(summary)
report={'kind':'original-source-chord-timing-review','method':'Whole printed symbol centres compared with independently timed source notes/rests; every unanchored symbol individually read in original measure crops. Musical interpretations are distinct from directly printed rhythmic anchors.',
        'sources':source_summaries,'positions':all_reviews,
        'summary':{'sources':len(source_summaries),'previouslyEstimatedReviewed':sum(s['previouslyEstimatedReviewed']for s in source_summaries),
                   'nativeChanges':sum(s['nativeChanges']for s in source_summaries),'printedSymbolsRemoved':sum(s['printedSymbolsRemoved']for s in source_summaries),
                   'explicitMusicalInterpretations':sum(s['explicitMusicalInterpretations']for s in source_summaries),
                   'previouslyEstimatedClassifications':dict(Counter(r['status']for r in all_reviews if r.get('previousEstimated')))}}
(BASE/'chord-timing-review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(report['summary']))
