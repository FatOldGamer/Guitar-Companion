"""Independent source evidence from vector-printed A4 music, never from OMR.

Reads glyph baselines and drawn geometry.  A closed measure clock is necessary
but deliberately not sufficient for a complete review: unresolved signs remain
explicit in the audit and a candidate is never labelled source-verified here.
"""
import argparse
import hashlib
import json
import math
import re
from collections import Counter
from pathlib import Path

import pdfplumber

HEADS = {'\uf0cf': 1.0, '\uf0fa': 2.0, '\uf077': 4.0}
RESTS = {'\uf0ce': 1.0, '\uf0e4': .5, '\uf0ee': 2.0,
         '\uf0b7': 4.0, '\uf0e5': .25, '\uf0a8': .125}
FLAGS = {'\uf06a': 1, '\uf04a': 1, '\uf072':2, '\uf052':2, '\uf06b': 2, '\uf04b': 2,
         '\uf06c': 3, '\uf04c': 3}
RESTS['\uf0c5']=.25
ACCIDENTALS = {'\uf062': -1, '\uf023': 1, '\uf06e': 0,
               '\uf0dc': -2, '\uf0c4': 2}
LETTERS = 'CDEFGAB'
NATURALS = [0, 2, 4, 5, 7, 9, 11]
KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#']
EPS = .8


def rounded(value):
    return round(value, 5)


def point(c):
    matrix = c.get('matrix')
    return (matrix[4], matrix[5]) if matrix else (c['x0'], c['y0'])


def char_data(c):
    x, y = point(c)
    return {'symbol': c['text'], 'x': rounded(x), 'y': rounded(y),
            'width': rounded(c['width']), 'size': rounded(c['size']), 'font': c['fontname']}


def close(a, b, tolerance=.6):
    return abs(a - b) <= tolerance


def groups_near(values, tolerance=.6):
    result = []
    for value in sorted(values):
        if not result or value - result[-1][-1] > tolerance:
            result.append([value])
        else:
            result[-1].append(value)
    return [sum(group)/len(group) for group in result]


def staff_groups(page):
    horizontal = [line for line in page.lines if line['height'] < .3 and line['width'] > page.width * .35]
    ys = sorted(groups_near([line['y0'] for line in horizontal], .4), reverse=True)
    result = []
    i = 0
    while i + 4 < len(ys):
        five = ys[i:i+5]
        gaps = [five[n]-five[n+1] for n in range(4)]
        spacing = sum(gaps)/4
        if 2 < spacing < 12 and max(gaps)-min(gaps) < .45:
            lines = [line for line in horizontal if min(abs(line['y0']-y) for y in five) < .4]
            left = min(line['x0'] for line in lines)
            right = max(line['x1'] for line in lines)
            result.append({'top': five[0], 'bottom': five[-1], 'spacing': spacing,
                           'left': left, 'right': right, 'lines': five})
            i += 5
        else:
            i += 1
    return result


def verticals(page):
    return [line for line in page.lines if line['width'] < .3 and line['height'] > 7]


def detect_bars(page, staff, heads=None):
    top, bottom, spacing = staff['top'], staff['bottom'], staff['spacing']
    lines = [line for line in verticals(page) if close(line['y1'], top, .25) and close(line['y0'], bottom, .25)]
    lines=[line for line in lines if not any(
        (abs(line['x0']-head['x'])<1.2 or abs(line['x0']-head['x']-head['width'])<1.5)
        and line['y0']-.5<head['y']<line['y1']+.5 for head in (heads or []))]
    xs = groups_near([line['x0'] for line in lines] + [staff['right']], spacing * 1.1)
    if not xs or xs[0] > staff['left'] + spacing * 2:
        xs.insert(0, staff['left'])
    else:
        xs[0] = staff['left']
    return xs, lines


def is_music(c):
    return len(c['text']) == 1 and 0xf000 <= ord(c['text']) <= 0xf8ff


def key_signature(chars, staff, heads):
    first = min((head['x'] for head in heads),default=min((c['x']for c in chars if c['symbol']in RESTS),default=staff['left']+staff['spacing']*15))
    clefs = [c for c in chars if c['symbol'] in ('\uf026', '\uf03f')
             and staff['left']-3 < c['x'] < first]
    clef = 'F' if any(c['symbol'] == '\uf03f' for c in clefs) else 'G'
    left = max((c['x']+c['width'] for c in clefs), default=staff['left'])
    signs = [c for c in chars if c['symbol'] in ('\uf062', '\uf023')
             and left < c['x'] < first-staff['spacing']*2.3
             and staff['bottom']-staff['spacing'] <= c['y'] <= staff['top']+staff['spacing']]
    if signs and len({c['symbol'] for c in signs}) > 1:
        return None, signs, clef
    count = len(signs) * (-1 if signs and signs[0]['symbol'] == '\uf062' else 1)
    return (KEYS[count+7] if -7 <= count <= 7 else None), signs, clef


def key_alters(key):
    if key not in KEYS:
        return {}
    fifths = KEYS.index(key)-7
    order = 'FCGDAEB' if fifths > 0 else 'BEADGCF'
    return {letter: (1 if fifths > 0 else -1) for letter in order[:abs(fifths)]}


def note_position(head, staff, clef):
    # Legacy Maestro glyph origin is at the notehead centre. PDF line rounding
    # gives ~0.1 pt error; require the half-line grid before trusting the pitch.
    step_float = (head['y']-staff['bottom'])/(staff['spacing']/2)
    step = round(step_float)
    base = 4*7+2 if clef == 'G' else 2*7+4  # E4 / G2 on bottom staff line
    index = base + step
    return LETTERS[index % 7], index//7, abs(step_float-step)


def stem_for(head, staff, stems):
    candidates = []
    for line in stems:
        x = line['x0']
        if not (close(x, head['x'], 1.0) or close(x, head['x']+head['width'], 1.4)):
            continue
        endpoint_error = min(abs(line['y0']-head['y']), abs(line['y1']-head['y']))
        if (endpoint_error > 1.2 and not line['y0']-.5<=head['y']<=line['y1']+.5) or line['height'] < staff['spacing']*2:
            continue
        candidates.append((endpoint_error, line))
    return min(candidates, key=lambda row: row[0])[1] if candidates else None


def beam_for(head, stem, curves, page_height, staff):
    if not stem:
        return []
    up = abs(stem['x0']-head['x']-head['width']) < abs(stem['x0']-head['x'])
    tip = stem['y1'] if up else stem['y0']
    found = []
    for curve in curves:
        if not curve.get('fill') or curve['width'] < staff['spacing']*.7:
            continue
        if curve['width']>(staff['right']-staff['left'])*.65:
            continue  # A filled staff-line rectangle is not a music beam.
        if any(segment[0] == 'c' for segment in curve.get('path', [])):
            continue
        if not curve['x0']-.8 <= stem['x0'] <= curve['x1']+.8:
            continue
        # Beams are filled polygons crossing the stem near its remote end.
        vertices = [(p[0],page_height-p[1]) for segment in curve.get('path', []) for p in segment[1:] if isinstance(p,(list,tuple))]
        if not vertices:
            continue
        cross = []
        for a,b in zip(vertices,vertices[1:]+vertices[:1]):
            if min(a[0],b[0])-.8 <= stem['x0'] <= max(a[0],b[0])+.8:
                t = max(0,min(1,(stem['x0']-a[0])/(b[0]-a[0]))) if abs(a[0]-b[0])>.01 else .5
                cross.append(a[1]+t*(b[1]-a[1]))
        if not cross:
            continue
        y = sum(cross)/len(cross)
        if abs(y-tip) < staff['spacing']*2.4 and (y-head['y'])*(1 if up else -1)>staff['spacing']:
            found.append({'x0':curve['x0'],'x1':curve['x1'],'y':y})
    ordered=sorted(found,key=lambda beam:abs(beam['y']-tip))
    if not ordered or abs(ordered[0]['y']-tip)>staff['spacing']*.8:return []
    linked=[ordered[0]]
    for beam in ordered[1:]:
        if any(abs(beam['y']-prior['y'])<staff['spacing']*.15 for prior in linked):continue
        if min(abs(beam['y']-prior['y'])for prior in linked)<=staff['spacing']*.85:linked.append(beam)
    return linked


def duration_for(head, staff, stems, curves, chars, page_height):
    duration = HEADS[head['symbol']]
    evidence = {'head': head['symbol']}
    uncertainty = []
    if duration != 4:
        stem = stem_for(head, staff, stems)
        if not stem:
            uncertainty.append('no-matching-stem')
        else:
            evidence['stem'] = {key:rounded(stem[key]) for key in ('x0','y0','y1')}
        if duration == 1 and stem:
            beams = beam_for(head,stem,curves,page_height,staff)
            flags = [c for c in chars if c['symbol'] in FLAGS and abs(c['x']-stem['x0']) < max(1.2,staff['spacing']*.65)
                     and abs(c['y']-head['y']) < staff['spacing']*6]
            count = max([len(beams)] + [FLAGS[c['symbol']] for c in flags])
            duration = 1/(2**count)
            evidence['beams'] = [{key:rounded(value) for key,value in beam.items()} for beam in beams]
            evidence['flags'] = [c['symbol'] for c in flags]
    dots = [c for c in chars if c['symbol'] == '\uf02e'
            and head['x']+head['width']*.7 < c['x'] < head['x']+head['width']+staff['spacing']*1.7
            and abs(c['y']-head['y']) < staff['spacing']*.7]
    if dots:
        duration *= sum(.5**n for n in range(len(dots)+1))
        evidence['dots'] = len(dots)
    return duration,evidence,uncertainty


def repeat_dot_pairs(chars,staff,barlines):
    dots=[c for c in chars if c['symbol']=='\uf02e']
    pairs=[]
    for i,a in enumerate(dots):
        for b in dots[i+1:]:
            if abs(a['x']-b['x'])>.7 or abs(abs(a['y']-b['y'])-staff['spacing'])>.6:
                continue
            if not any(abs(a['x']-line['x0'])<staff['spacing']*1.4 for line in barlines):
                continue
            if abs((a['y']+b['y'])/2-(staff['top']+staff['bottom'])/2)>staff['spacing']*.4:
                continue
            pairs.append([a,b])
    return pairs


def simultaneous_groups(events):
    groups=[]
    for event in events:
        shared=None
        if not event.get('rest'):
            for group in reversed(groups):
                if any(e.get('rest') for e in group):continue
                same_x=abs(group[0]['x']-event['x'])<1.5
                stem=event.get('evidence',{}).get('stem')
                same_stem=stem and any(abs(e.get('evidence',{}).get('stem',{}).get('x0',-1000)-stem['x0'])<.5 for e in group)
                displaced_whole=event['symbol']=='\uf077' and any(e['symbol']=='\uf077' and
                    abs(e['x']-event['x'])<max(e['width'],event['width'])*1.1 and
                    abs(e['y']-event['y'])<(e['size']+event['size'])/15 for e in group)
                if same_x or same_stem or displaced_whole:
                    shared=group;break
        if shared is None:groups.append([event])
        else:shared.append(event)
    groups.sort(key=lambda group:min(e['x'] for e in group))
    return groups


def assign_clock(events):
    """Simultaneously printed chord heads share time, never add their lengths."""
    groups=simultaneous_groups(events)
    onset=0
    for group in groups:
        stems=[e.get('evidence',{}).get('stem') for e in group]
        if len(group)>1 and all(e['symbol']=='\uf0cf' for e in group) and all(stems) and max(s['x0']for s in stems)-min(s['x0']for s in stems)<.5:
            counts=[max([len(e['evidence'].get('beams',[])),e['evidence'].get('sharedStemBeamCount',0)]+[FLAGS.get(flag,0)for flag in e['evidence'].get('flags',[])])for e in group]
            shared_count=max(counts)
            for e,count in zip(group,counts):
                if shared_count>count:
                    e['duration']/=2**(shared_count-count)
                    if 'writtenDuration'in e:e['writtenDuration']/=2**(shared_count-count)
                    e['evidence']['sharedStemBeamCount']=shared_count
        for event in group:
            event['offset']=onset
            if len(group)>1:event['simultaneousHeads']=len(group)
        onset+=max(e['duration'] for e in group)
    return onset


CHORD_SYMBOL=re.compile(r'^[A-G][#b]{0,2}(?:(?:maj|min|dim|aug|sus|add|omit|no|[mM+ø°△−Δ-]|[0-9#b()[\],]|6/9)*)(?:/[A-G][#b]{0,2})?$')


def valid_chord(symbol):
    if not CHORD_SYMBOL.fullmatch(symbol):return False
    for opening,closing in [('(',')'),('[',']')]:
        depth=0
        for char in symbol:
            depth+=1 if char==opening else -1 if char==closing else 0
            if depth<0:return False
        if depth:return False
    suffix=re.sub(r'^[A-G][#b]{0,2}','',symbol)
    return not suffix.endswith(('#','b'))


def root_is_word_or_cue(base,lane):
    same=[c for c in lane if c['font']==base['font'] and abs(c['y']-base['y'])<base['size']*.3]
    previous=[c for c in same if c['x']<base['x']-.1]
    if previous:
        prior=max(previous,key=lambda c:c['x'])
        if (prior['symbol'].isalpha() or prior['symbol']=='.') and base['x']-prior['x']-prior['width']<base['size']*.3:
            return True
    word=base['symbol'];right=base['x']+base['width']
    for c in sorted(same,key=lambda c:c['x']):
        if c['x']<base['x']+base['width']*.6:continue
        if c['x']-right>base['size']*.35 or c['symbol'].isspace():break
        if c['symbol']in list('ABCDEFG') and not word.endswith('.'):
            break
        word+=c['symbol'];right=max(right,c['x']+c['width'])
    return len(word)>1 and not valid_chord(word)


def chord_marks(chars,staff):
    """Read chord text in its printed lane, preserving source positions."""
    lane=[c for c in chars if staff['left']-2<=c['x']<staff['right'] and
          staff['top']+staff['spacing']*.5<c['y']<staff['top']+staff['spacing']*9 and c['size']>7]
    starts=[c for c in lane if c['symbol'] in list('ABCDEFG') and c['size']<staff['spacing']*4]
    used=set();result=[]
    for base in sorted(starts,key=lambda c:c['x']):
        if id(base) in used:continue
        if root_is_word_or_cue(base,lane):continue
        symbol=base['symbol'];right=base['x']+base['width'];parts=[base];accidental_width=0
        for c in sorted(lane,key=lambda item:item['x']):
            if c is base or id(c) in used or c['x']<base['x']+base['width']*.6:continue
            if c['x']-right>base['size']*.5:break
            accidental=c['symbol'] in ['\uf062','\uf023','♭','♯']
            if c['size']>base['size']*(1.8 if accidental else 1.4):continue
            if abs(c['y']-base['y'])>base['size']*(1.2 if accidental else .65):continue
            if c['symbol'] in list('ABCDEFG') and not symbol.endswith('/'):
                break  # A second printed root starts a separate chord.
            if accidental and not re.fullmatch(r'[A-G][#b]?',symbol):
                continue  # A neighbouring root's raised accidental is not a dangling quality.
            if c['x']<right-base['size']*.35:continue
            token={'\uf062':'b','\uf023':'#','♭':'b','♯':'#'}.get(c['symbol'],c['symbol'])
            if not token or any(ord(ch)>=0xf000 for ch in token):break
            if not re.fullmatch(r'[0-9mMajoidsungbt#b()[\],/+ø°△−Δ-]+|[A-G]',token):break
            symbol+=token;right=max(right,c['x']+c['width']);parts.append(c)
            if accidental:accidental_width+=c['width']
        if valid_chord(symbol):
            for c in parts:used.add(id(c))
            result.append({'symbol':symbol,'x':base['x'],'y':base['y'],'right':right,
                           'rootCenterX':base['x']+(base['width']+accidental_width)/2,'sourceText':parts})
    fonts={c['font'] for mark in result for c in mark['sourceText'] if c['symbol'].isdigit()}
    for c in lane:
        if c['symbol']=='7' and id(c) not in used and c['font'] in fonts:
            result.append({'symbol':'7','x':c['x'],'y':c['y'],'right':c['x']+c['width'],
                           'rootCenterX':c['x']+c['width']/2,'sourceText':[c],'shorthand':True})
    result.sort(key=lambda mark:mark['x'])
    return result


def apply_tuplets(events, page, staff, raw_chars, all_staffs=None):
    uncertainties=[]
    candidates=[c for c in raw_chars if c['symbol'] in ['3','5','6','7','9']
                and staff['left']+20 < c['x'] < staff['right']-5
                and (staff['top']+2 < c['y'] < staff['top']+staff['spacing']*7 or
                     staff['bottom']-staff['spacing']*7 < c['y'] < staff['bottom']-2)]
    for c in candidates:
        n=int(c['symbol'])
        pieces=[p for p in page.curves if not p.get('fill') and not any(x[0]=='c' for x in p.get('path',[]))
                and p['width']>staff['spacing'] and p['x0']<c['x']+staff['spacing']*8 and p['x1']>c['x']-staff['spacing']*8
                and abs((p['y0']+p['y1'])/2-c['y'])<staff['spacing']*1.6]
        left=[p for p in pieces if p['x1']<=c['x']+1]
        right=[p for p in pieces if p['x0']>=c['x']+c['width']-1]
        if left and right:
            a=max(left,key=lambda p:p['x1']);b=min(right,key=lambda p:p['x0'])
            selected=[e for e in events if a['x0']-1<=e['x']<=b['x1']+1]
        else:
            beams={ (round(b['x0'],3),round(b['x1'],3)):b for e in events for b in e.get('evidence',{}).get('beams',[]) }
            choices=[]
            for beam in beams.values():
                if not beam['x0']-1<c['x']+c['width']/2<beam['x1']+1 or abs(beam['y']-c['y'])>staff['spacing']*3:
                    continue
                group=[e for e in events if beam['x0']-e['width']-1<=e['x']<=beam['x1']+1]
                if len(simultaneous_groups(group))==n:
                    choices.append((abs(beam['y']-c['y']),group))
            if not choices:continue
            selected=min(choices,key=lambda pair:pair[0])[1]
        pitched=[e for e in selected if not e.get('rest')]
        if pitched and abs(c['y']-sum(e['y']for e in pitched)/len(pitched))>staff['spacing']*6:
            continue  # This number belongs to another system, not these notes.
        if len(simultaneous_groups(selected))!=n:
            uncertainties.append({'kind':'tuplet-bracket-count','number':n,'events':len(selected),'x':c['x']})
            continue
        normal=2**int(math.floor(math.log2(n))) if n!=6 else 4
        for e in selected:
            if 'tuplet' in e:
                uncertainties.append({'kind':'overlapping-tuplet','x':e['x']})
                continue
            e['writtenDuration']=e['duration']
            e['duration']*=normal/n
            e['tuplet']={'actual':n,'normal':normal}
    return uncertainties


def resolve_ties(audit):
    global_events=[e for bar in audit['measures'] for e in bar['events']]
    positions={};start=0
    for bar in audit['measures']:
        for e in bar['events']:positions[id(e)]=(start+e['offset'],start+e['offset']+e['duration'])
        start+=bar.get('length',bar.get('expectedDuration') or bar['durationSum'])
    def touches(a,b):return abs(positions[id(a)][1]-positions[id(b)][0])<1e-5
    next_event={id(a):next((b for b in global_events if not b.get('rest') and touches(a,b) and
                         a.get('step')==b.get('step') and a.get('octave')==b.get('octave')),None)
                for a in global_events if not a.get('rest')}
    outgoing=[];incoming=[]; unresolved=[]
    for page in audit['pages']:
        for system in page['systems']:
            staff=system['staff'];spacing=staff['spacing']
            events=[e for bar in audit['measures'] if bar['page']==page['page'] and bar['system']==system['system'] for e in bar['events'] if not e.get('rest')]
            if not events:continue
            def near_heads(x,y):
                candidates=[(abs(e['x']+e['width']/2-x),e) for e in events
                            if abs(e['x']+e['width']/2-x)<e['width']*1.2+2 and abs(e['y']-y)<spacing*2]
                return [e for _,e in sorted(candidates,key=lambda pair:(pair[0],abs(pair[1]['y']-y)))]
            for curve in system['curves']:
                y=(curve['y0']+curve['y1'])/2
                starts=near_heads(curve['x0'],y);ends=near_heads(curve['x1'],y)
                pairs=[(a,b)for a in starts for b in ends if a is not b and touches(a,b) and
                       (a.get('writtenMidi')==b.get('writtenMidi') or
                        a.get('step')==b.get('step') and a.get('octave')==b.get('octave') and not b.get('accidental'))]
                if pairs:
                    a,b=min(pairs,key=lambda pair:abs(pair[0]['x']+pair[0]['width']/2-curve['x0'])+
                              abs(pair[1]['x']+pair[1]['width']/2-curve['x1'])+
                              .2*(abs(pair[0]['y']-y)+abs(pair[1]['y']-y)))
                    if not b.get('accidental'):b['writtenMidi']=a['writtenMidi'];b['alter']=a['alter']
                    a['tieStart']=True;b['tieEnd']=True
                    continue
                a=starts[0]if starts else None;b=ends[0]if ends else None
                if a is not None and b is not None and a is not b:
                    if touches(a,b) and a.get('step')==b.get('step') and a.get('octave')==b.get('octave') and not b.get('accidental'):
                        b['writtenMidi']=a['writtenMidi'];b['alter']=a['alter']
                    if touches(a,b) and a.get('writtenMidi')==b.get('writtenMidi'):
                        a['tieStart']=True;b['tieEnd']=True
                    else:
                        unresolved.append({'page':page['page'],'system':system['system'],'kind':'slur-or-nonadjacent-curve','curve':curve})
                elif a is not None and curve['x1']>staff['right']-spacing*2:
                    outgoing.append(a)
                elif b is not None and b is events[0] and curve['x0']<b['x']+spacing:
                    incoming.append(b)
                elif a is b and a is events[0] and curve['x0']<=a['x']+1:
                    incoming.append(a)
                else:
                    unresolved.append({'page':page['page'],'system':system['system'],'kind':'unmatched-curved-mark','curve':curve})
    for a in outgoing:
        b=next_event.get(id(a))
        if b is not None and b in incoming and a.get('step')==b.get('step') and a.get('octave')==b.get('octave') and not b.get('accidental'):
            b['writtenMidi']=a['writtenMidi'];b['alter']=a['alter']
        if b is not None and b in incoming and a.get('writtenMidi')==b.get('writtenMidi'):
            a['tieStart']=True;b['tieEnd']=True
        else:
            unresolved.append({'kind':'unmatched-cross-system-tie','x':a['x'],'y':a['y']})
    audit['curvedMarks']=unresolved


def build_score(audit, title=None, tempo=90):
    """Build an editable candidate from audited glyphs; never assert a review.

    Caller may explicitly set bar['length'] for a visually confirmed pickup.
    Notes use sounding guitar pitches while retaining printed spelling/evidence.
    """
    measures=[];notes=[];chords=[];start=0
    source=audit['source']
    for bar in audit['measures']:
        meter=bar.get('meter') or [4,4]
        length=bar.get('length',bar.get('expectedDuration') or bar.get('durationSum') or 4)
        marks={field:bar[field] for field in ['repeatStart','repeatEnd','finalBarline','doubleBarline',
                    'coda','toCoda','sectionLetter','sectionName','text','volta','segno','fine','daCapo','dalSegno',
                    'navigationText','fineText','toCodaText','repeatAfterJump'] if field in bar}
        measure={'start':start,'length':length,'numerator':meter[0],'denominator':meter[1],
                 'label':str(bar.get('printedLabel',bar['number'])),**marks}
        if not measures or bar.get('key')!=audit['measures'][len(measures)-1].get('key'):
            measure['key']=bar.get('key') or 'C'
        measures.append(measure)
        for event in bar['events']:
            if event.get('rest'):continue
            if 'writtenMidi' not in event:continue
            shift=12 if bar.get('clef','G')=='G' else 0
            note={'beat':start+event['offset'],'duration':event['duration'],
                  'midi':event['writtenMidi']-shift,'sourceWrittenMidi':event['writtenMidi'],
                  'staff':1,'voice':'1',
                  'spelling':{'step':event['step'],'alter':event.get('alter',0),'octave':event['octave']-shift//12}}
            for field in ['accidental','tieStart','tieEnd','tuplet','writtenDuration']:
                if field in event:note[field]=event[field]
            notes.append(note)
        for chord in bar.get('chords',[]):
            chords.append({'beat':start+chord['offset'],'symbol':chord['symbol']})
        start+=length
    name=title or Path(source['name']).stem
    key=next((bar['key'] for bar in audit['measures'] if bar.get('key')),'C')
    issues=[{'number':bar['number'],'issues':bar['issues']} for bar in audit['measures'] if bar.get('issues')]
    warnings=['De noten zijn rechtstreeks uit de gedrukte vectornoten, stelen, balken en vlaggen gelezen. Controleer de bronvergelijking voor akkoordtekens, vorm en onzekere tekens.',
              f'Geen gedrukt tempo aangenomen. {tempo} BPM is uitsluitend een oefentempo.']
    if issues:warnings.append(f'{len(issues)} maten hebben nog een onzekere bronklok of notatieteken.')
    return {'title':name,'key':key,'mode':'major','tempo':tempo,'tempoMap':[{'beat':0,'bpm':tempo}],
            'measures':measures,'parts':[{'id':'vector-lead','name':'Melodie','instrument':'guitar','key':key,
              'mode':'major','clef':'G','tuning':[40,45,50,55,59,64],'capo':0,'notes':notes,'chords':chords}],
            'origin':{'filename':source['name'],'format':'PDF','sourceSha256':source['sha256']},
            'recognition':{'engine':'directe PDF-vectoranalyse','sourceSha256':source['sha256'],
               'sourceVerified':False,'reviewRequired':True,'partial':bool(issues or audit.get('issues'))},
            'warnings':warnings,'sourceVectorAudit':{'status':audit['status'],'counts':audit['counts']}}


def outline_contour_match(curve,extra,page_height):
    if not extra:return False
    for symbol in extra.get('symbols',[]):
        bounds=symbol.get('bounds')
        if not bounds:continue
        if curve['x0']>=bounds[0]-.04 and curve['x1']<=bounds[2]+.04 and \
                curve['y0']>=page_height-bounds[3]-.04 and curve['y1']<=page_height-bounds[1]+.04:
            return symbol
    return None


def is_known_outline_contour(curve,extra,page_height):
    return bool(outline_contour_match(curve,extra,page_height))


def source_curves(page,staff,extra=None):
    spacing=staff['spacing'];bottom=staff['bottom'];top=staff['top']
    raw=[{'x0':rounded(c['x0']),'x1':rounded(c['x1']),
             'y0':rounded(c['y0']),'y1':rounded(c['y1'])}
            for c in page.curves if any(p[0]=='c' for p in c.get('path',[]))
            and not is_known_outline_contour(c,extra,page.height)
            and bottom-spacing*4<c['y0']<top+spacing*4]
    groups=[]
    for curve in raw:
        adjacent=[g for g in groups if (abs(curve['x0']-g['x1'])<.26 or abs(curve['x1']-g['x0'])<.26)
                  and curve['y0']<=g['y1']+.26 and curve['y1']>=g['y0']-.26]
        if not adjacent:groups.append({**curve,'sourceComponents':[curve]});continue
        group=adjacent[0]
        for item in [curve,*adjacent[1:]]:
            group.update(x0=min(group['x0'],item['x0']),x1=max(group['x1'],item['x1']),
                         y0=min(group['y0'],item['y0']),y1=max(group['y1'],item['y1']))
            group['sourceComponents'].extend(item.get('sourceComponents',[item]))
            if item in groups:groups.remove(item)
    return groups


def extract(path, supplements=None, chord_aliases=None):
    document=pdfplumber.open(path)
    try:return _extract_document(path,document,supplements,chord_aliases)
    finally:
        if hasattr(document,'close'):document.close()


def _extract_document(path,document,supplements=None,chord_aliases=None):
    sha=hashlib.sha256(path.read_bytes()).hexdigest()
    audit={'source':{'path':str(path),'name':path.name,'sha256':sha},'pages':[], 'measures':[],
           'issues':[], 'status':'partial','method':'independent-vector-glyph-and-drawn-geometry'}
    meter=None;key=None; measure_no=0
    for page_index,page in enumerate(document.pages):
        extra=next((p for p in (supplements or {}).get('pages',[]) if p['page']==page_index+1),None)
        new_lines=[*page.lines,*(extra or {}).get('geometryLines',[])]
        for rect in page.rects:
            if rect['width']<2.4 and rect['height']>6:
                x=(rect['x0']+rect['x1'])/2
                new_lines.append({'x0':x,'x1':x,'y0':rect['y0'],'y1':rect['y1'],
                    'width':0,'height':rect['height'],'linewidth':rect['width']})
            elif rect['height']<1 and rect['width']>20:
                y=(rect['y0']+rect['y1'])/2
                new_lines.append({'x0':rect['x0'],'x1':rect['x1'],'y0':y,'y1':y,
                    'width':rect['width'],'height':0,'linewidth':rect['height']})
        if hasattr(page,'objects'):page.objects['line']=new_lines
        else:page.lines=new_lines
        if extra:
            if hasattr(page,'objects'):page.objects.setdefault('char',[])
            for c in extra.get('symbols',[]):
                x,y=c['x'],c['y'];size=c.get('size',20)
                if c['symbol'] in FLAGS and c.get('bounds'):
                    box=c['bounds'];lo=page.height-box[3];hi=page.height-box[1]
                    attached=[line for line in page.lines if line['width']<.3 and line['height']>7 and
                              box[0]-.8<=line['x0']<=box[2]+.8 and min(line['y1'],hi)-max(line['y0'],lo)>2]
                    if attached:x=min(attached,key=lambda line:abs(line['x0']-x))['x0']
                page.chars.append({'text':c['symbol'],'matrix':(1,0,0,1,x,y),'fontname':c.get('font','source-outline'),
                   'size':size,'width':c['width'],'height':size,'x0':x,'x1':x+c['width'],'y0':y-size*.8,'y1':y+size*.2,
                   'top':page.height-y-size*.2,'bottom':page.height-y+size*.8,'doctop':page.height-y-size*.2,
                   'upright':True,'adv':c['width'],'page_number':page_index+1})
        chars=[char_data(c) for c in page.chars]
        beam_geometry=[c for c in page.curves+page.rects if not is_known_outline_contour(c,extra,page.height)]
        if chord_aliases:
            for c in chars:
                fonts=chord_aliases.get('fonts',{})
                aliases=fonts.get(c['font'],fonts.get(c['font'].split('+',1)[-1],{}))
                aliases=aliases.get('map',aliases)
                if c['symbol'] in aliases:c['symbol']=aliases[c['symbol']]
        music=[c for c in chars if len(c['symbol'])==1 and 0xf000<=ord(c['symbol'])<=0xf8ff]
        systems=staff_groups(page)
        page_info={'page':page_index+1,'musicGlyphs':len(music),'glyphCounts':dict(Counter(c['symbol'] for c in music)), 'systems':[]}
        if extra:
            page_info['maskedGlyphContours']=[{'curveBounds':[c['x0'],c['y0'],c['x1'],c['y1']],
                'knownSymbol':match['symbol'],'semantic':match.get('semantic'),'knownSymbolBounds':match.get('bounds'),
                'sourceDrawing':match.get('sourceDrawing'),'reason':'contained in visually identified source glyph contour'}
                for c in page.curves if (match:=outline_contour_match(c,extra,page.height))]
        audit['pages'].append(page_info)
        if not systems or not music:
            audit['issues'].append({'page':page_index+1,'kind':'unsupported-font-or-staff-geometry'})
            continue
        stems=verticals(page)
        for system_index,staff in enumerate(systems):
            spacing=staff['spacing']; top,bottom=staff['top'],staff['bottom']
            rowchars=[c for c in music if bottom-spacing*4 < c['y'] < top+spacing*5
                      and staff['left']-3<c['x']<staff['right']+3]
            heads=[c for c in rowchars if c['symbol'] in HEADS and bottom-spacing*4<c['y']<top+spacing*4]
            heads=[head for head in heads if abs((head['y']-bottom)/(spacing/2)-round((head['y']-bottom)/(spacing/2)))<=.18 or not any(
                other is not staff and other['bottom']-other['spacing']*4<head['y']<other['top']+other['spacing']*4 and
                abs((head['y']-other['bottom'])/(other['spacing']/2)-round((head['y']-other['bottom'])/(other['spacing']/2)))<=.18
                for other in systems)]
            rowkey,signs,clef=key_signature(rowchars,staff,heads)
            if rowkey is not None:
                key=rowkey
            timechars=[c for c in chars if (c['symbol'] in [chr(0xf030+n) for n in range(10)] or c['symbol'] in list('234689'))
                       and staff['left']<c['x']<min((h['x'] for h in heads),default=staff['right'])
                       and bottom-spacing*.3<c['y']<top+spacing*.3]
            if len(timechars)==2 and abs(timechars[0]['x']-timechars[1]['x'])<1:
                pair=sorted(timechars,key=lambda c:c['y'],reverse=True)
                meter=[int(c['symbol']) if c['symbol'].isdigit() else ord(c['symbol'])-0xf030 for c in pair]
            if meter is None:
                audit['issues'].append({'page':page_index+1,'system':system_index+1,'kind':'unknown-meter'})
            boundaries, barlines=detect_bars(page,staff,heads)
            repeat_pairs=repeat_dot_pairs(rowchars,staff,barlines)
            # An opening repeat after the clef/key has no music on its left;
            # it belongs to the first measure, never to an empty extra bar.
            while len(boundaries)>2 and not any(boundaries[0]-.2<=h['x']<boundaries[1]-.2 for h in heads) and not any(
                    boundaries[0]-.2<=c['x']<boundaries[1]-.2 and c['symbol'] in RESTS for c in rowchars) and any(
                    0<pair[0]['x']-boundaries[1]<spacing*1.5 for pair in repeat_pairs):
                boundaries.pop(1)
            # A courtesy key change at the right of a system is not an empty
            # extra measure. Its barline closes the preceding real music.
            while len(boundaries)>2 and not any(boundaries[-2]-.2<=h['x']<boundaries[-1]-.2 for h in heads) and \
                    not any(boundaries[-2]-.2<=c['x']<boundaries[-1]-.2 and c['symbol'] in RESTS for c in rowchars) and \
                    sum(boundaries[-2]-.2<=c['x']<boundaries[-1]-.2 and c['symbol'] in ACCIDENTALS and bottom-spacing<c['y']<top+spacing for c in rowchars)>=1:
                boundaries.pop(-2)
            for i in range(len(boundaries)-3,0,-1):
                left,right=boundaries[i:i+2]
                if right-left>spacing*15:continue
                if any(left-.2<=h['x']<right-.2 for h in heads):continue
                if any(left-.2<=c['x']<right-.2 and c['symbol'] in RESTS for c in rowchars):continue
                if not any(left-.2<=c['x']<right-.2 and c['symbol'] in ACCIDENTALS and bottom-spacing<c['y']<top+spacing for c in rowchars):continue
                # The key-only corridor belongs to the following real bar.
                boundaries.pop(i+1)
            dot_ids={id(dot) for pair in repeat_pairs for dot in pair}
            rhythmchars=[c for c in rowchars if id(c) not in dot_ids]
            system={'system':system_index+1,'staff':{k:rounded(v) if isinstance(v,(int,float)) else v for k,v in staff.items()},
                    'barBoundaries':[rounded(x) for x in boundaries],'key':key,'clef':clef,'keySigns':signs,'meter':meter,
                    'repeatDotPairs':repeat_pairs}
            labels=[c for c in chars if c['symbol'].isdigit() and c['size']<spacing*2.5 and
                    staff['left']-5<c['x']<staff['left']+spacing*3 and top+spacing*.6<c['y']<top+spacing*4]
            if labels:system['printedFirstMeasure']=int(''.join(c['symbol']for c in sorted(labels,key=lambda c:c['x'])))
            system['chordMarks']=chord_marks(chars,staff)
            page_info['systems'].append(system)
            events=[]
            for head in heads:
                letter,octave,error=note_position(head,staff,clef)
                duration,evidence,issues=duration_for(head,staff,stems,beam_geometry,rhythmchars,page.height)
                event={**head,'step':letter,'octave':octave,'gridError':rounded(error),'duration':duration,'evidence':evidence,'issues':issues}
                if error>.18:
                    event['issues'].append('off-diatonic-staff-grid')
                events.append(event)
            for rest in rowchars:
                if rest['symbol'] not in RESTS or not bottom-spacing*2<rest['y']<top+spacing*2:
                    continue
                duration=RESTS[rest['symbol']]
                dots=[c for c in rhythmchars if c['symbol']=='\uf02e' and rest['x']+rest['width']*.7<c['x']<rest['x']+rest['width']+spacing*1.7 and abs(c['y']-rest['y'])<spacing*.7]
                if dots:duration*=sum(.5**n for n in range(len(dots)+1))
                events.append({**rest,'rest':True,'duration':duration,'issues':[],'evidence':{'rest':rest['symbol'],'dots':len(dots)}})
            if extra:
                for rect in page.rects:
                    if not 4<rect['width']<spacing*2.4 or not spacing*.2<rect['height']<spacing*.8:continue
                    half=abs(rect['y0']-(bottom+spacing*2))<.45
                    whole=abs(rect['y1']-(bottom+spacing*3))<.45
                    if not half and not whole:continue
                    if any((abs(line['x0']-rect['x0'])<1 or abs(line['x0']-rect['x1'])<1) and
                           line['y0']-.5<rect['y0']<line['y1']+.5 for line in stems):continue
                    if any(abs(e['x']-rect['x0'])<2 and e.get('rest') for e in events):continue
                    events.append({'symbol':'\uf0ee' if half else '\uf0b7','x':rect['x0'],'y':rect['y0'],
                        'width':rect['width'],'size':spacing*4,'font':'source-outline-rectangle','rest':True,
                        'duration':2 if half else 4,'issues':[],'evidence':{'restRectangle':True}})
            events.sort(key=lambda e:(e['x'],-e['y']))
            normalchars=[c for c in chars if not(len(c['symbol'])==1 and 0xf000<=ord(c['symbol'])<=0xf8ff)]
            system['issues']=apply_tuplets(events,page,staff,normalchars,systems)
            for bar_index,(left,right) in enumerate(zip(boundaries,boundaries[1:])):
                measure_no+=1
                inside=[e for e in events if left-.2<=e['x']<right-.2]
                first_event_x=min((e['x']for e in inside),default=right)
                changed_signs=[c for c in rowchars if c['symbol'] in ACCIDENTALS and left-.2<=c['x']<first_event_x-spacing*2.0
                               and bottom-spacing<c['y']<top+spacing]
                if changed_signs:
                    flats=sum(c['symbol']=='\uf062'for c in changed_signs)
                    sharps=sum(c['symbol']=='\uf023'for c in changed_signs)
                    if flats and not sharps:key=KEYS[7-flats] if flats<=7 else key
                    elif sharps and not flats:key=KEYS[7+sharps] if sharps<=7 else key
                    elif not flats and not sharps:key='C'
                # Accidentals are local to a written pitch and a measure.
                alterations={}; activekey=key_alters(key)
                signature_ids={(c['x'],c['y']) for c in signs}
                for event in inside:
                    if event.get('rest'):continue
                    accidental=[c for c in rowchars if c['symbol'] in ACCIDENTALS and
                                (c['x'],c['y']) not in signature_ids and
                                0<event['x']-c['x']<spacing*2.8 and abs(event['y']-c['y'])<spacing*.22]
                    accident=max(accidental,key=lambda c:c['x']) if accidental else None
                    pitch=(event['step'],event['octave'])
                    if accident:alterations[pitch]=ACCIDENTALS[accident['symbol']]
                    alter=alterations.get(pitch,activekey.get(event['step'],0))
                    event['alter']=alter
                    event['writtenMidi']=(event['octave']+1)*12+NATURALS[LETTERS.index(event['step'])]+alter
                    if accident:event['accidental']={-2:'flat-flat',-1:'flat',0:'natural',1:'sharp',2:'double-sharp'}[alter]
                onset=assign_clock(inside)
                expected=meter[0]*4/meter[1] if meter and meter[1] else None
                issues=[]
                if expected is None or abs(onset-expected)>1e-6:
                    issues.append('measure-clock-mismatch')
                issues.extend(sorted(set(issue for e in inside for issue in e['issues'])))
                audit['measures'].append({'number':measure_no,'page':page_index+1,'system':system_index+1,
                  'left':rounded(left),'right':rounded(right),'key':key,'clef':clef,'meter':meter,
                  'events':inside,'durationSum':rounded(onset),'exactDurationSum':onset,'expectedDuration':expected,'issues':issues})
                bar=audit['measures'][-1];bar['chords']=[]
                for mark in system['chordMarks']:
                    if not left-spacing*1.25<=mark['rootCenterX']<right-spacing*1.25:continue
                    nearest=min(inside,key=lambda e:abs(e['x']+e['width']/2-mark['rootCenterX']),default=None)
                    if nearest and abs(nearest['x']+nearest['width']/2-mark['rootCenterX'])<spacing*3:
                        offset=nearest['offset'];estimated=abs(nearest['x']+nearest['width']/2-mark['rootCenterX'])>=spacing*2.2
                    elif mark['x']<left+spacing*4 or not inside:
                        offset=0;estimated=False
                    else:
                        offset=round(max(0,min((expected or 4)-.25,(mark['x']-left)/(right-left)*(expected or 4)))*2)/2;estimated=True
                    bar['chords'].append({**mark,'offset':offset,'estimated':estimated})
                if len(bar['chords'])==1:
                    bar['chords'][0]['offset']=0
                    bar['chords'][0]['estimated']=False
                nearby=[line for line in barlines if abs(line['x0']-right)<spacing]
                widths=sorted(line.get('linewidth',0) for line in barlines if line.get('linewidth',0)>0)
                normal_width=widths[len(widths)//2] if widths else spacing*.07
                heavy_threshold=normal_width*2.2 if extra else spacing*.25
                if any(line.get('linewidth',0)>heavy_threshold for line in nearby):bar['finalBarline']=True
                elif len(nearby)>1 and max(line['x0'] for line in nearby)-min(line['x0'] for line in nearby)>spacing*.25:
                    bar['doubleBarline']=True
            rowbars=[bar for bar in audit['measures'] if bar['page']==page_index+1 and bar['system']==system_index+1]
            for pair in repeat_pairs:
                x=sum(c['x'] for c in pair)/2
                line=min(barlines,key=lambda line:abs(line['x0']-x))
                if x>line['x0']:
                    selected=next((bar for bar in rowbars if bar['left']-spacing<line['x0']<bar['right']-spacing),rowbars[0])
                    selected['repeatStart']=True
                else:
                    selected=min(rowbars,key=lambda bar:abs(bar['right']-line['x0']))
                    selected['repeatEnd']=2;selected.pop('finalBarline',None);selected.pop('doubleBarline',None)
            for mark in music:
                if mark['symbol']=='\uf0de' and bottom-spacing*2<mark['y']<top+spacing*4 and staff['left']-spacing*7<mark['x']<staff['right']:
                    selected=min(rowbars,key=lambda bar:abs(bar['left']-mark['x']))
                    selected['coda']=True;selected.setdefault('sectionName','Coda')
                if mark['symbol']=='\uf025' and bottom-spacing*2<mark['y']<top+spacing*7 and staff['left']-spacing*7<mark['x']<staff['right']:
                    selected=min(rowbars,key=lambda bar:abs(bar['left']-mark['x']))
                    selected['segno']=True
            words=page.extract_words()
            lane=[word for word in words if staff['top']+spacing*.3<page.height-word['bottom']<staff['top']+spacing*9]
            for i,word in enumerate(lane):
                text=word['text'];x=word['x0']
                if text=='To' and i+1<len(lane) and lane[i+1]['text'].casefold()=='coda':
                    text='To Coda';x=(word['x0']+lane[i+1]['x1'])/2
                if text.casefold() not in ['to coda','intro','verse','chorus','bridge','interlude','solo','coda','fine']:continue
                selected=min(rowbars,key=lambda bar:0 if bar['left']-spacing<=x<bar['right'] else min(abs(x-bar['left']),abs(x-bar['right'])))
                if text.casefold()=='to coda':selected['toCoda']=True;selected['toCodaText']='To Coda';selected['text']='To Coda'
                elif text.casefold()=='fine':selected['fine']=True;selected['fineText']=text
                elif text.casefold()=='coda':continue
                else:selected.setdefault('sectionName',text)
            for i,word in enumerate(lane):
                compact=re.sub(r'[^A-Za-z]','',word['text']).upper()
                if compact not in ['DC','DS']:continue
                following=[w for w in lane[i+1:i+4] if abs(w['top']-word['top'])<spacing and w['x0']-word['x1']<spacing*13]
                suffix=[]
                for w in following:
                    if re.sub(r'[^A-Za-z]','',w['text']).casefold() not in ['al','fine','coda','alfine','alcoda']:break
                    suffix.append(w['text'])
                phrase=' '.join([word['text']]+suffix)
                destination='coda' if re.search(r'\bcoda\b',phrase,re.I) else 'fine' if re.search(r'\bfine\b',phrase,re.I) else 'end'
                x=(word['x0']+word['x1'])/2
                selected=next((bar for bar in rowbars if bar['left']-spacing<=x<bar['right']),rowbars[-1])
                selected['daCapo' if compact=='DC' else 'dalSegno']=destination;selected['navigationText']=phrase
            # Keep all vector tie/slur endpoints as independent evidence. Pitch
            # matching is resolved globally after every system has been read.
            system['curves']=source_curves(page,staff,extra)
    if len(audit['measures'])>1:
        first,last=audit['measures'][0],audit['measures'][-1]
        nominal=first['expectedDuration']
        # A matching printed pickup and final short measure close one complete
        # bar together; no invisible rests are fabricated to pad either one.
        if nominal and first['meter']==last['meter'] and first['issues']==['measure-clock-mismatch'] and last['issues']==['measure-clock-mismatch'] and \
                0<first['durationSum']<nominal and 0<last['durationSum']<nominal and close(first['durationSum']+last['durationSum'],nominal,1e-5):
            for bar in [first,last]:
                bar['length']=bar.get('exactDurationSum',bar['durationSum']);bar['issues']=[];bar['shortMeasureEvidence']='printed-complementary-pickup-and-final'
        # A source that begins with an unpadded, rhythmically explicit short
        # bar has a pickup even when the arranged ending is a complete bar.
        if first['issues']==['measure-clock-mismatch'] and nominal and 0<first['durationSum']<nominal:
            first['length']=first.get('exactDurationSum',first['durationSum']);first['issues']=[];first['shortMeasureEvidence']='printed-initial-pickup'
    resolve_ties(audit)
    audit['counts']={'pages':len(audit['pages']),'systems':sum(len(p['systems']) for p in audit['pages']),
                     'measures':len(audit['measures']), 'noteheads':sum(not e.get('rest') for b in audit['measures'] for e in b['events']),
                     'rests':sum(bool(e.get('rest')) for b in audit['measures'] for e in b['events']),
                     'closedMeasureClocks':sum(not b['issues'] for b in audit['measures']),
                     'tieStarts':sum(bool(e.get('tieStart')) for b in audit['measures'] for e in b['events']),
                     'tieEnds':sum(bool(e.get('tieEnd')) for b in audit['measures'] for e in b['events']),
                     'chords':sum(len(b.get('chords',[])) for b in audit['measures']),
                     'estimatedChordPositions':sum(bool(c.get('estimated')) for b in audit['measures'] for c in b.get('chords',[]))}
    source_heads=sum(page['glyphCounts'].get(symbol,0) for page in audit['pages'] for symbol in HEADS)
    audit['counts']['sourceNoteheadGlyphs']=source_heads
    if source_heads!=audit['counts']['noteheads']:
        audit['issues'].append({'kind':'notehead-coverage-mismatch','sourceGlyphs':source_heads,'assigned':audit['counts']['noteheads']})
    if audit['measures'] and not audit['issues'] and all(not b['issues'] for b in audit['measures']):
        audit['status']='pitch-and-rhythm-candidate'
    return audit


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',default='C:/Users/willi/Music/Gumbo Jazzband/A4')
    parser.add_argument('--output',default='test-results/a4-batch/vector')
    parser.add_argument('--outlines',default='test-results/a4-batch/outlines-tolerant/symbol-evidence.json')
    parser.add_argument('--chord-aliases',default='test-results/a4-batch/chord-aliases/font-normalization.json')
    args=parser.parse_args()
    source=Path(args.source);output=Path(args.output);output.mkdir(parents=True,exist_ok=True)
    files=[source] if source.is_file() else sorted(source.glob('*.pdf'),key=lambda p:p.name.casefold())
    supplements={file['sha256']:file for file in json.loads(Path(args.outlines).read_text(encoding='utf8')).get('files',[])} if Path(args.outlines).exists() else {}
    alias_data=json.loads(Path(args.chord_aliases).read_text(encoding='utf8')) if Path(args.chord_aliases).exists() else {}
    manifest=[]
    for index,path in enumerate(files):
        try:
            sha=hashlib.sha256(path.read_bytes()).hexdigest()
            aliases=alias_data.get('files',{}).get(sha[:12],{}) if isinstance(alias_data.get('files'),dict) else next((f for f in alias_data.get('files',[]) if f.get('sha256')==sha),{})
            audit=extract(path,supplements.get(sha),aliases)
            folder=output/audit['source']['sha256'][:12];folder.mkdir(parents=True,exist_ok=True)
            (folder/'audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf8')
            if audit['status']=='pitch-and-rhythm-candidate':
                (folder/'score.json').write_text(json.dumps(build_score(audit),ensure_ascii=False,indent=2),encoding='utf8')
            elif (folder/'score.json').exists():
                (folder/'score.json').unlink()  # Only this generated candidate; originals and reviewed overlays are elsewhere.
            entry={'name':path.name,'sha256':audit['source']['sha256'],'status':audit['status'],'counts':audit['counts'],'issues':audit['issues'],'auditPath':str(folder/'audit.json')}
        except Exception as error:
            entry={'name':path.name,'status':'error','error':str(error)}
        manifest.append(entry)
        (output/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
        print(json.dumps({'i':index+1,**entry},ensure_ascii=True),flush=True)


if __name__=='__main__':main()
