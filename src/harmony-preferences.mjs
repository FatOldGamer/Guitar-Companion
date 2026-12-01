/** Local chord preferences share one cascade in the editor, arrangement and previews. */
export const preferenceFields=Object.freeze(['family','inversions','neckPosition']);
export const preferenceDefaults=Object.freeze({family:'auto',inversions:false,neckPosition:'auto'});
const EPS=1e-7;
const hasValue=(row,field)=>row?.[field]!==undefined&&row[field]!==null&&row[field]!=='';
const matches=(row,beat)=>Number.isFinite(beat)&&row.startBeat<=beat+EPS&&row.endBeat>=beat-EPS;
const isPointAt=(row,beat)=>row.startBeat===row.endBeat&&Math.abs(row.startBeat-beat)<EPS;

function basePreferences(settings){
  const result={...preferenceDefaults};
  for(const field of preferenceFields)if(hasValue(settings,field))result[field]=settings[field];
  return result;
}
function localRows(chordOrOverride,overrides){
  return Number.isFinite(chordOrOverride?.beat)?overrides.filter(row=>matches(row,chordOrOverride.beat)):[chordOrOverride??{}];
}
function resolved(settings,chordOrOverride,overrides){
  const base=basePreferences(settings),values={...base},inherited=Object.fromEntries(preferenceFields.map(field=>[field,true]));
  for(const row of localRows(chordOrOverride,overrides))for(const field of preferenceFields){
    // An explicit inherit marker goes back to the current global preference,
    // never to a previously matching range or a snapshot of its old value.
    if(row.inherit?.includes(field)){values[field]=base[field];inherited[field]=true;}
    else if(hasValue(row,field)){values[field]=row[field];inherited[field]=false;}
  }
  return {values,inherited};
}

/** Missing fields inherit; local auto is a choice, while inherit cancels older local rules. */
export function effectiveChordPreferences(settings={},chordOrOverride,overrides=settings.harmonyOverrides??[]){
  return resolved(settings,chordOrOverride,overrides).values;
}
export function mixedChordPreferences(settings={},chords=[],overrides=settings.harmonyOverrides??[]){
  const effective=chords.map(chord=>resolved(settings,chord,overrides)),result={count:chords.length,inherited:{}};
  for(const field of preferenceFields){
    const values=[...new Set(effective.map(row=>row.values[field]))];
    result[field]=values.length>1?'mixed':values[0]??basePreferences(settings)[field];
    result.inherited[field]=effective.every(row=>row.inherited[field]);
  }
  return result;
}

/** Point rules override the selected attacks without splitting or rounding existing ranges. */
export function updateChordPreferences(overrides=[],beats=[],patch={}){
  const selected=[...new Set(beats)];
  if(selected.some(beat=>!Number.isFinite(beat)||beat<0))throw Error('Kies bestaande akkoorden.');
  const result=overrides.filter(row=>!selected.some(beat=>isPointAt(row,beat)))
    .map(row=>({...row,...(Array.isArray(row.inherit)?{inherit:[...row.inherit]}:{})}));
  for(const beat of selected){
    const previous={};
    for(const row of overrides.filter(row=>isPointAt(row,beat)))for(const field of preferenceFields){
      if(row.inherit?.includes(field))previous[field]=null;
      else if(hasValue(row,field))previous[field]=row[field];
    }
    const next={startBeat:beat,endBeat:beat},inherit=[];
    for(const field of preferenceFields){
      if(!Object.hasOwn(patch,field)&&!Object.hasOwn(previous,field))continue;
      const value=Object.hasOwn(patch,field)?patch[field]:previous[field];
      if(value===undefined||value===null||value==='')inherit.push(field);
      else next[field]=value;
    }
    if(inherit.length)next.inherit=inherit;
    if(inherit.length||preferenceFields.some(field=>Object.hasOwn(next,field)))result.push(next);
  }
  return result;
}

