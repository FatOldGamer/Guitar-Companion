import { applyCountLabel, applyToLabel } from './ui/labels.mjs';
import {uiIcon,ICON_GENRE_LABELS} from './ui-icons.mjs';
import {asciiPitchText,genrePitchText} from './project-genre.mjs';
import {CHORD_DURATIONS,chordDurationBeats,chordDurationText} from './chord-builder-model.mjs';
import {durationGlyph,durationTrack} from './composer-ui.mjs';
import {createProgressionSession,PROGRESSION_CATEGORIES,validateProgressionModel,editProgressionModel,proposeProgressions,progressionChanged,arrangementGripApplicationGroups,arrangementGripReview,arrangementGripSuggestions,validateArrangementCustomGrip,contextWithMaterializedProgression} from './progression-model.mjs';
import {parseHarmonyChord} from './harmony-theory.mjs';
import {chordWorkflowMarkup,selectedMeasureLabel} from './chord-workflow.mjs';
import {stepBarMarkup} from './ui/step-bar.mjs';
import {chordGripPreview} from './chord-inspector.mjs';
import {mountCustomGripBoard} from './custom-grip-board.mjs';
import {inspectCustomGrip} from './custom-grip-model.mjs';
import {renderSheet} from './notation.mjs';
import {openStrummingEditor} from './strumming-ui.mjs';
import {strumSummary} from './strumming.mjs';
import {captureOpenGripGroups,createGripNavigation,finishGripNavigation,galleryKeyAttributes,gripGroupStatus} from './renderer/grip-gallery-navigation.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=value=>structuredClone(value),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const iconButton=(action,label,icon,extra='')=>`<button type="button" class="button icon-button" data-p-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${uiIcon(icon)}</button>`;
const select=(name,label,value,rows)=>`<label class="progression-field"><span>${esc(label)}</span><select name="${name}">${rows.map(([id,text])=>`<option value="${esc(id)}" ${String(value)===String(id)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const durationIcon=value=>{const beats=chordDurationBeats(value),preset=CHORD_DURATIONS.find(d=>Math.abs(d.beats-beats)<1e-7);return {'whole':'𝅝','half':'𝅗𝅥','half-dot':'𝅗𝅥·','quarter':'♩','quarter-dot':'♩·','eighth':'♪','eighth-dot':'♪·','sixteenth':'♬','sixteenth-dot':'♬·','thirty-second':'𝅘𝅥𝅰','quarter-triplet':'♩₃','eighth-triplet':'♪₃'}[preset?.id]??chordDurationText(value);};
const divisionOptions=CHORD_DURATIONS.toSorted((a,b)=>b.beats-a.beats).map(d=>[d.id,`${durationIcon(d.duration)} ${d.label}`]);
const cardDurationOptions=[...CHORD_DURATIONS.map(d=>[d.id,durationIcon(d.duration)]),['custom','…']];
const customDuration=value=>{const preset=CHORD_DURATIONS.find(d=>Math.abs(d.beats-chordDurationBeats(value))<1e-7);return preset?.id??'custom';};
const shortDuration=value=>`${Number(chordDurationBeats(value).toFixed(3))} kwarttellen`;
const firstError=error=>String(error?.message??error??'');
const genreNames={any:'Vrij',jazz:'Jazz',blues:'Blues',rock:'Rock',acoustic:'Akoestisch',classical:'Klassiek'};
const compactRoute=names=>names.length>8?[...names.slice(0,6),'…',names.at(-1)]:names;
function proposalRoute(candidate){
  const bass=candidate.connection?.bassLine;
  return bass?.length?bass.map(note=>note.pitchName??note.name):
    candidate.timeline?.map(chord=>chord.symbol).filter((symbol,index,symbols)=>!index||symbol!==symbols[index-1])??[];
}

function paintCustomGripFacts(picker,inspection,{symbol,invalidInput,candidate}){
  const {target,notes,bass,inversion,interpretations,validation}=inspection;
  const tones=picker.querySelector('[data-custom-grip-tones]');
  tones.hidden=target.degrees.length===0;
  tones.innerHTML=`<span>Opbouw van ${esc(symbol)}</span> ${target.degrees.map(tone=>{
    const degree=tone.degree===1?'Grondtoon':`Graad ${tone.label}`;
    const presence=tone.present?'klinkt':tone.required?'ontbreekt':'optioneel';
    return `<span class="progression-custom-grip-tone" ${tone.present?'data-present':''} ${tone.required?'':'data-optional'} title="${esc(`${degree} · ${presence}`)}" aria-label="${esc(`${tone.name}, ${degree}, ${presence}`)}"><strong>${esc(tone.name)}</strong> <small>${esc(tone.label)}</small></span>`;
  }).join(' ')}`;

  const status=picker.querySelector('.progression-custom-grip-status');
  status.dataset.state=candidate?'valid':!notes.length&&!invalidInput?'empty':'invalid';
  let message=validation.error;
  if(invalidInput)message='Kies per snaar een fret, 0 of ×.';
  else if(candidate)message=`Past bij ${symbol} · bas ${bass.pitch}${target.missingOptional.length?` · optioneel ${target.missingOptional.map(tone=>tone.name).join(', ')}`:''}`;
  else if(!notes.length&&!inspection.strings.some(row=>row.status==='invalid'))message='Kies een fret of een open snaar.';
  else if(target.status==='known'&&!inspection.strings.some(row=>row.status==='invalid')){
    const conditions=[];
    if(target.missingRequired.length)conditions.push(`Mist ${target.missingRequired.map(tone=>tone.name).join(', ')}`);
    const outside=[...new Set(target.extraNotes.map(note=>note.name))];
    if(outside.length)conditions.push(`${outside.join(', ')} valt buiten ${symbol}`);
    if(target.bass.required&&!target.bass.matches)conditions.push(`Bas moet ${target.bass.name} zijn`);
    if(conditions.length)message=conditions.join(' · ');
  }
  status.textContent=message??'';

  const alternatives=picker.querySelector('[data-custom-grip-alternatives]');
  const readings=new Map();
  if(inversion&&inversion.symbol!==symbol)readings.set(inversion.symbol,inversion.label);
  for(const reading of interpretations){
    if(reading.symbol!==symbol&&!readings.has(reading.symbol))readings.set(reading.symbol,reading.inversion.label);
  }
  alternatives.hidden=!readings.size;
  alternatives.innerHTML=`<span>Andere akkoordnamen</span> ${[...readings].slice(0,6).map(([name,label])=>`<span class="progression-custom-grip-alternative"><strong>${esc(name)}</strong> <small>${esc(label)}</small></span>`).join(' ')}`;
}

/** Edit a private passage draft, in a modal or inside the supplied workspace mount.
 * Audition and commit use the same materialized score. Closing discards the draft. */
export function openProgressionWorkbench(context,actions={}){
  const mount=actions.mount,inline=Boolean(mount);
  const session=createProgressionSession(context),trigger=document.activeElement,modal=document.createElement(inline?'section':'dialog');
  modal.className=inline?'progression-dialog progression-inline':'modal progression-dialog';modal.setAttribute('aria-labelledby','progression-title');
  const alias={walkdown:'walkdowns',voicelead:'voice-leading'},initial=alias[context.initialCategory]??context.initialCategory;
  const state={category:PROGRESSION_CATEGORIES.some(c=>c.id===initial)?initial:null,model:session.model,options:{genre:context.projectGenre??'any',family:context.settings?.family??'auto',bassMode:'any',connectionKind:'walkdown',allowChromatic:true},history:[],future:[],selected:'original',explicitOriginal:false,results:null,error:'',busy:false,preview:'proposal',comparison:false,selectedBars:new Set(),cardMeasure:0,division:'whole',invalidFields:new Map(),draftValues:new Map()};
  state.step=context.initialStep??'range';
  const capo=context.edited.part.capo??context.settings?.capo??0,openingFret=Number(context.settings?.neckPosition);
  Object.assign(state.options,{gripMode:'smart',neckPosition:Number.isFinite(openingFret)&&openingFret>0?openingFret+capo:'auto'});
  let drag=null,closed=false,calculation=0,pointerButton=false,restoreTrigger=true,mountObserver,gripPicker;
  let cardScroll=0,validatedModel,cardValidation,barKeys=[],regionMarkup,stripObserver;
  const gripNavigation=createGripNavigation({modal,read:()=>state.arrangementGrips,draw:()=>{state.step='preferences';render();},choose:chooseSuggestedGrip});
  const originalRequest={kind:'progression',version:1,signature:session.signature,range:session.range,category:'cards',model:session.model,options:{preserveMelody:true},variantId:'original'};
  const scope=`Maat ${session.labels[0]}${session.labels.length>1?'–'+session.labels.at(-1):''}`;
  const stop=()=>{try{actions.stop?.();}catch{}};
  function finish(){
    if(closed)return;
    closed=true;calculation++;mountObserver?.disconnect();stripObserver?.disconnect();stop();
    if(gripPicker?.open)gripPicker.close();
    modal.remove();if(restoreTrigger)trigger?.focus?.({preventScroll:true});actions.closed?.();
  }
  function close({restoreFocus=true}={}){
    if(closed)return;
    restoreTrigger=restoreFocus;
    if(inline)finish();else modal.close();
  }
  const currentCandidate=()=>state.results?.candidates.find(c=>c.id===state.selected);
  const cardScope=indices=>selectedMeasureLabel(session.labels,indices);
  const partName=context.edited.part.name??'Gitaar';
  const occurrenceCount=count=>`${count} ${count===1?'akkoordinzet':'akkoordinzetten'}`;
  function hasCardDraft(){
    if(state.category!=='cards')return false;
    const changedOptions=context.wholePart?state.options.revoice:state.optionsChanged;
    return Boolean(changedOptions)||state.model!==session.model&&progressionChanged(session,state.model);
  }
  const untouchedWholePart=()=>context.wholePart&&state.category==='cards'&&!hasCardDraft();
  const usesOriginal=()=>state.selected==='original'&&(state.explicitOriginal||(!(context.wholePart&&state.category==='cards')&&!hasCardDraft()));
  const remember=next=>{if(next===state.model||same(next,state.model))return false;state.history.push(state.model);if(state.history.length>100)state.history.shift();state.future=[];state.model=next;state.selected='original';if(state.category==='cards')state.explicitOriginal=false;return true;};
  const focusKey=node=>node?.dataset.pField??node?.name??null;
  const cardField=key=>modal.querySelector(`[data-p-field="${CSS.escape(key)}"]`);
  function restoreFocus(key,start){if(!key)return;const node=cardField(key)??modal.querySelector(`[name="${CSS.escape(key)}"]`);if(!node||node===document.activeElement)return;node.focus({preventScroll:true});if(start!==null&&node.setSelectionRange)try{node.setSelectionRange(start,start);}catch{}}

  function categories(){return `<div class="progression-category-grid">${PROGRESSION_CATEGORIES.map(c=>`<button type="button" class="button progression-category" data-p-category="${c.id}" title="${esc(c.hint)}">${uiIcon(c.icon)}<strong>${esc(c.label)}</strong></button>`).join('')}</div>`;}
  function gripControl(card,key){
    if(state.options.gripMode!=='manual'||parseHarmonyChord(card.symbol).status!=='known')return '';
    const custom=card.gripFrets;
    return `<div class="progression-card-voicing">${iconButton('grip:'+key,'Eigen greep invoeren','harmony-grip',custom?'aria-pressed="true"':'')}${custom?`<small>${esc(custom.map(fret=>fret??'×').join(' '))}</small>`:''}</div>`;
  }
  function gripModeControls(){
    if(state.category!=='cards')return '';
    const choices=[['smart','Slim toepassen','harmony-voicelead'],['manual','Handmatig invullen','edit'],['suggest','Grepen voorstellen','harmony-grip']];
    return `<div class="progression-grip-modes" role="group" aria-label="Grepen kiezen">${choices.map(([mode,label,icon])=>`<button type="button" class="button ui-choice" data-p-action="grip-mode:${mode}" aria-pressed="${mode===state.options.gripMode}">${uiIcon(icon)}${label}</button>`).join('')}</div>`;
  }
  function cardHtml(card,barIndex,index){
    const key=`${barIndex}:${index}`,value=customDuration(card.duration);
    const pattern=strumSummary(card.strumming);
    return `<div class="progression-chord-card" data-chord-card="${key}" data-p-drop-chord="${key}" style="--card-beats:${chordDurationBeats(card.duration)}">
      <div class="progression-chord-top"><span class="progression-card-grip" draggable="true" tabindex="0" role="button" data-p-drag-chord="${key}" aria-label="${esc(card.symbol)} verplaatsen" title="Versleep akkoord · Alt + pijl">${uiIcon('drag')}</span>${iconButton('remove:'+key,'Akkoord verwijderen en duur aan buur geven','close')}</div>
      <input class="progression-symbol" aria-label="Akkoord · maat ${esc(session.labels[barIndex])} · ${index+1}" data-p-field="symbol:${key}" value="${esc(state.draftValues.get('symbol:'+key)??asciiPitchText(card.symbol))}" maxlength="180" autocomplete="off" spellcheck="false">
      <div class="progression-duration-row"><label class="progression-duration-pick" title="Nootwaarde wijzigen">${durationGlyph(card.duration)}<select data-p-field="duration:${key}" aria-label="Nootwaarde · ${esc(card.symbol)}">${cardDurationOptions.map(([id,text])=>`<option value="${id}" ${id===value?'selected':''}>${text}</option>`).join('')}</select></label>${iconButton('split:'+key,'Akkoord in twee gelijke duren splitsen','rhythm-half')}</div>
      ${value==='custom'||state.customCard===key?`<label class="progression-custom-duration"><span>Duur in kwarttellen</span><input data-p-field="custom:${key}" value="${esc(state.draftValues.get('custom:'+key)??card.duration.join('/'))}" inputmode="decimal" aria-label="Duur in kwarttellen, bijvoorbeeld 3/2"></label>`:''}
      ${gripControl(card,key)}
      <button type="button" class="button strumming-card-button" data-p-action="strumming:${key}" aria-pressed="${Boolean(pattern)}" title="Aanslag per tel aanpassen · R = rust, X = aanslag op gedempte snaren" aria-label="Aanslag aanpassen · ${esc(card.symbol)}">${uiIcon('brush-down')}<span>${esc(pattern||'Aanslag')}</span></button>
    </div>`;
  }
  function cardBar(bar,index,status,error){
    const number=esc(session.labels[index]),capacity=status?.capacity??4;
    const remaining=status?.remaining??0,rhythm=Number(Math.abs(remaining).toFixed(3)).toLocaleString('nl');
    const amount=Math.abs(remaining)>1e-7?`${rhythm} ${Math.abs(remaining)===1?'kwarttel':'kwarttellen'} ${remaining>0?'vrij':'te veel'}`:'';
    return `<article class="progression-bar ${error?'is-invalid':''}" data-p-bar="${index}" data-p-drop-bar="${index}" aria-label="Maat ${number}" ${state.selectedBars.has(index)?'data-card-selected':''}><header><label class="progression-bar-select"><input type="checkbox" data-p-select-bar="${index}" aria-label="Maat ${number} selecteren" ${state.selectedBars.has(index)?'checked':''}><strong>Maat ${number}</strong></label><small>${bar.meter.join('/')}</small><span class="progression-bar-capacity ${error?'error':''}" title="${esc(error||'Maat compleet')}">${error?esc(amount||'Controleer'):uiIcon('check')}</span></header><div class="progression-chord-list">${bar.chords.map((card,ci)=>cardHtml(card,index,ci)).join('')}</div>${durationTrack(bar.chords,capacity)}<footer><span class="progression-card-grip" draggable="true" tabindex="0" role="button" data-p-drag-bar="${index}" aria-label="Akkoordinhoud van maat ${number} verplaatsen" title="Versleep akkoordinhoud · Alt + pijl">${uiIcon('drag')}</span>${error&&!amount?`<small role="status">${esc(error)}</small>`:''}${actions.insertMeasure?iconButton('insert-after:'+index,`Maat invoegen na ${number} voor alle partijen`,'measure-add',state.busy?'disabled':''):''}</footer></article>`;
  }
  function refreshCardBars(grid){
    if(validatedModel!==state.model){validatedModel=state.model;cardValidation=validateProgressionModel(session,state.model);}
    const drafts=new Map(),errors=new Map();
    for(const row of state.draftValues){const index=Number(row[0].split(':')[1]);if(!drafts.has(index))drafts.set(index,[]);drafts.get(index).push(row);}
    for(const [key,error] of state.invalidFields){const index=Number(key.split(':')[1]);if(!errors.has(index))errors.set(index,error);}
    const fresh=grid.children.length===0,markup=[];
    if(fresh)barKeys=[];
    for(const [index,bar] of state.model.bars.entries()){
      const status=cardValidation.bars[index],error=errors.get(index)??status?.errors[0];
      const custom=state.customCard?.startsWith(`${index}:`)?state.customCard:null;
      const cards=bar.chords.map(({symbol,duration,gripFrets,strumming})=>[symbol,duration,gripFrets,strumming]);
      const key=JSON.stringify([cards,error,status?.remaining,custom,drafts.get(index),state.options.gripMode,state.selectedBars.has(index)]);
      if(fresh)markup.push(cardBar(bar,index,status,error));
      else if(barKeys[index]!==key)grid.children[index].outerHTML=cardBar(bar,index,status,error);
      barKeys[index]=key;
    }
    if(fresh)grid.innerHTML=markup.join('');
    for(const button of grid.querySelectorAll('[data-p-action^="insert-after:"]'))if(button.disabled!==state.busy)button.disabled=state.busy;
    for(const node of grid.querySelectorAll('[aria-invalid="true"][data-p-field]'))if(!state.invalidFields.has(node.dataset.pField))node.removeAttribute('aria-invalid');
    for(const key of state.invalidFields.keys())cardField(key)?.setAttribute('aria-invalid','true');
  }
  function cardsNavigation(){
    if(!actions.openWholePart&&session.labels.length<2)return '';
    const measures=session.labels.length>1?`<label><span>Ga naar maat</span><select name="cardMeasure">${session.labels.map((label,index)=>`<option value="${index}" ${index===state.cardMeasure?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`:'';
    const whole=actions.openWholePart?`<button type="button" class="button" data-p-action="whole-part">${uiIcon('parts')}Hele gitaarpartij</button>`:'';
    return `<div class="progression-card-nav">${whole}${measures}</div>`;
  }
  function conditions(){
    const options=state.options;
    return `<aside class="progression-options"><h3>${uiIcon('settings')}Wensen</h3>
      ${context.projectGenre?`<p class="progression-genre">${uiIcon('genre')} ${esc(ICON_GENRE_LABELS[context.displayGenre]??genreNames[options.genre])} · projectgenre</p>`:select('genre','Stijl',options.genre,Object.entries(genreNames))}
      ${state.category==='walkdowns'?select('connectionKind','Lijn',options.connectionKind,[['walkdown','Dalend'],['walkup','Stijgend'],['target','Benadering doel'],['line-cliche','Mineurlijn'],['turnaround','Turnaround']])+`<label class="progression-check"><input name="allowChromatic" type="checkbox" ${options.allowChromatic?'checked':''}><span>Chromatische stappen</span></label>`:''}
      ${state.category==='walkdowns'&&actions.advancedWalkdown?'<button type="button" class="button" data-p-action="advanced-walkdown">Uitgebreide baslijn</button>':''}
      <details class="progression-preferences" ${state.step==='preferences'?'open':''}><summary>Greepvoorkeur</summary>${select('family','Greep',options.family,[['auto','Vrij'],['open','Open'],['barre','Barré'],['power','Power'],['shell','Shell']])}${options.family==='shell'?'<p>De gewone kwint kan vervallen. Terts en aanwezige septiem blijven bepalend.</p>':options.family==='power'?'<p>De terts vervalt bewust. De greep bepaalt zelf geen majeur of mineur. Uitgebreide karaktertonen worden niet gewist.</p>':''}${select('bassMode','Bas',options.bassMode,[['any','Elke akkoordtoon'],['root','Grondtoon onderaan']])}${select('neckPosition','Positie op de hals',options.neckPosition??'auto',[['auto','Vrij'],...Array.from({length:24},(_,i)=>[String(i+1),`Rond fret ${i+1}`])])}</details>
      ${gripModeControls()}
      ${state.category==='cards'?`<div class="progression-divide"><label class="progression-field"><span data-p-division-label>${state.selectedBars.size?'Geselecteerde maten verdelen':'Alle maten verdelen'}</span><select name="division">${divisionOptions.map(([value,label])=>`<option value="${value}" ${value===state.division?'selected':''}>${esc(label)}</option>`).join('')}</select></label><button type="button" class="button" data-p-action="divide">${uiIcon('duration')}Verdelen</button></div>`:''}
      <details class="progression-why"><summary>${uiIcon('info')}Uitleg</summary><p>${esc(PROGRESSION_CATEGORIES.find(c=>c.id===state.category)?.hint??'')}</p></details></aside>`;
  }
  function rangeStrip(){
    return '<section class="progression-score-strip" aria-label="Originele maten"><small><span data-p-strip-label></span><span data-p-strip-selection></span></small><div data-p-strip tabindex="0" role="region" aria-label="Noten en tablatuur in de originele maten"></div></section>';
  }
  function paintRangeStrip(){
    const container=modal.querySelector('[data-p-strip]');
    if(!container)return;
    const label=modal.querySelector('[data-p-strip-selection]');
    label.textContent=state.selectedBars.size?` · Greepvoorstellen voor ${cardScope([...state.selectedBars])}`:'';
    const first=[...state.selectedBars].sort((a,b)=>a-b)[0]??state.cardMeasure;
    const last=Math.min(first+3,session.labels.length-1);
    if(container.dataset.first===String(first))return;
    container.dataset.first=String(first);
    modal.querySelector('[data-p-strip-label]').textContent=`Origineel · ${selectedMeasureLabel(session.labels,Array.from({length:last-first+1},(_,index)=>first+index))}`;
    try{
      const measures=context.edited.score.measures.slice(session.first+first,session.first+last+1);
      const begin=measures[0].start,end=measures.at(-1).start+measures.at(-1).length;
      const part=context.edited.part;
      const excerpt={...part,measures,notes:part.notes.filter(note=>note.beat<end&&note.beat+note.duration>begin),chords:part.chords.filter(chord=>chord.beat>=begin&&chord.beat<end)};
      renderSheet(container,{...context.edited.score,measures,parts:[excerpt]},{...context.settings,notation:part.chords.length?'both':context.settings?.notation,showChords:true,chordGripDisplay:'none',orientation:'portrait',lineOverrides:[],pageOverrides:[],lineBreaks:[],fitPages:0,measuresPerLine:measures.length,margin:10,staffWidth:100,noteSize:72,editable:false});
      const paper=container.querySelector('.paper');
      for(const child of [...paper.children])if(!child.classList.contains('music-lines'))child.remove();
      paper.removeAttribute('data-fit-scale');
      container.replaceChildren(paper);
      const width=parseFloat(paper.style.getPropertyValue('--paper-width'));
      const fit=()=>{paper.style.zoom=String(Math.min(.95,Math.max(.25,(container.clientWidth-12)/width)));};
      fit();stripObserver?.disconnect();stripObserver=new ResizeObserver(fit);stripObserver.observe(container);
    }catch{
      container.textContent=session.model.bars.slice(first,last+1).map(bar=>bar.chords.map(chord=>chord.symbol).join(' · ')).join('  |  ');
    }
  }
  function routeSlots(candidate=currentCandidate()){
    const original=session.model.bars.flatMap(bar=>bar.chords.map(chord=>chord.symbol));
    const reason=state.results?.rejected[0]?.reason??'Geen passende verbinding.';
    const route=notes=>`<div class="progression-route-points">${compactRoute(notes).map(note=>`<span>${esc(note)}</span>`).join('')}</div>`;
    return `<section class="progression-route-pair" aria-label="Huidige passage en voorstel">
      <figure><figcaption>${uiIcon('chords')}Origineel</figcaption>${route(original)}</figure>
      <figure><figcaption>${uiIcon('harmony-walkdown')}Voorstel</figcaption>${candidate?route(proposalRoute(candidate)):`<p class="progression-route-empty" role="status">${esc(state.busy?'Zoeken…':state.results?.candidates.length?'Kies een baslijn.':reason)}</p>`}</figure>
    </section>`;
  }
  function choices(){
    const candidates=state.results?.candidates??[];
    const readyWhole=untouchedWholePart()&&!state.busy&&!state.invalidFields.size;
    const route=state.category==='walkdowns',compact=route&&!state.busy&&!candidates.length;
    if(compact)return '';
    const routeKey=candidate=>proposalRoute(candidate).join(' → ');
    const groups=route?Map.groupBy(candidates,routeKey):null;
    const option=c=>{
      const label=routeKey(c),duplicate=groups?.get(label).length>1;
      const timing=duplicate?(c.connection?.bassLine??[]).map(note=>Number((note.beat-session.range.startBeat+1).toFixed(2)).toLocaleString('nl')):[];
      return `<button type="button" class="button progression-proposal ${state.selected===c.id?'is-selected':''}" data-p-choice="${esc(c.id)}" aria-pressed="${state.selected===c.id}" title="${esc(c.explanation)}">${uiIcon(state.selected===c.id?'check':'harmony-compare')}<strong>${esc(c.label)}</strong><span>${esc(compactRoute(proposalRoute(c)).join(' → '))}</span>${timing.length?`<span>Inzet · ${esc(compactRoute(timing).join(' · '))}</span>`:''}</button>`;
    };
    const original=usesOriginal();
    const wholeChoice=readyWhole?`<button type="button" class="button progression-proposal ${original?'':'is-selected'}" data-p-choice="cards" aria-pressed="${!original}">${uiIcon(original?'harmony-compare':'check')}<strong>Mijn akkoordkaarten</strong></button>`:'';
    return `<section class="progression-choices" aria-label="Kies een volledig voorstel"><button type="button" class="button progression-proposal ${original?'is-selected':''}" data-p-choice="original" aria-pressed="${original}">${uiIcon(original?'check':'back')}<strong>Origineel</strong></button>${wholeChoice}${candidates.map(option).join('')}${state.busy?'<div class="progression-calculating" role="status">Speelbare voorstellen controleren…</div>':''}${!state.busy&&!readyWhole&&!candidates.length?`<p class="progression-unavailable" role="status">${esc(state.results?.rejected[0]?.reason??'Geen voorstel binnen deze voorwaarden.')}</p>`:''}</section>`;
  }
  function previewHtml(){
    const candidate=currentCandidate();return `<section class="progression-comparison">${state.category==='walkdowns'?routeSlots(candidate):''}<div class="progression-preview-toolbar"><div role="tablist" aria-label="Passage vergelijken"><button type="button" class="button ${state.preview==='original'?'is-selected':''}" role="tab" aria-selected="${state.preview==='original'}" data-p-action="preview:original">A · Origineel</button><button type="button" class="button ${state.preview==='proposal'?'is-selected':''}" role="tab" aria-selected="${state.preview==='proposal'}" data-p-action="preview:proposal" ${candidate?'':'disabled'}>B · Voorstel</button></div><button type="button" class="button" data-p-action="compare-close">${uiIcon('back')}${state.category==='cards'?'Kaarten':'Voorstellen'}</button></div><div class="progression-sheet-preview" data-p-sheet></div><details><summary>Grepen van het voorstel</summary><div class="progression-actual-grips">${candidate?.timeline?.map((chord,i)=>{
      const notes=(candidate.material.score.parts.find(p=>p.id===session.partId).notes??[]).filter(n=>(n.harmonyRole??n.role)==='accompaniment'&&Math.abs(n.beat-chord.beat)<1e-7).map(n=>({...n,role:'accompaniment'}));
      return `<figure data-progression-static><figcaption>${esc(chord.symbol)} · ${esc(shortDuration([Math.round(chord.duration*65536),65536]))}</figcaption>${notes.length?chordGripPreview({symbol:chord.symbol,notes,tuning:context.edited.part.tuning,capo:context.edited.part.capo??0,compact:true}):'<span>Geen begeleidingsaanval</span>'}</figure>`;
    }).join('')??''}</div></details></section>`;
  }
  function paintPreview(materialOverride){
    const container=modal.querySelector('[data-p-sheet]');if(!container)return;
    try{
      const candidate=currentCandidate();
      if(state.preview==='proposal'&&!candidate&&!materialOverride){container.textContent='Kies eerst een voorstel.';return;}
      const material=state.preview==='proposal'?(materialOverride??candidate.material):{score:context.edited.score,settings:context.settings},score=clone(material.score),part=score.parts.find(p=>p.id===session.partId);
      if(state.preview==='original')Object.assign(part,clone(context.edited.part));
      score.parts=[part];score.measures=score.measures.slice(session.first,session.last+1);part.measures=clone(score.measures);
      // A view only. Absolute event times and source measure labels stay intact.
      renderSheet(container,score,{...material.settings,notation:'both',showChords:true,chordGripDisplay:materialOverride?'inline':'none',fitPages:0,measuresPerLine:4,lineOverrides:[],pageOverrides:[],titleSize:80,subtitleSize:75,margin:30,noteSize:85,staffWidth:100});
      const minimumZoom=inline ? .15 : .35;
      for(const paper of container.querySelectorAll('.paper'))paper.style.zoom=String(Math.min(1,Math.max(minimumZoom,(container.clientWidth-26)/794)));
      for(const svg of container.querySelectorAll('svg')){svg.setAttribute('focusable','false');svg.style.pointerEvents='none';}
    }catch(error){container.innerHTML=`<p class="progression-warning">${esc(firstError(error))}</p>`;}
  }
  const galleryRange=gallery=>gallery.scope==='part'?'de hele gitaarpartij':cardScope(gallery.cardMeasures);
  const galleryCanApply=gallery=>Boolean((gallery.selected.size||gallery.passage)&&!gallery.busy&&!gallery.pendingInvalid);
  const galleryCanCompare=gallery=>Boolean(gallery.groups.length&&!gallery.busy&&!gallery.pendingInvalid);
  function galleryRequest(gallery){
    return {kind:'arrangement-grips',version:1,signature:session.signature,range:session.range,passage:gallery.passage,cardMeasures:gallery.cardMeasures,scope:gallery.scope,applyMode:gallery.applyMode,options:{family:state.options.family,neckPosition:state.options.neckPosition,bassMode:state.options.bassMode},choices:[...gallery.selected.values()]};
  }
  const gripCounts=({played,diagrams})=>`${played} met nieuwe noten · ${diagrams} alleen diagram`;
  function gripGroupOutcome(impact){
    if(!impact)return '';
    const outcome=impact.played?impact.diagrams?'Noten en diagram · deels alleen diagram':'Noten en diagram':'Alleen diagram';
    const reasons=impact.skippedMeasures.map(({label,reasons})=>`Maat ${label}: ${reasons.join(' ')}`).join(' ');
    return `<span class="progression-grip-outcome" data-p-grip-outcome>${esc(outcome)}${reasons?` <small>${esc(reasons)}</small>`:''}</span>`;
  }
  function galleryReview(gallery,review){
    const {played,diagrams}=review;
    const impact=[played?`${occurrenceCount(played)} ${played===1?'krijgt':'krijgen'} nieuwe noten`:'',
      diagrams?`${occurrenceCount(diagrams)} ${diagrams===1?'krijgt':'krijgen'} alleen een greepdiagram`:'',
      gallery.passage?`Kaartwijzigingen in ${cardScope([])}`:''].filter(Boolean).join(' · ');
    return `<div class="progression-change-target" data-p-grip-impact><strong>${esc(partName)} · ${esc(galleryRange(gallery))}</strong><span>${esc(impact||'Kies een greep om te zien wat verandert.')}</span></div>`;
  }
  function galleryFooter(gallery,review,{comparing,canApply,chosenCount,step}){
    const status=gallery.error||(gallery.pendingInvalid?'Controleer eerst de open kaartwijzigingen.':`${chosenCount} van ${gallery.groups.length} akkoordnamen gekozen`);
    const label=applyCountLabel(review.played||review.diagrams?gripCounts(review):'',galleryRange(gallery));
    const applyKey=galleryKeyAttributes(label,'gallery:apply');
    const applyStyle=step==='apply'?'primary btn-primary':'btn-secondary';
    const compareNow=step==='compare';
    return `<footer class="progression-footer">
      <div role="status" class="progression-status ${gallery.error?'is-error':''}">${esc(status)}</div>
      <div class="progression-footer-actions">
        ${comparing?iconButton('stop','Stoppen','stop'):''}
        ${step==='preferences'&&gallery.groups.length?`<button type="button" class="button btn btn-primary" data-p-action="gallery:group:${gallery.active}">${uiIcon('harmony-grip')}Kies een greep</button>`:''}
        <button type="button" class="button btn ${compareNow?'primary btn-primary':'btn-secondary'}" data-p-action="step:compare" ${galleryCanCompare(gallery)?'':'disabled'}>${uiIcon('harmony-compare')}Vergelijk gekozen grepen</button>
        ${select('gripApplyMode','Uitvoering',gallery.applyMode,[['notes','Noten vervangen'],['diagrams','Alleen diagrammen']])}
        <button type="button" class="button btn ${applyStyle} progression-grip-apply" data-p-action="arrangement-grips-apply" title="${esc(applyKey.title)}" aria-keyshortcuts="${esc(applyKey.aria)}" ${canApply?'':'disabled'}>${uiIcon('check')}<span>${esc(label)}</span></button>
      </div></footer>`;
  }
  function galleryNavigationMarkup(gallery){
    if(gallery.busy||!gallery.groups.length)return '';
    const labels={open:'Open',chosen:'Gekozen',skipped:'Overgeslagen'};
    const chips=stepBarMarkup({label:'Akkoordnamen',classes:'progression-grip-chips',compact:true,actionAttribute:'data-p-action',metadataPrefix:'p-grip',
      steps:gallery.groups.map((group,index)=>{
        const statusKey=gripGroupStatus(group,gallery);
        return {id:String(index),label:genrePitchText(group.symbol,context.displayGenre),status:labels[statusKey],statusKey,
          state:index===gallery.active?'current':statusKey==='chosen'?'done':statusKey==='skipped'?'skipped':'next',action:`gallery:group:${index}`};
      })});
    const previous=galleryKeyAttributes('Vorig akkoord','gallery:previous');
    const next=galleryKeyAttributes('Volgend akkoord','gallery:next');
    return `<nav class="progression-grip-navigation" aria-label="Akkoorden kiezen">
      <strong data-p-grip-position aria-live="polite">Akkoord ${gallery.active+1} van ${gallery.groups.length}</strong>
      ${chips}
      <div class="progression-grip-move">
        ${iconButton('gallery:previous',previous.title,'back',`aria-keyshortcuts="${esc(previous.aria)}" ${gallery.active===0?'disabled':''}`)}
        <button type="button" class="button btn btn-secondary btn-sm" data-p-action="gallery:skip" title="Akkoord overslaan · bestaande greep behouden">${uiIcon('harmony-omit')}Overslaan</button>
        ${iconButton('gallery:next',next.title,'next-chord',`aria-keyshortcuts="${esc(next.aria)}" ${gallery.active===gallery.groups.length-1?'disabled':''}`)}
      </div></nav>`;
  }
  function galleryGripCard(group,index,grip,choice,gallery,selected){
    const pressed=selected?(!selected.custom||selected.existing)&&same(selected.frets,grip.frets):Boolean(grip.configuredCount);
    const title=genrePitchText(`${group.symbol} · ${grip.frets.map(fret=>fret??'×').join(' ')} · Bas ${grip.bassName}${grip.configuredCount?` · Ingesteld bij ${grip.configuredCount}×`:''}`,context.displayGenre);
    const keys=galleryKeyAttributes(title,`gallery:choose-${choice+1}`,'gallery:confirm');
    return `<button type="button" class="button ui-choice" data-p-action="arrangement-grip:${index}:${choice}" data-p-arrangement-grip aria-pressed="${pressed}" title="${esc(keys.title)}" aria-keyshortcuts="${esc(keys.aria)}" aria-label="${esc(title)}">${renderGripDiagram(group.symbol,grip,gallery.context)}<span>Bas ${esc(genrePitchText(grip.bassName,context.displayGenre))}</span></button>`;
  }
  function galleryGripGroup(group,index,gallery,review){
    const selected=gallery.selected.get(group.id),custom=gallery.custom.get(group.id),open=gallery.open.has(index);
    const candidates=group.candidates.map((grip,choice)=>galleryGripCard(group,index,grip,choice,gallery,selected)).join('');
    const existing=group.candidates.filter(grip=>grip.configuredCount);
    const picked=selected?selected.custom&&!selected.existing?custom:group.candidates.find(grip=>same(grip.frets,selected.frets)):existing.length===1?existing[0]:null;
    const recap=picked?`<span class="progression-grip-recap" data-p-grip-recap>${renderGripDiagram(group.symbol,picked,gallery.context)}</span>`:'';
    const customLabel=`Aangepaste greep voor ${group.symbol}`;
    return `<details data-p-arrangement-group="${index}" ${open?'open':''}>
      <summary><strong>${esc(genrePitchText(group.symbol,context.displayGenre))}</strong><small>${group.occurrences.length}×</small>${gripGroupOutcome(review.details.get(group.id))}${open?'':recap}${uiIcon(open?'chevron-up':'chevron-down')}</summary>
      ${group.reason?`<p class="progression-unavailable">${esc(group.reason)}</p>`:''}
      <div class="progression-song-grip-options">${candidates}${group.occurrences.length?`<button type="button" class="button progression-grip-custom ui-choice" data-p-action="arrangement-grip-custom:${index}" aria-pressed="${Boolean(selected?.custom&&!selected.existing)}" title="${esc(customLabel)}" aria-label="${esc(customLabel)}">${custom?renderGripDiagram(group.symbol,custom,gallery.context):uiIcon('edit')}<span>Aangepast</span></button>`:''}</div>
    </details>`;
  }
  function renderArrangementGrips(focus){
    const gallery=state.arrangementGrips;
    const body=modal.querySelector('.progression-body'),previousScroll=body?.scrollTop??0;
    captureOpenGripGroups(gallery,body);
    const maxFret=Math.min(24,capo+(gallery.context.settings?.maxFret??24));
    const chosenCount=gallery.groups.filter(group=>gripGroupStatus(group,gallery)==='chosen').length;
    const canApply=galleryCanApply(gallery);
    const comparing=state.step==='compare'&&gallery.preview;
    const step=comparing||state.step==='apply'?'apply':'preferences';
    const review=arrangementGripReview(gallery.context,gallery.groups,gallery.selected,state.options,gallery.applyMode);
    const gripGroups=gallery.groups.map((group,index)=>galleryGripGroup(group,index,gallery,review)).join('');
    modal.innerHTML=`<header class="progression-header ui-panel-head"><div><span class="progression-scope">${esc(partName)} · ${esc(galleryRange(gallery))} · ${occurrenceCount(gallery.total)}</span><h2 id="progression-title">Grepen voorstellen</h2></div><div>${iconButton('arrangement-grips-back','Terug naar kaarten','back')}${iconButton('close','Sluiten zonder toepassen','close')}</div></header>
      ${chordWorkflowMarkup({active:step,
        available:step=>step==='apply'?canApply:step==='compare'?galleryCanCompare(gallery):true})}
      ${galleryNavigationMarkup(gallery)}
      <div class="progression-body progression-arrangement-grips">${comparing?`<div class="progression-preview-toolbar"><div role="group" aria-label="Origineel en grepen vergelijken"><button type="button" class="button ui-choice" aria-pressed="${state.preview==='original'}" data-p-action="preview:original">A · Origineel</button><button type="button" class="button ui-choice" aria-pressed="${state.preview==='proposal'}" data-p-action="preview:proposal">B · Gekozen grepen</button></div><div role="group" aria-label="Vergelijking beluisteren"><button type="button" class="button" data-p-action="grip-listen-original">${uiIcon('play')}Origineel beluisteren</button><button type="button" class="button" data-p-action="grip-listen-choice">${uiIcon('play')}Grepen beluisteren</button></div></div><div class="progression-sheet-preview" data-p-sheet></div>`:`<div class="progression-song-grip-filters">
        ${select('neckPosition','Positie op de hals',state.options.neckPosition,[['auto','Vrij'],...Array.from({length:maxFret},(_,i)=>[String(i+1),`Rond fret ${i+1}`])])}
        ${select('family','Greepvorm',state.options.family,[['auto','Vrij'],['open','Open'],['barre','Barré'],['power','Power'],['shell','Shell']])}
        ${select('bassMode','Basnoot',state.options.bassMode,[['any','Elke akkoordtoon'],['root','Grondtoon']])}
        ${select('gripScope','Toepassen op',gallery.scope,[['cards',`Alleen ${cardScope(gallery.cardMeasures)}`],['part','Alle gelijknamige inzetten']])}
      </div>
      ${galleryReview(gallery,review)}
      ${gallery.busy?'<p class="progression-calculating" role="status">Grepen berekenen…</p>':gripGroups||'<p class="progression-unavailable">Deze kaarten hebben nog geen akkoorden.</p>'}`}</div>
      ${galleryFooter(gallery,review,{comparing,canApply,chosenCount,step})}`;
    modal.querySelector('.progression-body').scrollTop=previousScroll;
    if(comparing)paintPreview(gallery.preview);
    if(!finishGripNavigation(gallery,modal))restoreFocus(focus,null);
    actions.rendered?.();
  }
  function renderGripDiagram(symbol,grip,gripContext){
    return chordGripPreview({symbol,notes:grip.notes.map(note=>({...note,role:'accompaniment'})),tuning:gripContext.edited.part.tuning,capo,diagramOnly:true});
  }
  function refreshRegion(name,selector,markup,{inside=false}={}){
    if(regionMarkup[name]===markup)return;
    const node=modal.querySelector(selector);
    if(inside)node.innerHTML=markup;else node.outerHTML=markup;
    regionMarkup[name]=markup;
  }
  function render({focus=null,start=null}={}){
    const body=modal.querySelector('.progression-body'),grid=body?.querySelector('.progression-cards');
    const previousScroll=body?.scrollTop??0;
    if(grid)cardScroll=previousScroll;
    if(state.arrangementGrips){modal.removeAttribute('data-cards-view');renderArrangementGrips(focus);return;}
    const detailsOpen=[...modal.querySelectorAll('.progression-options details[open]')].map(n=>n.className);
    const original=usesOriginal(),chosen=currentCandidate(),category=PROGRESSION_CATEGORIES.find(c=>c.id===state.category);
    const readyWhole=untouchedWholePart()&&!state.invalidFields.size,canPreview=Boolean(chosen)||readyWhole&&!original;
    const canApply=state.explicitOriginal||!state.busy&&(original||canPreview);
    const replacing=state.category==='cards'&&canPreview;
    const targetCount=(chosen?.timeline??state.model.bars.flatMap(bar=>bar.chords)).filter(chord=>parseHarmonyChord(chord.symbol).status==='known').length;
    const target=cardScope([]);
    const applyReview=state.step==='apply'? `<div class="progression-change-target" data-p-review><strong>${esc(partName)} · ${esc(target)}</strong><span>${esc(original?'Het origineel blijft behouden.':canPreview?`${occurrenceCount(targetCount)} · ${replacing?'notatie en akkoordspel worden opnieuw opgebouwd.':'Pas het gekozen voorstel toe op deze passage.'}`:'Kies een voorstel om het toe te passen.')}</span></div>`:'';
    const status=state.error||(state.busy?'Akkoordgrepen controleren…':!category?'Kies eerst een bewerking.':original?'Origineel geselecteerd.':chosen?.notices?.[0]??(replacing?(context.wholePart?'Vervangt de noten in de hele gitaarpartij.':'Vervangt de noten in deze passage.'):chosen?.label??(hasCardDraft()?'Pas de kaarten aan of kies Origineel.':'Kies een voorstel.')));
    const showingCards=state.category==='cards'&&!state.comparison;
    modal.toggleAttribute('data-compact-walkdown',state.category==='walkdowns'&&!state.comparison&&!(state.results?.candidates.length));
    modal.toggleAttribute('data-cards-view',showingCards);
    const header=`<header class="progression-header ui-panel-head"><div><span class="progression-scope">${esc(partName)} · ${esc(scope)} · ${session.model.bars.length} ${session.model.bars.length===1?'maat':'maten'}</span><h2 id="progression-title">${esc(category?.label??'Wat wil je met deze passage?')}</h2></div><div>${iconButton('undo','Ongedaan maken','undo',state.history.length?'':'disabled')}${iconButton('redo','Opnieuw','redo',state.future.length?'':'disabled')}<button type="button" class="button progression-exit" data-p-action="close">${uiIcon('close')}Sluiten zonder toepassen</button></div></header>`;
    const sidebar=state.category?conditions():'';
    const footer=`<footer class="progression-footer"><div role="status" class="progression-status ${state.error?'is-error':''}">${esc(status)}</div><div class="progression-footer-actions">${iconButton('stop','Stoppen','stop')}${state.category?`<button type="button" class="button" data-p-action="listen-original">${uiIcon('play')}Origineel</button><button type="button" class="button" data-p-action="listen-proposal" ${canPreview&&!state.busy?'':'disabled'}>${uiIcon('play')}Voorstel</button><button type="button" class="button" data-p-action="compare" ${canPreview&&!state.busy?'':'disabled'}>${uiIcon('harmony-compare')}Vergelijken</button><button type="button" class="button primary btn btn-primary progression-apply" data-p-action="apply" ${canApply?'':'disabled'}>${uiIcon(original?'check':'save')}${original?'Origineel behouden':esc(applyToLabel(target))}</button>`:`<button type="button" class="button" data-p-action="close">Gereed</button>`}</div></footer>`;
    const workflow=state.category==='cards'?chordWorkflowMarkup({active:state.step}):'';
    const proposals=state.category&&!state.comparison?choices():'';
    if(showingCards&&grid){
      refreshRegion('header','.progression-header',header);
      refreshRegion('sidebar','.progression-options',sidebar);
      refreshRegion('footer','.progression-footer',footer);
      refreshRegion('workflow','.chord-workflow-steps',workflow);
      refreshRegion('review','[data-p-review-region]',applyReview,{inside:true});
      refreshRegion('proposals','[data-p-choices]',proposals,{inside:true});
      refreshCardBars(grid);
    }else{
      const menu=state.category?`<nav class="progression-category-nav" aria-label="Bewerking kiezen">${PROGRESSION_CATEGORIES.map(c=>`<button type="button" class="button ${c.id===state.category?'is-selected':''}" data-p-category="${c.id}" title="${esc(c.label)} · ${esc(c.hint)}" aria-pressed="${c.id===state.category}">${uiIcon(c.icon)}<span>${esc(c.label)}</span></button>`).join('')}${showingCards?cardsNavigation():''}</nav>`:'';
      const cardGrid=`<section class="progression-cards" ${context.wholePart?'data-whole-part':''} aria-label="${context.wholePart?'Akkoordkaarten van de hele gitaarpartij':'Akkoordkaarten van de geselecteerde passage'}"></section>`;
      const cardChoices=`<div data-p-choices>${proposals}</div>`;
      const editor=showingCards?(context.wholePart?cardChoices+cardGrid:cardGrid+cardChoices):state.comparison?previewHtml():`${state.category==='walkdowns'?routeSlots():`<div class="progression-current-route" aria-label="Huidige akkoordroute">${session.model.bars.map((bar,index)=>`<div><small>${esc(session.labels[index])}</small><strong>${esc(bar.chords.map(c=>c.symbol).join(' · '))}</strong></div>`).join('')}</div>`}${proposals}`;
      modal.innerHTML=`${header}${workflow}${menu}${state.category==='cards'?rangeStrip():''}<div data-p-review-region>${applyReview}</div><div class="progression-body">${state.category?`<div class="progression-workbench"><main>${editor}</main>${sidebar}</div>`:categories()}</div>${footer}`;
      regionMarkup={header,sidebar,footer,proposals,workflow,review:applyReview};
      if(showingCards)refreshCardBars(modal.querySelector('.progression-cards'));
      modal.querySelector('.progression-body').scrollTop=showingCards?cardScroll:previousScroll;
    }
    for(const node of modal.querySelectorAll('.progression-options details'))if(detailsOpen.includes(node.className))node.open=true;
    if(state.comparison)paintPreview();paintRangeStrip();restoreFocus(focus,start);actions.rendered?.();
  }
  async function calculate({autoSelect=true,focus=null,start=null}={}){
    if(!state.category)return;const ticket=++calculation;stop();state.results=null;state.selected='original';state.error='';
    if(untouchedWholePart()&&!state.invalidFields.size){state.busy=false;render({focus,start});return;}
    state.busy=true;render({focus,start});
    if(state.invalidFields.size){state.busy=false;state.error=state.invalidFields.values().next().value;state.results={candidates:[],rejected:[]};render({focus,start});return;}
    // Let the visible progress status paint before running the bounded solver.
    await new Promise(resolve=>setTimeout(resolve,25));if(ticket!==calculation||closed)return;
    try{state.results=proposeProgressions(session,state.category,{...state.options,model:state.model});if(autoSelect&&!state.explicitOriginal&&state.results.candidates.length)state.selected=state.results.candidates[0].id;}
    catch(error){state.error=firstError(error);state.results={candidates:[],rejected:[]};}
    if(ticket!==calculation||closed)return;state.busy=false;render({focus:focusKey(document.activeElement)??focus,start:document.activeElement?.selectionStart??start});
  }
  function applyField(node,{rerender=true}={}){
    if(!node.dataset.pField)return false;const [type,b,c]=node.dataset.pField.split(':'),bar=Number(b),chord=Number(c);
    try{
      if(type==='duration'&&node.value==='custom'){
        const card=state.model.bars[bar].chords[chord];if(customDuration(card.duration)==='custom')return false;
        // Switch to a real rational value distinct from built-in choices, so
        // the custom field is visible without inventing a hidden input mode.
        state.customCard=`${bar}:${chord}`;render();const selectNode=modal.querySelector(`[data-p-field="duration:${bar}:${chord}"]`);if(selectNode){selectNode.value='custom';selectNode.closest('.progression-chord-card').querySelector('[data-p-field^="custom:"]')?.focus();}return false;
      }
      const next=editProgressionModel(session,state.model,{type:type==='symbol'?'symbol':'duration',bar,chord,value:node.value}),recovered=state.invalidFields.has(node.dataset.pField)||type==='duration'&&state.invalidFields.has('custom:'+bar+':'+chord);
      const changed=remember(next);state.invalidFields.delete(node.dataset.pField);state.draftValues.delete(node.dataset.pField);
      if(type==='duration'){state.invalidFields.delete('custom:'+bar+':'+chord);state.draftValues.delete('custom:'+bar+':'+chord);if(state.customCard===bar+':'+chord)state.customCard=null;}
      state.error='';if(rerender&&(changed||recovered))calculate({focus:focusKey(node),start:node.selectionStart});return changed||recovered;
    }catch(error){state.error=firstError(error);state.invalidFields.set(node.dataset.pField,state.error);state.draftValues.set(node.dataset.pField,node.value);node.setAttribute('aria-invalid','true');state.selected='original';state.results={candidates:[],rejected:[]};if(rerender)render();return false;}
  }
  function flushFields(){for(const key of state.draftValues.keys()){const node=cardField(key);if(node)applyField(node,{rerender:false});}return !state.invalidFields.size;}
  async function calculateArrangementGrips(focus){
    const gallery=state.arrangementGrips,ticket=++calculation;
    gallery.busy=true;gallery.error='';gallery.preview=null;render({focus});
    await new Promise(resolve=>setTimeout(resolve,25));
    if(ticket!==calculation||closed)return;
    try{
      const groups=[],targets=arrangementGripApplicationGroups(gallery.context,session,state.model,gallery.cardMeasures,gallery.scope);
      for(const [index,group] of targets.entries()){
        if(index&&index%4===0)await new Promise(resolve=>setTimeout(resolve,0));
        if(ticket!==calculation||closed)return;
        groups.push(arrangementGripSuggestions(gallery.context,group,state.options));
      }
      gallery.groups=groups;
      gallery.total=targets.reduce((sum,group)=>sum+group.occurrences.length,0);
      gallery.active=Math.min(gallery.active,Math.max(0,groups.length-1));
      gallery.open=new Set([...gallery.open].filter(index=>index<groups.length));
      const byId=new Map(groups.map(group=>[group.id,group]));
      const cleared=[...gallery.selected].filter(([id,choice])=>{
        const group=byId.get(id);
        if(!group)return true;
        if(choice.custom)return !validateArrangementCustomGrip(gallery.context,group,choice.frets,state.options).candidate;
        return !group.candidates.some(grip=>same(grip.frets,choice.frets));
      });
      for(const [id] of cleared)gallery.selected.delete(id);
      if(cleared.length)gallery.error='Eerder gekozen grepen buiten de nieuwe voorstellen zijn uit de selectie gehaald.';
      // Older drafts may no longer fit the selected scope or grip filters.
      gallery.undo.length=0;gallery.redo.length=0;
    }catch(error){gallery.error=firstError(error);}
    if(ticket!==calculation||closed)return;
    gallery.busy=false;render({focus});
  }
  async function openArrangementGrips(){
    const valid=flushFields(),changed=!state.explicitOriginal&&(!valid||progressionChanged(session,state.model));
    let pending=valid?currentCandidate():null;
    if(valid&&changed&&(state.needsCalculation||!pending)){
      state.needsCalculation=false;await calculate();
      pending=currentCandidate();
    }
    if(!changed)pending=null;
    const full=contextWithMaterializedProgression(context,pending?.material),cardMeasures=[...state.selectedBars];
    state.step='preferences';
    state.arrangementGrips={context:full,cardMeasures,scope:context.wholePart&&!cardMeasures.length?'part':'cards',
      applyMode:'notes',passage:pending?.request,pendingInvalid:changed&&!pending,groups:[],total:0,
      selected:new Map(),custom:new Map(),active:0,open:new Set([0]),skipped:new Set(),undo:[],redo:[]};
    await calculateArrangementGrips();
    if(closed||!state.arrangementGrips)return;
    if(state.arrangementGrips.groups.length)gripNavigation.show(0);
    else modal.querySelector('[name="neckPosition"]')?.focus({preventScroll:true});
  }
  function chooseCardGrip(bar,index,trigger){
    if(!flushFields()){render();return;}
    const card=state.model.bars[bar]?.chords[index];
    if(!card)return;
    const family=state.options.family??'auto';
    pickGrip({symbol:card.symbol,frets:card.gripFrets,trigger,gripContext:session.context,
      rules:{family,strictTones:!['shell','power'].includes(family),bassStrings:card.strumming?.bassStrings},allowReset:Boolean(card.gripFrets),onChoose:frets=>{
      remember(editProgressionModel(session,state.model,{type:'grip',bar,chord:index,value:frets}));
      state.needsCalculation=false;calculate();
    }});
  }
  function chooseCustomizedArrangementGrip(index,trigger){
    const gallery=state.arrangementGrips,group=gallery.groups[index];
    if(!group)return;
    const existing=group.candidates.filter(grip=>grip.configuredCount);
    pickGrip({symbol:group.symbol,frets:gallery.selected.get(group.id)?.frets??gallery.custom.get(group.id)?.frets??(existing.length===1?existing[0].frets:undefined),trigger,
      gripContext:gallery.context,arrangement:true,
      onChoose:(frets,grip)=>{
        gripNavigation.remember(index);
        gallery.preview=null;
        gallery.custom.set(group.id,grip);
        gallery.selected.set(group.id,{id:group.id,frets,custom:true});
        gallery.skipped.delete(group.id);
        gallery.error='';gripNavigation.advance(index);
      }});
  }
  function chooseSuggestedGrip(action,{confirmed=false}={}){
    const [,index,choice]=action.split(':').map(Number),gallery=state.arrangementGrips;
    const group=gallery.groups[index],grip=group?.candidates[choice];
    if(!grip||gallery.busy)return;
    const selected=gallery.selected.get(group.id);
    gallery.error='';gallery.preview=null;
    const sameChoice=selected&&(!selected.custom||selected.existing)&&same(selected.frets,grip.frets);
    if(sameChoice&&!confirmed){
      gripNavigation.remember(index);
      gallery.selected.delete(group.id);
      gripNavigation.show(index,{choice});return;
    }
    if(grip.configuredCount){
      const checked=validateArrangementCustomGrip(gallery.context,group,grip.frets,state.options);
      if(!checked.candidate){gallery.error=checked.error;gripNavigation.show(index,{choice});return;}
    }
    if(!sameChoice)gripNavigation.remember(index);
    gallery.selected.set(group.id,{id:group.id,frets:grip.frets,...(grip.configuredCount?{custom:true,existing:true}:{})});
    gallery.skipped.delete(group.id);
    gripNavigation.advance(index);
  }
  function pickGrip({symbol,frets=Array(6).fill(null),trigger,gripContext,rules={},arrangement=false,allowReset=false,onChoose}){
    const picker=document.createElement('dialog');gripPicker=picker;
    picker.className='modal progression-grip-dialog';
    if(arrangement)picker.setAttribute('data-arrangement-custom-grip','');
    picker.setAttribute('aria-labelledby','progression-grip-title');
    const part=gripContext.edited.part,tuning=part.tuning??[40,45,50,55,59,64];
    const gripCapo=part.capo??gripContext.settings?.capo??0,maxFret=Math.min(24,gripCapo+(gripContext.settings?.maxFret??24));
    const conditions={symbol,tuning,capo:gripCapo,maxFret,bassMode:state.options.bassMode,key:gripContext.edited.score.key,keyMode:gripContext.edited.score.mode,...rules};
    picker.innerHTML=`<form method="dialog"><header><h3 id="progression-grip-title">${esc(symbol)} · Eigen greep</h3><button type="button" class="button icon-button" value="cancel" aria-label="Sluiten">${uiIcon('close')}</button></header>
      <div class="progression-custom-grip-theory" data-custom-grip-tones></div>
      <div data-custom-grip-board></div>
      <div class="progression-grip-frets">${frets.map((fret,i)=>`<label><span>Snaar ${6-i}</span><input name="fret-${i}" value="${fret??'x'}" required pattern="[xX×]|[0-9]{1,2}" maxlength="2" aria-label="Fret op snaar ${6-i}"></label>`).join('')}</div>
      <p class="progression-custom-grip-fret-help">0 = open · × = niet aanslaan${gripCapo?` · Fretnummers vanaf capo ${gripCapo}`:''}</p>
      <p class="progression-custom-grip-status" role="status"></p>
      <div class="progression-custom-grip-alternatives" data-custom-grip-alternatives hidden></div>
      <div class="progression-grip-actions">${allowReset?'<button type="button" class="button" data-grip-reset>Gebruik slimme greep</button>':''}<button class="button primary btn btn-primary" value="save">${uiIcon('check')}Gebruik greep</button></div>
    </form>`;
    const inputs=[...picker.querySelectorAll('.progression-grip-frets input')];
    const board=mountCustomGripBoard(picker.querySelector('[data-custom-grip-board]'),{
      frets,symbol,tuning,capo:gripCapo,maxFret,preferredFret:state.options.neckPosition,
      onChange:next=>{inputs.forEach((input,index)=>{input.value=next[index]??'x';});updatePreview();},
    });
    const readFrets=()=>inputs.map(input=>/^\d+$/.test(input.value)?Number(input.value):null);
    function updatePreview({reveal=false}={}){
      const frets=readFrets(),inspection=inspectCustomGrip(frets,conditions);
      const invalidInput=inputs.some(input=>!input.validity.valid);
      board.setFrets(frets,{strings:inspection.strings,reveal});
      const candidate=invalidInput?null:inspection.validation.candidate;
      paintCustomGripFacts(picker,inspection,{symbol,invalidInput,candidate});
      picker.querySelector('[value="save"]').disabled=!candidate;
      return candidate;
    }
    let choice,candidate;
    for(const input of inputs)input.addEventListener('input',()=>updatePreview({reveal:true}));
    updatePreview();
    picker.addEventListener('submit',event=>{
      if(event.submitter?.value!=='save')return;
      candidate=updatePreview();if(!candidate){event.preventDefault();return;}
      choice=readFrets();
    });
    picker.addEventListener('click',event=>{
      if(event.target.closest('[data-grip-reset]')){choice=null;picker.close('chosen');}
      if(event.target.closest('[value="cancel"]'))picker.close();
    });
    picker.addEventListener('close',()=>{
      picker.remove();gripPicker=null;if(closed)return;trigger.focus();
      if(choice!==undefined)try{
        onChoose(choice,candidate);
      }catch(error){if(state.arrangementGrips)state.arrangementGrips.error=firstError(error);else state.error=firstError(error);render();}
    });
    document.body.append(picker);picker.showModal();
  }
  async function prepareProposal(){
    if(!flushFields()){render();return null;}
    if(untouchedWholePart())state.options.revoice=true;
    if(state.needsCalculation||!currentCandidate()){state.needsCalculation=false;await calculate();}
    return currentCandidate();
  }
  async function navigateStep(step){
    stop();
    state.step=step;
    const gallery=state.arrangementGrips;
    if(gallery){
      if(step==='compare'){
        if(!galleryCanCompare(gallery))return;
        gallery.preview=await actions.materialize?.(galleryRequest(gallery));
        state.preview='proposal';gallery.error='';
      }
      render({focus:step==='preferences'?'neckPosition':step==='range'?'gripScope':null});
    }else{
      if(step==='compare'){
        if(!await prepareProposal()){state.error='Kies een voorstel of pas de greepvoorkeur aan.';render();return;}
        state.comparison=true;state.preview='proposal';
      }else if(step!=='apply')state.comparison=false;
      else if(!state.results&&!state.busy&&!untouchedWholePart())await calculate();
      render({focus:step==='preferences'?'neckPosition':null});
    }
    if(step==='apply'){
      modal.querySelector(gallery?'[data-p-grip-impact]':'[data-p-review]')?.scrollIntoView({block:'nearest'});
      modal.querySelector(gallery?'[data-p-action="arrangement-grips-apply"]':'[data-p-action="apply"]')?.focus({preventScroll:true});
    }
  }
  async function audition(original){
    stop();state.error='';try{let material;if(original){material={score:clone(context.edited.score)};material.score.parts=material.score.parts.map(p=>p.id===context.partId?clone(context.edited.part):p);}else{const current=await prepareProposal();if(!current)return;material=actions.materialize?await actions.materialize(current.request):current.material;}
      await actions.audition?.(material.score,{partId:session.partId,range:session.range,firstMeasure:session.first+1,lastMeasure:session.last+1,title:original?'Origineel':currentCandidate()?.label});
    }catch(error){state.error=firstError(error);render();}
  }
  modal.addEventListener('input',event=>{const node=event.target;if(node.dataset.pField?.startsWith('symbol:')||node.dataset.pField?.startsWith('custom:')){
    // Draft is immediately current, but layout waits for Tab/Enter/blur. This
    // prevents Apply after typing from committing an older preview.
    state.draftValues.set(node.dataset.pField,node.value);state.needsCalculation=true;if(state.category==='cards')state.explicitOriginal=false;
  }});
  modal.addEventListener('pointerdown',event=>{pointerButton=Boolean(event.target.closest('button'));});
  modal.addEventListener('pointerup',()=>setTimeout(()=>{pointerButton=false;},0));
  modal.addEventListener('change',event=>{
    const node=event.target;if(node.dataset.pField){
      if(node.dataset.pField.startsWith('duration:')){state.needsCalculation=false;applyField(node);return;}
      const changed=applyField(node,{rerender:false});if(pointerButton){state.needsCalculation||=changed;return;}
      state.needsCalculation=false;if(changed||state.invalidFields.size)setTimeout(()=>{if(!closed)calculate({focus:focusKey(document.activeElement),start:document.activeElement?.selectionStart});},0);return;
    }
    if(node.dataset.pSelectBar!==undefined){
      const index=Number(node.dataset.pSelectBar);
      if(node.checked)state.selectedBars.add(index);else state.selectedBars.delete(index);
      barKeys[index]=undefined;
      node.closest('[data-p-bar]').toggleAttribute('data-card-selected',node.checked);
      const label=modal.querySelector('[data-p-division-label]');
      if(label){label.textContent=state.selectedBars.size?'Geselecteerde maten verdelen':'Alle maten verdelen';regionMarkup.sidebar=conditions();}
      paintRangeStrip();return;
    }
    if(node.name==='cardMeasure'){
      state.cardMeasure=Number(node.value);
      modal.querySelector(`[data-p-bar="${state.cardMeasure}"]`)?.scrollIntoView({block:'start',inline:'nearest'});
      paintRangeStrip();return;
    }
    if(node.name==='division'){state.division=node.value;return;}
    if(!node.name)return;
    if(node.name==='gripScope'&&state.arrangementGrips){
      state.arrangementGrips.scope=node.value;
      calculateArrangementGrips(node.name);return;
    }
    if(node.name==='gripApplyMode'&&state.arrangementGrips){
      state.arrangementGrips.applyMode=node.value;
      state.arrangementGrips.preview=null;
      if(state.step==='compare')state.step='preferences';
      stop();render({focus:node.name});return;
    }
    if(node.name==='allowChromatic')state.options[node.name]=node.checked;
    else if(node.name==='neckPosition')state.options.neckPosition=node.value==='auto'?'auto':Number(node.value);
    else state.options[node.name]=node.value;
    if(state.arrangementGrips){calculateArrangementGrips(node.name);return;}
    state.optionsChanged=true;if(state.category==='cards')state.explicitOriginal=false;
    calculate({focus:node.name});
  });
  modal.addEventListener('click',async event=>{
    const summary=event.target.closest('[data-p-arrangement-group] > summary');
    if(summary&&state.arrangementGrips){
      event.preventDefault();
      const details=summary.parentElement;
      gripNavigation.show(Number(details.dataset.pArrangementGroup),{close:details.open});return;
    }
    const button=event.target.closest('button');if(!button||button.disabled)return;pointerButton=false;
    if(button.dataset.pCategory){
      const category=button.dataset.pCategory;
      if(category==='cards'&&actions.openCards){close();actions.openCards();return;}
      state.category=category;state.comparison=false;state.step='range';await calculate();return;
    }
    if(button.dataset.pChoice){stop();if(state.needsCalculation&&button.dataset.pChoice!=='original'){if(!flushFields()){render();return;}state.needsCalculation=false;await calculate();}state.selected=button.dataset.pChoice;state.explicitOriginal=state.selected==='original';state.error='';render();return;}
    const action=button.dataset.pAction;if(!action)return;
    try{
      if(action.startsWith('gallery:')&&state.arrangementGrips){gripNavigation.click(action);return;}
      if(action==='close'){close();return;}
      if(action==='whole-part'){
        if(!state.explicitOriginal&&(!flushFields()||hasCardDraft())){
          state.error='Pas je wijzigingen toe of kies Origineel voordat je de hele gitaarpartij opent.';render();return;
        }
        close({restoreFocus:false});actions.openWholePart?.();return;
      }
      if(action==='stop'){stop();return;}
      if(action.startsWith('step:')){await navigateStep(action.slice(5));return;}
      if(action==='advanced-walkdown'){close({restoreFocus:false});actions.advancedWalkdown?.();return;}
      if(action==='arrangement-grips-back'){
        calculation++;state.arrangementGrips=null;state.step='preferences';await calculate();modal.querySelector('[data-p-action="grip-mode:suggest"]')?.focus({preventScroll:true});return;
      }
      if(action==='arrangement-grips-apply'){
        const gallery=state.arrangementGrips;
        if(!galleryCanApply(gallery))return;
        stop();await actions.apply?.(galleryRequest(gallery));close();return;
      }
      if(action==='grip-listen-original'||action==='grip-listen-choice'){
        stop();const gallery=state.arrangementGrips,original=action==='grip-listen-original';
        const score=original?{...context.edited.score,parts:[context.edited.part]}:gallery.preview?.score;
        if(score)await actions.audition?.(score,{partId:session.partId,range:session.range,firstMeasure:session.first+1,lastMeasure:session.last+1,title:original?'Origineel':'Gekozen grepen'});
        return;
      }
      if(action.startsWith('arrangement-grip:')){chooseSuggestedGrip(action);return;}
      if(action.startsWith('arrangement-grip-custom:')){chooseCustomizedArrangementGrip(Number(action.split(':')[1]),button);return;}
      if(action==='listen-original'||action==='listen-proposal'){await audition(action==='listen-original');return;}
      if(action==='compare'||action==='compare-close'){await navigateStep(action==='compare'?'compare':'range');return;}
      if(action.startsWith('preview:')){state.preview=action.split(':')[1];render();return;}
      if(action.startsWith('grip-mode:')){
        if(action==='grip-mode:suggest'){await openArrangementGrips();return;}
        if(!flushFields()){render();return;}
        state.options.gripMode=action.slice(10);
        if(context.wholePart)state.options.revoice=state.options.gripMode==='smart';
        state.optionsChanged=true;state.needsCalculation=false;state.explicitOriginal=false;
        await calculate();return;
      }
      if(action.startsWith('grip:')){const [,bar,index]=action.split(':');chooseCardGrip(Number(bar),Number(index),button);return;}
      if(action.startsWith('strumming:')){
        if(!flushFields()){render();return;}
        const [,b,c]=action.split(':'),bar=Number(b),chord=Number(c),row=state.model.bars[bar],card=row.chords[chord];
        const at=row.chords.slice(0,chord).reduce((sum,item)=>sum+chordDurationBeats(item.duration),0);
        const result=await openStrummingEditor({symbol:card.symbol,duration:chordDurationBeats(card.duration),at,meter:row.meter,measure:`Maat ${session.labels[bar]}`,pattern:card.strumming});
        if(result&&!closed){remember(editProgressionModel(session,state.model,{type:'strumming',bar,chord,pattern:result.pattern}));await calculate();}
        if(!closed)modal.querySelector(`[data-p-action="${action}"]`)?.focus({preventScroll:true});
        return;
      }
      if(action==='undo'||action==='redo'){
        const from=action==='undo'?state.history:state.future,to=action==='undo'?state.future:state.history;if(!from.length)return;to.push(state.model);state.model=from.pop();state.invalidFields.clear();state.draftValues.clear();state.explicitOriginal=false;state.needsCalculation=false;await calculate({focus:focusKey(document.activeElement),start:document.activeElement?.selectionStart});return;
      }
      if(action==='apply'){
        if(state.selected==='original'&&state.explicitOriginal){stop();await actions.apply?.(originalRequest);close();return;}
        if(state.busy)return;
        if(state.invalidFields.size){state.error=state.invalidFields.values().next().value;render();return;}
        if(state.needsCalculation){
          if(!flushFields()){render();return;}
          state.needsCalculation=false;
          if(!untouchedWholePart())await calculate();
        }
        const direct=untouchedWholePart()&&!usesOriginal();
        const request=direct?{...originalRequest,model:state.model,options:{...state.options,revoice:true},variantId:'cards'}:usesOriginal()?originalRequest:currentCandidate()?.request;
        if(!request)return;
        if(direct){
          const ticket=++calculation;state.busy=true;render();
          await new Promise(resolve=>setTimeout(resolve,25));
          if(ticket!==calculation||closed)return;
        }
        try{stop();await actions.apply?.(request);}finally{state.busy=false;}
        close();return;
      }
      if(action==='divide'){state.division=modal.querySelector('[name="division"]').value;remember(editProgressionModel(session,state.model,{type:'divide',bars:state.selectedBars.size?[...state.selectedBars]:state.model.bars.map((_,index)=>index),value:state.division}));await calculate();return;}
      if(action.startsWith('insert-after:')){
        if(!flushFields()){render();return;}
        if(state.needsCalculation){state.needsCalculation=false;await calculate();}
        const hasDraft=hasCardDraft();
        const chosen=state.explicitOriginal?null:currentCandidate();
        if(hasDraft&&!state.explicitOriginal&&!chosen)throw Error('Controleer de akkoordkaarten voordat je een maat toevoegt.');
        await actions.insertMeasure?.(session.first+Number(action.slice(13))+1,hasDraft?chosen?.request:null);
        close();return;
      }
      const [type,b,c]=action.split(':');if(['split','remove'].includes(type)){remember(editProgressionModel(session,state.model,{type,bar:Number(b),chord:Number(c)}));await calculate();}
    }catch(error){if(state.arrangementGrips)state.arrangementGrips.error=firstError(error);else state.error=firstError(error);render();}
  });
  modal.addEventListener('keydown',event=>{
    const node=event.target,key=event.key.toLowerCase();
    if(inline)event.stopPropagation();
    if(state.arrangementGrips){
      if(event.key==='Escape'){event.preventDefault();modal.querySelector('[data-p-action="arrangement-grips-back"]')?.click();}
      else if(!gripPicker?.open)gripNavigation.key(event);
      return;
    }
    if(event.key==='Escape'&&state.selectedBars.size){
      event.preventDefault();state.selectedBars.clear();render();return;
    }
    if(inline&&event.key==='Escape'){event.preventDefault();close();return;}
    if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)){
      // Keep ordinary text-field undo local to its text while typing; commit
      // with Enter/Tab before using the measure-card undo history.
      if(node.matches('input[type="text"],input:not([type])')&&state.needsCalculation)return;
      event.preventDefault();modal.querySelector(`[data-p-action="${key==='y'||event.shiftKey?'redo':'undo'}"]`)?.click();return;
    }
    if(event.key==='Enter'&&node.dataset.pField){event.preventDefault();state.needsCalculation=false;applyField(node);return;}
    if((event.key===' '||event.key==='Enter')&&node.matches('[data-p-drag-chord],[data-p-drag-bar]')){event.preventDefault();state.error='Versleep de handgreep, of gebruik Alt + links/rechts.';render();return;}
    if(event.altKey&&['ArrowLeft','ArrowRight'].includes(event.key)&&node.matches('[data-p-drag-chord],[data-p-drag-bar]')){
      event.preventDefault();const direction=event.key==='ArrowLeft'?-1:1;
      try{let next;if(node.dataset.pDragBar!==undefined){const from=Number(node.dataset.pDragBar),to=from+direction;if(to<0||to>=state.model.bars.length)return;next=editProgressionModel(session,state.model,{type:'move-bar',from,to});}
        else{const [bar,chord]=node.dataset.pDragChord.split(':').map(Number),to=chord+direction;if(to<0||to>=state.model.bars[bar].chords.length)return;next=editProgressionModel(session,state.model,{type:'move-chord',fromBar:bar,fromChord:chord,toBar:bar,to});}remember(next);calculate();
      }catch(error){state.error=firstError(error);render();}
    }
  });
  const clearDrag=()=>{drag=null;for(const target of modal.querySelectorAll('.is-drop-target,.is-dragging'))target.classList.remove('is-drop-target','is-dragging');};
  const dropTarget=node=>drag?node.closest(drag.type==='bar'?'[data-p-drop-bar]':'[data-p-drop-chord]'):null;
  modal.addEventListener('dragstart',event=>{
    const node=event.target.closest('[data-p-drag-bar],[data-p-drag-chord]');
    if(!node)return;
    drag=node.dataset.pDragBar!==undefined?{type:'bar',from:Number(node.dataset.pDragBar)}:{type:'chord',from:node.dataset.pDragChord.split(':').map(Number)};
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',JSON.stringify(drag));
    const card=dropTarget(node);
    event.dataTransfer.setDragImage(card,18,18);
    card.classList.add('is-dragging');
  });
  modal.addEventListener('dragover',event=>{
    const target=dropTarget(event.target);if(!target)return;
    event.preventDefault();event.dataTransfer.dropEffect='move';
    const previous=modal.querySelector('.is-drop-target');
    if(previous!==target){previous?.classList.remove('is-drop-target');target.classList.add('is-drop-target');}
  });
  modal.addEventListener('dragleave',event=>{
    const target=event.target.closest('.is-drop-target');
    if(target&&!target.contains(event.relatedTarget))target.classList.remove('is-drop-target');
  });
  modal.addEventListener('drop',event=>{
    if(!drag)return;
    event.preventDefault();const target=dropTarget(event.target),source=drag;clearDrag();if(!target)return;
    try{
      const edit=source.type==='bar'?{type:'move-bar',from:source.from,to:Number(target.dataset.pDropBar)}:
        {type:'move-chord',fromBar:source.from[0],fromChord:source.from[1],toBar:Number(target.dataset.pDropChord.split(':')[0]),to:Number(target.dataset.pDropChord.split(':')[1])};
      remember(editProgressionModel(session,state.model,edit));calculate();
    }catch(error){state.error=firstError(error);render();}
  });
  modal.addEventListener('dragend',clearDrag);
  (mount??document.body).append(modal);render();
  if(inline){
    mountObserver=new MutationObserver(()=>{
      if(!mount.isConnected||!mount.contains(modal))close({restoreFocus:false});
    });
    mountObserver.observe(document.body,{childList:true,subtree:true});
  }else{
    modal.addEventListener('close',finish);modal.showModal();
  }
  if(['compare','apply'].includes(state.step))navigateStep(state.step).catch(error=>{state.error=firstError(error);render();});
  else if(state.category&&!untouchedWholePart())calculate({focus:state.step==='preferences'?'neckPosition':null});
  else if(context.initialStep==='preferences')modal.querySelector('[name="neckPosition"]')?.focus({preventScroll:true});
  return {close,session,openGrips:openArrangementGrips};
}
