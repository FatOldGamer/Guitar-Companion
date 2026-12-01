const EPS=1e-6;
const ns='http://www.w3.org/2000/svg';

/** A phrasing curve changes articulation, never a note's pitch or length. */
export function phraseCurve({x1,y1,x2,y2,below=false,limit=Infinity}) {
  if(![x1,y1,x2,y2].every(Number.isFinite)||x2-x1<4)return null;
  const direction=below?1:-1;
  const bend=Math.min(20,Math.max(7,(x2-x1)*.17));
  const clamp=y=>Math.max(2,Math.min(limit-3,y));
  y1=clamp(y1);y2=clamp(y2);
  const c1=clamp(y1+direction*bend),c2=clamp(y2+direction*bend);
  return `M${x1},${y1} C${x1+(x2-x1)*.28},${c1} ${x1+(x2-x1)*.72},${c2} ${x2},${y2}`;
}

export function drawPhraseMarks({svg,current,list,measure,width}) {
  const points=[];
  for(const entry of list){
    if(entry.notes.length&&entry.notes.every(note=>note.playbackMuted)){
      const glyph=svg.getElementById(`vf-${entry.symbol.getAttribute('id')}`);
      if(glyph){glyph.dataset.cue='true';glyph.style.opacity='.55';}
    }
    for(const[index,note]of entry.notes.entries()){
    if(Math.abs(entry.beat-note.beat)>EPS)continue;
    const y=entry.symbol.getYs?.()[index];
    const x=entry.symbol.getAbsoluteX?.();
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    points.push({entry,note,index,x,y});
    }
  }
  const draw=(first,last,kind,extra={})=>{
    const below=current.tab||first.entry.symbol.getStemDirection?.()>0;
    const offset=below?7:-7;
    const cap=kind==='open-tie'?first.x+56:width-5;
    const x1=first.x+5,x2=last?last.x-3:Math.min(cap,width-5,Math.max(first.x+24,current.stave.getNoteEndX?.()-3||width-8));
    const d=phraseCurve({x1,y1:first.y+offset,x2,y2:(last?.y??first.y)+offset,below,limit:current.height});
    if(!d)return;
    const group=document.createElementNS(ns,'g');
    group.dataset.phrase=kind;
    for(const[key,value]of Object.entries(extra))group.dataset[key]=String(value);
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',d);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
    path.setAttribute('stroke-width','1.15');path.setAttribute('stroke-linecap','round');
    group.append(path);svg.append(group);
  };
  for(const[firstIndex,first]of points.entries()){
    for(const slur of first.note.slurs??[]){
      if(slur.type!=='start')continue;
      const last=points.slice(firstIndex+1).find(point=>point.note.slurs?.some(mark=>mark.number===slur.number&&mark.type==='stop'));
      if(last)draw(first,last,'slur',{number:slur.number});
    }
    if(first.note.openTieStart)draw(first,null,'open-tie');
    if(first.note.repeatTieTo)draw(first,null,'repeat-tie',{targetMeasure:first.note.repeatTieTo});
  }
}
