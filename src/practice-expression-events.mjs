import { mod12, scaleFamily } from './harmony-theory.mjs';
import { sourceSpelling } from './pitch-spelling.mjs';
import { tempoAt, tempoBeatAtSeconds, tempoSeconds } from './tempo-model.mjs';

const epsilon = 1e-7;
const shortestAttack = .012;
const maxPickup = .055;
const maxTremoloAttacks = 128;
const rollMarks = new Set(['brush-down', 'brush-up', 'arpeggio-up', 'arpeggio-down', 'rasgueado']);
const pickupTechniques = new Set(['arco', 'pizzicato', 'fingerstyle', 'pick-down', 'pick-up', 'palm-mute', 'muted']);
const letters = 'CDEFGAB';
const naturalPitch = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const defaultScale = scaleFamily('C', 'major');
const partOf = note => note.partId;
const staffVoiceOf = note => `${note.staff ?? 1}:${note.voice ?? 1}`;
const attack = (note, time, duration, midi = note.midi, velocity = note.velocity) => ({
  ...note, time, duration, midi, ornamental:true,
  effectOffset:(note.effectOffset??0)+time-note.time,effectDuration:note.effectDuration??note.duration,
  ...(midi === note.midi ? {} : {originalMidi:note.originalMidi ?? note.midi}),
  ...(velocity == null ? {} : {velocity}),
});

function lowerVelocity(note, factor) {
  return Math.max(1, (note.velocity == null ? 88 : note.velocity <= 1 ? note.velocity * 127 : note.velocity) * factor) / 127;
}

function pickupAttack(note, time, duration, midi, velocity) {
  const event = attack(note,time,duration,midi,velocity);
  const techniques = note.expression?.techniques?.filter(mark=>pickupTechniques.has(mark));
  // A separate grace attack can keep the playing technique. The bend, vibrato
  // and volume envelope belong to the principal written note.
  delete event.practiceGain;
  event.expression = techniques?.length ? {techniques} : undefined;
  return event;
}

function lastAt(rows, field, value) {
  let low = 0, high = rows.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (rows[middle][field] <= value + epsilon) low = middle;
    else high = middle - 1;
  }
  return rows[low];
}

function expressionClock(bars) {
  if (!bars?.length) return {
    beatAt: time => time * 2, timeAt: beat => beat / 2, quarterAt: () => .5,
  };
  let offset = 0;
  const positions = bars.map(bar => {
    const row = {...bar, offset};
    offset += bar.length;
    return row;
  });
  function timePosition(time) {
    const bar = lastAt(positions, 'time', time);
    return {bar, beat:tempoBeatAtSeconds(bar.changes, 0, Math.max(0, time - bar.time))};
  }
  return {
    beatAt(time) {
      const {bar,beat} = timePosition(time);
      return bar.offset + beat;
    },
    timeAt(beat) {
      const bar = lastAt(positions, 'offset', beat);
      return bar.time + tempoSeconds(bar.changes, 0, Math.max(0, beat - bar.offset));
    },
    quarterAt(time) {
      const {bar,beat} = timePosition(time);
      return 60 / tempoAt(bar.changes, beat);
    },
  };
}

function noteNeighbours(note, key, cache) {
  const {key: tonic = 'C', mode = 'major'} = key ?? {};
  const minor = typeof tonic === 'string' && tonic.endsWith('m');
  const name = minor ? tonic.slice(0, -1) : tonic;
  const family = minor ? 'minor' : mode;
  const id = `${name}:${family}`;
  if (!cache.has(id)) {
    let scale;
    try { scale = scaleFamily(name, family); } catch { scale = defaultScale; }
    cache.set(id, scale);
  }
  const scale = cache.get(id);
  const spelling = sourceSpelling(note);
  const step = (midi, direction, written) => {
    const letterIndex = written ? letters.indexOf(written.step) + direction : null;
    const nextLetter = letterIndex === null ? undefined : letters[(letterIndex + 7) % 7];
    const degree = nextLetter && scale.notes.find(value=>value.letter===nextLetter);
    // Match the written diatonic step in its octave, including an enharmonic
    // unison such as E-sharp to F. A pitch-class search can jump an octave.
    if(degree){
      const octave = written.octave + Math.floor(letterIndex / 7);
      const target = (octave+1)*12 + naturalPitch[nextLetter] + degree.pitchAlter;
      return {midi:target,step:nextLetter,octave};
    }
    for (let distance = 1; distance <= 12; distance++) {
      const target = midi + distance * direction;
      if (scale.pitchClasses.includes(mod12(target))) return {midi:target};
    }
    return {midi};
  };
  const upper = step(note.midi,1,spelling);
  const lower = step(note.midi,-1,spelling);
  return {upper:upper.midi,lower:lower.midi,belowLower:step(lower.midi,-1,lower.step?lower:null).midi};
}

function tremolo(note, strokes, clock) {
  const end = note.time + note.duration;
  const firstBeat = clock.beatAt(note.time), lastBeat = clock.beatAt(end);
  const subdivision = 2 ** -strokes;
  const stride = subdivision * Math.max(1, Math.ceil((lastBeat - firstBeat) / (subdivision * maxTremoloAttacks)));
  const boundaries = [note.time];
  for (let index = 1; index < maxTremoloAttacks; index++) {
    const beat = firstBeat + index * stride;
    if (beat >= lastBeat - epsilon) break;
    const time = clock.timeAt(beat);
    if (time - boundaries.at(-1) >= shortestAttack && end - time >= shortestAttack) boundaries.push(time);
  }
  if (boundaries.length === 1) return [note];
  return boundaries.map((time,index) => attack(note, time, (boundaries[index+1] ?? end) - time));
}

function decorate(note, mark, {upper,lower}, clock) {
  const m = note.midi;
  const quarter = clock.quarterAt(note.time);
  let pitches, lengths;
  if (mark === 'trill' || mark === 'shake') {
    const step = mark === 'trill' ? Math.max(.032, Math.min(.095, quarter / 8)) : Math.max(.024, Math.min(.066, quarter / 12));
    const available = Math.min(maxTremoloAttacks - 1, Math.floor(note.duration / step));
    const count = available % 2 ? available : available - 1;
    if (count < 3) return [note];
    pitches = Array.from({length:count}, (_, index) => index % 2 ? upper : m);
    lengths = Array(count).fill(note.duration / count);
  } else {
    const fast = Math.max(shortestAttack, Math.min(.06, quarter / 8));
    if (mark === 'mordent' || mark === 'inverted-mordent') {
      const step = Math.min(fast, note.duration / 3);
      pitches = [m, mark === 'mordent' ? lower : upper, m];
      lengths = [step,step,note.duration - 2 * step];
    } else {
      const inverted = mark === 'inverted-turn';
      const endTurn = mark === 'delayed-turn';
      const step = Math.min(fast, note.duration / (endTurn ? 7 : 4));
      const first = inverted ? lower : upper;
      const second = inverted ? upper : lower;
      pitches = endTurn ? [m,first,m,second,m] : [first,m,second,m];
      lengths = endTurn ? [note.duration - 4 * step,step,step,step,step] : [step,step,step,note.duration - 3 * step];
    }
  }
  if (pitches.some(midi => midi < 0 || midi > 127) || lengths.some(duration => duration < shortestAttack)) return [note];
  let time = note.time;
  return pitches.map((midi,index) => {
    const duration = lengths[index];
    const event = attack(note,time,duration,midi);
    time += duration;
    return event;
  });
}

function graceNotes(note, grace, predecessors, clock) {
  if (!grace || grace.midi === note.midi || grace.midi < 0 || grace.midi > 127) return {note,pickups:[]};
  const quarter = clock.quarterAt(note.time);
  if (grace.placement === 'on') {
    const duration = grace.slash ? Math.min(.065, quarter / 8, note.duration * .25) : note.duration / 2;
    if (duration < shortestAttack || note.duration - duration < shortestAttack) return {note,pickups:[]};
    return {note:attack(note,note.time + duration,note.duration - duration),
      pickups:[pickupAttack(note,note.time,duration,grace.midi,lowerVelocity(note,.84))]};
  }
  const length = Math.min(maxPickup, note.duration / 3, quarter / (grace.slash ? 8 : 4));
  // A previous voice at this same pitch cannot share its MIDI note-off with a
  // grace note. Shrink into the actual gap in that case.
  const start = Math.max(-maxPickup, note.time - length, predecessors.get(grace.midi)??-Infinity);
  if (note.time - start < shortestAttack) return {note,pickups:[]};
  return {note,pickups:[pickupAttack(note,start,note.time - start,grace.midi,lowerVelocity(note,.84))]};
}

function schleifer(note, {lower,belowLower}, predecessors, clock) {
  if (belowLower < 0) return [];
  const length = Math.min(maxPickup, note.duration / 2, clock.quarterAt(note.time) / 4);
  const start = Math.max(-maxPickup,note.time - length,predecessors.get(lower)??-Infinity,predecessors.get(belowLower)??-Infinity);
  const step = (note.time - start) / 2;
  if (step < shortestAttack) return [];
  const velocity = lowerVelocity(note,.79);
  return [pickupAttack(note,start,step,belowLower,velocity),pickupAttack(note,start + step,step,lower,velocity)];
}

function roll(group, mark, clock) {
  if (!mark || group.length < 2 || new Set(group.map(note=>note.midi)).size !== group.length) return group;
  const brushing = mark.startsWith('brush') || mark === 'rasgueado';
  const rising = mark === 'brush-down' || mark === 'arpeggio-up' || mark === 'rasgueado';
  const stringOrder = brushing && group.every(note=>Number.isInteger(note.string));
  const ordered = group.toSorted((a,b) => (rising ? 1 : -1) * (stringOrder ? b.string - a.string : a.midi - b.midi));
  const quarter = clock.quarterAt(group[0].time);
  const shortest = Math.min(...group.map(note=>note.duration));
  const naturalSpread = mark==='rasgueado' ? Math.min(.026,quarter*.075) : brushing ? Math.min(.038,quarter*.11) : Math.min(.17,quarter*.45);
  const spread = Math.min(naturalSpread, shortest * .4);
  const step = spread / (group.length - 1);
  if (step < .002) return group;
  return ordered.flatMap((note,index) => {
    const offset = index * step;
    const first = attack(note,note.time + offset,note.duration - offset);
    if (mark !== 'rasgueado') return [first];
    // Three quick outward finger strokes followed by the sustained chord.
    const gap = Math.min(.044, quarter * .105, shortest * .25);
    if (gap < spread || gap < shortestAttack || first.duration <= gap * 2 + shortestAttack) return [first];
    return [attack(first,first.time,gap,first.midi,lowerVelocity(first,.74)),
      attack(first,first.time + gap,gap,first.midi,lowerVelocity(first,.86)),
      attack(first,first.time + gap * 2,first.duration - gap * 2)];
  });
}

function onsetGroups(notes) {
  const groups = [];
  for (const note of notes) {
    const last = groups.at(-1);
    if (last && note.time - last[0].time < epsilon) last.push(note);
    else groups.push([note]);
  }
  return groups;
}

function expressionSelected(note) {
  const expression = note.expression;
  return expression?.grace || expression?.ornaments?.length || tremoloStrokes(note) ||
    expression?.techniques?.some(mark=>rollMarks.has(mark));
}

const tremoloStrokes = note => note.expression?.tremolo?.strokes ??
  (note.expression?.techniques?.some(mark=>mark === 'tremolo' || mark === 'tremolo-picking') ? 3 : 0);

/** Realise expressive note events in the practice performance only. Notes
 * from the written timeline remain the source of the cursor and grading. */
export function practiceExpressionEvents(notes, {bars,keyAt,isPercussion = ()=>false,maxEvents = 96000} = {}) {
  if (!notes.some(note=>isPercussion(note)?tremoloStrokes(note):expressionSelected(note))) return notes;
  const clock = expressionClock(bars), scales = new Map(), result = [];
  let changed = false;
  for (const part of Map.groupBy(notes,partOf).values()) {
    const predecessors = new Map();
    for (const group of onsetGroups(part.toSorted((a,b)=>a.time-b.time))) {
      const groups = Map.groupBy(group,staffVoiceOf);
      const emitted = [];
      const append = events => {
        if (result.length + emitted.length + events.length > maxEvents) {
          throw Error('Kies een kortere oefenpassage met minder herhaalde aanslagen en versieringen.');
        }
        emitted.push(...events);
      };
      for (const chord of groups.values()) {
        const mark = chord.find(note=>note.expression?.techniques?.some(mark=>rollMarks.has(mark)))
          ?.expression.techniques.findLast(mark=>rollMarks.has(mark));
        const rolled = chord.some(isPercussion) ? chord : roll(chord,mark,clock);
        for (const original of rolled) {
          const expression = original.expression;
          const strokes = tremoloStrokes(original);
          if (isPercussion(original)) {
            append(strokes?tremolo(original,strokes,clock):[original]);
            continue;
          }
          if (!expressionSelected(original)) {
            append([original]);
            continue;
          }
          const mark = expression.ornaments?.at(-1);
          const {note,pickups} = graceNotes(original,expression.grace,predecessors,clock);
          const neighbours = mark && noteNeighbours(note,keyAt?.(original),scales);
          append(mark === 'schleifer' && !pickups.length ? schleifer(note,neighbours,predecessors,clock) : pickups);
          if (mark && mark !== 'schleifer') append(decorate(note,mark,neighbours,clock));
          else if (strokes) append(tremolo(note,strokes,clock));
          else append([note]);
        }
      }
      for (const note of emitted) {
        predecessors.set(note.midi, Math.max(predecessors.get(note.midi)??-Infinity,note.time + note.duration));
        result.push(note);
      }
      if (emitted.length !== group.length || emitted.some((note,index)=>note !== group[index])) changed = true;
    }
  }
  return changed ? result.sort((a,b)=>a.time-b.time) : notes;
}
