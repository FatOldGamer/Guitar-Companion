import { stepBarMarkup } from './ui/step-bar.mjs';

export const CHORD_WORKFLOW_STEPS=Object.freeze([
  ['range','Bereik'],
  ['preferences','Greepvoorkeur'],
  ['compare','Vergelijken'],
  ['apply','Toepassen'],
]);

const workflowIcons = { preferences: 'harmony-grip', compare: 'harmony-compare', apply: 'check' };

export function chordWorkflowMarkup({ ribbon = false, active, available = () => true } = {}) {
  const index = CHORD_WORKFLOW_STEPS.findIndex(([id]) => id === active);
  return stepBarMarkup({
    label: 'Akkoorden in vier stappen',
    classes: 'chord-workflow-steps',
    actionAttribute: ribbon ? 'data-action' : 'data-p-action',
    steps: CHORD_WORKFLOW_STEPS.map(([id, label], position) => ({
      id,
      label,
      icon: workflowIcons[id],
      state: position === index ? 'current' : position < index ? 'done' : 'next',
      action: available(id) ? (ribbon ? id === 'range' ? 'progression:cards' : 'chord-step:' + id : 'step:' + id) : undefined,
      reason: available(id) ? '' : 'Kies eerst een greep of voorstel.',
    })),
  });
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
