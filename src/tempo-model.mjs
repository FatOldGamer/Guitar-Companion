const EPS=1e-7;
const validTransition=value=>value===undefined||value==='step'||value==='linear';
const mark=(beat,bpm,transition,extra={})=>({beat,bpm,...(transition===undefined?{}:{transition}),...extra});

/** A point's transition describes the interval FROM its preceding point TO
 * this point. Missing/step means an immediate change at this point; linear
 * means BPM (not seconds per beat) changes linearly over written quarter beats.
 * Optional beforeBpm is the incoming linear endpoint immediately before this
 * beat; bpm is the value from this beat onward. This retains exact ramp cuts
 * with an instantaneous jump after a removed or reordered source interval. */
export function scoreTempoPoints(score) {
  if(!Number.isFinite(score?.tempo)||score.tempo<=0)throw new Error('De partij heeft geen geldig begintempo.');
  const points=new Map([[0,{beat:0,bpm:score.tempo}]]);
  if(!Array.isArray(score.tempoMap??[]))throw new Error('De tempowisselingen van de bron zijn ongeldig.');
  for(const row of score.tempoMap??[]) {
    if(!row||!Number.isFinite(row.beat)||row.beat<0||!Number.isFinite(row.bpm)||row.bpm<=0||!validTransition(row.transition)||
      row.beforeBpm!==undefined&&(!Number.isFinite(row.beforeBpm)||row.beforeBpm<=0||row.transition!=='linear'))
      throw new Error('Een bronwisseling heeft geen geldige positie, overgang of tempo.');
    points.set(row.beat,mark(row.beat,row.bpm,row.transition,row.beforeBpm===undefined?{}:{beforeBpm:row.beforeBpm}));
  }
  return [...points.values()].sort((a,b)=>a.beat-b.beat);
}

function pointIndex(points,beat) {
  let low=0,high=points.length-1;
  while(low<high){const middle=(low+high+1)>>1;if(points[middle].beat<=beat)low=middle;else high=middle-1;}
  return low;
}

export function tempoAt(points,beat) {
  if(!points?.length||!Number.isFinite(beat)||beat<0)throw new Error('De positie voor het tempo is ongeldig.');
  const index=pointIndex(points,beat),start=points[index],end=points[index+1];
  if(end?.transition==='linear'&&beat>start.beat&&beat<end.beat)
    return start.bpm+((end.beforeBpm??end.bpm)-start.bpm)*(beat-start.beat)/(end.beat-start.beat);
  return start.bpm;
}

function slopeAt(points,index) {
  const start=points[index],end=points[index+1];
  return end?.transition==='linear'?((end.beforeBpm??end.bpm)-start.bpm)/(end.beat-start.beat):0;
}

function segmentSeconds(bpm,slope,beats) {
  return Math.abs(slope)<1e-12?beats*60/bpm:60/slope*Math.log1p(slope*beats/bpm);
}

/** Exact integral of 60/BPM over quarter beats, including descending ramps.
 * Reversed bounds return the negative duration. */
export function tempoSeconds(points,from,to) {
  if(!points?.length||![from,to].every(value=>Number.isFinite(value)&&value>=0))throw new Error('Het tempobereik is ongeldig.');
  if(to<from)return -tempoSeconds(points,to,from);
  let beat=from,time=0,index=pointIndex(points,from);
  while(beat<to) {
    const end=Math.min(to,points[index+1]?.beat??to),slope=slopeAt(points,index);
    const bpm=points[index].bpm+slope*(beat-points[index].beat);
    time+=segmentSeconds(bpm,slope,end-beat);
    beat=end;index++;
  }
  return time;
}

/** Inverse of tempoSeconds; used by the playback cursor, not an approximation. */
export function tempoBeatAtSeconds(points,from,seconds) {
  if(!points?.length||!Number.isFinite(from)||from<0||!Number.isFinite(seconds)||seconds<0)throw new Error('De tijdpositie is ongeldig.');
  let beat=from,remaining=seconds,index=pointIndex(points,from);
  while(true) {
    const next=points[index+1],slope=slopeAt(points,index);
    const bpm=points[index].bpm+slope*(beat-points[index].beat);
    const available=next?segmentSeconds(bpm,slope,next.beat-beat):Infinity;
    if(remaining<=available||!next)return beat+(Math.abs(slope)<1e-12?remaining*bpm/60:bpm/slope*Math.expm1(remaining*slope/60));
    remaining-=available;beat=next.beat;index++;
  }
}

/** Source and user BPM values stay unscaled in the saved project. Percentage
 * scales the complete resulting curve, including absolute user tempo edits. */
export function practiceTempoPoints(score,{measures=score.measures,firstMeasure=1,bpm,tempoPercent=100,tempoEdits=[]}={}) {
  const source=scoreTempoPoints(score),initialBeat=measures?.[firstMeasure-1]?.start;
  if(!Number.isFinite(initialBeat))throw new Error('Kies een bestaande beginmaat voor het tempo.');
  const initialTempo=tempoAt(source,initialBeat),baseBpm=bpm??initialTempo;
  if(!Number.isFinite(baseBpm)||baseBpm<=0||bpm!==undefined&&(baseBpm<15||baseBpm>1000))throw new Error('Kies een oefentempo tussen 15 en 1.000 BPM.');
  if(!Number.isFinite(tempoPercent)||tempoPercent<20||tempoPercent>200)throw new Error('Kies een oefensnelheid tussen 20 en 200 procent.');
  if(!Array.isArray(tempoEdits)||tempoEdits.length>64)throw new Error('Kies maximaal 64 eigen tempowisselingen.');
  const factor=tempoPercent/100,scale=baseBpm/initialTempo*factor;
  const changed=new Map(source.map(row=>[row.beat,{...row,bpm:row.bpm*scale,...(row.beforeBpm===undefined?{}:{beforeBpm:row.beforeBpm*scale}),kind:'source'}]));
  const activeIndex=pointIndex(source,initialBeat),exact=source[activeIndex].beat===initialBeat;
  const initialTransition=exact?source[activeIndex].transition:source[activeIndex+1]?.transition==='linear'?'linear':undefined;
  changed.set(initialBeat,mark(initialBeat,baseBpm*factor,initialTransition,{kind:'start',...(exact&&source[activeIndex].beforeBpm!==undefined?{beforeBpm:source[activeIndex].beforeBpm*scale}:{})}));
  const visited=new Set();
  for(const row of tempoEdits) {
    if(!row||!Number.isInteger(row.measure)||!measures[row.measure-1]||visited.has(row.measure)||!Number.isFinite(row.bpm)||row.bpm<15||row.bpm>1000||!validTransition(row.transition)||row.beforeBpm!==undefined&&(!Number.isFinite(row.beforeBpm)||row.beforeBpm<15||row.beforeBpm>1000||row.transition!=='linear'))
      throw new Error('Kies voor elke tempowisseling een eigen bestaande maat, een overgang en 15–1.000 BPM.');
    visited.add(row.measure);
    const beat=measures[row.measure-1].start;
    changed.set(beat,mark(beat,row.bpm*factor,row.transition,{kind:'practice',...(row.beforeBpm===undefined?{}:{beforeBpm:row.beforeBpm*factor})}));
  }
  return {speed:baseBpm*factor,baseBpm,tempoPercent,points:[...changed.values()].sort((a,b)=>a.beat-b.beat)};
}

/** Export formats with instantaneous tempo events get bounded staircase
 * samples of a ramp. Native playback always uses the analytic curve above.
 * All original breakpoints and the requested end are included. */
export function expandTempoMap(points,{endBeat=points?.at(-1)?.beat??0,step=.125}={}) {
  if(!Array.isArray(points)||!points.length||!Number.isFinite(endBeat)||endBeat<points[0].beat||!Number.isFinite(step)||step<=0)
    throw new Error('De tempolijn voor export is ongeldig.');
  const expanded=new Map();
  for(let index=0;index<points.length&&points[index].beat<=endBeat+EPS;index++) {
    const point=points[index],next=points[index+1];
    expanded.set(point.beat,{beat:point.beat,bpm:point.bpm});
    if(next?.transition==='linear') {
      const end=Math.min(next.beat,endBeat),count=Math.ceil((end-point.beat)/step);
      if(count>200000||expanded.size+count>200000)throw new Error('De tempolijn bevat te veel exportpunten.');
      for(let sample=1;sample<count;sample++) {
        const beat=point.beat+sample*step;
        if(beat<end-EPS)expanded.set(beat,{beat,bpm:tempoAt(points,beat)});
      }
    }
  }
  if(endBeat>points[0].beat)expanded.set(endBeat,{beat:endBeat,bpm:tempoAt(points,endBeat)});
  return [...expanded.values()].sort((a,b)=>a.beat-b.beat);
}
