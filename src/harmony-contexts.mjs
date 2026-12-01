const EPS=1e-7;
const pitch=value=>value===null||Number.isInteger(value)&&value>=0&&value<=127;
const voicingTypes=['any','close','spread','drop2','drop3'];
const owns=(row,key,test)=>!Object.hasOwn(row,key)||test(row[key]);

/** Explicit playing assumptions belong to the chosen chord interpretation,
 * not to a fabricated bass part or an inferred source fact. */
export function validHarmonyContexts(value){
  return Array.isArray(value)&&value.length<=5000&&new Set(value.map(row=>row?.beat)).size===value.length&&value.every(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
    Number.isFinite(row.beat)&&row.beat>=0&&row.beat<=50000&&typeof row.symbol==='string'&&row.symbol.length>0&&row.symbol.length<=1000&&
    owns(row,'externalBass',pitch)&&owns(row,'melody',pitch)&&
    ['rootless','strictTones','exact'].every(key=>owns(row,key,value=>typeof value==='boolean'))&&
    owns(row,'voicingType',value=>voicingTypes.includes(value))&&owns(row,'genre',value=>typeof value==='string'&&value.length<=80));
}

export function harmonyContextsForVoicings(settings,request,chords){
  const beats=new Set(request.rows.map(row=>row.beat)),options=request.voicingOptions??{};
  const externalBass=options.externalBass??null,melody=(options.fixedMelody!==undefined?options.fixedMelody:options.melody)??null;
  const context={externalBass,melody,rootless:options.rootless??false,voicingType:options.voicingType??'any',genre:options.genre??'any',strictTones:options.strictTones??false,exact:options.exact??false};
  const rows=structuredClone((settings.harmonyContexts??[]).filter(row=>!beats.has(row.beat)));
  for(const beat of beats){
    const chord=chords.find(row=>Math.abs(row.beat-beat)<EPS);
    if(!chord)throw Error('De greepaanname verwijst niet naar een bestaande akkoordinzet.');
    rows.push({beat,symbol:chord.symbol,...context});
  }
  if(!validHarmonyContexts(rows))throw Error('De aannamen bij deze greep zijn ongeldig.');
  return rows.sort((a,b)=>a.beat-b.beat);
}
