import {uiIcon} from './ui-icons.mjs';
import {HARMONY_GROUPS,HARMONY_TOOLS,harmonyTool,harmonyToolAvailability,harmonyToolLabel} from './harmony-tools.mjs';
import {parseHarmonyChord,constructHarmonyChord,parseSpelledPitch,pitchClassName,HARMONY_QUALITIES,SCALE_FAMILIES,scaleFamily,diatonicChords,romanNumeral,harmonyAlternatives,analyseHarmonyNotes,compareVoiceLeading,sameHarmony,transposeSpelledPitch} from './harmony-theory.mjs';
import {generateHarmonyVoicings,validateManualHarmonyVoicing,rankHarmonyVoicings,harmonyNeckRegion} from './harmony-voicings.mjs';
import {planHarmonyConnections} from './harmony-connections.mjs';
import {pitchCircle,intervalStack,guitarNeck,voiceLeadingDiagram,fifthsWheel,toneLegend} from './harmony-visuals.mjs';
import {chordGripPreview} from './chord-inspector.mjs';
import {harmonyMoment,soundingAt,chordPreviewNotes,namedMidi,candidateCadences,harmonyPassageNotes} from './harmony-session.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';
import {ribbonGroupMarkup} from './workspace-shell.mjs';
import {setTheoryLevel,theoryLevelOptions} from './score-theory-view.mjs';
import {commandMatches} from './audit-c-workspace.mjs';
import {asciiPitchText} from './project-genre.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const roots=['C','C#','Db','D','Eb','E','F','F#','Gb','G','Ab','A','Bb','B'];
const families=[['auto','Vrij'],['open','Open'],['barre','Barré'],['power','Power'],['shell','Shell']];
const styles=[['any','Vrij'],['rock','Rock'],['acoustic','Acoustic'],['jazz','Jazz'],['blues','Blues'],['classical','Klassiek']];
const intervals=[[0,0,'Zelfde hoogte'],[1,1,'Kleine secunde'],[2,1,'Grote secunde'],[3,2,'Kleine terts'],[4,2,'Grote terts'],[5,3,'Reine kwart'],[6,3,'Overmatige kwart'],[7,4,'Reine kwint'],[8,5,'Kleine sext'],[9,5,'Grote sext'],[10,6,'Kleine septiem'],[11,6,'Grote septiem'],[12,7,'Octaaf']];
const field=(label,name,value,extra='')=>`<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(asciiPitchText(value))}" ${extra}></label>`;
const choice=(label,name,value,rows)=>`<label class="field"><span>${esc(label)}</span><select name="${name}">${rows.map(row=>{const [id,text]=Array.isArray(row)?row:[row,row];return `<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(text)}</option>`;}).join('')}</select></label>`;
const toggle=(label,name,value)=>`<label class="check"><input type="checkbox" name="${name}" ${value?'checked':''}><span>${esc(label)}</span></label>`;
const iconButton=(id,label,icon,extra='',title=label)=>`<button type="button" class="button icon-button" data-h-action="${id}" title="${esc(title)}" aria-label="${esc(label)}" ${extra}>${uiIcon(icon)}</button>`;
const explain=(short,detail='')=>`<p class="harmony-consequence">${esc(short)}</p>${detail?`<details class="harmony-explanation"><summary>${uiIcon('harmony-ear')}Hoe en waarom</summary><p>${esc(detail)}</p></details>`:''}`;
const notesWithNames=notes=>notes.map(n=>{const p=sourceSpelling(n);return {...namedMidi(n.midi),...n,...(p?{name:p.step+(p.alter<0?'b'.repeat(-p.alter):'#'.repeat(p.alter))+p.octave}:{})};});
const notesForGrip=notes=>notes.map(n=>({...n,string:n.string??n.str,role:'accompaniment'}));
const tokenList=text=>String(text||'').trim().split(/[\s,;]+/).filter(Boolean);
const staticVisual=(html,label='Muzikale uitleg')=>`<figure class="harmony-readonly-visual" data-harmony-static><figcaption class="harmony-readonly-label">${uiIcon('harmony-explain')}${esc(label)}</figcaption>${html}</figure>`;
function visualAffordances(html,panel){
  const host=document.createElement('div');host.innerHTML=html;
  for(const svg of host.querySelectorAll('svg.harmony-diagram,.chord-grip-preview>svg')){
    if(svg.closest('button,[data-harmony-static]'))continue;
    const shell=document.createElement('div');shell.innerHTML=staticVisual(svg.outerHTML,'Uitleg');svg.replaceWith(shell.firstElementChild);
  }
  const results=host.querySelector(':scope>.harmony-results');
  if(results?.querySelector('button')){
    const section=document.createElement('section');section.className='harmony-choice-area';
    const auditionOnly=Boolean(results.querySelector('[data-h-action^="pivot:"]'));
    const title=auditionOnly?'Beluister een akkoord':{identify:'Kies een akkoordnaam',harmony:'Kies een akkoord',connections:'Kies een verbinding'}[panel]||'Kies een voorstel';
    if(auditionOnly)for(const button of results.querySelectorAll('button')){button.setAttribute('aria-label','Beluister '+button.textContent.trim());button.insertAdjacentHTML('afterbegin',uiIcon('play'));}
    section.innerHTML=`<h3 class="harmony-step-title">${uiIcon('select')}${title}</h3>`;results.before(section);section.append(results);if(panel!=='connections')host.prepend(section);
  }
  return host.innerHTML;
}
const midiInput=value=>{if(!String(value||'').trim())return null;const midi=parseSpelledPitch(String(value).trim()).midi;if(!Number.isInteger(midi)||midi<0||midi>127)throw Error('Geef de toon met octaaf op, bijvoorbeeld C2 of E4.');return midi;};
const voicingLesson=(tool,family)=>({inversions:'Bij een omkering ligt een andere akkoordtoon onderaan. De akkoordopbouw blijft gelijk. Een externe bassist kan een andere ensemblebas laten klinken.',drop2:'Neem vier stemmen in gesloten ligging. Verplaats de op één na hoogste stem één octaaf omlaag; behoud alle vier oorspronkelijke toonhoogteklassen.',drop3:'Neem vier stemmen in gesloten ligging. Verplaats de derde stem van boven één octaaf omlaag; behoud alle vier oorspronkelijke toonhoogteklassen.',refinger:'Dezelfde klinkende toon kan op meerdere snaren liggen. Alleen snaar en fret veranderen; toonhoogte en duur blijven gelijk.',position:'Het halsgebied ligt rond de voorkeursfret, op alle snaren. Bereik, akkoordtonen en speelbaarheid begrenzen welke grepen passen.',voicelead:'Vergelijk opeenvolgende grepen op gemeenschappelijke tonen en kleine bewegingen. Weinig handverplaatsing en weinig toonbeweging zijn verschillende voorkeuren.'}[tool]||({shell:'Een shell laat vooral de bepalende tonen horen: terts en een al aanwezige septiem. Bij een drieklank wordt geen septiem toegevoegd. Controleer wat de bas of melodie al levert.',power:'Een powergreep laat de terts open. Grondtoon en kwint bepalen geen majeur of mineur; karaktertonen uit een uitgebreider akkoord mogen niet stilzwijgend verdwijnen.',barre:'Eén vinger kan meerdere snaren op dezelfde fret stoppen. De greep moet ook qua spreiding en beschikbare vingers uitvoerbaar blijven.',open:'Open snaren geven ruimte en resonantie. Stemming, capo en benodigde akkoordtonen bepalen welke open grepen beschikbaar zijn.'}[family])||'De akkoordnaam bepaalt de toonopbouw; de greep verdeelt die tonen over snaren en registers. Vergelijk klank én handbeweging voordat je kiest.');

export function harmonyRibbon(context,renderGroup=ribbonGroupMarkup){
  return HARMONY_GROUPS.map(group=>{
    const buttons=group.tools.filter(tool=>tool.quick).map(tool=>{
      const eligibility=harmonyToolAvailability(tool,context);
      return `<button type="button" class="button icon-button" data-action="harmony-tool:${tool.id}" data-harmony-tool="${tool.id}" aria-label="${esc(tool.label)}" title="${esc(eligibility.reason||tool.label)}" ${eligibility.enabled?'':'disabled'}>${uiIcon(tool.icon)}</button>`;
    }).join('');
    const moreLabel=esc('Alle bewerkingen · '+group.label);
    const more=`<button type="button" class="button icon-button ribbon-group-more" data-action="harmony-group:${group.id}" aria-label="${moreLabel}" title="${moreLabel}">${uiIcon('next')}</button>`;
    return renderGroup('harmony-'+group.id,group.label,group.tools[0].icon,buttons+more,{harmonyId:group.id});
  }).join('');
}
export function harmonyRibbonSummary(context){
  const chosen=context.chords,global=chosen.length===0,noteOnly=context.noteOnly&&context.notes.length>0;
  const distinct=[...new Set(chosen.map(chord=>chord.symbol))];
  const scope=noteOnly?`${context.notes.length} ${context.notes.length===1?'noot':'noten'}`:global?'Hele partij':chosen.length+' '+(chosen.length===1?'akkoord':'akkoordinzetten');
  const buttons=[['harmony-select:chords','Akkoorden selecteren','chords'],['harmony-select:notes','Noten selecteren','notes'],['select-all','Alles selecteren','selection-all']].map(([id,label,icon])=>`<button type="button" class="button icon-button" data-action="${id}" title="${esc(label)}" aria-label="${esc(label)}">${uiIcon(icon)}</button>`).join('');
  const canChoose=!noteOnly&&context.allChords.length>0,gripLabel=chosen.length?'Greep kiezen':'Greepvoorkeur';
  return `<div class="harmony-context-strip"><div class="harmony-scope">${uiIcon(global&&!noteOnly?'selection-all':'select')}<strong>${esc(scope)}</strong><span>${esc(distinct.slice(0,6).join(' · '))}${distinct.length>6?' …':''}</span></div><div class="harmony-summary-actions">${buttons}${context.guitarCapable===false?'':`<button type="button" class="button harmony-grip-entry" data-action="harmony-tool:family" title="${canChoose?gripLabel:'Selecteer eerst een akkoord.'}" aria-label="${gripLabel}" ${canChoose?'':'disabled'}>${uiIcon('harmony-shell')}<span class="harmony-grip-caption">${gripLabel}</span></button>`}</div></div>`;
}

export function openHarmonyPalette(groupId,context,{open,close,show}={}){
  const group=groupId==='all'
    ?{label:'Akkoordbewerking zoeken',tools:HARMONY_TOOLS}
    :HARMONY_GROUPS.find(g=>g.id===groupId);
  if(!group)return;
  const modal=document.createElement('dialog');modal.className='modal composition-palette harmony-palette';
  modal.innerHTML=`<header class="harmony-dialog-header"><h2>${esc(group.label)}</h2>${iconButton('close','Sluiten','close')}</header><div class="harmony-scope">${esc(context.chords.length?context.chords.length+' geselecteerde akkoorden':context.range?'Geselecteerde passage':'Hele partij')}</div><input class="palette-search" type="search" aria-label="Bewerking zoeken" placeholder="Zoeken"><div class="composition-palette-grid">${group.tools.map(t=>{const a=harmonyToolAvailability(t,context);return `<button type="button" class="button" data-harmony-tool="${t.id}" title="${esc(a.reason||t.label)}" aria-label="${esc(t.label)}" ${a.enabled?'':'disabled'}>${uiIcon(t.icon)}<small>${esc(t.label)}</small></button>`;}).join('')}</div>`;
  const trigger=document.activeElement;
  let openingTool=false;
  if(show)show(modal);else {document.body.append(modal);modal.showModal();}
  modal.addEventListener('click',e=>{
    const button=e.target.closest('[data-harmony-tool],[data-h-action]');if(!button||button.disabled)return;
    openingTool=Boolean(button.dataset.harmonyTool&&open);
    modal.close();
    if(openingTool)open(button.dataset.harmonyTool);
  });
  const search=modal.querySelector('input');
  search.addEventListener('input',()=>{
    for(const button of modal.querySelectorAll('[data-harmony-tool]')){
      button.hidden=!commandMatches(`harmony-tool:${button.dataset.harmonyTool}`,harmonyTool(button.dataset.harmonyTool).label,search.value);
      // Standalone dialogs sit outside the workspace's [hidden] rule.
      button.style.display=button.hidden?'none':'';
    }
  });
  if(groupId==='all')search.focus({preventScroll:true});
  modal.addEventListener('close',()=>{
    const host=modal.parentElement;
    modal.remove();
    if(!openingTool&&(!show||!host?.querySelector('dialog[open]')))trigger?.focus?.({preventScroll:true});
    close?.();
  },{once:true});
  return modal;
}

/** Native dialog provides focus trapping and Escape. Preview has its own state. */
export function openHarmonyWorkbench(toolId,context,actions={}){
  let tool=harmonyTool(toolId);if(!tool)return;
  const eligibility=harmonyToolAvailability(tool,context);
  if(!eligibility.enabled&&(eligibility.instrumentOnly||!(toolId==='family'&&context.allChords.length)))throw Error(eligibility.reason);
  const moment=harmonyMoment(context),rootNote=context.chords.length?null:context.notes[0];
  const spelling=rootNote?sourceSpelling(rootNote):null;
  const noteRoot=spelling?spelling.step+(spelling.alter<0?'b'.repeat(-spelling.alter):'#'.repeat(spelling.alter)):rootNote?pitchClassName(rootNote.midi):null;
  const startSymbol=tool.panel==='construct'&&noteRoot?noteRoot:moment.chord?.symbol||context.key;
  const initial=parseHarmonyChord(startSymbol);
  const known=initial.status==='known',hasFormula=['known','ambiguous'].includes(initial.status);
  const savedContext=(context.settings.harmonyContexts||[]).find(row=>row.beat===moment.chord?.beat&&
    (row.symbol===moment.chord.symbol||sameHarmony(parseHarmonyChord(row.symbol),parseHarmonyChord(moment.chord.symbol))));
  const s={scope:context.chords.length||context.notes.length?'selection':'global',index:0,symbol:startSymbol,root:hasFormula?initial.rootName:context.key,
    quality:hasFormula&&HARMONY_QUALITIES.some(q=>q.id===initial.quality)?initial.quality:'',bass:initial.bassName||'',customDegrees:known?initial.degrees.map(d=>d.label):null,buildMode:'symbol',
    family:context.preferences.family||'auto',neck:context.preferences.neckPosition==='auto'?'auto':Math.min(context.maxFret,context.preferences.neckPosition+context.capo),symbolEdit:['original','melody'].includes(context.mode)?'notation':'music',
    bassMode:context.preferences.inversions?'any':'root',strict:false,voicingType:toolId==='drop2'?'drop2':toolId==='drop3'?'drop3':'any',
    externalBass:'',melody:'',rootless:false,mode:['original','melody'].includes(context.mode)?'combined':context.mode,genre:context.settings.walkdownGenre||'any',
    selectedCandidate:0,scaleRoot:context.key,scaleFamily:'major',rotation:0,direction:'ascending',convention:'jazz',customSteps:'2 2 1 2 2 2 1',
    compareRotation:5,compareFamily:'major',seventh:true,analysisKey:context.key,analysisMode:context.keyMode==='minor'?'minor':'major',targetKey:'G',
    preserveMelody:true,phraseEnd:false,interval:2,up:true,transposeMethod:'chromatic',division:.5,chromatic:true,level:context.level||'beginner',help:context.level==='expert',manualFrets:['x',3,2,0,1,0]};
  if(savedContext){Object.assign(s,{externalBass:savedContext.externalBass==null?'':namedMidi(savedContext.externalBass).name,melody:savedContext.melody==null?'':namedMidi(savedContext.melody).name,rootless:savedContext.rootless??false,genre:savedContext.genre??'any',strict:savedContext.strictTones??false,exact:savedContext.exact??false});if(!['drop2','drop3'].includes(toolId))s.voicingType=savedContext.voicingType??'any';}
  if(toolId==='manual')s.manual=true;
  if(toolId==='construct'||['root','degrees','omit','alter','bass'].includes(toolId))s.buildMode=toolId==='construct'?'symbol':'build';
  if(toolId==='refinger')s.exact=true;
  let preview=null,original=[],request=null,valid=true,status='',closed=false,applying=false,pendingPointer=false,needsRender=false,cacheKey='',voicingCache;
  const modal=document.createElement('dialog');modal.className='modal harmony-dialog';
  const trigger=document.activeElement;
  const chords=()=>s.scope==='global'?context.allChords:context.chords.length?context.chords:moment.chord?[moment.chord]:[];
  const current=()=>chords()[Math.min(s.index,chords().length-1)]||moment.chord;
  const currentMoment=()=>{if(s.scope==='selection'&&!context.chords.length)return moment;const c=current();return {chord:c,beat:c?.beat??moment.beat,notes:soundingAt(context.allNotes,c?.beat??moment.beat)};};
  const grip=(symbol,notes)=>chordGripPreview({symbol,notes:notesForGrip(notes),tuning:context.tuning,capo:context.capo,compact:true}).replace('<svg ','<svg focusable="false" pointer-events="none" ');
  const scopeControl=()=>`<div class="scope-switch" role="group" aria-label="Bereik van de wijziging"><button type="button" data-h-action="scope:selection" aria-pressed="${s.scope==='selection'}" ${context.chords.length?'':'disabled'}>${uiIcon('select')}Selectie · ${context.chords.length}</button><button type="button" data-h-action="scope:global" aria-pressed="${s.scope==='global'}">${uiIcon('selection-all')}Hele partij</button></div>`;
  const chordControl=()=>chords().length>1?choice('Akkoord','index',s.index,chords().map((c,i)=>[i,c.symbol+' · maat '+(context.measures.findIndex(m=>c.beat>=m.start&&c.beat<m.start+m.length)+1)])):'';
  const previewConfig=()=>({tuning:context.tuning,capo:context.capo,maxFret:context.maxFret,family:s.family,neckPosition:s.neck==='auto'?'auto':Number(s.neck),bassMode:s.bassMode,strictTones:s.strict,voicingType:s.voicingType,externalBass:midiInput(s.externalBass),rootless:s.rootless,melody:midiInput(s.melody),limit:12});
  const voicingOptions=()=>{const c=previewConfig();return {externalBass:c.externalBass,melody:c.melody,rootless:s.rootless,voicingType:s.voicingType,genre:s.genre,strictTones:s.strict,exact:Boolean(s.exact)};};
  const ranked=result=>rankHarmonyVoicings(result,{genre:s.genre});
  const getVoicings=(symbol,extra={})=>{const config={...previewConfig(),symbol,...extra,limit:48},key=JSON.stringify([config,s.genre]);if(cacheKey!==key){voicingCache=ranked(generateHarmonyVoicings(config));cacheKey=key;}return voicingCache;};
  const currentOriginal=()=>currentMoment().notes;
  const fixedFor=chord=>{
    if(s.mode!=='combined'||tool.id==='refinger')return {};
    const start=chord?.beat??moment.beat,index=context.allChords.findIndex(c=>c.beat===start),end=context.allChords[index+1]?.beat??context.measures.at(-1)?.start+context.measures.at(-1)?.length;
    return {fixedNotes:context.allNotes.filter(n=>n.role!=='accompaniment'&&n.beat<end-1e-7&&n.beat+n.duration>start+1e-7),startBeat:start,endBeat:end};
  };
  const symbolControls=()=>`${choice('Wijzigen','symbolEdit',s.symbolEdit,[['notation','Alleen akkoordnotatie'],['music','Akkoord en gespeelde grepen']])}${s.symbolEdit==='music'?choice('Bronnoten','mode',s.mode,[['combined','Behouden + begeleiding'],['accompaniment','Vervangen door begeleiding']]):''}`;
  const symbolProposal=changes=>{
    const row=changes.find(row=>row.beat===current()?.beat)||changes[0],chord=context.allChords.find(c=>c.beat===row?.beat),definition=parseHarmonyChord(row?.symbol||'');
    const result=definition.status==='none'?{candidates:[{notes:[],frets:Array(6).fill(null)}]}:definition.status==='known'?getVoicings(row.symbol,{...fixedFor(chord)}):{candidates:[]};
    const candidate=result.candidates[0],music=s.symbolEdit==='music';
    return {candidate,valid:changes.every(row=>['known','none'].includes(parseHarmonyChord(row.symbol).status))&&(!music||Boolean(candidate)),request:{kind:'reharmonize',scope:s.scope,mode:music?s.mode:'notation',changes,voicingOptions:voicingOptions(),...(music&&candidate?{rows:[{beat:row.beat,frets:candidate.frets}]}:{})},reason:result.reason};
  };
  const renderConstruct=()=>{
    let def;
    if(s.buildMode==='symbol')def=parseHarmonyChord(s.symbol);
    else def=constructHarmonyChord({root:s.root,quality:s.quality,bass:s.bass,...(s.customDegrees?{degrees:s.customDegrees}:{})});
    const tones=def.degrees||[];
    const readOnly=context.guitarCapable===false||Boolean(rootNote&&s.scope==='selection');
    const proposal=readOnly?null:symbolProposal(chords().map(c=>({beat:c.beat,symbol:def.symbol}))),selected=proposal?.candidate;
    original=currentOriginal();preview=readOnly?chordPreviewNotes(def):s.symbolEdit==='notation'?null:selected?[...selected.notes,...(selected.retainedNotes||[]).filter(n=>n.beat<=currentMoment().beat+1e-7&&n.beat+n.duration>currentMoment().beat+1e-7)].map(n=>({...n,beat:0,duration:2})):[];
    valid=proposal?.valid??def.status==='known';request=proposal?.request??null;
    const degreeRows=tones.map((d,i)=>`<div class="harmony-degree-row"><strong>${esc(d.label)}</strong><span>${esc(d.name)}</span>${iconButton('degree:'+i+':-1','Deze akkoordtoon een halve toon verlagen','pitch-down')}${iconButton('degree:'+i+':1','Deze akkoordtoon een halve toon verhogen','pitch-up')}${iconButton('degree:'+i+':remove','Deze akkoordtoon weglaten','harmony-omit',tones.length<2?'disabled':'')}</div>`).join('');
    const explanation=readOnly?'Bouw een akkoord vanaf de gekozen toon en beluister de samenklank.':valid?(s.symbolEdit==='notation'?'Alleen de akkoordnotatie verandert; de gespeelde noten blijven gelijk.':'Akkoord en gespeelde greep veranderen samen; tijd en selectie blijven behouden.'):proposal?.reason||def.explanation||'De bronnotatie blijft behouden.';
    return {visual:`<div class="harmony-visual-pair">${pitchCircle({tones,root:def.rootName})}${intervalStack({tones})}</div>${toneLegend({tones:tones.map(d=>({...d,degree:d.label})),root:def.rootName})}${selected?grip(def.symbol,selected.notes):''}${explain(explanation,readOnly?'De grote terts klinkt majeur, de kleine terts klinkt mineur. De bastoon kan een andere akkoordtoon zijn.':'Een akkoordnaam beschrijft de harmonie. Het diagram is één speelbare uitvoering. Bas en bovenstem kunnen daarvan andere rollen hebben.')}`,
      controls:`${readOnly?'':scopeControl()+chordControl()+symbolControls()}<div class="builder-mode-switch"><button type="button" data-h-action="build-mode:symbol" aria-pressed="${s.buildMode==='symbol'}">${uiIcon('text')}Symbool</button><button type="button" data-h-action="build-mode:build" aria-pressed="${s.buildMode==='build'}">${uiIcon('harmony-construct')}Opbouwen</button></div>${s.buildMode==='symbol'?field('Akkoord','symbol',s.symbol,'maxlength="60" autocomplete="off" spellcheck="false"'):`<div class="fields">${field('Grondtoon','root',s.root,'maxlength="5"')}${choice('Akkoordsoort','quality',s.quality,HARMONY_QUALITIES.map(q=>[q.id,q.label]))}</div>${field('Bas · leeg = vrij','bass',s.bass,'placeholder="Bijvoorbeeld E" maxlength="5"')}`}<div class="harmony-degree-grid">${degreeRows}</div><div class="harmony-control-row">${choice('Graad toevoegen','addDegree','9',['2','3','4','5','6','b7','7','9','b9','#9','11','#11','13','b13'])}${iconButton('degree-add','Deze graad toevoegen','harmony-add')}</div>${def.status==='ambiguous'?'<p class="harmony-status" data-level="warning">Alt laat meerdere alteraties open. Kies concrete graden.</p>':''}${!readOnly&&!selected&&valid?'<p class="hint">Geen greep binnen het huidige zoekprofiel. De akkoordopbouw zelf blijft geldig.</p>':''}`};
  };
  const renderVoicings=()=>{
    const c=current(),at=currentMoment(),index=context.allChords.findIndex(x=>x.beat===c?.beat),previous=context.allChords[index-1],next=context.allChords[index+1];
    const symbol=c?.symbol||'Geselecteerde klank';
    const before=previous?soundingAt(context.allNotes,previous.beat).filter(n=>n.role==='accompaniment'):[];
    const after=next?soundingAt(context.allNotes,next.beat).filter(n=>n.role==='accompaniment'):[];
    const currentNotes=tool.id==='refinger'?at.notes:at.notes.filter(n=>n.role==='accompaniment');
    const exact=(tool.id==='refinger'||s.exact)?(tool.id==='refinger'?at.notes:currentNotes.length?currentNotes:at.notes).map(n=>n.midi):null;
    const config={...previewConfig(),symbol:c?.symbol||'',previous:before,following:after,...fixedFor(c),...(exact?.length?{exactPitches:exact}:{} )};
    let result;
    if(s.manual){
      const frets=s.manualFrets.map(x=>String(x).trim().toLowerCase()==='x'||x===''?null:Number(x));
      if(frets.some(f=>f!==null&&(!Number.isInteger(f)||f<0||f>context.maxFret-context.capo)))throw Error('Gebruik x of een geldige fret vanaf de capo.');
      const notes=frets.flatMap((f,i)=>f===null?[]:[{midi:context.tuning[i]+context.capo+f,string:6-i,str:6-i,fret:f}]);
      const check=validateManualHarmonyVoicing(frets,config);
      result={candidates:check.candidate?[check.candidate]:[],reason:check.error,coverage:check.coverage,total:check.candidate?1:0};
    }else result=getVoicings(config.symbol,config);
    const selected=result.candidates[Math.min(s.selectedCandidate,result.candidates.length-1)];
    preview=selected?[...selected.notes,...(selected.retainedNotes||[]).filter(n=>n.beat<=at.beat+1e-7&&n.beat+n.duration>at.beat+1e-7)].map(n=>({...n,beat:0,duration:2})):[];original=at.notes.map(n=>({...n,beat:0,duration:2}));
    valid=Boolean(selected);request=selected?(tool.id==='refinger'?{kind:'refinger',notes:at.notes,positions:selected.notes}:{kind:'voicings',scope:s.scope,mode:s.mode,voicingOptions:voicingOptions(),rows:[{beat:c.beat,frets:selected.frets}]}):null;
    const chosenIndex=Math.max(0,Math.min(s.selectedCandidate,result.candidates.length-1));
    const visibleCandidates=result.candidates.map((v,i)=>({v,i})).filter(({i})=>s.expandedCandidates||i<(chosenIndex>=6?5:6)||i===chosenIndex);
    const positionLabel=v=>{const frets=v.notes.filter(n=>n.fret>0).map(n=>n.physicalFret??n.fret+context.capo),low=Math.min(...frets),high=Math.max(...frets);return !frets.length?'Open snaren':'Fret '+low+(high!==low?'–'+high:'');};
    const familyLabel=families.find(([id])=>id===s.family)?.[1]||'Vrij';
    const gripScope=tool.id==='refinger'?`<div class="harmony-scope">${uiIcon('notes')}${at.notes.length} klinkende noten · dezelfde toonhoogten en duren</div>`:scopeControl();
    const definition=parseHarmonyChord(symbol),region=harmonyNeckRegion(s.neck,{capo:context.capo,maxFret:context.maxFret});
    const gripSymbol=v=>{
      const pc=((v.bass%12)+12)%12;
      // With another bass player the guitar's lowest note is not the ensemble
      // bass. Keep that harmonic symbol; the card labels the guitar bass apart.
      if(definition.status!=='known'||s.externalBass.trim()||!Number.isInteger(v.bass)||pc===definition.bass||pc===definition.root&&definition.bass===null)return symbol;
      const bass=definition.degrees.find(d=>d.pitchClass===pc)?.name||pitchClassName(v.bass);
      const base=definition.bass===null?symbol:symbol.slice(0,symbol.lastIndexOf('/'));
      return base+'/'+bass;
    };
    const neckControl=`${choice('Midden van halsgebied','neck',s.neck,[['auto','Vrij'],...Array.from({length:Math.min(21,context.maxFret-context.capo)},(_,i)=>context.capo+i+1)])}<small class="harmony-neck-region" data-neck-from="${region?.from??''}" data-neck-to="${region?.to??''}">${region?'Fret '+region.from+'–'+region.to:'Hele hals'} · alle ${context.tuning.length} snaren</small>`;
    const neckExplanation=region?`<details class="harmony-explanation harmony-neck-region-explanation"><summary>${uiIcon('harmony-position')}Halsgebied bekijken</summary>${staticVisual(guitarNeck({tuning:context.tuning,capo:context.capo,maxFret:context.maxFret,startFret:region.from-context.capo,endFret:region.to-context.capo,physicalLabels:true,compact:true,tones:definition.status==='known'?definition.degrees:notesWithNames(at.notes),selected:selected?.notes||[],title:'Akkoordtonen in het voorkeursgebied, op alle snaren'}),'Akkoordtonen · fysieke fretten')}<small>Het gebied is een voorkeur; iedere greep wordt apart op bereik en speelbaarheid gecontroleerd.</small></details>`:'';
    const gallery=visibleCandidates.map(({v,i})=>{
      const checked=i===chosenIndex,bass=v.bassName||pitchClassName(v.bass),position=positionLabel(v);
      const label='Kies greep '+(i+1)+' · '+symbol+' · '+position+' · '+bass+' als gitaarbas, '+v.frets.map(f=>f===null?'x':f).join(' ');
      const diagram=grip(gripSymbol(v),v.notes).replace(/<details[\s\S]*?<\/details>/g,'');
      return `<div class="harmony-grip-option ${checked?'is-selected':''}" data-selected="${checked}"><button type="button" class="harmony-grip-choice harmony-grip-pick ${checked?'is-selected':''}" data-h-action="candidate:${i}" title="${esc(label)}" aria-pressed="${checked}" aria-label="${esc(label)}"><span data-harmony-choice-indicator data-selected="${checked}" aria-hidden="true">${checked?uiIcon('check'):''}</span>${diagram}<small class="harmony-grip-location"><span class="harmony-grip-bass">${uiIcon('harmony-bass')}<span>Gitaarbas ${esc(bass)}</span></span><span>${esc(position)}</span></small></button></div>`;
    }).join('');
    const comparison=selected?`<details class="harmony-grip-comparison" ${s.comparisonOpen?'open':''}><summary>${uiIcon('harmony-compare')}Nu en gekozen greep</summary><div class="harmony-comparison"><div class="harmony-comparison-card"><h3>Nu</h3>${grip(symbol,currentNotes.length?currentNotes:at.notes)}</div><div class="harmony-comparison-card"><h3>Gekozen greep ${chosenIndex+1}</h3>${grip(gripSymbol(selected),selected.notes)}</div></div>${staticVisual(voiceLeadingDiagram({from:notesWithNames(currentNotes.length?currentNotes:at.notes),to:notesWithNames(selected.notes),title:'Vergelijking van klinkende tonen'}),'Zo bewegen de tonen')}${explain(selected.explanation||'Dezelfde akkoordidentiteit, met een andere ligging op de gitaar.',`${selected.missingTones?.length?'Niet gespeeld: '+selected.missingTones.map(t=>typeof t==='string'?t:t.name).join(', ')+'. ':''}${voicingLesson(tool.id,s.family)} Een koppeling op register is één mogelijke verbinding; de notatie bepaalt de zelfstandige stemmen.`)}</details>`:'';
    return {visual:`${selected?`<section class="harmony-choice-area"><div class="harmony-gallery-heading"><h3 class="harmony-step-title"><span class="harmony-step-number">2</span>${esc(symbol)} · Kies een greep</h3><button type="button" class="button icon-button" data-h-action="view-comparison" title="Vergelijk met nu" aria-label="Vergelijk met nu">${uiIcon('harmony-compare')}</button></div><div class="harmony-grip-gallery harmony-grip-selector">${gallery}</div><div class="harmony-gallery-actions">${result.candidates.length>6?`<button type="button" class="button" data-h-action="more-grips" aria-expanded="${Boolean(s.expandedCandidates)}">${uiIcon('next')}${s.expandedCandidates?'Minder grepen':'Meer grepen'}</button>`:''}</div></section>${comparison}`:`<div class="harmony-empty">${uiIcon('harmony-position')}<p>${esc(result.reason||'Geen greep binnen deze combinatie.')}</p></div>`}`,
      selectionNote:selected?`<span class="harmony-selected-grip">${uiIcon('check')}<strong>${esc(gripSymbol(selected)+' · '+familyLabel)}</strong><span>${esc(positionLabel(selected))}</span></span>`:'',
      controls:`<div class="harmony-step"><h3 class="harmony-step-title"><span class="harmony-step-number">1</span>Type en halspositie</h3>${gripScope}${chordControl()}<div class="harmony-family-choices">${families.map(([id,label])=>`<button type="button" data-h-action="family:${id}" class="button harmony-choice" aria-pressed="${s.family===id}">${uiIcon(id==='shell'?'harmony-shell':id==='power'?'harmony-power':id==='barre'?'harmony-barre':id==='open'?'harmony-open':'harmony-position')}<small>${label}</small></button>`).join('')}</div><div class="fields"><div>${neckControl}</div>${choice('Basvoorkeur','bassMode',s.bassMode,[['root','Grondtoon onderaan'],['any','Elke akkoordtoon']])}</div>${neckExplanation}</div><details class="harmony-explanation" ${['drop2','drop3','voicings','refinger','manual','style'].includes(tool.id)?'open':''}><summary>${uiIcon('settings')}Meer voorkeuren</summary>${choice('Ligging','voicingType',s.voicingType,[['any','Vrij'],['close','Gesloten'],['spread','Gespreid'],['drop2','Drop 2 · vier stemmen'],['drop3','Drop 3 · vier stemmen']])}${tool.id==='refinger'?'':toggle('Exact dezelfde hoogten','exact',s.exact)}${toggle('Alle akkoordtonen','strict',s.strict)}${tool.id==='refinger'?'':choice('Uitvoering','mode',s.mode,[['combined','Melodie + begeleiding'],['accompaniment','Begeleiding']])}</details><details class="harmony-explanation" ${tool.id==='style'?'open':''}><summary>${uiIcon('harmony-ensemble')}Bezetting en klank</summary>${choice('Stijlcontext','genre',s.genre,styles)}${field('Vaste melodietoon','melody',s.melody,'placeholder="Bijvoorbeeld C5" maxlength="6"')}${field('Bas van andere speler','externalBass',s.externalBass,'placeholder="Bijvoorbeeld C2" maxlength="6"')}${toggle('Grondtoon bij de bassist','rootless',s.rootless)}<small>Stijl rangschikt; toon- en basvoorwaarden blijven apart.</small></details><details class="harmony-explanation" ${s.manual?'open':''}><summary>${uiIcon('harmony-grip')}Eigen greep</summary>${toggle('Eigen snaarkeuze','manual',s.manual)}<div class="harmony-manual-frets">${s.manualFrets.map((f,i)=>field(String(6-i),'fret'+i,f,'maxlength="2" aria-label="Fret op snaar '+(6-i)+'"')).join('')}</div><small>× = stil · 0 = open vanaf capo</small></details><button type="button" class="button harmony-save-preference" data-h-action="preferences" ${(s.scope==='global'?context.allChords:context.chords).length?'':'disabled'} title="Bewaar als voorkeur; eerder gekozen grepen blijven behouden">${uiIcon('settings')}Bewaar voorkeur</button><small>${tool.id==='refinger'?'Alleen snaar en fret veranderen.':s.manual?'De eigen greep geldt voor het getoonde akkoord.':'Gebruik past de gekozen greep toe. De overige geselecteerde akkoorden krijgen een passende verbinding.'}</small>`};
  };
  const scaleConfiguration=()=>({family:s.scaleFamily==='custom'?{steps:tokenList(s.customSteps).map(Number),name:'Eigen stapcyclus'}:s.scaleFamily,root:s.scaleRoot,rotation:Number(s.rotation),direction:s.direction,convention:s.convention});
  const renderScales=()=>{
    const config=scaleConfiguration(),scale=scaleFamily(config.root,config.family,config.rotation,{direction:config.direction,convention:config.convention});
    const chord=parseHarmonyChord(current()?.symbol||s.symbol),arpeggio=tool.id==='arpeggios';
    const tones=arpeggio?(chord.status==='known'?chord.degrees:[]):scale.notes;
    const sequence=tones.map((n,i)=>({...n,midi:arpeggio?parseSpelledPitch(chord.rootName+'3').midi+n.semitones:n.midi,beat:i*.5,duration:.5}));
    preview=sequence;original=arpeggio?currentOriginal():scaleFamily(s.scaleRoot,s.compareFamily,Number(s.compareRotation)).notes.map((n,i)=>({...n,beat:i*.5,duration:.5}));
    request=null;valid=true;
    return {visual:`<h3>${esc(arpeggio?chord.symbol:scale.name)}</h3>${context.guitarCapable===false?'':guitarNeck({tuning:context.tuning,capo:context.capo,maxFret:context.maxFret,endFret:context.maxFret-context.capo,tones,root:arpeggio?chord.rootName:s.scaleRoot})}${toneLegend({tones:tones.map(n=>({...n,degree:n.label})),root:s.scaleRoot})}<div class="harmony-visual-pair">${pitchCircle({tones,root:s.scaleRoot})}${intervalStack({tones})}</div>${explain(arpeggio?(chord.status==='known'?'Akkoordtonen achter elkaar: dezelfde harmonie, een andere aanslagverdeling.':chord.status==='none'?'N.C. heeft geen te spelen akkoordtonen.':'De bronnotatie heeft nog geen concrete akkoordopbouw.'):s.level==='beginner'?'Beluister de tonen van deze toonladder van hoog naar laag of omgekeerd.':scale.explanation,'Hoor de gekozen tonen boven hun referentietoon. Dezelfde verzameling bewijst geen tooncentrum. Familie, begintrap en melodisch gedrag zijn verschillende keuzes.')}`,
      controls:`${field('Referentietoon','scaleRoot',s.scaleRoot,'maxlength="5"')}${choice('Familie','scaleFamily',s.scaleFamily,[...SCALE_FAMILIES.map(f=>[f.id,f.label]),['custom','Eigen stapcyclus']])}${s.scaleFamily==='custom'?field('Stappen · samen 12','customSteps',s.customSteps,'maxlength="60"'):''}${choice('Begintrap / modus','rotation',s.rotation,Array.from({length:scale.rotationCount},(_,i)=>[i,SCALE_FAMILIES.find(f=>f.id===s.scaleFamily)?.modeNames?.[i]||'Rotatie '+(i+1)]))}<div class="fields">${choice('Richting','direction',s.direction,[['ascending','Stijgend'],['descending','Dalend']])}${choice('Melodisch mineur','convention',s.convention,[['jazz','Zelfde materiaal'],['classical','Klassieke leerboekvorm']])}</div><details class="harmony-explanation" ${tool.id==='parallel'?'open':''}><summary>${uiIcon('harmony-compare')}Vergelijking A</summary>${choice('Familie A','compareFamily',s.compareFamily,SCALE_FAMILIES.map(f=>[f.id,f.label]))}${choice('Rotatie A','compareRotation',s.compareRotation,Array.from({length:SCALE_FAMILIES.find(f=>f.id===s.compareFamily)?.steps.length||7},(_,i)=>[i,'Rotatie '+(i+1)]))}</details><div class="harmony-status">${esc(scale.steps.join(' · '))} halve tonen</div><small>12-TET · microtonale tradities vragen een eigen model.</small>`};
  };
  const renderHarmony=()=>{
    const c=current(),scale=scaleFamily(s.analysisKey,s.analysisMode),list=diatonicChords(s.analysisKey,s.analysisMode,0,{seventh:s.seventh});
    const source=chords(),steps=[];
    for(const chord of source){
      const previous=steps.at(-1);
      if(previous?.chord.symbol===chord.symbol)previous.count++;
      else steps.push({chord,count:1,analysis:romanNumeral(chord.symbol,{key:s.analysisKey,mode:s.analysisMode})});
    }
    const fixedNotes=s.preserveMelody?context.allNotes.filter(n=>n.role!=='accompaniment'&&n.beat<(source[s.index+1]?.beat??(c?.beat??0)+4)&&n.beat+n.duration>(c?.beat??0)):[];
    const alternatives=tool.id==='substitute'&&c?harmonyAlternatives(c.symbol,{key:s.analysisKey,keyMode:s.analysisMode,nextSymbol:source[s.index+1]?.symbol,melody:fixedNotes}):[];
    const displayed=tool.id==='substitute'?alternatives:list;
    const selected=displayed[Math.min(s.selectedCandidate,displayed.length-1)];
    const def=selected?parseHarmonyChord(selected.symbol):null;
    original=currentOriginal();valid=Boolean(context.guitarCapable!==false&&def?.status==='known'&&context.chords.length);
    const proposal=valid?symbolProposal([{beat:c.beat,symbol:selected.symbol}]):null;
    preview=proposal?(s.symbolEdit==='notation'?null:proposal.candidate?[...proposal.candidate.notes,...(proposal.candidate.retainedNotes||[]).filter(n=>n.beat<=currentMoment().beat+1e-7&&n.beat+n.duration>currentMoment().beat+1e-7)].map(n=>({...n,beat:0,duration:2})):[]):def?.status==='known'?chordPreviewNotes(def):[];
    request=proposal?.request||null;if(proposal)valid=proposal.valid;
    let visual=`${fifthsWheel({root:s.analysisKey})}<div class="harmony-function-path">${steps.map(row=>`<span><strong>${esc(row.chord.symbol)}</strong><small>${esc(row.analysis.label)}${row.count>1?` · ${row.count}×`:''}</small></span>`).join('')}</div>`;
    let resultList=displayed.map((item,i)=>`<button type="button" class="harmony-result" data-h-action="candidate:${i}" aria-pressed="${i===s.selectedCandidate}"><strong>${esc(item.symbol)}</strong><small>${esc(item.roman||item.label||'')}</small></button>`).join('');
    let short=tool.id==='substitute'?selected?.explanation||'Geen alternatief binnen de gekozen voorwaarden.':s.level==='beginner'?'Deze akkoorden worden gemaakt met de tonen van dezelfde toonladder.':'De akkoorden volgen uit tertsenstapeling binnen deze ladder.';
    let detail='Een trapnummer is een relatie met het gekozen centrum. Functie en slotwerking vragen bovendien frase, melodie en bas. Een andere harmonie houdt niet automatisch dezelfde melodische kleur.';
    if(tool.id==='cadences'){
      const labels=candidateCadences(steps.map(step=>step.chord),{key:s.analysisKey,mode:s.analysisMode,phraseEnd:s.phraseEnd,melody:fixedNotes});
      resultList=labels.map(l=>`<div class="harmony-result"><strong>${esc(l.label)}</strong><small>${esc(l.detail)}</small></div>`).join('');
      request=null;valid=true;preview=source.flatMap((row,i)=>chordPreviewNotes(parseHarmonyChord(row.symbol)).map(n=>({...n,beat:i*2})));short='Dit zijn slotkandidaten binnen het gekozen functionele profiel.';
    }
    if(tool.id==='function'){request=null;valid=true;short=s.level==='beginner'?'Het cijfer vertelt op welke toon van de ladder het akkoord begint.':'De traprelatie volgt uit de gekozen toonsoort. De omliggende muziek bepaalt de functie.';}
    if(tool.id==='modulation'){
      const target=diatonicChords(s.targetKey,s.analysisMode,0,{seventh:s.seventh});
      const same=list.filter(a=>target.some(b=>a.pitchClasses.every(pc=>b.pitchClasses.includes(pc))&&a.pitchClasses.length===b.pitchClasses.length));
      resultList=same.map((a,i)=>`<button class="harmony-result" type="button" data-h-action="pivot:${esc(a.symbol)}"><strong>${esc(a.symbol)}</strong><small>${esc(a.roman)} / ${esc(target.find(b=>a.pitchClasses.every(pc=>b.pitchClasses.includes(pc)))?.roman||'')}</small></button>`).join('')||'<p class="hint">Geen gemeenschappelijk ladderakkoord in dit profiel.</p>';
      short='Deze akkoorden kunnen beide toonsoorten verbinden. Een nieuw centrum vraagt bevestiging in het vervolg.';request=null;valid=true;
    }
    return {visual:visual+`<div class="harmony-results">${resultList}</div>${selected&&tool.id!=='modulation'?toneLegend({tones:selected.notes||selected.degrees||[],root:def?.rootName}):''}${explain(short,detail)}`,
      controls:`${chordControl()}${request?symbolControls():''}<div class="fields">${field('Centrum','analysisKey',s.analysisKey,'maxlength="5"')}${choice('Toonmateriaal','analysisMode',s.analysisMode,[['major','Majeur'],['minor','Natuurlijk mineur'],['harmonic-minor','Harmonisch mineur'],['melodic-minor','Melodisch mineur']])}</div>${toggle('Septiemakkoorden','seventh',s.seventh)}${tool.id==='substitute'?toggle('Bronmelodie vastzetten','preserveMelody',s.preserveMelody):''}${tool.id==='cadences'?toggle('Selectie is een frase-einde','phraseEnd',s.phraseEnd):''}${tool.id==='modulation'?field('Nieuw centrum','targetKey',s.targetKey,'maxlength="5"'):''}${selected?.changes?`<div class="harmony-change-list"><span>+ ${esc(selected.changes.added.join(' · ')||'—')}</span><span>− ${esc(selected.changes.removed.join(' · ')||'—')}</span></div>`:''}${tool.id==='substitute'?`<small>${s.preserveMelody?'De vastgezette melodie blijft behouden. Dit profiel verlangt akkoordtonen; andere spanningen zijn nog niet onderzocht.':'Vrije harmonie; de bronmelodie kan buiten de voorgestelde akkoordtonen vallen.'}</small>`:''}<small>Een geïsoleerd akkoord bepaalt geen genre of toonsoort.</small>`};
  };
  const renderIdentify=()=>{
    const at=currentMoment(),def=parseHarmonyChord(at.chord?.symbol||''),external=midiInput(s.externalBass);
    const analysis=analyseHarmonyNotes(at.notes,{symbol:at.chord?.symbol,key:s.analysisKey,externalBass:external});
    const sounding=notesWithNames(at.notes),tones=def.status==='known'?def.degrees:sounding;
    preview=at.notes;original=at.notes;request=null;valid=true;
    if(context.guitarCapable!==false&&s.interpretation&&at.chord){const proposed=parseHarmonyChord(s.interpretation),actual=new Set(at.notes.map(n=>n.midi%12)),expected=new Set([...(proposed.pitchClasses||[]),...(proposed.bass===null||proposed.bass===undefined?[]:[proposed.bass])]);valid=proposed.status==='known'&&actual.size===expected.size&&[...actual].every(pc=>expected.has(pc));request={kind:'rename',beat:at.chord.beat,symbol:s.interpretation};if(!valid)status='Deze lezing veronderstelt andere of extra tonen. De bron blijft behouden.';else status='Alleen de naam verandert; noten en greep blijven gelijk.';}
    const candidates=analysis.candidates||[];
    const bass=at.notes.length?esc(namedMidi(Math.min(...at.notes.map(n=>n.midi))).name):'—';
    const ensemble=at.notes.length||external!==null?esc(namedMidi(Math.min(...at.notes.map(n=>n.midi),...(external===null?[]:[external]))).name):'—';
    const label=s.level==='beginner'?'Laagste toon samen':'Ensemblebas';
    const showGrip=context.guitarCapable!==false;
    return {visual:`<div class="harmony-visual-pair">${pitchCircle({tones:sounding,root:def.rootName})}${intervalStack({tones})}</div>${toneLegend({tones:sounding,root:def.rootName})}${showGrip?grip(at.chord?.symbol||'Samenklank',at.notes):''}<div class="harmony-results">${candidates.slice(0,8).map((c,i)=>`<button type="button" class="harmony-result" data-h-action="interpretation:${i}" aria-pressed="${s.interpretation===(c.symbol||c.name)}"><strong>${esc(c.symbol||c.name)}</strong><small>${esc(c.explanation||c.reason||'Mogelijke lezing')}</small></button>`).join('')}</div>${explain(analysis.explanation||'Dezelfde tonen kunnen meer dan één akkoordnaam ondersteunen.',[...(analysis.caveats||[]),'De hoogte en het verloop helpen bepalen welke toon de melodie draagt.'].join(' '))}`,
      controls:`${chordControl()}${field(s.level==='beginner'?'Toonsoort':'Harmonisch centrum','analysisKey',s.analysisKey,'maxlength="5"')}${field('Bas van andere speler','externalBass',s.externalBass,'placeholder="Bijvoorbeeld C2" maxlength="6"')}<dl class="harmony-facts"><dt>${showGrip?'Gitaarbas':'Laagste toon in partij'}</dt><dd>${bass}</dd><dt>${label}</dt><dd>${ensemble}</dd><dt>Genoteerd</dt><dd>${esc(at.chord?.symbol||'Geen akkoordnaam')}</dd><dt>Positie in het stuk</dt><dd>${esc(Number(at.beat.toFixed(3)))} ${at.beat===1?'kwarttel':'kwarttellen'}</dd></dl><small>${at.notes.length} ${at.notes.length===1?'klinkende noot':'klinkende noten'}</small>`};
  };
  const renderCompare=()=>{
    const at=currentMoment(),second=context.chords[1],after=second?soundingAt(context.allNotes,second.beat):at.notes;
    const def=parseHarmonyChord(at.chord?.symbol||''),external=midiInput(s.externalBass);
    const comparison=compareVoiceLeading(at.notes,after);
    original=at.notes;preview=after;valid=true;request=null;
    const bass=at.notes.length?Math.min(...at.notes.map(n=>n.midi)):null,ensemble=bass===null?external:external===null?bass:Math.min(bass,external);
    return {visual:`<div class="harmony-comparison"><div class="harmony-comparison-card"><h3>A · ${esc(at.chord?.symbol||'Nu')}</h3>${grip(at.chord?.symbol||'',at.notes)}</div><div class="harmony-comparison-card"><h3>B · ${esc(second?.symbol||'Dezelfde klank')}</h3>${grip(second?.symbol||at.chord?.symbol||'',after)}</div></div>${voiceLeadingDiagram({from:notesWithNames(at.notes),to:notesWithNames(after),title:'Een mogelijke toonverbinding'})}${explain(bass===null?'Geen klinkende gitaarbas.':`Gitaarbas ${namedMidi(bass).name}${ensemble!==null?' · ensemblebas '+namedMidi(ensemble).name:''}.`,`${def.status==='known'&&bass!==null&&bass%12!==def.root?'De gitaar heeft een andere laagste toon dan de grondtoon. ':''}Een bassist kan de ensemblebas veranderen zonder de gitaar te wijzigen. ${comparison.explanation||'De getoonde registerkoppeling is geen bewijs van zelfstandige stemidentiteit.'}`)}`,
      controls:`${field('Bas van andere speler','externalBass',s.externalBass,'placeholder="Bijvoorbeeld C2" maxlength="6"')}<div class="harmony-facts"><span>${at.notes.length} → ${after.length} tonen</span><span>${new Set(at.notes.map(n=>n.midi%12)).size} → ${new Set(after.map(n=>n.midi%12)).size} toonklassen</span></div><small>Vergelijk één eigenschap tegelijk. Toonhoogte, register, aanslag en klankduur zijn afzonderlijke keuzes.</small>`};
  };
  const renderConnections=()=>{
    const source=chords();
    const result=planHarmonyConnections({chords:source,notes:context.allNotes,tuning:context.tuning,capo:context.capo,maxFret:context.maxFret,kind:tool.id==='walkup'?'walkup':tool.id==='line-cliche'?'line-cliche':tool.id==='turnaround'?'turnaround':tool.id==='target'?'target':'walkdown',key:s.analysisKey,keyMode:context.keyMode,genre:s.genre,division:Number(s.division),allowChromatic:s.chromatic,preserveMelody:s.preserveMelody,startBeat:context.range?.startBeat,endBeat:context.range?.endBeat});
    const selected=result.candidates[s.selectedCandidate-1];
    const start=context.range?.startBeat??source[0]?.beat??0,end=context.range?.endBeat??source.at(-1)?.beat??start;
    valid=Boolean(selected);request=selected?{kind:'connection',candidate:selected,scope:'selection',preserveMelody:s.preserveMelody}:null;
    const range={startBeat:start,endBeat:end};original=harmonyPassageNotes(context.allNotes,range);preview=selected?(actions.materialPreview?.(request,range)||selected.notes):original;
    const path=selected?.bassLine||selected?.notes||[];
    const compact=values=>values.length>8?[...values.slice(0,6),'…',values.at(-1)]:values;
    const route=notes=>compact(notes.map(note=>note.pitchName||namedMidi(note.midi).name)).join(' → ');
    const slots=`<div class="harmony-connection-compare ${result.candidates.length?'':'harmony-connection-empty'}"><figure><figcaption>${uiIcon('chords')}Origineel</figcaption><span>${esc(compact(source.map(chord=>chord.symbol)).join(' → ')||'Geen akkoordselectie')}</span></figure><figure><figcaption>${uiIcon('harmony-walkdown')}Voorstel</figcaption><span>${esc(path.length?route(path):result.reason||'Kies een verbinding.')}</span></figure></div>`;
    const variants=result.candidates.length?`<div class="harmony-results"><button type="button" class="harmony-result" data-h-action="candidate:0" aria-pressed="${s.selectedCandidate===0}">${uiIcon('original-tempo')}<strong>Origineel</strong></button>${result.candidates.map((c,i)=>`<button type="button" class="harmony-result" data-h-action="candidate:${i+1}" aria-pressed="${s.selectedCandidate===i+1}"><strong>${esc(c.label||'Verbinding '+(i+1))}</strong><small>${esc(route(c.bassLine||c.notes)||'Nieuwe harmonie')}</small></button>`).join('')}</div>`:'';
    const diagram=path.length?guitarNeck({tuning:context.tuning,capo:context.capo,maxFret:context.maxFret,startFret:0,endFret:context.maxFret-context.capo,positions:path,tones:notesWithNames(path)}):'';
    const positions=path.length?`<details class="harmony-explanation"><summary>${uiIcon('harmony-position')}Noten, snaar en fret</summary><div class="harmony-connection-path">${path.map(n=>`<span><strong>${esc(n.pitchName||namedMidi(n.midi).name)}</strong><small>Snaar ${esc(n.string)} · fret ${esc(n.fret)} · tel ${Number(n.beat.toFixed(2)).toLocaleString('nl')}</small></span>`).join('')}</div></details>`:'';
    return {visual:`${slots}${variants}${diagram}${positions}${selected?explain(selected.explanation,selected.assumptions?.join(' ')||result.coverage?.description):''}`,
      controls:`${choice('Genre','genre',s.genre,styles)}${field('Centrum','analysisKey',s.analysisKey,'maxlength="5"')}${choice('Afstand tussen tonen','division',s.division,[[1,'Kwart'],[.5,'Achtste'],[.25,'Zestiende']])}${toggle('Chromatische tonen toestaan','chromatic',s.chromatic)}${toggle('Bronmelodie behouden','preserveMelody',s.preserveMelody)}`};
  };
  const renderTranspose=()=>{
    const interval=intervals.find(i=>i[0]===Number(s.interval))||intervals[2],direction=s.up?1:-1;
    original=context.notes;
    preview=original.map(n=>{const name=n.spelling?String(n.spelling.step||n.spelling.letter||'')+(n.spelling.alter<0?'b'.repeat(-n.spelling.alter):'#'.repeat(n.spelling.alter||0))+n.spelling.octave:namedMidi(n.midi).name;const changed=transposeSpelledPitch(name,{diatonic:interval[1]*direction,semitones:interval[0]*direction});return {...n,midi:changed.midi,name:changed.text};});
    valid=preview.length>0&&preview.every(n=>n.midi>=0&&n.midi<=127);
    request={kind:'transpose',semitones:interval[0]*direction,diatonic:interval[1]*direction,range:context.range};
    return {visual:`${voiceLeadingDiagram({from:notesWithNames(original.slice(0,8)),to:preview.slice(0,8),title:'Exacte intervaltranspositie'})}${explain('Alle gekozen tonen en akkoordgrondtonen verplaatsen over hetzelfde interval.','Duur en onderlinge intervallen blijven behouden. De nieuwe greep kan veranderen; capo en alleen de toonsoortaanduiding wijzigen zijn andere bewerkingen.')}`,
      controls:`${choice('Interval','interval',s.interval,intervals.map(([h,d,label])=>[h,label]))}${choice('Richting','up',s.up?'up':'down',[['up','Hoger'],['down','Lager']])}<small>De gekozen noten en akkoorden verplaatsen samen. De overige passage blijft behouden.</small>`};
  };
  let previousControls='';const detailsState=new Map();
  const detailsWithKeys=()=>{const counts=new Map();return [...modal.querySelectorAll('details')].map(node=>{const text=node.querySelector(':scope>summary')?.textContent.trim()||'',n=counts.get(text)||0;counts.set(text,n+1);return {node,key:text+':'+n};});};
  const render=()=>{
    if(closed)return;
    if(modal.dataset.harmonyTool)for(const {node,key} of detailsWithKeys())detailsState.set(modal.dataset.harmonyTool+'|'+key,node.open);
    const focused=modal.contains(document.activeElement)?document.activeElement:null,name=focused?.name,focusAction=focused?.dataset.hAction,start=focused?.selectionStart,end=focused?.selectionEnd;
    let content;preview=null;request=null;original=[];valid=true;
    try{content=({construct:renderConstruct,voicings:renderVoicings,scales:renderScales,harmony:renderHarmony,identify:renderIdentify,compare:renderCompare,connections:renderConnections,transpose:renderTranspose})[tool.panel]();previousControls=content.controls;}
    catch(error){valid=false;status=error.message;content={visual:`<div class="harmony-empty">${uiIcon('harmony-construct')}<p>${esc(error.message)}</p></div>`,controls:previousControls};}
    const group=HARMONY_GROUPS.find(g=>g.tools.includes(tool));
    const applyLabel=request?.kind==='reharmonize'?(request.mode==='notation'?'Akkoordnotatie wijzigen':'Akkoord en greep toepassen'):tool.id==='refinger'?'Gebruik deze snaarposities':tool.panel==='voicings'?(chords().length===1?'Gebruik deze greep':`Gebruik voor ${chords().length} akkoorden`):tool.panel==='connections'?'Verbinding toepassen':tool.panel==='transpose'?'Passage transponeren':tool.panel==='identify'?'Akkoordnaam toepassen':tool.id==='substitute'?'Dit akkoord vervangen':s.symbolEdit==='notation'?'Akkoordnotatie wijzigen':'Akkoord en greep toepassen';
    const toolLabel=harmonyToolLabel(tool,context);
    modal.setAttribute('aria-label',toolLabel);
    const tabs=HARMONY_GROUPS.map(g=>{
      const tools=g.tools.filter(t=>!harmonyToolAvailability(t,context).instrumentOnly);
      if(!tools.length)return '';
      const enabled=tools.some(t=>harmonyToolAvailability(t,context).enabled||t.id==='family'&&context.allChords.length);
      const reason=enabled?'':harmonyToolAvailability(tools[0],context).reason;
      return `<button type="button" data-h-action="group:${g.id}" aria-pressed="${g===group}" aria-disabled="${!enabled}" data-help-text="${esc(reason)}" title="${esc(reason||g.label)}">${uiIcon(tools[0].icon)}<span>${esc(g.label)}</span></button>`;
    }).join('');
    const subtools=group.tools.map(t=>{
      const a=harmonyToolAvailability(t,context);
      if(a.instrumentOnly)return '';
      const enabled=a.enabled||t.id==='family'&&context.allChords.length;
      const label=harmonyToolLabel(t,context);
      return iconButton('tool:'+t.id,label,t.icon,`data-harmony-tool="${t.id}" aria-pressed="${t===tool}" aria-disabled="${!enabled}" data-help-text="${esc(enabled?'':a.reason)}"`,enabled?label:a.reason);
    }).join('');
    modal.innerHTML=`
      <header class="harmony-dialog-header">
        <div><h2>${esc(toolLabel)}</h2><div class="harmony-scope">${uiIcon(context.range?'select':'selection-all')}<span>${esc(context.range?.label||'Muzikaal onderzoek')}</span></div></div>
        <div class="tool-actions"><label class="harmony-learning-level"><span>Niveau</span><select name="level">${theoryLevelOptions(s.level)}</select></label>${iconButton('help','Meer of minder uitleg','harmony-ear',`aria-pressed="${Boolean(s.help)}"`)}${iconButton('close','Sluiten · Escape','close')}</div>
      </header>
      <nav class="harmony-tabs" aria-label="Harmonieonderwerpen">${tabs}</nav>
      <div class="harmony-subtools" role="group" aria-label="${esc(group.label)}">${subtools}</div>
      <p class="harmony-selection-reason" role="status" hidden></p>
      <div class="harmony-workbench">
        <section class="harmony-visual-stage" aria-label="Muzikaal voorbeeld">${visualAffordances(content.visual,tool.panel)}</section>
        <section class="harmony-controls" aria-label="Keuzes">${content.controls}</section>
      </div>
      <footer class="harmony-dialog-footer">
        <div class="tool-actions"><button type="button" class="button harmony-audition" data-h-action="audition-original" aria-label="A · huidige muziek beluisteren" ${original?.length?'':'disabled'}>${uiIcon('play')}Nu</button><button type="button" class="button harmony-audition" data-h-action="audition-preview" aria-label="B · voorbeeld beluisteren" ${preview?.length?'':'disabled'}>${uiIcon('play')}${tool.panel==='voicings'?'Gekozen greep':'Voorbeeld'}</button>${iconButton('stop','Voorbeeld stoppen','stop')}</div>
        <div class="harmony-footer-selection">${content.selectionNote||''}<p class="harmony-status" aria-live="polite" ${!valid?'data-level="warning"':''}>${esc(status)}</p></div>
        <div class="tool-actions">${request?`<button type="button" class="button primary" data-h-action="apply" ${valid?'':'disabled'}>${uiIcon('check')}${esc(applyLabel)}</button>`:`<button type="button" class="button" data-h-action="close">Gereed</button>`}</div>
      </footer>`;
    for(const control of modal.querySelectorAll('[name]')){
      const n=control.name;
      if(/^fret[0-5]$/.test(n))control.value=s.manualFrets[Number(n.slice(4))];
      else if(Object.hasOwn(s,n)&&control.type!=='checkbox')control.value=n==='up'?(s.up?'up':'down'):String(s[n]);
    }
    modal.dataset.harmonyTool=tool.id;
    for(const {node,key} of detailsWithKeys())if(detailsState.has(tool.id+'|'+key))node.open=detailsState.get(tool.id+'|'+key);
    if(s.help)for(const details of modal.querySelectorAll('details.harmony-explanation'))details.open=true;
    const restore=name?modal.querySelector(`[name="${CSS.escape(name)}"]`):focusAction?modal.querySelector(`[data-h-action="${CSS.escape(focusAction)}"]`):null;
    restore?.focus?.({preventScroll:true});if(restore&&Number.isInteger(start)&&restore.setSelectionRange)try{restore.setSelectionRange(start,end);}catch{}
    actions.rendered?.();
  };
  const refresh=()=>{if(pendingPointer){needsRender=true;return;}render();};
  const apply=async(preferencesOnly=false)=>{
    if(needsRender&&!applying&&!closed){needsRender=false;pendingPointer=false;render();}
    if(applying||closed||!valid&&!preferencesOnly)return;
    applying=true;modal.setAttribute('aria-busy','true');
    for(const control of modal.querySelectorAll('button,input,select,textarea'))if(!['close','stop'].includes(control.dataset.hAction))control.disabled=true;
    try{
    let change=request;
    const relativeNeck=s.neck==='auto'?'auto':Math.max(1,Number(s.neck)-context.capo);
    if(preferencesOnly)change={kind:'preferences',scope:s.scope,preferences:{family:s.family,neckPosition:relativeNeck,inversions:s.bassMode==='any'}};
    else if(tool.panel==='voicings'&&!s.manual&&tool.id!=='refinger'){
      const rows=[];let previous=[];
      const chosenFrets=[...request.rows[0].frets];
      for(const [i,chord] of chords().entries()){
        const at=soundingAt(context.allNotes,chord.beat),accompaniment=at.filter(n=>n.role==='accompaniment'),exact=s.exact?(accompaniment.length?accompaniment:at).map(n=>n.midi):null;
        let result;
        if(i===s.index)result={candidates:[{frets:chosenFrets,notes:chosenFrets.flatMap((f,i)=>f===null?[]:[{midi:context.tuning[i]+context.capo+f,string:6-i,str:6-i,fret:f}])}]};
        else result=ranked(generateHarmonyVoicings({...previewConfig(),symbol:chord.symbol,previous,...fixedFor(chord),...(exact?.length?{exactPitches:exact}:{}),limit:48}));
        const v=result.candidates[0];
        if(!v)throw Error('Geen passende greep voor '+chord.symbol+'. De muziek is niet veranderd.');
        rows.push({beat:chord.beat,frets:v.frets});previous=v.notes;
        if(i%8===0){modal.querySelector('.harmony-dialog-footer .harmony-status').textContent=`Grepen voorbereiden · ${i+1}/${chords().length}`;await new Promise(r=>requestAnimationFrame(r));if(closed)return;}
      }
      change={kind:'voicings',scope:s.scope,mode:s.mode,voicingOptions:voicingOptions(),rows,preferences:{family:s.family,neckPosition:relativeNeck,inversions:s.bassMode==='any'}};
    }
    if(change?.kind==='reharmonize'&&change.mode!=='notation'){
      const rows=[];let previous=[];
      for(const [i,row] of change.changes.entries()){
        const chosen=change.rows?.find(r=>r.beat===row.beat),chord=context.allChords.find(c=>c.beat===row.beat),definition=parseHarmonyChord(row.symbol);
        const candidate=chosen?{frets:chosen.frets,notes:chosen.frets.flatMap((f,index)=>f===null?[]:[{midi:context.tuning[index]+context.capo+f,string:6-index,fret:f}])}:definition.status==='none'?{frets:Array(6).fill(null),notes:[]}:ranked(generateHarmonyVoicings({...previewConfig(),symbol:row.symbol,previous,...fixedFor(chord),limit:48})).candidates[0];
        if(!candidate)throw Error('Geen passende greep voor '+row.symbol+'. De muziek is niet veranderd.');
        rows.push({beat:row.beat,frets:candidate.frets});previous=candidate.notes;
        if(i%8===0){modal.querySelector('.harmony-dialog-footer .harmony-status').textContent=`Akkoorden voorbereiden · ${i+1}/${change.changes.length}`;await new Promise(r=>requestAnimationFrame(r));if(closed)return;}
      }
      change={...change,rows};
    }
    if(!change||closed)return;
    await actions.apply?.(change);
    modal.close('applied');
    }finally{applying=false;modal.removeAttribute('aria-busy');if(!closed&&modal.isConnected)render();}
  };
  const handle=async button=>{
    const id=button.dataset.hAction;if(!id)return;
    if(button.getAttribute('aria-disabled')==='true'){showDisabledReason(button);return;}
    if(id==='close'){modal.close();return;}
    if(id==='stop'){actions.stop?.();return;}
    if(applying)return;
    if(id==='audition-preview'||id==='audition-original'){await actions.audition?.(id==='audition-preview'?preview:original,{title:id==='audition-preview'?'Voorbeeld':'Huidige muziek',tempo:context.tempo,tuning:context.tuning,capo:context.capo});return;}
    if(id==='apply'||id==='preferences'){button.disabled=true;try{await apply(id==='preferences');}finally{if(button.isConnected)button.disabled=false;}return;}
    if(id==='help'){s.help=!s.help;if(!s.help)for(const details of modal.querySelectorAll('details.harmony-explanation'))details.open=false;refresh();return;}
    if(id.startsWith('scope:')){s.scope=id.split(':')[1];s.index=0;s.selectedCandidate=0;refresh();return;}
    if(id.startsWith('build-mode:')){const next=id.split(':')[1];if(next==='symbol'&&s.buildMode==='build')s.symbol=constructHarmonyChord({root:s.root,quality:s.quality,bass:s.bass,...(s.customDegrees?{degrees:s.customDegrees}:{})}).symbol;s.buildMode=next;if(s.buildMode==='build'){const c=parseHarmonyChord(s.symbol);if(['known','ambiguous'].includes(c.status)){s.root=c.rootName;s.bass=c.bassName||'';s.quality=HARMONY_QUALITIES.some(q=>q.id===c.quality)?c.quality:'';s.customDegrees=c.status==='known'?c.degrees.map(d=>d.label):null;}}refresh();return;}
    if(id.startsWith('family:')){s.family=id.split(':')[1];s.selectedCandidate=0;refresh();return;}
    if(id.startsWith('candidate:')){s.selectedCandidate=Number(id.split(':')[1]);refresh();return;}
    if(id==='more-grips'){s.expandedCandidates=!s.expandedCandidates;refresh();return;}
    if(id==='view-comparison'){s.comparisonOpen=true;const details=modal.querySelector('.harmony-grip-comparison');if(details)details.open=true;refresh();modal.querySelector('.harmony-grip-comparison')?.scrollIntoView({block:'start',behavior:'smooth'});return;}
    if(id.startsWith('degree:')){const [,index,operation]=id.split(':'),d=(s.buildMode==='symbol'?parseHarmonyChord(s.symbol):constructHarmonyChord({root:s.root,quality:s.quality,bass:s.bass,...(s.customDegrees?{degrees:s.customDegrees}:{})}));if(!['known','ambiguous'].includes(d.status))return;s.root=d.rootName;s.bass=d.bassName||'';s.customDegrees=d.degrees.map(n=>n.label);const target=d.degrees[Number(index)];if(operation==='remove')s.customDegrees.splice(Number(index),1);else{const alter=target.alter+Number(operation);s.customDegrees[Number(index)]=(alter<0?'b'.repeat(-alter):'#'.repeat(alter))+target.degree;}s.buildMode='build';refresh();return;}
    if(id==='degree-add'){const d=s.buildMode==='symbol'?parseHarmonyChord(s.symbol):constructHarmonyChord({root:s.root,quality:s.quality,bass:s.bass,...(s.customDegrees?{degrees:s.customDegrees}:{})});if(!['known','ambiguous'].includes(d.status))return;s.root=d.rootName;s.bass=d.bassName||'';s.customDegrees=[...d.degrees.map(n=>n.label),modal.querySelector('[name=addDegree]').value];s.buildMode='build';refresh();return;}
    if(id.startsWith('tool:')||id.startsWith('group:')){
      const next=id.startsWith('tool:')?harmonyTool(id.slice(5)):HARMONY_GROUPS.find(g=>g.id===id.slice(6))?.tools.find(t=>harmonyToolAvailability(t,context).enabled||t.id==='family'&&context.allChords.length);
      if(!next)return;tool=next;s.selectedCandidate=0;s.manual=tool.id==='manual';s.exact=tool.id==='refinger';s.voicingType=tool.id==='drop2'?'drop2':tool.id==='drop3'?'drop3':'any';status='';refresh();return;
    }
    if(id.startsWith('pivot:')){const d=parseHarmonyChord(id.slice(6));await actions.audition?.(chordPreviewNotes(d),{tempo:context.tempo,title:d.symbol,tuning:context.tuning,capo:context.capo});return;}
    if(id.startsWith('interpretation:')){
      const at=currentMoment(),result=analyseHarmonyNotes(at.notes,{symbol:at.chord?.symbol,key:s.analysisKey,externalBass:midiInput(s.externalBass)}),selected=result.candidates[Number(id.split(':')[1])];
      if(!selected)return;s.interpretation=selected.symbol;status='';refresh();return;
    }
  };
  function showDisabledReason(target){
    const reason=target?.closest('[data-help-text]')?.dataset.helpText;
    const output=modal.querySelector('.harmony-selection-reason');
    if(output){output.hidden=!reason;output.textContent=reason||'';}
  }
  modal.addEventListener('focusin',event=>showDisabledReason(event.target));
  modal.addEventListener('pointerover',event=>showDisabledReason(event.target));
  modal.addEventListener('pointerdown',e=>{pendingPointer=Boolean(e.target.closest('button,[role="button"]'));});
  modal.addEventListener('pointerup',()=>{pendingPointer=false;setTimeout(()=>{if(needsRender){needsRender=false;render();}},0);});
  modal.addEventListener('pointercancel',()=>{pendingPointer=false;needsRender=false;});
  modal.addEventListener('click',e=>{const button=e.target.closest('[data-h-action]');if(button&&!button.disabled)handle(button).catch(error=>{status=error.message;refresh();});});
  modal.addEventListener('change',e=>{
    if(applying)return;
    const field=e.target;if(!field.name||field.name==='addDegree')return;
    if(field.reportValidity&&!field.reportValidity())return;
    const name=field.name;if(/^fret[0-5]$/.test(name))s.manualFrets[Number(name.slice(4))]=field.value;
    else if(name==='up')s.up=field.value==='up';
    else if(name==='quality'){s.quality=field.value;s.customDegrees=null;s.buildMode='build';}
    else s[name]=field.type==='checkbox'?field.checked:['index','rotation','compareRotation','selectedCandidate','interval','division'].includes(name)?Number(field.value):field.value;
    if(name==='scaleFamily'||name==='compareFamily'){s.rotation=0;s.compareRotation=0;}
    if(name==='level'){
      setTheoryLevel(s.level);
      s.help=s.level==='expert';
      for(const details of modal.querySelectorAll('details.harmony-explanation'))details.open=s.help;
    }
    if(name==='index'){s.interpretation=null;s.symbol=current()?.symbol||'C';const d=parseHarmonyChord(s.symbol);if(['known','ambiguous'].includes(d.status)){s.root=d.rootName;s.bass=d.bassName||'';s.quality=HARMONY_QUALITIES.some(q=>q.id===d.quality)?d.quality:'';s.customDegrees=d.status==='known'?d.degrees.map(n=>n.label):null;}}
    s.selectedCandidate=0;s.expandedCandidates=false;status='';refresh();
  });
  modal.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();e.target.dispatchEvent(new Event('change',{bubbles:true}));}});
  modal.addEventListener('close',()=>{
    closed=true;
    actions.stop?.();
    const host=modal.parentElement;
    modal.remove();
    if(!actions.show||!host?.querySelector('dialog[open]'))trigger?.focus?.({preventScroll:true});
    actions.rendered?.();
  },{once:true});
  render();if(actions.show)actions.show(modal);else {document.body.append(modal);modal.showModal();}actions.rendered?.();
  return modal;
}
