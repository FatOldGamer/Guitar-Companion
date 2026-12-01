import {parseHarmonyChord,parseSpelledPitch,pitchClassName,mod12,scaleFamily,fretboardPositions,spellDegree} from './harmony-theory.mjs';
import {generateHarmonyVoicings} from './harmony-voicings.mjs';

const EPS=1e-7;
const overlaps=(a,b)=>a.beat<b.beat+b.duration-EPS&&b.beat<a.beat+a.duration-EPS;
const validNote=n=>n&&!n.rest&&Number.isInteger(n.midi)&&Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>0;
const active=(notes,beat)=>notes.filter(n=>n.beat<=beat+EPS&&n.beat+n.duration>beat+EPS);
const bassOf=chord=>chord.bass??chord.root;
const keyName=key=>parseSpelledPitch(key||'C').name;

function pointNames(path,names=[]){
  return path.map((midi,i)=>{
    const name=names[i]??pitchClassName(midi),p=parseSpelledPitch(name);
    const reference=parseSpelledPitch(name+'4').midi,octave=4+(midi-reference)/12;
    return {midi,name,pitchName:name+octave,pitchClass:p.pitchClass};
  });
}

/** Rhythm is a proposed edit inside known score time. The final onset remains
 * the authored arrival; no extra beat or measure is added. */
function rhythm(start,landing,count,division,shape='late'){
  if(count<2||landing<=start||division<=0)return null;
  const slots=Math.floor((landing-start+EPS)/division);
  if(count-1>slots)return null;
  const offsets=shape==='late'?[0,...Array.from({length:count-2},(_,i)=>landing-start-division*(count-2-i)),landing-start]:
    Array.from({length:count},(_,i)=>i===count-1?landing-start:Math.floor(i*slots/(count-1))*division);
  if(offsets.some((n,i)=>i&&n<=offsets[i-1]+EPS))return null;
  return offsets.map(offset=>start+offset);
}

function limitedPaths(from,to,{classes,division,span,maxPaths=64,maxStep=2}={}){
  const direction=Math.sign(to-from);if(!direction)return {paths:[],truncated:false};
  if(Math.abs(to-from)>12)return {paths:[],truncated:false};
  const maxLength=Math.min(25,Math.floor((span+EPS)/division)+1),paths=[];let truncated=false;
  const visit=path=>{
    if(paths.length>=maxPaths){truncated=true;return;}
    const here=path.at(-1);
    if(here===to){paths.push(path);return;}
    if(path.length>=maxLength)return;
    for(let step=1;step<=maxStep;step++){
      const next=here+direction*step;
      if(direction>0?next>to:next<to)continue;
      if(classes&&!classes.has(mod12(next)))continue;
      visit([...path,next]);if(truncated)return;
    }
  };
  if(!classes||classes.has(mod12(from))&&classes.has(mod12(to)))visit([from]);
  return {paths,truncated};
}

function fixedNotes(notes,preserveMelody){
  if(!preserveMelody)return [];
  return notes.filter(n=>{
    if(!validNote(n))return false;
    // Only a labelled accompaniment bass may be replaced. An imported note
    // without a known role remains fixed rather than being guessed as bass.
    if(n.role!=='accompaniment')return true;
    const sounding=active(notes.filter(validNote),n.beat);
    return n.midi>Math.min(...sounding.map(other=>other.midi));
  });
}

function assignPath(points,{tuning,capo,maxFret,fixed,allowCrossing=false}){
  let beam=[{notes:[],cost:0}];
  for(const point of points){
    const held=fixed.filter(n=>overlaps(n,point));
    const choices=fretboardPositions(point.midi,{tuning,capo,maxFret}).filter(position=>{
      if(!allowCrossing&&held.some(n=>n.midi<position.midi))return false;
      // A repeated pitch on a held melody string is still a separate attack;
      // sharing that string would interrupt the fixed voice.
      if(held.some(n=>(n.string??n.str)===position.string))return false;
      const frets=[position.fret,...held.map(n=>n.fret)].filter(f=>Number.isFinite(f)&&f>0);
      return !frets.length||Math.max(...frets)-Math.min(...frets)<=4;
    });
    if(!choices.length)return null;
    const next=[];
    for(const prior of beam)for(const position of choices){
      const before=prior.notes.at(-1),cost=prior.cost+(before?Math.abs(position.fret-before.fret)+Math.abs(position.string-before.string)*.5:position.fret*.1);
      next.push({notes:[...prior.notes,{...point,...position,name:point.name,pitchName:point.pitchName,role:'harmony-connection',voice:'4',staff:1,source:'harmony-proposal',provenance:{kind:'proposal',method:'bounded-harmony-connection'}}],cost});
    }
    beam=next.sort((a,b)=>a.cost-b.cost).slice(0,32);
  }
  return beam[0]??null;
}

function scheduledPoints(path,onsets,stop,names){
  if(!onsets||onsets.length!==path.length)return null;
  const named=pointNames(path,names);
  const points=onsets.map((beat,i)=>({...named[i],beat,duration:(onsets[i+1]??stop)-beat}));
  return points.every(n=>Number.isFinite(n.duration)&&n.duration>EPS)?points:null;
}

function voicedHarmony(harmony,bassLine,{tuning,capo,maxFret,fixed}){
  const notes=[];let previous=[];
  for(const chord of harmony){
    const bass=bassLine.find(n=>Math.abs(n.beat-chord.beat)<EPS);if(!bass)return null;
    const held=fixed.filter(n=>overlaps(n,chord));
    const result=generateHarmonyVoicings({symbol:chord.symbol,tuning,capo,maxFret,family:'auto',bassMode:'root',previous,limit:512});
    let selected;
    for(const candidate of result.candidates){
      if(candidate.bass!==bass.midi)continue;
      let conflict=false;
      const sounding=candidate.notes.filter(position=>{
        const onString=held.filter(n=>(n.string??n.str)===position.string);
        if(onString.some(n=>n.midi!==position.midi)){conflict=true;return false;}
        // Let an identical held source note supply this tone without a new
        // attack. Its original duration and voice remain unchanged.
        return !onString.length;
      });
      const frets=[...sounding,...held].map(n=>n.physicalFret??n.fret).filter(f=>Number.isFinite(f)&&f>0);
      if(conflict||frets.length&&Math.max(...frets)-Math.min(...frets)>4)continue;
      if(!sounding.some(n=>n.midi===bass.midi))continue;
      selected=sounding;previous=candidate.notes;break;
    }
    if(!selected)return null;
    for(const n of selected)notes.push({...n,beat:chord.beat,duration:chord.duration,role:'harmony-connection',voice:n.midi===bass.midi?'4':'3',staff:1,pitchName:n.name,source:'harmony-proposal',provenance:{kind:'proposal',method:'harmonized-harmony-connection'}});
  }
  return notes;
}

const empty=(kind,reason,coverage={},original={notes:[],chords:[]})=>({candidates:[],reason,coverage:{kind,model:'bounded-generated-connections',...coverage},zeroVariant:{id:'original',label:'Origineel behouden',isProposal:false,...original}});

/** Families of guitar bass connections, with a stated finite search range.
 * Returned notes are additions/replacements proposed in absolute score time.
 * The caller decides whether to accept them and preserves the original.
 */
export function planHarmonyConnections({chords=[],notes=[],tuning=[40,45,50,55,59,64],capo=0,maxFret=24,kind='walkdown',key='C',keyMode='major',genre='any',division=.5,allowChromatic=true,preserveMelody=true,startBeat,endBeat,limit=16}={}){
  const original={notes:[],chords:structuredClone(chords)};
  if(!['walkdown','walkup','line-cliche','turnaround','target'].includes(kind))return empty(kind,'Kies een verbindingstype.',{},original);
  if(!Number.isFinite(division)||division<1/32||division>16)return empty(kind,'Kies een nootafstand van 1/32 tot 16 kwarttellen.',{},original);
  const selected=chords.filter(c=>Number.isFinite(c.beat)&&typeof c.symbol==='string').sort((a,b)=>a.beat-b.beat);
  if(!selected.length)return empty(kind,'Selecteer een passage met akkoorden.',{},original);
  if(selected.length>12)return empty(kind,'Selecteer voor één verbindingsvoorstel maximaal twaalf akkoordinzetten tegelijk.',{limit:'12-anchor-passage',complete:false},original);
  const parsed=selected.map(c=>parseHarmonyChord(c.symbol));
  if(parsed.some(c=>c.status!=='known'))return empty(kind,'Bepaal eerst de onbekende of nog onbepaalde akkoordbouw.',{},original);
  const first=selected[0],last=selected.at(-1),start=Number.isFinite(startBeat)?startBeat:first.beat;
  if(start>first.beat+EPS)return empty(kind,'Het vertrekakkoord valt buiten de gekozen passage.',{},original);
  const lastSourceNotes=active(notes.filter(validNote),last.beat);
  const lastDuration=Number.isFinite(last.duration)&&last.duration>0?last.duration:lastSourceNotes.length?Math.max(...lastSourceNotes.map(n=>n.beat+n.duration))-last.beat:null;
  const stop=Number.isFinite(endBeat)?endBeat:lastDuration?last.beat+lastDuration:null;
  if(stop===null||stop<=last.beat+EPS)return empty(kind,'De duur van de aankomst ontbreekt. Geef de passage een bekende eindtijd.',{missing:'arrival-duration'},original);
  if(first.beat<start-EPS||last.beat>=stop-EPS)return empty(kind,'Selecteer bestaande begin- en aankomstmomenten binnen de passage.',{},original);
  if(stop-start>128)return empty(kind,'Selecteer voor één verbindingsvoorstel een passage van maximaal 128 kwarttellen.',{limit:'128-quarter-beat-passage',complete:false},original);
  notes=notes.filter(n=>Number.isFinite(n?.beat)&&Number.isFinite(n?.duration)&&n.beat<stop-EPS&&n.beat+n.duration>start+EPS);
  original.notes=structuredClone(notes);
  let scale;
  try{scale=scaleFamily(keyName(key),keyMode);}catch{return empty(kind,'Kies een geldige toonsoort of modus.',{},original);}
  const keyClasses=new Set(scale.pitchClasses),fixed=fixedNotes(notes,preserveMelody),assumptions=[];
  if(fixed.some(n=>!Number.isInteger(n.string??n.str)))assumptions.push('Een deel van de vaste noten heeft geen bekende snaar; alle snaarconflicten zijn daardoor niet toetsbaar.');
  if(!preserveMelody)assumptions.push('De melodie is niet als vaste voorwaarde gebruikt.');
  assumptions.push('Gewone gefrette tonen; maximaal vier fretten spreiding tegenover bekende aangehouden noten.','De rangorde schat fret- en snaarbeweging; zij is geen universeel oordeel over speelgemak.');
  if(genre!=='any')assumptions.push('Genre beïnvloedt de rangorde; het bewijst geen repertoiregebonden stijlregel.');
  let positions;
  try{positions=fretboardPositions(undefined,{tuning,capo,maxFret});}catch(e){return empty(kind,e.message,{},original);}
  const fromClasses=parsed.map(bassOf),rangeLow=Math.min(...positions.map(p=>p.midi)),rangeHigh=Math.max(...positions.map(p=>p.midi));
  const atStart=active(notes.filter(validNote),first.beat),existingBass=atStart.length?Math.min(...atStart.map(n=>n.midi)):null;
  const sourceStarts=positions.filter(p=>p.pitchClass===fromClasses[0]&&p.midi<=Math.min(64,rangeHigh)).map(p=>p.midi);
  const starts=[...new Set(sourceStarts)].sort((a,b)=>existingBass===null?a-b:Math.abs(a-existingBass)-Math.abs(b-existingBass)).slice(0,8);
  const proposals=[],seen=new Set(),attempted=new Set();let examined=0,discardedConflicts=0,truncated=false;
  const maxCandidates=Math.max(1,Math.min(48,limit)),coverage={kind,model:'bounded-generated-connections',description:'Begrensde toonpaden en snaarroutes binnen de gekozen passage.',bounds:{maxSemitoneSpan:12,maxStep:2,maxPitchPaths:64,maxAnchorCombinations:32,maxAnchors:12,maxQuarterBeats:128,positionBeam:32,maxCandidates},examined:0,discardedConflicts:0,truncated:false,complete:false};
  const add=(path,onsets,{label,explanation,harmony,names,variant='route',newHarmony=false,extraAssumptions=[]}={})=>{
    examined++;
    if(!allowChromatic&&path.some(midi=>!keyClasses.has(mod12(midi))))return;
    const points=scheduledPoints(path,onsets,stop,names);
    if(!points||points.some(n=>n.beat<start-EPS||n.beat+n.duration>stop+EPS))return;
    const signature=points.map(n=>`${n.beat}:${n.midi}`).join('|')+'|'+(harmony??[]).map(c=>c.symbol).join('|');
    if(attempted.has(signature))return;attempted.add(signature);
    const kept=newHarmony?(preserveMelody?notes.filter(n=>validNote(n)&&n.role!=='accompaniment'):[]):fixed;
    const assigned=assignPath(points,{tuning,capo,maxFret,fixed:kept});if(!assigned){discardedConflicts++;return;}
    if(seen.has(signature))return;seen.add(signature);
    const chromatic=path.some(midi=>!keyClasses.has(mod12(midi))),genreWeight=['classical','acoustic'].includes(genre)?(chromatic?4:0):genre==='jazz'||genre==='blues'?(chromatic?0:1):0;
    let realized=assigned.notes;
    if(newHarmony){
      realized=voicedHarmony(harmony,assigned.notes,{tuning,capo,maxFret,fixed:kept});
      if(!realized){discardedConflicts++;return;}
    }
    proposals.push({id:`${kind}:${variant}:${signature}`,kind,label,notes:realized,bassLine:assigned.notes,...(harmony?{chords:harmony}:{}),newHarmony,
      range:{startBeat:start,endBeat:stop},replaceBassRange:{startBeat:first.beat,endBeat:stop,role:'accompaniment'},
      ...(newHarmony?{replaceHarmonyRange:{startBeat:first.beat,endBeat:stop,role:'accompaniment'}}:{}),
      explanation,assumptions:[...assumptions,...extraAssumptions],rank:assigned.cost+genreWeight,
      preserves:{scoreLength:true,arrivalBeat:true,melody:preserveMelody},source:'proposal'});
  };

  if(['walkdown','walkup'].includes(kind)){
    if(selected.length<2)return empty(kind,'Selecteer een vertrekakkoord en een later aankomstakkoord.',coverage,original);
    const direction=kind==='walkdown'?-1:1;
    // Every authored intermediate chord is an anchor. A route may change the
    // bass between anchors, never skip an existing harmonic boundary.
    for(const begin of starts){
      let combinations=[{path:[begin],onsets:[first.beat]}];
      for(let i=0;i<selected.length-1;i++){
        const next=[];
        for(const current of combinations){
          const from=current.path.at(-1),target=Array.from({length:13},(_,d)=>from+direction*d).find((midi,d)=>d>0&&mod12(midi)===fromClasses[i+1]);
          if(target===undefined||target<rangeLow||target>rangeHigh)continue;
          const span=selected[i+1].beat-selected[i].beat;
          const generated=limitedPaths(from,target,{classes:allowChromatic?null:keyClasses,division,span,maxPaths:64});truncated||=generated.truncated;
          for(const path of generated.paths)for(const shape of ['late','even']){
            const onsets=rhythm(selected[i].beat,selected[i+1].beat,path.length,division,shape);if(!onsets)continue;
            next.push({path:[...current.path.slice(0,-1),...path],onsets:[...current.onsets.slice(0,-1),...onsets]});
          }
        }
        if(next.length>32)truncated=true;
        combinations=next.slice(0,32);if(!combinations.length)break;
      }
      for(const route of combinations)add(route.path,route.onsets,{label:kind==='walkdown'?'Dalende baslijn':'Stijgende baslijn',explanation:'De bas verbindt de gekozen akkoorden en bereikt ieder volgend akkoord op zijn bestaande inzet. De bovenbouw is niet opnieuw geharmoniseerd.',extraAssumptions:['Chromatische basnoten kunnen tijdelijk een nieuwe samenklank onder de bestaande bovenstemmen geven.'],variant:'anchors'});
    }
  }else if(kind==='target'){
    if(selected.length<2)return empty(kind,'Selecteer een vertrek en een later doelakkoord.',coverage,original);
    for(const begin of starts){
      const targets=positions.filter(p=>p.pitchClass===fromClasses.at(-1)&&Math.abs(p.midi-begin)<=12).map(p=>p.midi);
      for(const target of new Set(targets))for(const step of [-2,-1,1,2]){
        const approach=target+step;if(approach<rangeLow||approach>rangeHigh)continue;
        const path=[begin,approach,target],onsets=rhythm(first.beat,last.beat,3,division,'late');
        add(path,onsets,{label:Math.abs(step)===1?'Chromatische doeltoonbenadering':'Doeltoon via een hele toon',explanation:'Een korte benadering bereikt de bastoon van het laatste akkoord op de bestaande inzet.',variant:'target-'+step});
      }
    }
  }else if(kind==='line-cliche'){
    const chord=parsed[0];
    if(!chord.degrees.some(d=>d.degree===3&&d.alter===-1)||chord.degrees.some(d=>d.degree===5&&d.alter!==0)||chord.bass!==null&&chord.bass!==chord.root)return empty(kind,'Deze familie begint op de grondtoon van een mineurdrieklank met reine kwint.',coverage,original);
    const segmentEnd=selected[1]?.beat??stop,spacing=(segmentEnd-first.beat)/4;
    if(spacing<division-EPS)return empty(kind,'De gekozen mineurklank biedt te weinig tijd voor vier lijnnoten.',coverage,original);
    for(const begin of starts){
      const path=[begin,begin-1,begin-2,begin-3],onsets=[0,1,2,3].map(i=>first.beat+i*spacing);
      const names=[chord.rootName,spellDegree(chord.rootName,'7').name,spellDegree(chord.rootName,'b7').name,spellDegree(chord.rootName,'6').name];
      const harmony=[chord.rootName+'m',chord.rootName+'m(maj7)/'+names[1],chord.rootName+'m7/'+names[2],chord.rootName+'m6/'+names[3]].map((symbol,i)=>({symbol,beat:onsets[i],duration:spacing,source:'harmony-proposal'}));
      for(let i=1;i<selected.length;i++){
        const target=positions.filter(p=>p.pitchClass===fromClasses[i]).map(p=>p.midi).sort((a,b)=>Math.abs(a-path.at(-1))-Math.abs(b-path.at(-1)))[0];
        if(target===undefined)break;path.push(target);onsets.push(selected[i].beat);names.push(parsed[i].bassName??parsed[i].rootName);
        harmony.push({...selected[i],duration:(selected[i+1]?.beat??stop)-selected[i].beat,source:'harmony-proposal'});
      }
      if(path.length!==4+selected.length-1)continue;
      add(path,onsets,{label:'Mineurlijn · 1–7–b7–6',explanation:'De dalende lijn maakt de kleuren mineur, mineur-majeur 7, mineur 7 en mineur 6. Dit voorstel verandert de harmonie expliciet.',harmony,names,newHarmony:true,variant:'minor-line',extraAssumptions:['De bestaande melodie blijft vast; nieuwe akkoordkleuren kunnen de spanning daarvan veranderen.']});
    }
  }else if(kind==='turnaround'){
    const target=parsed.at(-1),minor=target.degrees.some(d=>d.degree===3&&d.alter===-1),tonic=target.rootName;
    if(selected.length<2||parsed[0].root!==target.root)return empty(kind,'Selecteer een tonica als vertrek én aankomst om een volledige turnaround te passen.',coverage,original);
    const onsets=rhythm(first.beat,last.beat,5,division,'even');
    if(!onsets)return empty(kind,'Er is te weinig tijd voor de vier voorbereidingen en de aankomst.',coverage,original);
    const degree=(d,suffix='')=>spellDegree(tonic,d).name+suffix;
    const symbols=minor?[tonic+'m',degree('b6'),degree('2','m7b5'),degree('5','7'),tonic+'m']:[tonic,degree('6','m7'),degree('2','m7'),degree('5','7'),tonic];
    for(const begin of starts){
      const path=[begin];
      for(const symbol of symbols.slice(1)){
        const root=parseHarmonyChord(symbol).root,available=[...new Set(positions.filter(p=>p.pitchClass===root).map(p=>p.midi))];
        const previous=path.at(-1),next=available.filter(m=>m<=Math.min(64,rangeHigh)).sort((a,b)=>Math.abs(a-previous)-Math.abs(b-previous)||a-b)[0];
        if(next===undefined)break;path.push(next);
      }
      if(path.length!==5)continue;
      const harmony=symbols.map((symbol,i)=>({symbol,beat:onsets[i],duration:(onsets[i+1]??stop)-onsets[i],source:'harmony-proposal'}));
      add(path,onsets,{label:minor?'Mineurturnaround · i–VI–iiø–V–i':'Turnaround · I–vi–ii–V–I',explanation:'Deze volledige akkoordroute past tussen de gekozen vertrek- en aankomsttijd. Alle tussenakkoorden zijn een expliciete herharmonisatie.',harmony,newHarmony:true,variant:'tonic-turnaround'});
    }
  }
  proposals.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
  if(proposals.length>maxCandidates)truncated=true;
  Object.assign(coverage,{examined,discardedConflicts,truncated,complete:false,pitchSearchComplete:!truncated,meaning:'De toonpaden en snaartoewijzingen zijn begrensd; de snaarroute gebruikt een zoekbundel van 32. Geen resultaat is geen bewijs dat er muzikaal geen andere oplossing bestaat.'});
  return {candidates:proposals.slice(0,maxCandidates),reason:proposals.length?'':'Geen variant gevonden binnen dit toon-, tijd- en snaarbereik.',coverage,zeroVariant:{id:'original',label:'Origineel behouden',isProposal:false,...original}};
}
