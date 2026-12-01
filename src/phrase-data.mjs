export function validatePhraseData(note,measureCount=1500){
  if(Object.hasOwn(note,'playbackMuted')&&typeof note.playbackMuted!=='boolean')throw new Error('De bron bevat een ongeldige speelstatus voor een referentienoot.');
  if(Object.hasOwn(note,'omitOnFinalPass')&&typeof note.omitOnFinalPass!=='boolean')throw new Error('De bron bevat een ongeldige speelstatus voor de laatste herhaling.');
  if(Object.hasOwn(note,'slurs')&&(!Array.isArray(note.slurs)||note.slurs.length>12||
    note.slurs.some(mark=>!mark||!Number.isInteger(mark.number)||mark.number<1||mark.number>6||!['start','stop'].includes(mark.type))||
    new Set(note.slurs.map(mark=>`${mark.number}:${mark.type}`)).size!==note.slurs.length))throw new Error('De bron bevat een ongeldige fraseringsboog.');
  if(Object.hasOwn(note,'openTieStart')&&typeof note.openTieStart!=='boolean')throw new Error('De bron bevat een ongeldige open bindboog.');
  if(Object.hasOwn(note,'repeatTieTo')&&(!Number.isInteger(note.repeatTieTo)||note.repeatTieTo<1||note.repeatTieTo>measureCount))throw new Error('Het herhalingsdoel van een bindboog moet een bestaande bronmaat zijn.');
  return note;
}
