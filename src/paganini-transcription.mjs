import { layoutForPdfSha, pdfLayoutPart } from './pdf-known-layouts.mjs';

function transcribedPitches(notes) {
  const graceByBeat = new Map(), claimed = new Set(), regular = [];
  for (const note of notes) {
    if (!note.grace) continue;
    const key = `${note.offset}:${note.voice}`, chords = graceByBeat.get(key) ?? new Map();
    const group = note.graceGroup ?? chords.size + 1;
    chords.set(group, [...(chords.get(group) ?? []), note]);
    graceByBeat.set(key, chords);
  }
  for (const note of notes) {
    if (note.grace) continue;
    const key = `${note.offset}:${note.voice}`;
    const graces = claimed.has(key) ? [] : [...(graceByBeat.get(key)?.values() ?? [])];
    claimed.add(key);
    regular.push({ note, graces });
  }
  return regular;
}

function sourcePitch(note) {
  const shift = note.octaveShift === 12 ? 12 : 0;
  return {
    midi: note.midi + shift,
    spelling: { ...note.spelling, octave: note.spelling.octave + shift / 12 },
    ...(note.accidental ? { accidental: note.accidental } : {}),
    ...(shift ? { sourceOctaveUp: true } : {}),
  };
}

function transcribedNote({ note, graces }, start) {
  const sourceGraces = graces.map(chord => chord.map(grace => ({
    ...sourcePitch(grace), duration: grace.writtenDuration ?? grace.duration, slash: grace.slash === true,
  })));
  const leadGrace = sourceGraces[0]?.[0];
  const expression = {
    ...(note.pizzicato ? { techniques: ['pizzicato'] } : {}),
    ...(leadGrace ? { grace: { midi: leadGrace.midi, placement: 'before', slash: leadGrace.slash } } : {}),
  };
  return {
    beat: start + note.offset, duration: note.duration, ...sourcePitch(note), staff: 1, voice: note.voice,
    ...(note.writtenDuration ? { writtenDuration: note.writtenDuration } : {}),
    ...(note.tuplet ? { tuplet: note.tuplet } : {}),
    ...(note.tieStart ? { tieStart: true } : {}), ...(note.tieEnd ? { tieEnd: true } : {}),
    ...(sourceGraces.length ? { sourceGraces } : {}),
    ...(Object.keys(expression).length ? { expression } : {}),
  };
}

/** Match by bytes and a wholly contained violin range. Preserve the editable work and its PDF source. */
export async function reviewedPaganiniScore(name, sha256, pages) {
  const layout = layoutForPdfSha(sha256), printed = pdfLayoutPart(layout, pages);
  if (printed?.id !== 'violin') return null;
  const { default: edition } = await import('./transcriptions/paganini-carnival-violin.json', { with: { type: 'json' } });
  if (edition.sha256 !== sha256) return null;
  const byPage = Map.groupBy(edition.measures, bar => bar.page);
  if (printed.pages.some((page, index) => byPage.get(page)?.length !== printed.measureCounts[index])) return null;
  let start = 0;
  const notes = [];
  const measures = edition.measures.filter(bar => pages.includes(bar.page)).map(bar => {
    const { page: sourcePage, system: sourceSystem, length, numerator, denominator, label, sectionName, finalBarline,
      repeatStart, repeatEnd, reviewReason } = bar;
    notes.push(...transcribedPitches(bar.notes).map(note => transcribedNote(note, start)));
    const measure = { start, length, numerator, denominator, label, sourcePage, sourceSystem,
      ...(bar.rests.length ? { sourceRests: bar.rests } : {}),
      ...(sectionName ? { sectionName } : {}), ...(finalBarline ? { finalBarline: true } : {}),
      ...(repeatStart ? { repeatStart: true } : {}), ...(repeatEnd ? { repeatEnd: true } : {}),
      ...(reviewReason ? { reviewReason, reviewRequired: true } : {}) };
    start += length;
    return measure;
  });
  const marked = measures.filter(bar => bar.reviewRequired).length, tempo = 90, key = printed.key;
  const warnings = [
    'Transcriptie van de vioolpartij in de Ricordi-druk. Op- en slotmaten volgen de gedrukte maatstrepen.',
    'Gebruikelijke vioolstemming en 90 BPM als oefentempo. De scordatura in de bron verhoogt de stemming voor samenspel met de pianoversie in B♭.',
    ...(marked ? [`${marked} maten bevatten een lezing die bij de scan gecontroleerd kan worden.`] : []),
  ];
  return {
    title:layout.title, composer:layout.composer, key, mode:'major', tempo, tempoMap:[{beat:0,bpm:tempo}], measures, warnings,
    parts:[{id:'paganini-violin',name:'Viool',instrument:'other',clef:'G',clefLine:2,program:printed.program,key,mode:'major',notes,chords:[]}],
    origin:{filename:name,format:'PDF',sourceSha256:sha256},
    recognition:{engine:'transcriptie van de druk',sourceSha256:sha256,pages,sourcePages:pages,reviewRequired:Boolean(marked),
      partial:true,reviewScope:'Steekproef gecontroleerd. De volledige vioolpartij wacht op een noot-voor-nootcontrole.'},
  };
}
