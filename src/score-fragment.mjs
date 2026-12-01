/** A preview has its own zero-based clock; all object-bound display settings
 * must follow that clock, rather than borrowing the full score's row anchors. */
export function reviewFragment(score,partId,index,settings={}){
  const part=score.parts.find(part=>part.id===partId),grid=part?.measures??score.measures;
  if(!part||!Number.isInteger(index)||index<0||index>=grid.length)throw Error('Kies een bestaande maat om te vergelijken.');
  const first=Math.max(0,index-1),last=Math.min(grid.length-1,index+1),offset=grid[first].start,end=grid[last].start+grid[last].length;
  const measures=grid.slice(first,last+1).map(bar=>({...bar,start:bar.start-offset}));
  const active=grid.slice(0,first+1).findLast(bar=>bar.key);
  const notes=part.notes.filter(note=>note.beat<end-1e-7&&note.beat+note.duration>offset+1e-7).map(note=>({...note,beat:Math.max(offset,note.beat)-offset,duration:Math.min(end,note.beat+note.duration)-Math.max(offset,note.beat)}));
  const chords=part.chords.filter(chord=>chord.beat>=offset-1e-7&&chord.beat<end-1e-7).map(chord=>({...chord,beat:chord.beat-offset}));
  const rebaseMarks=rows=>(rows??[]).filter(row=>row.measure>=first&&row.measure<=last).map(row=>({...row,measure:row.measure-first}));
  const rebaseFingers=(settings.fingeringOverrides??[]).filter(row=>row.beat>=offset-1e-7&&row.beat<end-1e-7).map(row=>({...row,beat:row.beat-offset}));
  const rebaseHarmony=(settings.harmonyOverrides??[]).filter(row=>row.endBeat>=offset&&row.startBeat<end).map(row=>({...row,startBeat:Math.max(offset,row.startBeat)-offset,endBeat:Math.min(end,row.endBeat)-offset}));
  const tempo=score.tempoMap?.findLast(point=>point.beat<=offset)?.bpm??score.tempo;
  const tempoMap=[{beat:0,bpm:tempo},...(score.tempoMap??[]).filter(point=>point.beat>offset&&point.beat<end).map(point=>({...point,beat:point.beat-offset}))];
  const fragment={title:`Maat ${grid[index].label??index+1}`,key:active?.key??score.key,mode:active?.mode??score.mode,tempo,tempoMap,measures,parts:[{...part,measures,notes,chords}]};
  const display={...settings,fitPages:0,margin:24,noteSize:110,measuresPerLine:3,rowsPerPage:'auto',lineOverrides:[],lineBreaks:[],pageOverrides:[],annotations:rebaseMarks(settings.annotations),sections:rebaseMarks(settings.sections),fingeringOverrides:rebaseFingers,harmonyOverrides:rebaseHarmony,editable:false};
  return {score:fragment,settings:display,first,last,offset,selectedIndex:index-first};
}
