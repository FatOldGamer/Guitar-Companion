"""Add original vector beam metadata without changing pitches or durations.

Writes a separate enrichment layer. An absent beam field remains unknown;
an explicit empty array means a source flag/no beam was actually identified.
"""
import copy
import importlib.util
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path
from types import SimpleNamespace

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
OUT=BASE/'source-enriched'
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)


def written_duration(event):
    return event.get('writtenDuration',event.get('duration',1))


def native_written_duration(note):
    return note.get('writtenDuration',note['duration']*(note.get('tuplet',{}).get('actual',1)/note.get('tuplet',{}).get('normal',1)))


def beam_metadata(events):
    """Use physical polygon bounds + stem identity; never metric grouping."""
    onset_groups=[]
    for event in events:
        if event.get('rest'):continue
        group=next((g for g in onset_groups if abs(g[0]['offset']-event['offset'])<1e-6 and
                    abs(g[0].get('evidence',{}).get('stem',{}).get('x0',g[0]['x'])-
                        event.get('evidence',{}).get('stem',{}).get('x0',event['x']))<1),None)
        if group is None:onset_groups.append([event])
        else:group.append(event)
    polygons=defaultdict(list)
    explicit={}
    for index,group in enumerate(onset_groups):
        sample=max(group,key=lambda e:len(e.get('evidence',{}).get('beams',[])))
        evidence=sample.get('evidence',{})
        if evidence.get('stem')and ('beams'in evidence or evidence.get('flags')):
            # A quarter-triplet is not a beamed note even though its sounding
            # duration is shorter than a quarter.
            if written_duration(sample)<1+1e-6:
                explicit[index]=[]
        for level,polygon in enumerate(evidence.get('beams',[]),1):
            # Curved slurs/letters were excluded by the source reader; these
            # exact polygons intersect the remote end of a real note stem.
            key=(level,round(polygon['x0'],1),round(polygon['x1'],1))
            polygons[key].append((index,polygon))
    groups=[]
    for (level,x0,x1),members in polygons.items():
        unique=sorted(set(index for index,_ in members),key=lambda i:onset_groups[i][0]['offset'])
        if len(unique)>1:
            types=['begin']+['continue']*(len(unique)-2)+['end']
        else:
            sample=onset_groups[unique[0]][0]
            stem=sample.get('evidence',{}).get('stem')
            if not stem:continue
            # A secondary beam with one attached stem is a physical hook.
            # A lone primary polygon is retained as uncertain evidence.
            if level==1:
                explicit.pop(unique[0],None)
                continue
            types=['forward hook'if x1-stem['x0']>stem['x0']-x0 else'backward hook']
        group_record={'level':level,'sourceX0':x0,'sourceX1':x1,
                      'onsets':[onset_groups[i][0]['offset']for i in unique],
                      'types':types}
        groups.append(group_record)
        for index,kind in zip(unique,types):
            explicit.setdefault(index,[]).append({'number':level,'type':kind})
    result=[]
    for index,group in enumerate(onset_groups):
        if index not in explicit:continue
        metadata=sorted(explicit[index],key=lambda b:b['number'])
        for event in group:
            result.append((event,metadata))
    return result,groups


def baby_source_events(score):
    """Match Baby's 327 exact filled paths to its approved 327 black notes.

    The source PDF is entirely outlined. Matching notehead diatonic heights
    and independently identified stems is required, not just note count.
    """
    sys.path.insert(0,str(ROOT/'.local/a4-python'))
    import pymupdf
    source=Path('C:/Users/willi/Music/Gumbo Jazzband/A4/Baby brown C met modulaties.pdf')
    document=pymupdf.open(source)
    source_events=[]
    rows=[]
    for page_number,page in enumerate(document,1):
        drawings=page.get_drawings()
        lines=[];curves=[];heads=[]
        for drawing_number,drawing in enumerate(drawings):
            r=drawing['rect'];ops=''.join(item[0]for item in drawing['items'])
            if drawing['type']=='s'and ops=='l':
                lines.append({'x0':r.x0,'x1':r.x1,'y0':page.rect.height-r.y1,
                              'y1':page.rect.height-r.y0,'width':r.width,'height':r.height,
                              'linewidth':drawing['width']})
            if drawing.get('fill')is not None and drawing['type']in ['f','fs']:
                if ops=='ccccccc'and 6.5<r.width<6.9 and 5.2<r.height<5.5:
                    heads.append({'symbol':'\uf0cf','x':r.x0,'y':page.rect.height-(r.y0+r.y1)/2,
                                  'width':r.width,'sourceDrawing':drawing_number,'bounds':list(r)})
                if ops in ['llll','lll','re']:
                    # Retain the exact polygon edges for the reader's stem
                    # intersection test. Rectangle paths are beams too.
                    vertices=[]
                    for item in drawing['items']:
                        if item[0]=='l':vertices.extend([tuple(item[1]),tuple(item[2])])
                        elif item[0]=='re':
                            rect=item[1];vertices.extend([(rect.x0,rect.y0),(rect.x1,rect.y0),(rect.x1,rect.y1),(rect.x0,rect.y1)])
                    curves.append({'x0':r.x0,'x1':r.x1,'width':r.width,'fill':True,
                                   'path':[('l',point)for point in vertices]})
        proxy=SimpleNamespace(lines=lines,width=page.rect.width)
        staffs=v.staff_groups(proxy)
        stems=v.verticals(proxy)
        for system,staff in enumerate(staffs,1):
            row=[]
            for head in heads:
                if staff['bottom']-25<head['y']<staff['top']+30 and staff['left']<head['x']<staff['right']:
                    # Systems are separated by >50pt; require nearest staff
                    # midpoint to avoid duplicating ledger-line heads.
                    closest=min(staffs,key=lambda s:abs(head['y']-(s['bottom']+s['top'])/2))
                    if closest is not staff:continue
                    stem=v.stem_for(head,staff,stems)
                    beams=v.beam_for(head,stem,curves,page.rect.height,staff)
                    step,octave,error=v.note_position(head,staff,'G')
                    if error>.12:raise ValueError(f'Baby path is off pitch grid: {head}')
                    item={**head,'page':page_number,'system':system,'step':step,'octave':octave,
                          'evidence':{'source':'exact outlined PDF head/stem/beam path',
                                      'beams':beams,'flags':[],
                                      **({'stem':{k:stem[k]for k in ['x0','y0','y1']}}if stem else{})}}
                    row.append(item)
            row.sort(key=lambda e:e['x'])
            rows.append({'page':page_number,'system':system,'staff':staff,'events':row})
            source_events.extend(row)
    native=[(index,n)for index,n in enumerate(score['parts'][0]['notes'])if native_written_duration(n)<2]
    if len(source_events)!=327 or len(native)!=327:
        raise ValueError(f'Baby black notehead coverage differs: source{len(source_events)} native{len(native)}')
    bars=defaultdict(list)
    for source_event,(index,note)in zip(source_events,native):
        spelling=note['spelling']
        if source_event['step']!=spelling['step']or source_event['octave']!=spelling['octave']:
            raise ValueError(f'Baby original head pitch position differs at note{index}: {source_event} versus {note}')
        bar_index=next(i for i,m in enumerate(score['measures'])if m['start']-1e-6<=note['beat']<m['start']+m['length']-1e-6)
        source_event.update(nativeIndex=index,offset=note['beat']-score['measures'][bar_index]['start'],
                            duration=note['duration'],writtenDuration=native_written_duration(note))
        bars[bar_index].append(source_event)
    return bars,rows


def enrich(entry):
    sha=entry['id'];folder=BASE/'ready'/sha
    score=json.loads((folder/'score.json').read_text(encoding='utf8'))
    auditpath=folder/'audit.json'
    if not auditpath.exists():auditpath=BASE/'vector'/sha/'audit.json'
    audit=json.loads(auditpath.read_text(encoding='utf8'))
    before=copy.deepcopy(score)
    changes=[];beam_groups=[];unmatched=[]
    if sha=='8c2a527cb51e':
        bars,rows=baby_source_events(score)
        for bar_index,events in bars.items():
            metadata,groups=beam_metadata(events)
            for event,beams in metadata:
                note=score['parts'][0]['notes'][event['nativeIndex']]
                note['beams']=beams
                change={'partId':score['parts'][0]['id'],'noteIndex':event['nativeIndex'],
                        'measure':bar_index+1,'beat':note['beat'],'duration':note['duration'],'midi':note['midi'],
                        'beams':beams,'sourcePage':event['page'],'sourceSystem':event['system'],
                        'sourceX':event['x'],'sourceY':event['y'],'sourceEvidence':event['evidence']}
                changes.append(change)
            beam_groups.extend([{'measure':bar_index+1,**g}for g in groups])
        audit['babyBlackNoteBeamReview']={'exactSourceBlackHeads':327,'nativeMatched':327,'rows':rows}
    else:
        if len(audit['measures'])!=len(score['measures']):
            raise ValueError(f'Native/source measure identity differs {sha}: {len(audit["measures"])} versus {len(score["measures"])}')
        for bar_index,bar in enumerate(audit['measures']):
            metadata,groups=beam_metadata(bar['events'])
            nativebar=score['measures'][bar_index]
            beam_groups.extend([{'measure':bar_index+1,**g}for g in groups])
            for event,beams in metadata:
                expected=nativebar['start']+event['offset']
                candidates=[]
                for part in score['parts']:
                    for index,note in enumerate(part['notes']):
                        written=note.get('sourceWrittenMidi',note['midi']+(12 if bar.get('clef','G')=='G'else 0))
                        if abs(note['beat']-expected)<1e-5 and written==event.get('writtenMidi')and abs(note['duration']-event['duration'])<1e-5:
                            candidates.append((part,index,note))
                if len(candidates)!=1:
                    unmatched.append({'measure':bar_index+1,'offset':event['offset'],'writtenMidi':event.get('writtenMidi'),
                                      'candidateCount':len(candidates),'beams':beams})
                    continue
                part,index,note=candidates[0]
                note['beams']=beams
                changes.append({'partId':part['id'],'noteIndex':index,'measure':bar_index+1,
                                'beat':note['beat'],'duration':note['duration'],'midi':note['midi'],
                                'beams':beams,'sourcePage':bar['page'],'sourceSystem':bar['system'],
                                'sourceX':event['x'],'sourceY':event['y'],'sourceEvidence':event.get('evidence')})
    # Prove that the enrichment has changed no existing musical information.
    check=copy.deepcopy(score)
    for part in check['parts']:
        for note in part['notes']:note.pop('beams',None)
    clean_before=copy.deepcopy(before)
    for part in clean_before['parts']:
        for note in part['notes']:note.pop('beams',None)
    if check!=clean_before:raise ValueError('Beam enrichment changed an existing score field')
    review={'sourceId':sha,'name':entry['name'],'noteUpdates':changes,'groups':beam_groups,'unmatchedSourceEvents':unmatched,
            'explicitEmptyMeans':'Exact source stem without a beam / written flag; preserve ungrouped notation.',
            'unknownMeans':'No beams property; renderer may use a separately labelled metric fallback.'}
    score['sourceBeamReview']={'notesWithOriginalBeams':sum(bool(c['beams'])for c in changes),'notesExplicitlyUngrouped':sum(not c['beams']for c in changes),
                              'sourceGroups':len(beam_groups),'unmatchedSourceEvents':len(unmatched)}
    out=OUT/sha;out.mkdir(parents=True,exist_ok=True)
    for name,value in [('score',score),('audit',audit),('overlay',review)]:
        (out/f'{name}.json').write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8')
    return {'id':sha,'name':entry['name'],**score['sourceBeamReview']}


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    ready=json.loads((BASE/'ready/manifest.json').read_text(encoding='utf8'))
    requested=set(sys.argv[1:]);manifest=[]
    for entry in ready['sources']:
        if requested and entry['id']not in requested:continue
        try:
            item=enrich(entry)
        except Exception as error:
            item={'id':entry['id'],'name':entry['name'],'error':str(error)}
        manifest.append(item);print(json.dumps(item,ensure_ascii=True),flush=True)
        (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False),encoding='utf8')
