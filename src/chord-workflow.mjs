export const CHORD_WORKFLOW_STEPS=Object.freeze([
  ['range','Bereik'],
  ['preferences','Greepvoorkeur'],
  ['compare','Vergelijken'],
  ['apply','Toepassen'],
]);

export function chordWorkflowMarkup({ribbon=false,active}={}){
  const action=ribbon?'data-action':'data-p-action';
  const prefix=ribbon?'chord-step:':'step:';
  return `<nav class="chord-workflow-steps" aria-label="Akkoorden in vier stappen">${CHORD_WORKFLOW_STEPS.map(([step,label],index)=>
    `<button type="button" class="button" ${action}="${ribbon&&step==='range'?'progression:cards':prefix+step}" ${step===active?'aria-current="step"':''}><span class="chord-step-number" aria-hidden="true">${index+1}</span><span>${label}</span></button>`
  ).join('')}</nav>`;
}

export function selectedMeasureLabel(labels,indices=[]){
  const selected=indices.length?[...new Set(indices)].sort((a,b)=>a-b):labels.map((_,index)=>index);
  const runs=[];
  for(const index of selected){
    const last=runs.at(-1);
    if(last&&last.end+1===index)last.end=index;
    else runs.push({start:index,end:index});
  }
  const text=runs.map(({start,end})=>start===end?labels[start]:`${labels[start]}–${labels[end]}`).join(', ');
  return `${selected.length===1?'maat':'maten'} ${text}`;
}
