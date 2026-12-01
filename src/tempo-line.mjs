import { practiceTempoPoints, tempoAt } from './tempo-model.mjs';

const escape = value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const EPS=1e-7;
const rounded=value=>Math.round(value*100)/100;

/** Mirrors the practice engine's relative source tempi and absolute user edits. */
export function tempoLineModel({score,points = [],authoredMeasures=[],firstMeasure = 1,lastMeasure, bpm,tempoPercent=100,selectedMeasure} = {}) {
  if (!Array.isArray(score?.measures) || !score.measures.length) throw new Error('Open een partij om het tempo te bekijken.');
  const measures=score.measures;
  const count=measures.length;
  lastMeasure??=count;
  if (!Number.isInteger(firstMeasure) || !Number.isInteger(lastMeasure) || firstMeasure<1 || lastMeasure<firstMeasure || lastMeasure>count)
    throw new Error('Kies een bestaand maatbereik voor de tempolijn.');
  if (!Number.isFinite(score.tempo) || score.tempo<=0 || measures.some(row=>!Number.isFinite(row.start)||row.start<0||!Number.isFinite(row.length)||row.length<=0))
    throw new Error('De partij bevat ongeldige maat- of tempogegevens.');
  const start=measures[0].start,end=measures.at(-1).start+measures.at(-1).length;
  const {speed,baseBpm,points:changed}=practiceTempoPoints(score,{measures,firstMeasure,bpm,tempoPercent,tempoEdits:points});
  const locate=beat=>{
    let low=0,high=count-1;
    while(low<high){const middle=Math.ceil((low+high)/2);if(measures[middle].start<=beat+EPS)low=middle;else high=middle-1;}
    return {measure:low+1,position:low+1+(beat-measures[low].start)/measures[low].length};
  };
  const visible=changed.filter(row=>row.beat>=start-EPS&&row.beat<end-EPS);
  const next=changed.find(row=>row.beat>=end-EPS);
  if(next?.transition==='linear')visible.push({beat:end,bpm:Math.abs(next.beat-end)<EPS?(next.beforeBpm??next.bpm):tempoAt(changed,end),transition:'linear',kind:'source'});
  const authored=new Set(authoredMeasures.map(measure=>measures[measure-1]?.start));
  const entries=visible.map(row=>({...row,...locate(row.beat),...(authored.has(row.beat)?{kind:'practice'}:{})}));
  // Measures have equal graph widths but can contain different beat counts.
  // Splitting a ramp at barlines keeps its plotted BPM aligned with playback.
  const pathPoints=[...entries];
  for(const [index,bar] of measures.entries()) {
    if(entries.some(point=>Math.abs(point.beat-bar.start)<EPS))continue;
    if(changed.find(point=>point.beat>bar.start)?.transition==='linear')
      pathPoints.push({beat:bar.start,bpm:tempoAt(changed,bar.start),position:index+1,transition:'linear'});
  }
  pathPoints.sort((a,b)=>a.beat-b.beat);
  const selected=Number.isInteger(selectedMeasure) && selectedMeasure>=1 && selectedMeasure<=count ? selectedMeasure : firstMeasure;
  return {count,firstMeasure,lastMeasure,selectedMeasure:selected,points:entries,pathPoints,bpm:speed,baseBpm,tempoPercent,
    minBpm:Math.min(...entries.flatMap(row=>[row.bpm,row.beforeBpm??row.bpm])),maxBpm:Math.max(...entries.flatMap(row=>[row.bpm,row.beforeBpm??row.bpm])),
    selectedBpm:tempoAt(changed,measures[selected-1].start)};
}

/** A screen-only chart; every point and the cursor are native keyboard controls. */
export function tempoLine(options = {}) {
  let model;
  try {model=tempoLineModel(options);}
  catch(error){return `<section class="tempo-line" data-tempo-invalid><p class="grip-warning" role="status">${escape(error.message)}</p></section>`;}
  const {count,firstMeasure,lastMeasure,selectedMeasure,points,pathPoints,minBpm,maxBpm}=model;
  const width=440,height=168,left=42,right=420,top=20,bottom=132;
  const padding=Math.max(8,(maxBpm-minBpm)*.15);
  const low=Math.max(0,minBpm-padding),high=maxBpm+padding;
  const x=position=>left+(position-1)/count*(right-left);
  const y=value=>bottom-(value-low)/(high-low)*(bottom-top);
  let path=`M ${rounded(x(1))} ${rounded(y(pathPoints[0].bpm))}`;
  for(const point of pathPoints.slice(1)){
    path+=point.transition==='linear'?` L ${rounded(x(point.position))} ${rounded(y(point.beforeBpm??point.bpm))}`:` H ${rounded(x(point.position))} V ${rounded(y(point.bpm))}`;
    if(point.transition==='linear'&&point.beforeBpm!==undefined&&Math.abs(point.beforeBpm-point.bpm)>EPS)path+=` V ${rounded(y(point.bpm))}`;
  }
  path+=` H ${right}`;
  const ticks=[...new Set([1,Math.round((count+1)/2),count])];
  const axisLabels=ticks.map(measure=>`<text x="${rounded(x(measure))}" y="153" text-anchor="middle">${measure}</text>`).join('');
  const tempoLabels=[low,(low+high)/2,high].map(value=>`<text x="34" y="${rounded(y(value)+4)}" text-anchor="end">${Math.round(value)}</text>`).join('');
  const pointsHtml=points.map(point=>{
    const label=`Maat ${point.measure}${point.position%1>EPS?' · binnen de maat':''}: ${rounded(point.bpm)} BPM · ${point.kind==='practice'?'eigen tempo':point.kind==='start'?'begintempo oefenbereik':'brontempo op oefensnelheid'}${point.transition==='linear'?' · geleidelijk vanaf vorig punt':''}`;
    return `<button type="button" class="tempo-line-point ${point.kind==='practice'?'own-point':''}" data-action="tempo-select:${point.measure}" data-tempo-measure="${point.measure}" data-tempo-kind="${point.kind}" style="left:${rounded(x(point.position)/width*100)}%;top:${rounded(y(point.bpm)/height*100)}%" aria-label="${escape(label)}" title="${escape(label)}"><span aria-hidden="true"></span></button>`;
  }).join('');
  const summary=`${points.length} tempopunt${points.length===1?'':'en'}; maat ${firstMeasure} tot ${lastMeasure} geselecteerd. De grafiek volgt de geschreven maten, vóór herhalingen.`;
  return `<section class="tempo-line" data-tempo-selected="${selectedMeasure}"><div class="tempo-line-heading"><strong>Tempo door het stuk</strong><span>BPM</span></div><div class="tempo-line-plot"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(summary)}" xmlns="http://www.w3.org/2000/svg"><title>${escape(summary)}</title><rect class="tempo-selection-band" x="${rounded(x(firstMeasure))}" y="${top}" width="${rounded(x(lastMeasure+1)-x(firstMeasure))}" height="${bottom-top}"/><path class="tempo-axis" d="M ${left} ${top} V ${bottom} H ${right}"/><path class="tempo-step" d="${path}"/><line class="tempo-cursor" x1="${rounded(x(selectedMeasure))}" y1="${top}" x2="${rounded(x(selectedMeasure))}" y2="${bottom}"/>${tempoLabels}${axisLabels}</svg>${pointsHtml}</div><div class="tempo-line-key"><span><i class="tempo-source-key" aria-hidden="true"></i>Bron / begintempo</span><span><i class="tempo-own-key" aria-hidden="true"></i>Eigen tempo</span></div><label class="tempo-line-cursor"><span>Maat <strong>${selectedMeasure}</strong> · ${rounded(model.selectedBpm)} BPM</span><input type="range" min="1" max="${count}" step="1" value="${selectedMeasure}" data-tempo-cursor aria-label="Kies een maat op de tempolijn"></label><p class="hint">Klik op een punt of kies een maat met de schuif. Voeg daar een tempowissel toe. Bronwisselingen bewegen mee met je oefentempo.</p></section>`;
}
