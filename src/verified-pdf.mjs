import babyBrown from './transcriptions/baby-brown.json' with { type:'json' };
import bigButterAndEggMan from './transcriptions/big-butter-and-egg-man.json' with { type:'json' };

const editions = new Map([babyBrown,bigButterAndEggMan].map(edition=>[edition.sha256,edition]));

// The PDF wrappers changed during A4 conversion. Both complete page sets
// were visually compared and all painted score geometry matched after one
// uniform scale/translation per page. These are exact-file matches only.
const reviewedCopies = new Map([
  ['3328cdb8d2e6d9dba59ee158d47271e18a56d8902c58d06cc40904cfaa4fda4b',babyBrown.sha256],
  ['61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2',bigButterAndEggMan.sha256],
]);

/** A checked score applies only to the exact source pages it was read from. */
export function verifiedPdfTranscription(score, sourceSha256, requestedPages) {
  const referenceSourceSha256=reviewedCopies.get(sourceSha256);
  const edition = editions.get(referenceSourceSha256??sourceSha256);
  if (!edition || requestedPages.some(page => !edition.measures.some(bar => bar.page === page))) return score;
  const selected = edition.measures.filter(bar => !requestedPages.length || requestedPages.includes(bar.page));
  if (!selected.length) return score;
  let start = 0;
  const measures = [], notes = [], chords = [];
  for (const [index, bar] of selected.entries()) {
    const { number, length, numerator, denominator, key, events, repeatStart, repeatEnd, finalBarline, section, text, sectionName, toCoda, coda } = bar;
    measures.push({ start, length, numerator, denominator, label:String(number),sourcePage:bar.page,
      ...(index && key !== selected[index - 1].key ? { key } : {}),
      ...(repeatStart ? { repeatStart:true } : {}), ...(repeatEnd ? { repeatEnd } : {}),
      ...(finalBarline ? { finalBarline:true } : {}), ...(section ? { section } : {}),
      ...(text ? { text } : {}), ...(sectionName ? { sectionName } : {}),
      ...(toCoda ? { toCoda:true } : {}), ...(coda ? { coda:true } : {}) });
    for (const { offset, duration, midi, tieStart, tieEnd, spelling, accidental, tuplet, writtenDuration, beams } of events) {
      if (midi === null) continue;
      const follows = offset > 0 || selected[index - 1]?.number === number - 1;
      const continues = offset + duration < length || selected[index + 1]?.number === number + 1;
      notes.push({ beat:start + offset, duration, midi, staff:1, voice:'1',
        ...(tieStart && continues ? { tieStart:true } : {}), ...(tieEnd && follows ? { tieEnd:true } : {}),
        ...(spelling ? { spelling } : {}), ...(accidental ? { accidental } : {}),
        ...(tuplet ? { tuplet } : {}), ...(writtenDuration ? { writtenDuration } : {}),
        ...(beams!==undefined?{beams:beams.map(mark=>({...mark}))}:{}) });
    }
    for (const { offset, symbol, estimated } of bar.chords) {
      chords.push({ beat:start + offset, symbol, ...(estimated ? { estimated:true } : {}) });
    }
    start += length;
  }
  const { key } = selected[0];
  const warnings = [...(edition.warnings ?? ['Melodie, ritme en maatindeling zijn gecontroleerd tegen deze exacte PDF. Het blad vermeldt geen tempo. Het oefentempo is ingesteld op 90 BPM.'])];
  if(referenceSourceSha256)warnings.push('De pagina’s van deze PDF zijn vergeleken met de eerder gecontroleerde bronuitgave. Het ingelezen bronbestand is bewaard.');
  if (chords.some(chord => chord.estimated)) warnings.push('Bij enkele gedrukte akkoorden is de telpositie benaderd. De namen volgen de bron.');
  const tempo = edition.practiceTempo ?? 90;
  const instrument = edition.instrument ?? 'other';
  return { ...score, title:edition.title, composer:edition.composer, formText:edition.formText,
    ...(edition.artist ? { artist:edition.artist } : {}),key,mode:'major',
    tempo,tempoMap:[{ beat:0,bpm:tempo }],measures,
    parts:[{ id:'reviewed-lead', name:'Melodie', instrument,key,mode:'major',clef:'G',
      ...(instrument === 'guitar' ? { tuning:[40,45,50,55,59,64],capo:0 } : {}),
      defaultNeckPosition:edition.defaultNeckPosition,notes,chords }],
    recognition:{ ...score.recognition, ...(referenceSourceSha256?{referenceSourceSha256}:{}),partial:false, reviewRequired:false, sourceVerified:true }, warnings };
}
