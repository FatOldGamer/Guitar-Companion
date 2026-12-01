import {dynamicVelocity,midiVelocity,performedNoteExpression} from './note-expression.mjs';
import {tempoSeconds} from './tempo-model.mjs';

const clip=(value,min,max)=>Math.max(min,Math.min(max,value));
const smooth=value=>{const t=clip(value,0,1);return t*t*(3-2*t);};
const lerp=(from,to,t)=>from+(to-from)*t;
const epsilon=1e-6;
const muted=new Map([['palm-mute',37],['muted',34],['dead-note',27],['dead-slap',36]]);
const harmonics=new Map([
  ['natural-harmonic',.72],['artificial-harmonic',.74],['pinch-harmonic',.9],
  ['tapped-harmonic',.82],['semi-harmonic',.89],
]);

const staffOf=(part,staff)=>`${part??''}\0${staff??1}`;
const hairpinEnd=(mark,from)=>dynamicVelocity(mark.toDynamic)??clip(from+(mark.kind==='crescendo'?31:-31),1,127);

export function applyPracticeHairpins(notes,bars,writtenTracks=[]) {
  const initialBeat=bars[0]?.start??0,inherited=new Map();
  if(initialBeat>0){
    for(const {id,notes:source} of writtenTracks){
      const markings=source.filter(note=>note.beat<initialBeat&&
        (note.expression?.hairpin||note.expression?.dynamic)).sort((a,b)=>a.beat-b.beat);
      for(const note of markings){
        const idKey=staffOf(id,note.staff),mark=note.expression?.hairpin;
        const length=mark?.beats??note.duration,end=note.beat+length;
        if(!mark||end<=initialBeat){inherited.delete(idKey);continue;}
        const base=midiVelocity(performedNoteExpression(note).velocity??88),to=hairpinEnd(mark,base);
        inherited.set(idKey,{beats:end-initialBeat,from:lerp(base,to,(initialBeat-note.beat)/length),to});
      }
    }
  }
  if(!inherited.size&&!notes.some(note=>note.expression?.hairpin||
    note.expression?.articulations?.some(mark=>mark==='breath'||mark==='caesura')))return notes;
  const byNote=new Map();
  const nextWritten=bars.map((bar,index)=>{
    const next=bars[index+1];
    return next&&next.loop===bar.loop&&Math.abs(next.start-(bar.start+bar.length))<epsilon;
  });
  const at=(bar,beat)=>bar.time+tempoSeconds(bar.changes,0,clip(beat,0,bar.length));
  const endAt=(visit,beats)=>{
    while(beats>bars[visit].length&&nextWritten[visit]){
      beats-=bars[visit].length;
      visit++;
    }
    return at(bars[visit],beats);
  };
  const spans=Map.groupBy(notes,note=>staffOf(note.partId,note.staff));
  for(const [id,group] of spans){
    const resume=visit=>{
      const rule=inherited.get(id),bar=bars[visit];
      return rule&&bar.start===initialBeat?{start:bar.time,end:endAt(visit,rule.beats),from:rule.from,to:rule.to,inherited:true}:undefined;
    };
    let visit=0,hairpin=resume(0);
    for(const note of group.toSorted((a,b)=>a.time-b.time)){
      while(visit+1<bars.length&&note.time>=bars[visit+1].time-epsilon){
        if(!nextWritten[visit])hairpin=resume(visit+1);
        visit++;
      }
      if(hairpin&&note.time>hairpin.end+epsilon)hairpin=undefined;
      const start=note.time,expression=note.expression,mark=expression?.hairpin;
      if(mark){
        const left=mark.beats??note.writtenDuration;
        let end=start+note.duration;
        if(Number.isFinite(left)&&left>0&&bars[visit])end=endAt(visit,left+note.beat);
        const from=clip(midiVelocity(note.velocity??88),1,127);
        const to=hairpinEnd(mark,from);
        hairpin=end>start+epsilon?{start,end,from,to}:undefined;
      }else if(expression?.dynamic&&hairpin&&(hairpin.inherited||start>hairpin.start+epsilon)){
        hairpin=undefined;
      }
      let duration=note.duration;
      if(expression?.articulations?.includes('breath'))duration-=Math.min(.075,duration*.29);
      if(expression?.articulations?.includes('caesura'))duration-=Math.min(.16,duration*.46);
      if(!hairpin){
        if(duration!==note.duration)byNote.set(note,{...note,duration});
        continue;
      }
      const value=time=>lerp(hairpin.from,hairpin.to,clip((time-hairpin.start)/(hairpin.end-hairpin.start),0,1));
      const from=value(start),to=value(start+duration),velocity=Math.max(from,to);
      const gainFrom=(from/velocity)**1.7,gainTo=(to/velocity)**1.7;
      const travel=clip(hairpin.end-start,0,duration);
      byNote.set(note,{...note,duration,velocity:velocity/127,
        ...(Math.abs(gainTo-gainFrom)>.012&&travel>epsilon?{practiceGain:{from:gainFrom,to:gainTo,seconds:travel}}:{})});
    }
  }
  return byNote.size?notes.map(note=>byNote.get(note)??note):notes;
}

function adjacent(a,b) {
  return a&&b&&a.loop===b.loop&&b.measure>=a.measure&&b.measure<=a.measure+1&&
    (a.measure!==b.measure||b.beat>a.beat)&&b.time>a.time+epsilon&&b.time<=a.time+a.duration+.065;
}

function pitchMove(expression) {
  const move=expression?.whammy??expression?.bend;
  return move&&expression.techniques?.includes('release')?{...move,release:true}:move;
}

function descriptor(note,previous,next) {
  const {expression}=note;
  const previousSlide=previous?.expression?.techniques?.includes('legato-slide');
  if(!expression&&!note.practiceGain&&!previousSlide)return undefined;
  const techniques=expression?.techniques??[],articulations=expression?.articulations??[];
  const type=mark=>techniques.includes(mark),art=mark=>articulations.includes(mark);
  const move=pitchMove(expression);
  const delta=note.midi-(previous?.midi??note.midi);
  let entry=type('slide-in-above')||art('plop')?2:type('slide-in-below')||art('scoop')?-2:0;
  let exit=type('slide-out-up')||art('doit')?3:type('slide-out-down')||art('falloff')?-3:0;
  if((type('slide')||type('shift-slide')||type('legato-slide'))&&adjacent(note,next))exit=clip(next.midi-note.midi,-12,12);
  const pull=type('pull-off'),hammer=type('hammer-on');
  const legato=adjacent(previous,note)&&Math.abs(previous.time+previous.duration-note.time)<.024&&
    previousSlide;
  if(!entry&&adjacent(previous,note)&&((hammer&&delta>0)||(pull&&delta<0)))entry=clip(-delta*.36,-.8,.8);
  if(!entry&&!move&&type('release')&&adjacent(previous,note)){
    const priorMove=pitchMove(previous.expression);
    if(priorMove&&!priorMove.release)entry=priorMove.semitones;
  }
  const wide=type('wide-vibrato'),vibrato=wide||type('vibrato');
  const fadeIn=type('fade-in'),fadeOut=type('fade-out'),swell=type('volume-swell'),feedback=type('feedback');
  const softAccent=['fp','sfp','sfpp','sfzp'].includes(expression?.dynamic);
  const damp=techniques.filter(mark=>muted.has(mark)).map(mark=>muted.get(mark));
  const harmonic=techniques.find(mark=>harmonics.has(mark));
  const scrape=type('pick-scrape'),attack=type('tap')||type('pop')||type('slap')||hammer||pull;
  const gain=fadeIn||fadeOut||swell||feedback||softAccent||harmonic||attack||legato||scrape||note.practiceGain;
  // A ringing string may overlap a unison on another string. Use its own
  // MIDI channel so the sampler can release either voice independently.
  return entry||exit||move?.semitones||vibrato||damp.length||gain||note.letRing?{
    entry,exit,move,vibrato,wide,fadeIn,fadeOut,swell,feedback,softAccent,damp,
    harmonic,attack,hammer,pull,legato,scrape,practiceGain:note.practiceGain,
  }:undefined;
}

export function practiceToneEffects(notes) {
  const effects=new WeakMap();
  const voices=Map.groupBy(notes,note=>`${note.partId??''}\0${note.staff??1}\0${note.voice??1}\0${note.string??''}`);
  for(const line of voices.values()){
    if(!line.some(note=>note.expression||note.practiceGain))continue;
    line.sort((a,b)=>a.time-b.time);
    for(const [index,note] of line.entries()){
      const effect=descriptor(note,line[index-1],line[index+1]);
      if(effect)effects.set(note,effect);
    }
  }
  return effects;
}

export const EFFECT_WHEEL_RANGE=12;
const wheel=semitones=>clip(8192+Math.round(semitones*8192/EFFECT_WHEEL_RANGE),0,16383);

export function practiceToneAutomation(effect,duration,{recordedVibrato=false,percussion=false,effectOffset=0,effectDuration=duration}={}) {
  const {move,entry,exit,wide,vibrato,fadeIn,fadeOut,swell,feedback,softAccent,
    damp,harmonic,attack,hammer,pull,legato,scrape,practiceGain}=effect;
  const addedVibrato=vibrato&&(!recordedVibrato||wide);
  const bending=!percussion&&Boolean(entry||exit||move?.semitones||addedVibrato);
  const gain=Boolean(fadeIn||fadeOut||swell||feedback||softAccent||harmonic||attack||legato||scrape||practiceGain);
  const filter=damp.length?Math.min(...damp):scrape?38:feedback?51:harmonic?60:hammer||pull?55:64;
  const count=bending||gain?Math.max(1,Math.min(640,Math.ceil(duration/.011))):1;
  const events=[];
  let pitch,volume;
  for(let index=0;index<count;index++){
    const time=index*duration/count,phase=clip(effectOffset+time,0,effectDuration),progress=phase/effectDuration;
    const bend=(move?.semitones??0)*smooth(progress/.48)*(move?.release?1-smooth((progress-.62)/.35):1);
    const enter=entry*(1-smooth(phase/Math.min(.075,effectDuration*.35)));
    const leaveLength=Math.min(.17,effectDuration*.43);
    const leave=exit*smooth((phase-effectDuration+leaveLength)/leaveLength);
    const mod=addedVibrato?(wide?.60:.28)*smooth(phase/.065)*Math.sin(phase*2*Math.PI*(wide?5.8:5.15)):0;
    const pitchValue=bending?wheel(bend+enter+leave+mod):8192;
    let amplitude=1;
    if(practiceGain)amplitude*=lerp(practiceGain.from,practiceGain.to,clip(phase/practiceGain.seconds,0,1));
    if(fadeIn)amplitude*=lerp(.02,1,smooth(progress/.85));
    if(fadeOut)amplitude*=lerp(1,.02,smooth(progress/.95));
    if(swell)amplitude*=.12+.88*Math.sin(Math.PI*progress)**2;
    if(feedback)amplitude*=lerp(.28,1,smooth(progress/.85));
    if(softAccent)amplitude*=lerp(1,.35,smooth(phase/.12));
    if(harmonic)amplitude*=harmonics.get(harmonic);
    if(legato)amplitude*=lerp(.02,1,smooth(time/.023));
    if(hammer||pull)amplitude*=lerp(.53,.8,smooth(time/.04));
    else if(attack)amplitude*=lerp(1,.62,smooth(time/.065));
    if(scrape)amplitude*=.5;
    const volumeValue=clip(Math.round(127*Math.sqrt(amplitude)),0,127);
    if(index===0||pitchValue!==pitch||volumeValue!==volume){
      events.push({time,...(index===0||pitchValue!==pitch?{pitch:pitchValue}:{}),
        ...(index===0||volumeValue!==volume?{volume:volumeValue}:{})});
      pitch=pitchValue;volume=volumeValue;
    }
  }
  return {filter,events};
}
