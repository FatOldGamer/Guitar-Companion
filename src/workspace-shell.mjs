import {uiIcon} from './ui-icons.mjs';
import {createInstrumentPart,instrumentPlaybackPreset} from './instruments.mjs';
import {recordingSelection} from './recording-selector.mjs';
import {recordingSymbol,recordingSymbolContent} from './recording-symbols.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export {WORKSPACE_RIBBONS} from './neutral-navigation.mjs';

/** A real empty document, never a sample that appears to be the user's work. */
export function blankWorkspaceScore({title='Naamloos',bars=4,tempo=90,key='C',mode='major',meter=[4,4],firstInstrument}={}){
  if(!Number.isInteger(bars)||bars<1||bars>1500)throw Error('Kies een geldig aantal maten.');
  const [numerator,denominator]=meter;
  const length=numerator*4/denominator;
  if(!Number.isInteger(numerator)||numerator<1||numerator>32||![1,2,4,8,16,32,64].includes(denominator))throw Error('Kies een geldige maatsoort.');
  const firstPart=createInstrumentPart(firstInstrument?{id:firstInstrument.instrument==='guitar'?'guitar-1':'part-1',...firstInstrument}:
    {id:'guitar-1',name:'Gitaar 1'});
  return {title,key,mode,tempo,tempoMap:[],measures:Array.from({length:bars},(_,i)=>({start:i*length,length,numerator,denominator,label:String(i+1)})),parts:[firstPart]};
}

export function partSymbol(part){
  const voice=recordingSelection(instrumentPlaybackPreset(part));
  if(part.instrument==='guitar'&&!['elektrische-gitaar','gitaarbanjo'].includes(voice.type))return `<span class="part-symbol" aria-hidden="true">${uiIcon('part-guitar')}</span>`;
  return `<span class="part-symbol" aria-hidden="true">${voice.bank
    ?recordingSymbol(recordingSymbolContent('type',voice.category,voice.type))
    :uiIcon(part.percussion?'metronome':'notes')}</span>`;
}

export function partDisplayNames(parts){
  const identity=part=>String(part.name??'').normalize('NFC').toLocaleLowerCase('nl');
  const byName=Map.groupBy(parts,identity);
  return parts.map(part=>{
    const group=byName.get(identity(part)),name=String(part.name??'Partij');
    return group.length>1?`${name} · ${group.indexOf(part)+1}`:name;
  });
}

const clefShapes={
  treble:'<path d="M18 21c-3 2-6.3-.4-5.7-3.1.3-1.4 1.4-2.6 3.1-2.9 6.4-1.2 7.1 8.1 1.1 8.4-5.1.3-8.8-3.4-7.6-7.5.7-2.6 3.6-4.8 6-7.4 2.5-2.8 3.7-6.1 2-8.2-5 2.9-3.8 8.8-2.8 13l3.4 12.7c.9 3.9-3.7 5.6-5.3 3.1-.7-1.4 1-2.9 2.3-1.5"/>',
  bass:'<path d="M7 20c4-1.2 9.3-5.6 9.3-9.5 0-2.8-2-4.5-4.7-4.5-2.4 0-4.5 1.5-4.3 3.8.2 1.5 2.1 1.9 3.2.8"/><circle cx="20.2" cy="7.8" r=".8" fill="currentColor"/><circle cx="20.2" cy="11.5" r=".8" fill="currentColor"/>',
  percussion:'<path d="M12 8v13m5-13v13" stroke-width="2.5"/>',
};
const cClef='<path d="M8 5v19m3-19v19m3-9.5c4-1.8 2.8-4.4 5-6.2 2.7-2 5.1.5 3.1 2.4m-8.1 3.8c4 1.8 2.8 4.4 5 6.2 2.7 2 5.1-.5 3.1-2.4"/>';
export function clefDiagram(clef){
  const shape=clefShapes[clef]??`<g transform="translate(0 ${clef==='tenor'?-3.5:0})">${cClef}</g>`;
  return `<svg class="part-clef-preview" viewBox="0 0 47 32" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path d="M2 7.5h43m-43 3.5h43m-43 3.5h43m-43 3.5h43m-43 3.5h43" stroke-width=".55" opacity=".6"/><g stroke-width="1.5">${shape}</g></svg>`;
}

export function partTabsMarkup(parts,activeId,ensemble=false,monitor=new Map()){
  const compact=parts.length>=3;
  const all=parts.length>1?`<button type="button" class="ensemble-view-toggle" data-action="ensemble-view" aria-pressed="${ensemble}" title="Partijen onder elkaar tonen">${uiIcon('parts')}<span>Alle partijen</span></button>`:'';
  const names=partDisplayNames(parts);
  const tabs=parts.map((part,i)=>{
    const id=esc(encodeURIComponent(part.id)),name=esc(names[i]),levels=monitor.get(part.id);
    const status=levels?.muted?'Gedempt':levels?.suppressed?'Stil door solo':levels?.solo?'Solo':'Hoorbaar';
    const active=part.id===activeId;
    const tab=`<button type="button" role="tab" data-action="part-switch:${id}" aria-selected="${!ensemble&&active}" ${active?'data-current-part ':''}${levels?`aria-description="${status}"`:''} title="${name}">${compact?'':partSymbol(part)}<span>${name}</span></button>`;
    if(compact||!levels)return tab;
    const {muted,solo,suppressed,volume}=levels;
    return `<div class="c-monitored-part" role="presentation" data-part-audibility="${status}" ${muted||suppressed?'data-quiet':''}>
      ${tab}
      <button type="button" data-action="mix-mute:${id}" aria-pressed="${muted}" title="${muted?'Weer hoorbaar maken':'Dempen'} · ${name}" aria-label="${muted?'Weer hoorbaar maken':'Dempen'} · ${name}">${uiIcon(muted||suppressed?'mute':'volume')}</button>
      <button type="button" data-action="mix-solo:${id}" aria-pressed="${solo}" title="Solo · ${name}" aria-label="Solo · ${name}">${uiIcon('solo')}</button>
      <button type="button" data-action="mix-volume:${id}" title="Volume · ${name}" aria-label="Volume · ${name} · ${volume}%" aria-haspopup="dialog">${uiIcon('settings')}<span aria-hidden="true" data-part-volume="${id}">${volume}%</span></button>
    </div>`;
  }).join('');
  return `<nav class="workspace-part-tabs" aria-label="Instrumentpartijen">
    <div role="tablist" aria-label="Muziekbladen">${tabs}</div>
    <div class="part-tab-actions">${all}
      <button type="button" class="button icon-button" data-action="part-add" aria-label="Instrumentpartij toevoegen" title="Instrumentpartij toevoegen">${uiIcon('plus')}</button>
      <button type="button" class="button icon-button" data-action="parts-manager" aria-label="Partijen en bronbestanden" title="Partijen en bronbestanden">${uiIcon('manage-parts')}</button>
    </div>
  </nav>`;
}

export function ribbonGroupMarkup(id,label,icon,content,{open=false,compositionId,harmonyId}={}){
  return `<details class="ribbon-command-group${compositionId?' composition-group':''}" data-ribbon-group="${esc(id)}"${compositionId?` data-composition-group="${esc(compositionId)}"`:''}${harmonyId?` data-harmony-group="${esc(harmonyId)}"`:''}${open?' open':''}><summary aria-label="${esc(label)}" title="${esc(label)}">${uiIcon(icon)}<span class="ribbon-group-name${compositionId?' composition-group-name':''}">${esc(label)}</span>${uiIcon('next')}</summary><div class="ribbon-group-content${compositionId?' composition-group-content':''}">${content}</div></details>`;
}

export function ribbonTaskMarkup(id,task,groups,{open=true,empty=''}={}){
  const reach={N:'geselecteerde noten',M:'geselecteerde maten',K:'akkoorden',P:'actieve partij',A:'alle partijen',S:'stuk of blad',V:'weergave of afspelen'};
  const content=groups.map(({id:groupId,label,body,scope,options={}})=>{
    const {compositionId,harmonyId}=options;
    return `<section class="ribbon-button-group${compositionId?' composition-group':''}" role="group" aria-label="${esc(scope?`${label} · ${reach[scope]}`:label)}" data-ribbon-group="${esc(id.split(':')[0]+':'+groupId)}"${compositionId?` data-composition-group="${esc(compositionId)}"`:''}${harmonyId?` data-harmony-group="${esc(harmonyId)}"`:''}><div class="ribbon-group-content${compositionId?' composition-group-content':''}"><span class="ribbon-set-name" aria-hidden="true">${esc(label)}</span>${body}</div></section>`;
  }).join('');
  return `<details class="ribbon-command-group ribbon-task" data-ribbon-task="${esc(id)}"${open?' open':''}><summary aria-label="${esc(task.label)}" title="${esc(task.label)}"><span class="ribbon-task-name">${esc(task.label)}</span>${uiIcon('next')}</summary><div class="ribbon-task-groups">${content||`<p class="ribbon-context-hint">${esc(empty)}</p>`}</div></details>`;
}

export const fileRibbonControls=Object.freeze(Object.fromEntries([
  ['open-project','Werkmap openen','project-folder'],
  ['open','Muziek inladen','score-file'],
  ['library-recent','Recente werkmappen','history'],
  ['library-search','Zoeken','search'],
  ['new-score','Nieuw blad','file'],
  ['own','Akkoordschema','chords'],
  ['example','Voorbeeld','score-preview'],
  ['part-add','Instrument toevoegen','plus'],
  ['part-import','PDF of partij toevoegen','parts'],
  ['parts-manager','Partijen en bronbestanden','manage-parts'],
  ['part-source','Bron van deze partij','file'],
  ['inspector:source','Herkomst en controle van de bron','score-preview'],
  ['save-project','Opslaan','save'],
  ['save-project-as','Opslaan als','nt-save-as'],
  ['part-export','Deze partij opslaan','save-part'],
].map(([action,label,icon])=>[action,`<button type="button" class="button icon-button" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}">${uiIcon(icon)}</button>`])));
