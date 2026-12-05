import { D5_STATIONS, stationForRibbon, stationLabel, d5Rail, d5PaletteButton, d5WritePanel, d5NoteQuickActions } from './renderer/d5-workspace.mjs';
import { createSourceWorkspace } from './renderer/d5-source-workspace.mjs';
import { recognizedPdfReview } from './renderer/d5-source-model.mjs';
import { createD5Practice } from './renderer/d5-practice.mjs';
import { createD5Output } from './renderer/d5-output.mjs';
import { createChordWorkspace } from './renderer/d5-chord-workspace.mjs';
import { chordChangesOnlyEnabled, chordChangesOnlyLabel } from './chord-display.mjs';
import { chordDisplayOptions } from './renderer/chord-display-options.mjs';
import { chordSystemZoomLimit,createChordScoreFocus } from './renderer/d5-chord-score-focus.mjs';
import { ZOOM_PRESETS, attachWheelZoom, ensembleScale, paperScale, wheelScale, zoomAtPoint } from './renderer/score-zoom.mjs';
import { bindWorkspaceKeyboard } from './renderer/workspace-keyboard.mjs';
import { bindStepBarKeyboard } from './ui/step-bar.mjs';
import { resolveWheelShortcut, shortcutForAction } from './renderer/keyboard-shortcuts.mjs';
import { adjacentNotes, copyNotePassage, measureKeyboardTarget, pastedNotes } from './renderer/note-keyboard.mjs';
import {createWorkspacePartsPanel} from './renderer/workspace-parts.mjs';
import './workspace-styles.mjs';
import { createPageLayout, layoutUnits } from './renderer/page-layout.mjs';
import { createSheetAppearance, sheetScale } from './renderer/sheet-appearance.mjs';
import { createSheetEditorPreview } from './renderer/sheet-editor-preview.mjs';
import { activeLayoutControl, queueSheetFormChange } from './renderer/sheet-form-focus.mjs';
import {bindInterfaceAppearance, interfaceScales, interfaceThemes, readInterfaceAppearance, saveInterfaceAppearance} from './interface-appearance.mjs';
import { normalizeSelection, getSelectionSummary, dominantSheetSelection, itemPracticeRange, mixedChordPreferences, updateChordPreferences, validateChordCells, chordCellsToChordPro, addChordCell, moveChordCell, removeChordCell, validateTempoRows, beatGrid, manualHitsFromGrid } from './workspace-model.mjs';
import { getRecognizedScoreChoices, getSourceDocument, parseChordText, searchMusic, resolveMusicPart, previewMusicPart } from './sources.mjs';
import { scanPartChoices } from './renderer/scan-part-choices.mjs';
import { usesSampledLibraryReview } from './pdf-known-layouts.mjs';
import { arrangeScore, createArrangementOptions, editablePitchRange, noteFretPositions, previewWalkdown, transposeChord, pitchClass, parseChord, updateNotePitchOverrides, walkdownsInMeasures, compareChordVoicings } from './arrangement.mjs';
import { instrumentDefinition, instrumentPlaybackPreset, CLEFS } from './instruments.mjs';

import { PracticeSession, planPractice, gradePractice, recordAttempt, summarizeAttempts, readManualHits, performedPracticeMeasures, CLICK_OFFSET_MS } from './practice.mjs';
import { renderSheet } from './notation.mjs';
import { barlineExample, editorDiagram, editorWindows, layoutScopes, showLayoutGuide } from './editor-preview.mjs';
import { sheetSizeSettings } from './sheet-sizes.mjs';

import { projectBytes, verifyScore } from './project.mjs';
import { chordGripPreview,neckPositionPicker,validateGripFingers } from './chord-inspector.mjs';
import { startInputCheck } from './input-check.mjs';
import {createEditHistory} from './edit-history.mjs';
import {rememberSource,sourceReviewIssues,workspaceSource} from './source-review.mjs';
import {openSourceComparison} from './source-comparison.mjs';
import {reviewFragment} from './score-fragment.mjs';
import {captureWorkspaceFocus,restoreWorkspaceFocus} from './workspace-focus.mjs';
import { bindRibbonDisclosureScroll } from './ribbon-disclosure-scroll.mjs';

import {uiIcon,hasUiIcon,ICON_GENRES,ICON_GENRE_LABELS,refreshUiIcons,setIconGenre} from './ui-icons.mjs';
import {asciiPitchText,genreKeyChoices,genrePitchText,harmonyProjectGenre,projectGenre} from './project-genre.mjs';
import {compositionKeys,measureTonalities,rockAccidentalsExplanation,rockExplicitKey,tonalityLabel} from './score-tonality.mjs';
import {changeProjectGenre} from './genre-transition.mjs';
import {createGenreTextView} from './renderer/genre-text-view.mjs';
import {notationIconFor} from './notation-icons.mjs';
import { CHORD_DURATIONS, validateChordBuilder, builderFromText, builderToText, updateBuilderMetadata, updateBuilderChord, insertBuilderBar, moveBuilderBar, removeBuilderBar, moveBuilderChord, chordDurationText, chordDurationBeats } from './chord-builder-model.mjs';
import {tempoLine} from './tempo-line.mjs';
import {composerChordDegree,composerHeader,composerView,durationChoices,durationGlyph} from './composer-ui.mjs';

import { builderFromScore, compositionToText, mergeCompositionText, remapArrangementState } from './composition-model.mjs';
import {changeMeter,repartitionBuilderBars,chordDuration} from './chord-builder-model.mjs';
import {updateNoteExpressionOverrides,expressionMarkActive,expressionMarkValues,NOTE_DYNAMICS,NOTE_ARTICULATIONS,NOTE_TECHNIQUES,NOTE_FINGERINGS,NOTE_ORNAMENTS,NOTE_EXPRESSION_LABELS} from './note-expression.mjs';
import {suggestVoicings,scaleNotes,modulationPivots,buildChordSymbol,CHORD_QUALITIES,SCALE_TYPES} from './harmony-explorer.mjs';
import {scoreTempoPoints,tempoAt} from './tempo-model.mjs';
import {COMPOSITION_GROUPS,getCompositionTool,compositionToolAvailability} from './composition-tools.mjs';
import { applyArrangedCompositionOperation } from './composition-session.mjs';
import {STAFF_CLEF_CHOICES,staffClefAt,staffCount} from './staff-clefs.mjs';

import {createWorkspaceDocking} from './workspace-docking.mjs';
import {DOCK_TOOLS} from './dock-layout.mjs';
import {harmonyContext,harmonySettingsPatch,harmonyAuditionScore,harmonyPassageNotes} from './harmony-session.mjs';
import {describeTheorySelection,scoreTheory} from './score-theory.mjs';
import {openScoreTheory,scoreTheoryBand,scoreTheoryBands,theoryLevel} from './score-theory-view.mjs';
import { harmonyRibbonSummary, openHarmonyWorkbench } from './harmony-workbench.mjs';
import {harmonyTool,harmonyToolAvailability,harmonyToolLabel} from './harmony-tools.mjs';
import {materializeHarmonyEdit} from './harmony-material.mjs';
import {blankWorkspaceScore,partTabsMarkup,fileRibbonControls,ribbonTaskMarkup,partSymbol,partDisplayNames,clefDiagram} from './workspace-shell.mjs';
import {WORKSPACE_RIBBONS,workspaceTasks} from './neutral-navigation.mjs';
import { createPartsWorkspace, storeActivePart, appendWorkspaceScore, attachWorkspaceSource, getWorkspacePartSource, switchWorkspacePart } from './parts-workspace.mjs';
import {createNoteEntryController,entryCursorMatches} from './note-entry.mjs';
import {percussionInstrumentVoices} from './note-entry-pitches.mjs';
import {createNoteInsertionMenu} from './renderer/note-insertion.mjs';
import {withEditedMeasureRhythm} from './renderer/note-edit-rhythm.mjs';
import {restForId} from './measure-rhythm.mjs';
import {copyMeasurePassage,pasteMeasurePassage} from './measure-clipboard.mjs';
import {openProgressionWorkbench} from './progression-workbench.mjs';
import { chordWorkflowMarkup } from './chord-workflow.mjs';
import {materializeProgressionProposal} from './progression-model.mjs';
import {parseManualPart} from './manual-score-entry.mjs';
import {emptyEntryGuide,scoreKeyOptions} from './new-score-ui.mjs';
import {writtenInterval,writtenKeyName,writtenToSounding} from './written-part.mjs';
import {validatePerformanceOrder} from './navigation.mjs';
import {createPlaybackCursor} from './playback-cursor.mjs';
import {compactEnsembleHeight,renderEnsembleSheet} from './ensemble-sheet.mjs';
import { monitoredPracticeMix } from './practice-mix.mjs';

import {createPracticeLookahead} from './practice-lookahead.mjs';
import { auditStart, ribbonCommand, filterRibbonCommands, describeRibbonCommand, ribbonLegendShowsScore, updateRibbonLegend } from './audit-c-workspace.mjs';

import { createRibbonCommandDialogs } from './renderer/ribbon-command-dialogs.mjs';
import { createWorkspaceMixer } from './renderer/workspace-mixer.mjs';
import { createProjectFiles } from './renderer/project-files.mjs';
import { appliedCompositionMaterial, compositionBasis as buildCompositionBasis, composerMaterial as buildComposerMaterial } from './renderer/composer-material.mjs';
import { bindCommandContext, createCommandRegistry } from './renderer/command-registry.ts';
import { navigationCommands } from './renderer/navigation-commands.mjs';
import { notationCommands } from './renderer/notation-commands.mjs';
import { practiceCommands } from './renderer/practice-commands.mjs';
import { filesCommands } from './renderer/files-commands.mjs';
import { guitarCommands } from './renderer/guitar-commands.mjs';
import { composerCommands } from './renderer/composer-commands.mjs';
import { layoutCommands } from './renderer/layout-commands.mjs';

bindInterfaceAppearance();
bindRibbonDisclosureScroll(document);
bindStepBarKeyboard(document);

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const api = globalThis.guitarist;
const notationAreas=new Set(['compose','measures','expression']);
const icons = {
  music:'⌕', parts:'≡', edit:'✎', practice:'▷', output:'⇩', open:'↗', save:'↓', back:'‹', next:'›', plus:'+', close:'×', check:'✓', play:'▷', stop:'■', undo:'↶', file:'▤', settings:'⋮',
};
const path = [ ['music','Muziek'], ['parts','Partij'], ['edit','Bewerken'], ['practice','Oefenen'], ['output','Bladeditor'] ];
const instrument = { guitar:'Gitaar', bass:'Bas', other:'Melodische partij', drums:'Slagwerk' };
const examples={
  starter:'{title: Eerste akkoorden}\n{artist: Guitarist Companion}\n{key: C}\n{tempo: 72}\n{time: 4/4}\n| C | Am | F | G7 | C | Am | G7 | C |',
  jazz:'{title: Eerste omloop}\n{artist: Guitarist Companion}\n{key: Bb}\n{tempo: 84}\n{time: 4/4}\n| Bb7 | G7 | Cm7 | F7 | Bb7 | Gm7 | Cm7 F7 | Bb7 |',
};
const defaultPractice = { firstMeasure:1, lastMeasure:4, bpm:84, followTempo:true,loops:1, loopLocked:false, countInBars:1, instrumentProgram:24, mode:'score', click:true, backing:true, latencyMs:0, tempoEdits:[], attempts:[], manual:'' };
const state = { view:'music', tab:'search', score:null, partId:null, pending:null, settings:null, edited:null, query:{}, results:null, discovered:null, edition:null, selection:[], anchor:null, measure:0, page:1, zoom:'fit', sheetTab:'layout', sheetItem:null, measureSpan:null, markupAnchor:null, walkdownSearch:null, walkdownAnchor:null, walkdownPick:false, busy:null, practice:{...defaultPractice}, playing:false, dirty:false, notice:'', alerts:[], undo:[] };
Object.assign(state,{activeSelection:null,inspector:'guitar',panelOpen:true,outlineOpen:false,loopLocked:false,exports:[],projectName:'',builder:null,tempoRows:[],selectionMode:'auto',ribbonTab:'chords',guitarScope:'global',homeRoute:null,recentProjects:[],recentWarning:null,noteSelection:[],isExample:false});
Object.assign(state,{partStates:{},documents:{},importMode:null,sheetView:'part',practicePanelOpen:false,mixerOpen:false,soloParts:new Set(),playLoading:false,practiceMicStatus:''});
function readRibbonPreference(name,fallback){
  try{return JSON.parse(localStorage.getItem('gc.ribbon.'+name))??fallback;}catch{return fallback;}
}
function setRibbonPreference(name,value){
  try{localStorage.setItem('gc.ribbon.'+name,JSON.stringify(value));}catch{}
}
Object.assign(state,{offerStart:false,compactPane:false,commandList:readRibbonPreference('display','raster')==='list',commandFilters:new Map()});
let editHistory;
state.analysisVisible=false;
async function refreshRecents(){if(!api?.recentProjects)return;try{const result=await api.recentProjects();state.recentProjects=result.items;state.recentWarning=result.warning;}catch{state.recentWarning='Recente projecten konden niet worden gelezen.';}}
function recentProjectsView({heading=true}={}){
  return `<section class="recent-projects">${heading?'<h2>Recente werkmappen</h2>':''}${state.recentWarning?`<p role="status">${escape(state.recentWarning)}</p>`:''}
    ${state.recentProjects.length?state.recentProjects.map(row=>`<article><button type="button" class="button recent-project" data-action="recent-open:${escape(row.fileId)}">${uiIcon('project-folder')}<span><strong>${escape(row.title||row.name)}</strong><small>${escape(row.location)}</small>${row.missing?'<small class="recent-missing">Bestand ontbreekt of is verplaatst</small>':''}</span></button><button type="button" class="button recent-remove" data-action="recent-remove:${escape(row.fileId)}" aria-label="${escape(`${row.title||row.name} uit recente werkmappen verwijderen`)}" title="Uit recente werkmappen verwijderen">${uiIcon('close')}</button></article>`).join(''):`<p class="hint">Nog geen werkmappen geopend of opgeslagen.</p>${action('open-project','Werkmap openen','','open')}`}
  </section>`;
}
const player = new PracticeSession();
const playbackCursor = createPlaybackCursor();
const practiceLookahead=createPracticeLookahead();
let playbackFrame, playbackBeatFrame, playbackPlan, renderedEnsemble;
let lastGrade = null, captureMic = false, headphones = false, drag, resizeObserver, resizeFrame, toastTimer;
let sheetReport, layoutSelection, sizePreview, sizeFrame, sizeGesture;
let practiceDraft = {}, playbackStartAfterClear = null;
let practiceRun = 0;
let keyboardClipboard=null, clipboardWorkspace={};
let renderedScore, renderedSettings, renderedSheet, dragCompleted=false;
let soloSystems=[];
let builderPreviewObserver,builderPreviewTarget;
let pendingPointerAction=false,pendingRender=null,pendingTempoGraph=false;
// A field's blur can commit before the following button receives mouseup.
// Commit data immediately, but keep that button alive until its click arrives.
document.addEventListener('pointerdown',event=>{
  pendingPointerAction=event.button===0&&Boolean(event.target.closest('#app button,#app [role="button"],#app summary,#app a,#music-sheet .music-bar,#sheet-dialog button'));
},true);
function flushPointerRender(){
  pendingPointerAction=false;
  setTimeout(()=>{if(pendingRender){const options=pendingRender;pendingRender=null;render(options);}else if(pendingTempoGraph)refreshTempoGraph();},0);
}
document.addEventListener('pointerup',flushPointerRender,true);
document.addEventListener('pointercancel',flushPointerRender,true);
window.addEventListener('blur',flushPointerRender);

const options = list => list.map(entry => Array.isArray(entry) ? entry : [entry, entry]);
const symbol = name => uiIcon(name);
function shortcutAttributes(name,label,forceTitle=false) {
  const shortcut=shortcutForAction(name);
  if(!shortcut)return forceTitle?`title="${escape(label)}"`:'';
  const keys=label.endsWith(` · ${shortcut.label}`)?'':shortcut.label;
  const title=[label,keys,shortcut.note].filter(Boolean).join(' · ');
  return `title="${escape(title)}"${shortcut.aria?` aria-keyshortcuts="${escape(shortcut.aria)}"`:''}`;
}
const action = (name, text, kind = '', icon = '') => `<button type="button" class="button ${kind}" data-action="${name}" ${shortcutAttributes(name,text)}>${icon ? symbol(icon) : ''}${escape(text)}</button>`;
const iconAction = (name,label,icon,extra='',title=label) => `<button type="button" class="button icon-button" data-action="${name}" aria-label="${escape(label)}" ${shortcutAttributes(name,title,true)} ${extra}>${uiIcon(icon)}</button>`;
const group = (title, content, open = false) => `<details class="tool-group" ${open ? 'open' : ''}><summary>${escape(title)}<span aria-hidden="true">+</span></summary><div class="tool-body">${content}</div></details>`;
const field = (label, name, value, type = 'text', extra = '') => `<label class="field"><span>${escape(label)}</span><input name="${name}" type="${type}" value="${escape(value)}" ${extra}></label>`;
const input = (label, name, value, min, max, step = 1) => field(label, name, value, 'number', `min="${min}" max="${max}" step="${step}" required`);
const select = (label, name, value, list) => `<label class="field"><span>${escape(label)}</span><select name="${name}">${options(list).map(([id,text]) => `<option value="${escape(id)}" ${String(value) === String(id) ? 'selected' : ''}>${escape(text)}</option>`).join('')}</select></label>`;
function keySelect(label,name,value,list){
  const genre=projectGenre(state.score);
  const choices=genreKeyChoices(list,genre).map(key=>[key,genrePitchText(key,genre)]);
  return select(label,name,genrePitchText(value,genre,{syntax:true}),value?choices:[['','—'],...choices]);
}
const check = (label, name, checked, disabled=false) => `<label class="check"><input name="${name}" type="checkbox" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${escape(label)}</span></label>`;
const get = (form, name) => String(new FormData(form).get(name) ?? '').trim();
const number = (form, name) => Number(get(form, name));
const bar = () => state.edited?.score.measures[state.measure];
const hasPart = () => Boolean(state.score && state.partId && state.edited);
const partReady = () => hasPart() && !state.pending;
const playablePart = part => part && Boolean(part.composed===true || part.notes.length || part.chords.some(chord => parseChord(chord.symbol)));
const pitchNames = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const displayMusicText=value=>genrePitchText(value,projectGenre(state.score));
const pitchLabel = midi => genrePitchText(`${pitchNames[midi%12]}${Math.floor(midi/12)-1}`,projectGenre(state.score),{octave:true});
const genreTextView=createGenreTextView(document);
const sheetDrafts = new Map();
const sheetDraftForms = new Set(['sheet','layout','note-pitch','chord-symbol','measure-markup','edit-settings']);
const autoLayoutForms = new Set(['layout','layout-line','layout-page']);

function sheetDraftKey(form) {
  const type = form?.dataset.form;
  if (!sheetDraftForms.has(type) || !form.closest('.sheet-editor,.ribbon-properties')) return null;
  return form.dataset.target ? `${type}:${form.dataset.target}` : type;
}

function editorControls(form) {
  return [...form.querySelectorAll('input[name], select[name], textarea[name]')];
}

function defaultControlValue(control) {
  if (control.type === 'checkbox') return control.defaultChecked;
  if (control.options) return [...control.options].find(option=>option.defaultSelected)?.value ?? control.options[0]?.value;
  return control.defaultValue;
}

function captureSheetDrafts(panel) {
  for (const form of panel?.querySelectorAll('form[data-form]') ?? []) {
    const key = sheetDraftKey(form);
    if (!key) continue;
    const values = new Map();
    for (const control of editorControls(form)) {
      const value = control.type === 'checkbox' ? control.checked : control.value;
      if (value !== defaultControlValue(control)) values.set(control.name,value);
    }
    if (values.size) sheetDrafts.set(key,values);
    else sheetDrafts.delete(key);
  }
}

function restoreSheetDrafts(panel) {
  for (const form of panel?.querySelectorAll('form[data-form]') ?? []) {
    const values = sheetDrafts.get(sheetDraftKey(form));
    if (!values) continue;
    for (const control of editorControls(form)) {
      if (!values.has(control.name)) continue;
      if (control.type === 'checkbox') control.checked = values.get(control.name);
      else control.value = values.get(control.name);
    }
    if (form.dataset.form === 'measure-markup') syncStructureTarget(form,{select:false});
  }
}

function discardSheetDraft(form) {
  const key = sheetDraftKey(form);
  if (!key) return;
  sheetDrafts.delete(key);
  form.reset();
}

function needsCloseSave(){
  if(!state.builder)return state.dirty||sheetDrafts.size>0;
  return state.builder.dirty===true||Boolean(state.builder.fromWorkspace&&state.dirty&&!state.builder.savedMaterial);
}

function setDirty(value) {
  state.dirty = Boolean(value);
  if(state.dirty&&!state.builder){state.isExample=false;state.offerStart=false;}
  if(!state.dirty&&!state.builder&&hasPart()){state.cleanFingerprint=musicFingerprint();state.cleanIsExample=state.isExample;}
  api?.setDirty(needsCloseSave()).catch(() => {});
  const status = $('#project-state [data-project-save-state]')??$('#project-state');
  if (status) status.textContent = `${state.dirty?'Niet opgeslagen':state.isExample?'Voorbeeld':state.projectName?'Opgeslagen':'Nieuw muziekstuk'}${sheetDrafts.size?' · onvoltooide invoer':''}`;
}

function syncNotice(node){
  if(!node)return;
  const message=state.notice;
  const buttons=message?(state.noticeLinks??[]):[];
  const key=JSON.stringify([message,state.noticeError,buttons]);
  if(node.dataset.message===key)return;
  node.dataset.message=key;
  node.className=`notice${message?' show':''}${state.noticeError?' error':''}`;
  node.setAttribute('role',state.noticeError?'alert':'status');
  const text=document.createElement('span');
  text.textContent=message;
  node.replaceChildren(text);
  for(const [name,label] of buttons){
    const button=document.createElement('button');
    button.type='button';
    button.className='button';
    button.dataset.action=name;
    button.textContent=label;
    node.append(button);
  }
}

function notify(text,error=false,{actions=[]}={}) {
  const editor = $('#sheet-dialog[open] #editor-message');
  if (editor) {
    editor.textContent = text;
    editor.toggleAttribute('data-error',error);
    editor.setAttribute('role',error ? 'alert' : 'status');
  }
  Object.assign(state,{notice:text,noticeError:error,noticeLinks:error?[...actions,['notice-dismiss','Sluiten']]:actions});
  syncNotice($('#notice'));
  clearTimeout(toastTimer);
  if(!error)toastTimer=setTimeout(dismissNotice,actions.length?8000:4000);
}

const activeSheetTitle=()=>state.settings?.title||state.edited?.score.title||state.score?.title||'Naamloos';
const workspaceSaveTitle=()=>state.score?.parts.length>1?state.score.title:activeSheetTitle();

function dismissNotice(){
  clearTimeout(toastTimer);Object.assign(state,{notice:'',noticeError:false,noticeLinks:[]});syncNotice($('#notice'));
  const editor=$('#editor-message');if(editor){editor.textContent='';editor.removeAttribute('data-error');}
}

function dialog({ title, body, buttons }) {
  return new Promise(resolve => {
    const modal = document.createElement('dialog');
    modal.className = 'modal';
    modal.setAttribute('aria-label',title);
    modal.innerHTML = `<header class="ui-panel-head"><h2>${escape(title)}</h2><button class="button icon-button" type="button" data-ui-close aria-label="Sluiten">${uiIcon('close')}</button></header><form method="dialog">${body}<div class="modal-actions ui-dialog-foot">${buttons.map(([value, label, primary]) => `<button class="button ${primary ? 'primary' : ''}" value="${value}" ${value === 'cancel' ? 'formnovalidate' : ''}>${escape(label)}</button>`).join('')}</div></form>`;
    const form = modal.querySelector('form');
    const close = modal.querySelector('[data-ui-close]');
    close.addEventListener('click',()=>modal.close('cancel'));
    form.addEventListener('keydown',event=>{
      if(event.key!=='Enter'||event.isComposing||!event.target.matches('input:not([type="checkbox"]):not([type="radio"])'))return;
      const submit=form.querySelector('button.primary:not(:disabled)');
      if(submit){event.preventDefault();form.requestSubmit(submit);}
    });
    form.addEventListener('submit', event => {
      if (event.submitter?.value !== 'cancel' && !form.reportValidity()) event.preventDefault();
    });
    modal.addEventListener('close', () => {
      const result = modal.returnValue && modal.returnValue !== 'cancel' ? { result:modal.returnValue, fields:new FormData(form) } : null;
      modal.remove();
      docking.rendered();
      resolve(result);
    }, { once:true });
    document.body.append(modal);
    modal.showModal();
    if(document.activeElement===close) form.querySelector(':is(input:not([type="hidden"]),select,textarea,button):not(:disabled)')?.focus();
    docking.rendered();
  });
}

async function allowNew() {
  if(state.builder)return confirmBuilderLeave();
  captureSheetDrafts($('#tool-panel'));
  if (!state.dirty && !sheetDrafts.size) return true;
  const choice=await dialog({title:'Je huidige muziek opslaan?',body:`<p>${escape(state.settings?.title||state.score?.title||'Je muziekstuk')} heeft wijzigingen die nog niet zijn opgeslagen.</p>${sheetDrafts.size?'<p>Maak onvoltooide invoer eerst af. Bij opslaan wordt de laatst geldige muziek opgeslagen.</p>':''}`,buttons:[['cancel','Terug'],['open','Openen zonder opslaan'],['save','Opslaan en openen',true]]});
  if(!choice)return false;
  if(choice.result==='save'){
    const bytes=projectBytes(state.score,state.partId,state.settings,state.practice,workspaceDocument().partStates,state.documents);
    if(!api){await runSave('project');return !state.dirty;}
    const saved=await api.save({kind:'project',title:workspaceSaveTitle(),bytes,projectFileId:state.projectFileId});
    if(saved.canceled)return false;
    state.projectFileId=saved.projectFileId;state.projectName=workspaceSaveTitle();state.isExample=false;
    state.exports.unshift(saved);setDirty(false);
  }
  return true;
}

async function confirmScanImport(mode=state.importMode) {
  if(mode==='append')return null;
  if(!await allowNew())return false;
  return {score:state.score,edited:state.edited,settings:state.settings,builder:state.builder};
}

function scanImportConfirmed(approval) {
  return approval&&approval.score===state.score&&approval.edited===state.edited&&
    approval.settings===state.settings&&approval.builder===state.builder;
}

function defaults(score, id) {
  const part = score.parts.find(item => item.id === id);
  const hasNotes = Boolean(part.notes.length);
  const definition=instrumentDefinition(part);
  const origin=part.independent?part.origin:score.origin;
  const recognition=part.independent?part.recognition:score.recognition;
  return { ...createArrangementOptions(score, id), notation: definition.tabCapable?(hasNotes||part.composed&&!part.chords.length?'both':'tab'):'staff', showChords:true, fitPages:0, noteSize:100, staffWidth:100, textSize:100, measuresPerLine:4, lineOverrides:[], lineBreaks:[], pageOverrides:[], rowsPerPage:'auto', margin:50, systemGap:15, chordLegend:false, legendOrder:'appearance', annotations:[], sections:[], sheetStyle:'standard', orientation:'portrait', chordPosition:'above', title:recognition&&origin?.provider?origin.title||'':'', subtitle:'' };
}

function prepareEditorWorkspace(project, options) {
  const workspace=createPartsWorkspace(project,options);
  const {score,partId,partStates}=workspace;
  for(const part of score.parts){
    const row=partStates[part.id];
    row.settings={...defaults(score,part.id),...row.settings,...sheetSizeSettings(row.settings)};
    row.practice={...defaultPractice,...row.practice};
    if(row.practice.mode==='score'&&row.practice.backing===false)row.practice.mode='metronome';
  }
  return {...workspace,...partStates[partId]};
}

function stopPractice() {
  practiceRun++;
  player.stop();
  state.playing = false;
  state.playLoading = false;
  clearPlaybackFrame();
  const time = $('#practice-position');
  if (time) time.textContent = 'Klaar om te spelen';
  if ($('#practice-run')) $('#practice-run').disabled = false;
  if ($('#practice-stop')) $('#practice-stop').disabled = true;
  state.playPosition='Klaar om te spelen';
  state.playRange=null;
  if($('#transport-position'))$('#transport-position').textContent=state.playPosition;
  setPracticeMicStatus(['Microfoon actief.','Wachten op microfoontoegang…'].includes(state.practiceMicStatus)?'':state.practiceMicStatus);
  syncPauseControl();
  if($('#transport-stop'))$('#transport-stop').disabled=true;
  docking.rendered();
}

function changeView(view) {
  if (!path.some(([id]) => id === view)) return;
  if (state.busy) return;
  if (view !== 'music' && view !== 'parts' && !partReady()) return;
  if (view === 'parts' && !state.pending && !hasPart()) return;
  if (state.view !== view && ['music','parts'].includes(view)) {
    stopPractice();
    state.walkdownPick = false;
    state.walkdownAnchor = null;
  }
  state.view = view;
  if(view==='edit'){state.inspector=state.sheetItem?'measure':'guitar';state.ribbonTab=state.sheetItem?'compose':'chords';}
  if(view==='practice'){state.practicePanelOpen=true;state.selectionMode='measures';}
  if(view==='output'){state.inspector='layout';state.ribbonTab='layout';}
  state.panelOpen=true;
  render();
}

async function startProject(score, id, saved = null, {builderCommit=false,pristine=false,isExample=false,offerStart=false,initialSettings={},sourceFile,projectFileId=sourceFile?.localFileId,scanApproval,showEnsemble=false}={}) {
  verifyScore(score);
  const part = score.parts.find(item => item.id === id);
  if (!playablePart(part)) throw new Error('Kies een partij met speelbare noten of akkoorden.');
  if (!scanImportConfirmed(scanApproval)&&!(builderCommit&&state.builder?.score===score&&state.builder.valid)&&!await allowNew()) return false;
  const settings = { ...defaults(score, id), ...(saved?.settings || {}), ...sheetSizeSettings(saved?.settings),...initialSettings };
  const initialEdited=arrangeScore(score,id,settings);
  const sourceDocument=getSourceDocument(score)??(state.importScore===score?state.importSource:undefined);
  const reviewImport=!saved&&recognizedPdfReview(score,sourceDocument);
  const source=sourceDocument?workspaceSource(await rememberSource(sourceDocument)):undefined;
  const practice={...defaultPractice,bpm:score.tempo,lastMeasure:initialEdited.score.measures.length,
    mode:score.rhythmUnknown?'metronome':'score',...(saved?.practice||{})};
  const workspace=prepareEditorWorkspace({score,partId:id,settings,
    practice:{...practice,instrumentProgram:saved?.practice?.instrumentProgram??instrumentDefinition(part,settings).program},
    partStates:saved?.partStates||{},documents:saved?.documents||{}},{source});
  const edited=arrangeScore(workspace.score,workspace.partId,workspace.settings);
  await acceptOpenFile(sourceFile);
  sourceDesk.resetProject();
  stopPractice();
  state.practicePanelOpen=false;
  state.soloParts.clear();
  captureMic=false;
  state.practiceMicStatus='';
  state.sheetView=showEnsemble&&score.parts.length>1?'ensemble':'part';
  Object.assign(state,{offerStart,compactPane:false});
  sheetDrafts.clear();
  practiceDraft = {};
  playbackStartAfterClear = null;
  Object.assign(state, { ...workspace, edited, pending:null, selection:[], anchor:null, undo:[], measure:0, page:1, view:'edit', sheetTab:'layout', sheetItem:null, measureSpan:null, markupAnchor:null, walkdownSearch:null, walkdownAnchor:null, walkdownPick:false, walkdownDraft:null, activeSelection:null,inspector:'guitar',panelOpen:true,loopLocked:false,builder:null,projectFileId,projectName:saved?score.title:'' });
  state.importMode=null;clipboardWorkspace={};noteEntry.reset();
  lastGrade = null;
  state.noteSelection=[];state.selectionMode=part.chords.length?'chords':'auto';state.ribbonTab=part.chords.length?'chords':'compose';state.inspector=part.chords.length?'guitar':'measure';state.guitarScope='global';state.gripFeedback='';
  if(reviewImport)prepareSourceReview();
  else state.d5Station=stationForRibbon(state.ribbonTab);
  if(saved&&!Object.hasOwn(saved.practice??{},'followTempo'))state.practice.followTempo=Math.abs(state.practice.bpm-settings.tempo)<.00001;
  if(!Number.isFinite(state.practice.bpm)||state.practice.bpm<15||state.practice.bpm>1000){state.practice.bpm=Math.min(1000,Math.max(15,Number(state.practice.bpm)||90));state.practice.followTempo=false;}
  state.tempoCursor=undefined;
  editHistory=createWorkspaceHistory();
  if(!offerStart)await refreshRecents();
  state.loopLocked=state.practice.loopLocked===true;
  const restoredSpan=saved&&practiceSpan(state.practice.firstMeasure,state.practice.lastMeasure);
  if(restoredSpan&&(restoredSpan[0]>0||restoredSpan[1]<edited.score.measures.length-1)){
    state.activeSelection=normalizeSelection({kind:'measure',first:restoredSpan[0],last:restoredSpan[1],anchor:restoredSpan[0]},edited.score.measures.length);
    state.measureSpan=restoredSpan;state.measure=restoredSpan[0];state.selection=selectionSummary().chordBeats;
  }
  state.isExample=isExample;setDirty(!saved&&!pristine);
  render({fresh:true});
  if(offerStart)void refreshRecents().then(()=>{if(state.offerStart||state.homeRoute==='recent')render();});
  else notify(saved?'Muziekstuk geopend · kies een partij of druk op Spelen.':`Partij gekozen · ${part.name}`);
  return true;
}

function setPending(score, scanApproval) {
  verifyScore(score);
  if (!score.parts.some(playablePart)) throw new Error('Deze bron bevat geen partij met bruikbare toonhoogten of akkoorden.');
  state.pending = { score, scanApproval };
  state.view = 'parts';
  stopPractice();
}

async function chooseImported(score, scanApproval, {mode=state.importMode,partId,showEnsemble=false}={}) {
  verifyScore(score);
  const choices=getRecognizedScoreChoices(score);
  if(choices&&!partId){
    state.pending=scanPartChoices(choices,{mode,scanApproval,playablePart});
    state.view='parts';stopPractice();
    return true;
  }
  if(mode==='append'){
    const document=state.importScore===score?state.importSource:getSourceDocument(score);
    const source=document?workspaceSource(await rememberSource(document)):undefined;
    const reviewImport=recognizedPdfReview(score,document), preserveReview=activeD5Station()==='sources'&&!reviewImport;
    adoptPartsWorkspace(appendWorkspaceScore(workspaceDocument(),partId?{score,partId}:score,{source,activate:!preserveReview}),
      {label:'Muziekpartijen toevoegen',reviewImport,preserveReview});
    return true;
  }
  const parts=score.parts.filter(playablePart);
  if(!parts.length)throw Error('Deze bron bevat geen speelbare partij. Je huidige muziek blijft behouden.');
  if(partId||showEnsemble||parts.length===1)return startProject(score,partId??parts[0].id,null,{scanApproval,showEnsemble});
  setPending(score,scanApproval);return true;
}

function clearUnchosenSource() {
  state.edition = null;
  if (!state.pending) return false;
  state.pending = null;
  if (state.view === 'parts') state.view = hasPart() ? 'edit' : 'music';
  return true;
}

function setOptions(values, { restore = false, layoutOnly = false, validate, focusMeasure, focusPage, draftForm, coalesceUndo = false, preservePanel=false } = {}) {
  const next = restore ? {...values} : { ...state.settings, ...values };
  for(const key of ['titleFont','textFont','chordFont'])if(next[key]===undefined)delete next[key];
  if(!restore&&JSON.stringify(next)===JSON.stringify(state.settings))return false;
  const edited = layoutOnly ? state.edited : arrangeScore(state.score, state.partId, next);
  validate?.(edited);
  const gripChange=!layoutOnly&&['family','neckPosition','inversions','harmonyOverrides','mode','tuning','capo'].some(key=>Object.hasOwn(values,key))
    ?compareChordVoicings(state.edited,edited,{beats:Object.hasOwn(values,'harmonyOverrides')?state.selection:undefined}):null;
  if(gripChange){
    if(gripChange.removedGripCount&&!['original','melody'].includes(next.mode))throw Error('Voor deze voorkeur is geen speelbare greep gevonden. De vorige grepen blijven behouden.');
    state.gripFeedback=['original','melody'].includes(next.mode)?'De bronnoten blijven behouden.':gripChange.removedGripCount?'Niet voor ieder akkoord is een speelbare greep gevonden. Bekijk de broncontrole.':gripChange.changedGripCount?`${gripChange.changedGripCount} ${gripChange.changedGripCount===1?'greep gewijzigd':'grepen gewijzigd'} · bekijk de frets hieronder.`:gripChange.reason==='no-played-harmony'?'Voorkeur opgeslagen. Er klinken hier geen begeleidingsnoten.':'Voorkeur opgeslagen. De huidige grepen passen hier al bij en blijven gelijk.';
    state.gripChanges=gripChange.changedBeats;
    preservePanel=false;
  }
  dismissNotice();
  if(edited.score.tempo!==state.edited.score.tempo&&state.practice.followTempo!==false){state.practice.bpm=edited.score.tempo;delete practiceDraft.bpm;}
  discardSheetDraft(draftForm);
  const anchor = state.view === 'output' && focusMeasure == null && focusPage == null ? paperAnchor() : null;
  if(!restore){
    const names={noteOverrides:'Toonhoogte wijzigen',chordSymbolOverrides:'Akkoord wijzigen',harmonyOverrides:'Lokale greep wijzigen',fingeringOverrides:'Vingerzetting wijzigen',neckPosition:'Halspositie wijzigen',capo:'Capo wijzigen',family:'Greepvorm wijzigen',measureOverrides:'Maatmarkering wijzigen',lineOverrides:'Muziekregel indelen',pageOverrides:'Pagina indelen',lineBreaks:'Regelafbreking wijzigen',walkdownChoices:'Walkdown kiezen',sourceReview:'Broncontrole wijzigen',title:'Titel wijzigen'};
    const changed=Object.keys(values).filter(key=>JSON.stringify(values[key])!==JSON.stringify(state.settings[key]));
    const label=names[changed[0]]||(changed.some(key=>key.startsWith('chordsOn')||['fitPages','notation','showChords','sheetStyle','margin','systemGap','measuresPerLine','rowsPerPage'].includes(key))?'Bladopmaak wijzigen':changed[0]?.endsWith('Size')?'Grootte wijzigen':'Gitaarinstelling wijzigen');
    editHistory??=createWorkspaceHistory();
    editHistory.commit(workspaceSnapshot({settings:next}),{label,coalesceKey:sizeGesture??(coalesceUndo?'continuous-size':undefined)});
  }
  if(!layoutOnly)stopPractice();
  state.settings = next;
  state.edited = edited;
  setDirty(true);
  render({keepPanel:preservePanel});
  if (anchor) scrollToMeasure(anchor.measure,anchor.offset);
  if (focusMeasure != null) scrollToMeasure(focusMeasure);
  if (focusPage != null) openPaperPage(Math.min(focusPage,Number($('#sheet')?.dataset.pages) || focusPage));
  return gripChange||true;
}

function applySheetLayout(form, control, {reportErrors=true} = {}) {
  const numeric = control?.dataset.sizeNumber;
  if (numeric) {
    if (!control.validity.valid) {
      if (sizeGesture?.control === control && state.settings[numeric] !== sizeGesture.before) {
        setOptions({[numeric]:sizeGesture.before},{layoutOnly:true});
      }
      if (reportErrors) control.reportValidity();
      return;
    }
    form.elements[numeric].value = control.value;
  }
  const layers = ['showNotes','showTab','showChords'].map(name=>form.elements[name].checked);
  if (!layers.some(Boolean)) {
    if (control?.type === 'checkbox') control.checked = true;
    notify('Laat minstens één onderdeel zichtbaar.',true);
    return;
  }
  const [notes,tab,showChords] = layers;
  const notation = notes ? (tab ? 'both' : 'staff') : (tab ? 'tab' : 'chords');
  const values = { notation,showChords,fitPages:number(form,'fitPages'),...Object.fromEntries(Object.keys(sheetScale).map(name=>[name,number(form,name)])) };
  if (Object.entries(values).some(([key,value])=>value !== state.settings[key])) {
    const name = numeric || control?.name;
    const gesture = sizeGesture?.name === name ? sizeGesture : null;
    setOptions(values,{layoutOnly:true,coalesceUndo:Boolean(gesture?.recorded)});
    if (gesture) gesture.recorded = true;
  }
}

function previewSheetSize(control) {
  const {form} = control;
  const numeric = control.dataset.sizeNumber;
  cancelAnimationFrame(sizeFrame);
  if (numeric) {
    if (sizeGesture?.control !== control) {
      sizeGesture = {name:numeric,control,before:state.settings[numeric] ?? 100,recorded:false};
    }
    if (!control.validity.valid) return;
    form.elements[numeric].value = control.value;
  } else {
    form.querySelector(`[data-size-number="${control.name}"]`).value = control.value;
  }
  sizeFrame = requestAnimationFrame(()=>{
    if (form.isConnected && !state.busy) applySheetLayout(form,control,{reportErrors:false});
  });
}

function finishNumericSize(control,reportErrors) {
  cancelAnimationFrame(sizeFrame);
  if (!state.busy && control.form?.isConnected) applySheetLayout(control.form,control,{reportErrors});
  if (sizeGesture?.control === control) sizeGesture = null;
}

function syncHistoryControls(){
  for(const name of ['undo','redo'])for(const button of document.querySelectorAll(`[data-action="${name}"]`)){
    if(button.closest('#notice'))continue;
    const available=name==='undo'?editHistory?.canUndo:editHistory?.canRedo;
    const label=name==='undo'?editHistory?.undoLabel:editHistory?.redoLabel;
    const text=name==='undo'?'Ongedaan maken':'Opnieuw uitvoeren';
    button.disabled=!available;button.title=available?`${text} · ${label} · ${name==='undo'?'Ctrl+Z':'Ctrl+Y'}`:`${text} · geen bewerking`;
    button.setAttribute('aria-label',button.title);
    button.innerHTML=button.classList.contains('icon-button')?uiIcon(name):`<span>${text}</span>`;
  }
  const history=$('[data-action="edit-history"]');
  if(history)history.disabled=!editHistory?.canUndo;
}

function reviewMusicFragment(index){
  return reviewFragment(state.edited.score,state.edited.part.id,index,state.settings);
}

async function compareSource(){
  const partId=state.partId;
  await openSourceComparison({score:state.score,partId,measure:state.measure,initialSource:getWorkspacePartSource(workspaceDocument(),partId),chooseFile:()=>filePicker(),
    onAttach:async source=>{if(state.partId!==partId)throw Error('De actieve partij is veranderd.');const part=state.score.parts.find(p=>p.id===partId),present=state.documents[part?.sourceId]?.sha256??part?.origin?.sourceSha256;if(present!==source.sha256)adoptPartsWorkspace(attachWorkspaceSource(workspaceDocument(),workspaceSource(source),{partIds:[partId]}),{label:'PDF-bron aan partij koppelen'});await acceptOpenFile(source);},
    renderMusic(target,index){const fragment=reviewMusicFragment(index);renderSheet(target,fragment.score,fragment.settings);return fragment.selectedIndex;},
    onSelect(index){useSelection({kind:'measure',first:index,last:index,anchor:index});}
  });
}

function changeNotePitch(pitch, draftForm = $('[data-form="note-pitch"]')) {
  const row = selectedSheetItem();
  if (!row || state.sheetItem.kind !== 'note' || pitch === row.midi) return false;
  if (!Number.isInteger(pitch)) throw new Error('Kies een geldige toonhoogte.');
  const next = updateNotePitchOverrides(row,state.settings.noteOverrides,pitch);
  setOptions({noteOverrides:next},{draftForm});
  return true;
}

function replaceChord(symbol, draftForm) {
  const row = selectedSheetItem();
  if (!row || state.sheetItem.kind !== 'chord' || symbol === row.symbol) return false;
  if (!parseChord(symbol)) throw new Error('Gebruik een akkoordnaam zoals Dm7, G7 of C/E.');
  const source = state.score.parts.find(part=>part.id === state.partId);
  const original = source.chords[Number(row.editId.split(':').at(-1))];
  const next = (state.settings.chordSymbolOverrides ?? []).filter(edit=>edit.id !== row.editId);
  const transposition = state.edited.transposition;
  if (symbol !== transposeChord(original?.symbol,transposition,String(state.settings.targetKey).includes('b'))) {
    next.push({id:row.editId,symbol,transposition});
  }
  setOptions({chordSymbolOverrides:next,chordRootOverrides:state.settings.chordRootOverrides.filter(edit=>edit.beat !== row.beat)},{draftForm});
  return true;
}

function resetSheetItem() {
  const row = selectedSheetItem();
  if (!row) return;
  if (state.sheetItem.kind === 'note') {
    setOptions({noteOverrides:updateNotePitchOverrides(row,state.settings.noteOverrides)},{draftForm:$('[data-form="note-pitch"]')});
  } else {
    setOptions({chordSymbolOverrides:(state.settings.chordSymbolOverrides ?? []).filter(edit=>edit.id !== row.editId),
      chordRootOverrides:state.settings.chordRootOverrides.filter(edit=>edit.beat !== row.beat)},{draftForm:$('[data-form="chord-symbol"]')});
  }
  notify('Bron hersteld.');
}

async function task(work, initial = 'Bezig…', cancelable = true, {recognizing=false,importName,pageRange,audio=false}={}) {
  if (state.busy) return;
  const focusAnchor=captureWorkspaceFocus($('#app')),previousScore=state.score;
  const ticket = { status:'',initial,started:Date.now(),phase:'prepare',controller:new AbortController(),cancelable,recognizing,pageRange,audio,isImport:/muziek|partij|bron|herken/i.test(initial) };
  state.importFailure=null;
  state.busy = ticket;
  render();
  const timer=setInterval(updateTaskProgress,1000);
  let status;
  try { status = await work({ signal:ticket.controller.signal, onStatus:text => { ticket.status = text;updateTaskProgress(); } }); }
  catch (error) {
    status = ticket.controller.signal.aborted ? ticket.isImport?'Geannuleerd. Je project is ongewijzigd.':'Bewerking geannuleerd.' : { message:error.message || String(error), error:true };
    if(!ticket.controller.signal.aborted&&ticket.isImport)state.importFailure={name:importName,message:status.message,elapsed:Math.round((Date.now()-ticket.started)/1000)};
  }
  finally {clearInterval(timer); state.busy = null; render();if(state.score===previousScore)restoreWorkspaceFocus($('#app'),focusAnchor,{force:true}); }
  if (status) notify(status.message ?? status, status.error);
}

function taskProgressView(){
  const ticket=state.busy;
  const steps=ticket.audio?['Opname voorbereiden','Instrumenten en noten herkennen','Bladmuziek maken']:['Bron voorbereiden','Noten en ritme herkennen','Muziekpartijen maken'];
  return `<div class="task-progress-window">
    <h2>${ticket.controller.signal.aborted?'Bewerking annuleren…':escape(ticket.initial)}</h2>
    <div class="progress-activity" role="progressbar" aria-label="Bewerking is bezig"></div>
    <ol class="recognition-steps" aria-label="Stappen van notenherkenning" ${ticket.recognizing?'':'hidden'}>${['prepare','recognize','recover'].map((phase,index)=>`<li data-progress-phase="${phase}"><span aria-hidden="true">${index+1}</span>${steps[index]}</li>`).join('')}</ol>
    <p id="busy-status" role="status" ${ticket.status?'':'hidden'}>${escape(ticket.status)}</p>
    <div class="task-progress-meta">${ticket.pageRange?`<span>Gekozen bereik · ${escape(ticket.pageRange)}</span>`:''}<span id="task-source-page" hidden></span><span id="task-elapsed">0 sec bezig</span></div>
    <div class="task-progress-actions">${state.playing?action('practice-stop','Afspelen stoppen'):''}${ticket.cancelable?action('cancel','Annuleren',''):''}</div>
  </div>`;
}

function updateTaskProgress(){
  const ticket=state.busy;if(!ticket)return;
  const status=$('#busy-status');if(status){status.hidden=!ticket.status;if(status.textContent!==ticket.status)status.textContent=ticket.status;}
  const seconds=Math.max(0,Math.floor((Date.now()-ticket.started)/1000));
  if($('#task-elapsed'))$('#task-elapsed').textContent=seconds<60?`${seconds} sec bezig`:`${Math.floor(seconds/60)} min ${seconds%60} sec bezig`;
  const page=$('#task-source-page');if(page){page.hidden=!ticket.recognizing||!ticket.page;page.textContent=ticket.page?`${ticket.audio?'Audiofragment':'Melding herkenner · pagina'} ${ticket.page}${ticket.audio&&ticket.pageCount?` van ${ticket.pageCount}`:''}`:'';}
  const steps=$('#busy-strip .recognition-steps');if(steps)steps.hidden=!ticket.recognizing;
  const phases=['prepare','recognize','recover','done'],index=phases.indexOf(ticket.phase);
  for(const item of document.querySelectorAll('[data-progress-phase]')){
    const phase=phases.indexOf(item.dataset.progressPhase);
    item.dataset.progressState=phase<index?'done':phase===index?'current':'waiting';
    if(phase===index)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  }
  const stop=$('#busy-strip [data-action="practice-stop"]');if(stop&&!state.playing){stop.disabled=true;stop.textContent='Afspelen gestopt';}
}

const request = api ? async(url, { type = 'json',signal } = {}) => {
  signal?.throwIfAborted();const requestId=crypto.randomUUID(),cancel=()=>{api.cancelRequest?.({requestId}).catch(()=>{});};
  signal?.addEventListener('abort',cancel,{once:true});
  try{return await api.request({url,type,requestId});}finally{signal?.removeEventListener('abort',cancel);}
} : undefined;
const safeExternal = raw => {
  try {
    const url = new URL(raw);
    const officialDrumExcerpt = 'https://ae.vicfirth.com/wp-content/uploads/Danny_Carey-Pneuma_LTM_Music.pdf';
    return url.origin === 'https://archive.org' || url.href === officialDrumExcerpt ? escape(url.href) : '#';
  } catch { return '#'; }
};

function groupedResults(rows=[]) {
  const groups=new Map();
  for(const row of rows){const key=String(row.title||'').trim().toLocaleLowerCase('nl');if(!groups.has(key))groups.set(key,{...row,editions:[]});groups.get(key).editions.push(row);}
  return [...groups.values()];
}

function chordBuilderView() {
  const b=state.builder,text=b.fromWorkspace?compositionToText(b.model):builderToText(b.model);
  b.canonicalText=genrePitchText(text,projectGenre(state.score),{syntax:true});
  return composerView(b,{guitarCapable:!b.fromWorkspace||instrumentDefinition(state.edited.part,state.settings).guitarCapable});
}

function fitBuilderPreview() {
  const target=$('.builder-preview');
  if(target!==builderPreviewTarget){
    builderPreviewObserver?.disconnect();builderPreviewTarget=target;
    if(target){builderPreviewObserver??=new ResizeObserver(()=>requestAnimationFrame(fitBuilderPreview));builderPreviewObserver.observe(target);}
  }
  if(!target||target.clientWidth<30)return;
  const style=getComputedStyle(target),available=target.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-2;
  for(const paper of target.querySelectorAll('.paper'))paper.style.zoom=Math.max(.1,Math.min(1,available/parseInt(paper.style.getPropertyValue('--paper-width'))));
}

function builderArrangement() {
  const b=state.builder;if(!b?.valid)return null;
  const key=JSON.stringify(b.model);
  if(b.arrangedKey!==key){const id=b.previewPartId||b.score.parts[0].id;b.preview=arrangeScore(b.score,id,b.previewSettings||{...defaults(b.score,id),mode:'accompaniment',family:'open',notation:'both',sheetStyle:'acoustic',measuresPerLine:4,margin:35}).score;b.arrangedKey=key;}
  return b.preview;
}

function updateBuilderPreview() {
  if(!state.builder)return;
  const b=state.builder,validation=validateChordBuilder(b.model);
  const errorsByBar=Map.groupBy(validation.errors,error=>error.barIndex);
  for(const [i,result]of validation.bars.entries()){
    const originalUnknown=e=>{const item=b.model.bars[i].chords[e.chordIndex];return b.fromWorkspace&&e.code==='chord'&&Number.isInteger(item?.sourceChordIndex)&&b.basis.parts.find(p=>p.id===state.partId)?.chords[item.sourceChordIndex]?.symbol===item.symbol;};
    const errors=(errorsByBar.get(i)??[]).filter(error=>!originalUnknown(error)),invalidChords=new Set(errors.map(error=>error.chordIndex));
    const card=$(`[data-builder-measure="${i}"]`);
    if(!card)continue;
    const label=card.querySelector('[data-builder-error]'),fill=card.querySelector('[data-builder-fill]');
    label.textContent=errors.filter(error=>error.code!=='overflow'&&error.code!=='incomplete').map(error=>error.message).join(' ');
    card.toggleAttribute('data-invalid',Boolean(errors.length));
    card.querySelector('.builder-meter').textContent=b.model.bars[i].meter.join('/');
    const bar=b.model.bars[i];
    for(const degree of card.querySelectorAll('[data-builder-degree]')){
      degree.textContent=composerChordDegree(bar.chords[Number(degree.dataset.builderDegree)]?.symbol,bar.key);
      degree.title='Akkoordtrap in '+bar.key;
    }
    card.setAttribute('aria-describedby',`builder-fill-${i} builder-error-${i}`);
    for(const control of card.querySelectorAll('[data-builder-chord]'))control.setAttribute('aria-invalid',String(invalidChords.has(Number(control.dataset.builderChord))));
    const missing=result.remainingBeats,amount=Number(Math.abs(missing).toFixed(3)).toLocaleString('nl');
    fill.id='builder-fill-'+i;
    fill.textContent=missing===0?'Maat vol':`${amount} ${Math.abs(missing)===1?'kwarttel':'kwarttellen'} ${missing>0?'vrij':'te veel'}`;
    fill.title=`${Number(result.usedBeats.toFixed(3))} / ${result.capacityBeats} kwarttellen`;
  }
  try{
    if(b.textError)throw Error(b.textError);
    if(!b.fromWorkspace&&!validation.valid)throw Error(validation.errors.map(e=>e.message).join(' '));
    const material=composerMaterial(b),score=material.score;verifyScore(score);
    b.previewPartId=material.partId;b.previewSettings=material.settings;b.previewPractice=material.practice;b.previewPartStates=material.partStates;
    b.score=score;b.valid=true;dismissNotice();
    const target=$('.builder-preview');
    const previewOpen=target?.closest('details').open;
    const authoredRhythm=score.parts.find(part=>part.id===material.partId)?.chords.some(chord=>chord.strummingMaterialized===false||!b.fromWorkspace&&chord.strumming);
    const arranged=previewOpen||authoredRhythm?builderArrangement():null;
    if(previewOpen){renderSheet(target,arranged,{notation:b.previewSettings.notation,showChords:true,chordGripDisplay:'inline',sheetStyle:'acoustic',noteSize:100,margin:35,measuresPerLine:4,editable:false});fitBuilderPreview();target.removeAttribute('data-invalid');}
    $('#builder-status').textContent=`${score.measures.length} maten`;
  }catch(error){b.valid=false;$('#builder-status').textContent=b.mode==='text'?error.message+' Gebruik Ongedaan maken om terug te keren naar je vorige invoer.':validation.valid?error.message:'Controleer de gemarkeerde maten';$('#builder-status').title=error.message;$('.builder-preview')?.setAttribute('data-invalid','');}
  $('#builder-status')?.toggleAttribute('data-error',!b.valid);
  for(const submit of document.querySelectorAll('[data-builder-continue]'))submit.disabled=!b.valid;
  const listen=$('[data-action="builder-listen"]');if(listen)listen.disabled=!b.valid;
  $('[data-builder-text]')?.setAttribute('aria-invalid',String(!b.valid));
}

async function saveBuilderProject({saveAs=false}={}) {
  const b=state.builder;if(!b)return false;
  updateBuilderPreview();
  if(!b.valid){notify('Maak het schema eerst geldig. Je invoer blijft behouden.',true);return false;}
  const score=b.score,id=b.previewPartId||score.parts[0].id,settings=b.previewSettings||{...defaults(score,id),mode:'accompaniment',family:'open',sheetStyle:'acoustic',notation:'both'},practice=b.previewPractice||{...defaultPractice,bpm:score.tempo,lastMeasure:score.measures.length};
  const document=b.fromWorkspace?workspaceDocument({score,partId:id,settings,practice,partStates:b.previewPartStates}):createPartsWorkspace({score,partId:id,settings,practice});
  const bytes=projectBytes(score,id,settings,practice,document.partStates,document.documents);
  const fingerprint=JSON.stringify(composerSnapshot(b));
  if(api){
    const projectFileId=saveAs?undefined:b.projectFileId??(b.fromWorkspace?state.projectFileId:undefined);
    const result=await api.save({kind:'project',title:score.title,bytes,projectFileId});if(result.canceled)return false;
    b.projectFileId=result.projectFileId;
    state.exports.unshift(result);await refreshRecents();
  }else{
    const url=URL.createObjectURL(new Blob([bytes])),a=document.createElement('a');a.href=url;a.download=score.title+'.guitarist';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  b.savedMaterial=document;b.savedFingerprint=fingerprint;b.dirty=JSON.stringify(composerSnapshot(b))!==fingerprint;
  setDirty(state.dirty);notify('Akkoordschema bewaard.');return true;
}

async function confirmBuilderLeave() {
  const b=state.builder;if(!b?.dirty)return true;
  const choice=await dialog({title:'Akkoordschema opslaan?',body:`<p>${escape(b.model.metadata.title)} heeft wijzigingen die nog niet zijn opgeslagen.</p>${!b.valid?'<p>Maak het schema af of sluit het zonder op te slaan.</p>':''}`,buttons:[['cancel','Verder werken'],['open','Sluiten zonder opslaan'],...(b.valid?[['save','Opslaan en verder',true]]:[])]});
  if(!choice)return false;
  return choice.result==='save'?saveBuilderProject():true;
}

function composerSnapshot(b){return {model:b.model,textDraft:b.textDraft,textError:b.textError};}
function initializeComposer(model,{fromWorkspace=false,basis=null,selectedBars=[]}={}){
  const b={model,mode:'cards',textDraft:null,textError:null,valid:false,dirty:false,fromWorkspace,basis,selectedBars};
  b.initial=JSON.stringify(composerSnapshot(b));b.history=createEditHistory(composerSnapshot(b));return b;
}
function composerChanged(label,{coalesceKey}={}){
  const b=state.builder;if(!b)return;
  b.history.commit(composerSnapshot(b),{label,coalesceKey});b.dirty=JSON.stringify(composerSnapshot(b))!==(b.savedFingerprint||b.initial);setDirty(state.dirty);
  for(const kind of ['undo','redo']){const button=$(`[data-action="builder-${kind}"]`);if(button)button.disabled=kind==='undo'?!b.history.canUndo:!b.history.canRedo;}
}
function mutateBuilder(operation,label='Compositie aanpassen'){
  const b=state.builder;if(!b)return;b.model=operation(b.model);b.selectedBars=b.selectedBars.filter(id=>b.model.bars.some(bar=>bar.id===id));b.textDraft=null;b.textError=null;composerChanged(label);render();
}
function composerHistory(kind){
  const b=state.builder,restored=b?.history?.[kind]();if(!restored)return;
  Object.assign(b,restored);b.dirty=JSON.stringify(composerSnapshot(b))!==(b.savedFingerprint||b.initial);setDirty(state.dirty);render();
}
async function chooseBuilderDuration(bi,ci){
  const b=state.builder,event=b?.model.bars[bi]?.chords[ci];if(!event)return;
  const bar=b.model.bars[bi],used=bar.chords.reduce((sum,c)=>sum+chordDurationBeats(c.duration),0),remaining=bar.meter[0]*4/bar.meter[1]-used+chordDurationBeats(event.duration);
  const waiting=dialog({title:'Nootwaarde',body:durationChoices({current:event.duration,remaining}),buttons:[['cancel','Sluiten']]});
  const modal=document.querySelector('dialog.modal:last-of-type');
  for(const button of modal.querySelectorAll('[data-duration-id]'))button.addEventListener('click',()=>{if(state.builder!==b)return;mutateBuilder(m=>updateBuilderChord(m,bi,ci,{duration:button.dataset.durationId}),'Nootwaarde wijzigen');modal.close('chosen');});
  await waiting;
}
async function distributeBuilderRhythm(){
  const b=state.builder;if(!b)return;
  const selected=b.selectedBars.length>0,chosen=b.model.bars.flatMap((bar,index)=>!selected||b.selectedBars.includes(bar.id)?[index]:[]);
  const waiting=dialog({title:selected?'Geselecteerde maten verdelen':'Alle maten verdelen',body:durationChoices(),buttons:[['cancel','Annuleren']]});
  const modal=document.querySelector('dialog.modal:last-of-type');
  for(const button of modal.querySelectorAll('[data-duration-id]'))button.addEventListener('click',()=>{if(state.builder!==b)return;mutateBuilder(m=>repartitionBuilderBars(m,button.dataset.durationId,{barIndices:chosen}),'Nootwaarden indelen');modal.close('chosen');});
  await waiting;
}
async function changeComposerMeter(){
  const b=state.builder;if(!b)return;
  const form=$('#chord-builder'),n=Number(form.elements.meterNumerator.value),d=Number(form.elements.meterDenominator.value);
  if(!Number.isInteger(n)||n<1||n>32||![1,2,4,8,16,32,64].includes(d)){notify('Gebruik 1–32 tellen en telwaarde 1, 2, 4, 8, 16, 32 of 64.',true);return;}
  const indices=b.model.bars.flatMap((bar,i)=>!b.selectedBars.length||b.selectedBars.includes(bar.id)?[i]:[]);
  if(indices.every(i=>b.model.bars[i].meter[0]===n&&b.model.bars[i].meter[1]===d)||b.meterPrompt)return;b.meterPrompt=true;
  const choice=await dialog({title:`Maatsoort veranderen naar ${n}/${d}`,body:'<p>Wil je de bestaande akkoorden mee aanpassen?</p><p>Bij aanpassen worden de verhoudingen behouden en de nootkaarten verdeeld om de maat te vullen. Bijvoorbeeld 5/8: twee kwartnoten en een achtste.</p>',buttons:[['cancel','Annuleren'],['keep','Alleen maatsoort'],['adapt','Akkoorden mee aanpassen',true]]});
  b.meterPrompt=false;if(!choice){render();return;}
  mutateBuilder(m=>changeMeter(m,[n,d],{strategy:choice.result==='adapt'?'repartition':'keep',duration:'quarter',barIndices:indices}),'Maatsoort wijzigen');
}
function workspaceDocument(values={}){
  return storeActivePart({score:values.score??state.score,partId:values.partId??state.partId,settings:values.settings??state.settings,practice:values.practice??state.practice,partStates:values.partStates??state.partStates,documents:values.documents??state.documents});
}
function workspaceSnapshot(values={}){
  const current=workspaceDocument(values);
  // PDF bytes are immutable and live outside the edit history. Source IDs and
  // part metadata are restored; a later redo can still refer to the same bytes.
  return {score:current.score,partId:current.partId,settings:current.settings,practice:{...current.practice,attempts:[]},partStates:current.partStates};
}
function createWorkspaceHistory(){
  // Composition and part operations replace the music model. Layout and mixer
  // changes can share the same copy without cloning and serializing it again.
  return createEditHistory(workspaceSnapshot(),{immutableScore:true});
}
function musicFingerprint(){
  const snapshot=workspaceSnapshot(),parts=structuredClone(snapshot.partStates);
  for(const row of Object.values(parts)){if(row.practice){delete row.practice.firstMeasure;delete row.practice.lastMeasure;delete row.practice.attempts;}}
  return JSON.stringify({score:snapshot.score,partStates:parts});
}
function restoreWorkspace(snapshot){
  if(!snapshot?.score){setOptions(snapshot,{restore:true});return;}
  stopPractice();sheetDrafts.clear();practiceDraft={};
  const previous=workspaceDocument(),partChanged=state.partId!==snapshot.partId;
  if(partChanged)playbackStartAfterClear=null;
  const partStates=snapshot.partStates||{};
  for(const [id,row] of Object.entries(partStates)){
    const currentAttempts=previous.partStates[id]?.practice?.attempts;
    if(currentAttempts)row.practice.attempts=currentAttempts;
  }
  const practice={...snapshot.practice,attempts:partStates[snapshot.partId]?.practice?.attempts||[]};
  Object.assign(state,{score:snapshot.score,partId:snapshot.partId,settings:snapshot.settings,partStates,practice,loopLocked:practice.loopLocked===true,sheetItem:null,noteSelection:[]});
  noteEntry.reset();
  state.edited=arrangeScore(state.score,state.partId,state.settings);
  const measureCount=state.edited.score.measures.length;
  if(partChanged){
    Object.assign(state,{activeSelection:null,measure:0,page:1,walkdownSearch:null,tempoCursor:undefined,guitarScope:'global'});
    state.selectionMode=state.edited.part.chords.length?'chords':'auto';
    lastGrade=null;
  }else{
    state.measure=Math.min(state.measure,measureCount-1);
    state.page=Math.min(state.page,measureCount);
    state.activeSelection=state.activeSelection?.kind==='clef'?null:normalizeSelection(state.activeSelection,measureCount);
  }
  syncSelectionDependents();
  const clean=state.cleanFingerprint===musicFingerprint();state.isExample=clean&&state.cleanIsExample;setDirty(!clean);render();
}
function commitComposition(score,settings=state.settings,practice=state.practice,label='Arrangement aanpassen',{coalesceKey,partStates=state.partStates,preserveWorkspace=false}={}){
  verifyScore(score);const edited=arrangeScore(score,state.partId,settings);stopPractice();
  editHistory??=createWorkspaceHistory();editHistory.commit(workspaceSnapshot({score,settings,practice,partStates}),{label,coalesceKey});
  Object.assign(state,{score,settings,practice,partStates,edited,sheetItem:null,noteSelection:[]});sheetDrafts.clear();practiceDraft={};
  state.activeSelection=state.activeSelection?.kind==='clef'?null:normalizeSelection(state.activeSelection,edited.score.measures.length);state.measure=Math.min(state.measure,edited.score.measures.length-1);syncSelectionDependents();
  // The note-entry controller will focus its new cursor after this commit.
  // Restoring a discarded glyph here could select another note in the same lane.
  setDirty(true);render({fresh:!preserveWorkspace,restoreFocus:!preserveWorkspace});
}

function adoptPartsWorkspace(next,{label='Partij toevoegen',changed=true,preserveReview=false,reviewImport=false}={}){
  const prepared=changed?prepareEditorWorkspace(next):next;
  const edited=arrangeScore(prepared.score,prepared.partId,prepared.settings);
  stopPractice();sheetDrafts.clear();practiceDraft={};noteEntry.reset();
  if(changed){editHistory??=createWorkspaceHistory();editHistory.commit(workspaceSnapshot(prepared),{label});}
  // Source bytes stay available for history even when their last party is removed.
  const documents={...state.documents,...prepared.documents};
  if(preserveReview){
    Object.assign(state,prepared,{documents,edited});
    if(changed)setDirty(true);
    render();
    return;
  }
  Object.assign(state,prepared,{documents,edited,pending:null,builder:null,view:'edit',measure:0,page:1,selection:[],noteSelection:[],sheetItem:null,activeSelection:null,measureSpan:null,anchor:null,markupAnchor:null,walkdownSearch:null,walkdownAnchor:null,walkdownPick:false,walkdownDraft:null,tempoCursor:undefined,importMode:null,loopLocked:prepared.practice.loopLocked===true});
  playbackStartAfterClear=null;lastGrade=null;
  state.selectionMode=edited.part.chords.length?'chords':'auto';state.guitarScope='global';state.gripFeedback='';
  state.ribbonTab=instrumentDefinition(edited.part,prepared.settings).guitarCapable&&edited.part.chords.length?'chords':'compose';state.inspector=state.ribbonTab==='chords'?'guitar':'measure';
  if(reviewImport||activeD5Station()==='sources')prepareSourceReview();
  if(changed)setDirty(true);render({fresh:true});
}

async function newEmptyWorkspace({choose=true}={}){
  const setup=choose?await chooseInstrumentPart({title:'Nieuw muziekblad',confirm:'Maak muziekblad',parts:[],newScore:true}):{};
  if(!setup)return;
  const {music,...instrument}=setup;
  const score=blankWorkspaceScore({...music,firstInstrument:choose?instrument:undefined}),part=score.parts[0];
  const notation=instrumentDefinition(part).tabCapable?'both':'staff';
  return startProject(score,part.id,null,{pristine:true,offerStart:!choose,initialSettings:{mode:'original',notation}});
}

function bindDialogAudition(button,status,build){
  let generation=0,playing=false;
  const idleLabel=button.textContent.trim();
  const finish=(id,message='')=>{
    if(id!==generation)return;
    playing=false;
    button.innerHTML=uiIcon('play')+escape(idleLabel);
    status.textContent=message;
    status.hidden=!message;
  };
  const stop=()=>{
    if(playing)stopPractice();
    finish(++generation);
  };
  button.addEventListener('click',async()=>{
    if(playing){stop();return;}
    const id=++generation;
    try{
      if(!button.form.reportValidity())return;
      const {score,options}=build();
      stopPractice();
      playing=true;
      button.innerHTML=uiIcon('stop')+'Stoppen';
      status.textContent='Voorbeeld afspelen…';status.hidden=false;
      const started=await player.start(planPractice(score),{...options,onComplete:()=>finish(id),onError:error=>finish(id,error.message)});
      if(!started)finish(id);
    }catch(error){finish(id,error.message);}
  });
  return stop;
}

function canWriteManualPart(){
  const part=state.score?.parts.find(row=>row.id===state.partId);
  return Boolean(part&&!part.notes.length&&!part.chords.length&&!instrumentDefinition(part).percussion);
}

function typedPerformanceOrder(value,measureCount){
  const text=value.trim();
  if(!text)return undefined;
  const visits=[];
  for(const token of text.split(/[\s,;]+/)){
    const match=/^(\d+)(?:[-–](\d+))?$/.exec(token);
    if(!match)throw Error('Gebruik maatnummers of reeksen zoals 1-4, 5-12, 5-8.');
    const first=Number(match[1]),last=Number(match[2]??match[1]);
    if(first<1||last<first||last>measureCount||visits.length+last-first+1>10000)throw Error('De afspeelvolgorde bevat een ongeldige maat of is te lang.');
    for(let measure=first;measure<=last;measure++)visits.push(measure);
  }
  return validatePerformanceOrder(visits,measureCount);
}

function authoredWorkspace(material,fields){
  const workspace=workspaceDocument(),score=structuredClone(workspace.score);
  const active=score.parts.find(row=>row.id===workspace.partId);
  const {title,composer,formText,remark,transposition,route}=fields;
  Object.assign(active,{
    independent:true,composed:true,title,composer,formText,measures:material.measures,
    notes:material.notes,chords:material.chords,key:material.key,mode:material.mode,
    tempo:material.tempo,tempoMap:material.tempoMap,warnings:remark?[remark]:[],
    ...(transposition!=='concert'?{notationTransposition:transposition}:{}),
    ...(route?{performanceOrder:route}:{}),
  });
  if(score.parts.length===1){
    Object.assign(score,{title,composer,formText,measures:material.measures,key:material.key,mode:material.mode,tempo:material.tempo,tempoMap:material.tempoMap});
  }
  const settings={...workspace.settings,targetKey:material.key,tempo:material.tempo,mode:'original',title:'',
    notation:instrumentDefinition(active).tabCapable?'both':'staff'};
  const practice={...workspace.practice,bpm:material.tempo,firstMeasure:1,lastMeasure:material.measures.length,followTempo:true,loopLocked:false};
  return {...workspace,score,settings,practice};
}

async function openManualNotes(){
  if(!canWriteManualPart())throw Error('Kies een lege instrumentpartij om de noten te schrijven.');
  const part=state.score.parts.find(row=>row.id===state.partId),before=state.score;
  const definition=instrumentDefinition(part,state.settings);
  const config={title:'Noten invoeren',body:`<p class="hint">${escape(part.name)} · Schrijf één regel per maat. De toonhoogten zijn zoals op papier.</p>
    <div class="fields">${field('Titel','manualTitle',state.score.title==='Naamloos'?'':state.score.title,'text','required maxlength="100"')}${field('Componist','manualComposer',state.score.composer??'','text','maxlength="100"')}</div>
    <div class="fields">${keySelect('Geschreven toonsoort','manualKey','C',['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'])}${select('Modus','manualMode','major',[['major','Majeur'],['minor','Mineur']])}${input('Oefentempo','manualTempo',state.practice.bpm??90,15,1000,.01)}${select('Geschreven voor','manualTransposition','concert',definition.tabCapable?[['concert','Gitaar in geschreven octaaf']]:[['concert','C-instrument'],['b-flat','Bes-instrument'],['e-flat','Es-instrument']])}</div>
    <label class="field"><span>Maten · noten · akkoorden · tekens</span><textarea name="manualNotes" rows="9" spellcheck="false" required maxlength="260000" placeholder="1 | 0:C4/1 1:E4/0.5 | 0:C | sectionName=Intro"></textarea></label>
    <details><summary>Vorm, bronnotitie en afspeelvolgorde</summary><div class="fields">${field('Vorm op het blad','manualForm','','text','maxlength="240"')}${field('Bron- of bewerkingsnotitie','manualRemark','','text','maxlength="360"')}</div>${field('Maatvolgorde om te spelen','manualRoute','','text','maxlength="16000" placeholder="1-4, 5-12, 5-8"')}</details>
    <details><summary>Voorbeeld en schrijfwijze</summary><pre>1 | 0:C4/1 1:E4/1 2:G4/2 | 0:C | sectionName=Intro
2 | 0:D4/2 2:G4/2 | 0:G7</pre><p class="hint">De eerste tel is 0 in tekst. Een kwartnoot duurt 1. Schrijf een rust als <code>-/1</code> en een overbinding als <code>C4/1~</code>.</p><button type="button" class="button" data-manual-example>Voorbeeld invoegen</button></details>
    <button class="button" type="button" data-manual-preview>${uiIcon('notes')} Toon voorbeeld</button><p class="manual-entry-feedback" role="status" aria-live="polite"></p><div class="manual-entry-preview sheet-root" hidden></div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]};
  let prepared;
  function setup(form){
  form.closest('dialog')?.classList.add('manual-entry-dialog');
  form.querySelector('[data-manual-example]').addEventListener('click',()=>{
    const text=form.elements.manualNotes;
    const prefix=text.value.trim()?'\n':'';
    text.setRangeText(prefix+'1 | 0:C4/1 1:E4/1 2:G4/2 | 0:C | sectionName=Intro\n2 | 0:D4/2 2:G4/2 | 0:G7',text.value.length,text.value.length,'end');
    text.focus();
  });
  const feedback=form.querySelector('.manual-entry-feedback'),preview=form.querySelector('.manual-entry-preview');
  function prepare(){
    const value=name=>String(form.elements.namedItem(name)?.value??'').trim();
    const material=parseManualPart(value('manualNotes'),{key:value('manualKey'),mode:value('manualMode'),
      tempo:Number(value('manualTempo')),writtenOctaveShift:definition.writtenOctaveShift});
    if(!material.valid)throw Error(material.errors.slice(0,5).map(error=>`Regel ${error.line}: ${error.message}`).join('\n'));
    const transposition=value('manualTransposition'),sounding=writtenToSounding(material,transposition);
    const name=value('manualTitle');
    if(!name)throw Error('Geef het stuk een titel.');
    const route=typedPerformanceOrder(value('manualRoute'),sounding.measures.length);
    return authoredWorkspace(sounding,{title:name,composer:value('manualComposer'),formText:value('manualForm'),remark:value('manualRemark'),transposition,route});
  }
  function verify({show=false}={}){
    try{
      const next=prepare();
      verifyScore(next.score);
      const edited=arrangeScore(next.score,next.partId,next.settings);
      feedback.removeAttribute('data-error');
      feedback.textContent=`${edited.score.measures.length} maten · ${edited.part.notes.length} noten · ${edited.part.chords.length} akkoorden`;
      if(show){
        const measures=edited.score.measures.slice(0,4);
        const end=measures.at(-1).start+measures.at(-1).length;
        const excerpt={...edited.score,measures,parts:[{...edited.part,measures,notes:edited.part.notes.filter(note=>note.beat<end),chords:edited.part.chords.filter(chord=>chord.beat<end)}]};
        preview.hidden=false;
        renderSheet(preview,excerpt,{...next.settings,editable:false});
        for(const page of preview.querySelectorAll('.paper')){
          const width=parseFloat(page.style.getPropertyValue('--paper-width'));
          if(width>0)page.style.zoom=String(Math.min(1,Math.max(.15,(preview.clientWidth-12)/width)));
        }
      }
      return next;
    }catch(error){
      feedback.dataset.error='';feedback.textContent=error.message;preview.hidden=true;
      return null;
    }
  }
  form.querySelector('[data-manual-preview]').addEventListener('click',()=>verify({show:true}));
  form.addEventListener('input',()=>{feedback.textContent='';preview.hidden=true;}, {passive:true});
  form.addEventListener('submit',event=>{
    if(event.submitter?.value!=='apply'||event.defaultPrevented)return;
    prepared=verify();
    if(!prepared)event.preventDefault();
  });
  }
  const choice=await compositionInput(config,{kind:'manual-entry',setup});
  if(choice?.result!=='apply'||!prepared)return;
  if(state.score!==before||state.partId!==part.id||!canWriteManualPart())throw Error('De partij is inmiddels veranderd. Open de invoer opnieuw.');
  adoptPartsWorkspace(prepared,{label:'Noten met de hand schrijven'});
  setRibbon('compose');
}

function progressionContext(initialCategory,{whole=false}={}){
  const summary=selectionSummary(),grid=state.edited.score.measures;
  if(!state.activeSelection&&initialCategory!=='cards')throw Error('Selecteer eerst de maten die je wilt bewerken.');
  const openWhole=initialCategory==='cards'&&(whole||!state.activeSelection);
  const first=openWhole?0:summary.first,last=openWhole?grid.length-1:summary.last;
  const wholePart=initialCategory==='cards'&&first===0&&last===grid.length-1;
  return {source:state.score,partId:state.partId,edited:state.edited,settings:state.settings,key:state.edited.score.key,mode:state.edited.score.mode,projectGenre:harmonyProjectGenre(state.score),displayGenre:projectGenre(state.score),initialCategory,wholePart,range:{startBeat:grid[first].start,endBeat:grid[last].start+grid[last].length}};
}
let inlineProgression=null;
function openProgression(initialCategory,{whole=false,showGrips=false,step}={}){
  stopPractice();
  inlineProgression?.workbench.close({restoreFocus:false});
  for(const editor of document.querySelectorAll('#ribbon-inline-editor dialog[open]'))editor.close();
  closeCompositionInput(null,{redraw:true,restoreFocus:false});
  const mount=state.ribbonTab==='chords'&&initialCategory!=='cards'?$('#ribbon-progression'):null;
  const context=progressionContext(initialCategory,{whole});
  context.initialStep=step;
  const currentContext=()=>progressionContext(initialCategory,{whole:context.wholePart});
  const workbench=openProgressionWorkbench(context,{
    mount,
    openCards:mount?()=>openProgression('cards'):undefined,
    openWholePart:!context.wholePart?()=>openProgression('cards',{whole:true}):undefined,
    closed:()=>{if(mount){inlineProgression=null;mount.hidden=true;$('.workspace-body')?.removeAttribute('data-ribbon-progression');}},
    stop:()=>player.stop(),rendered:()=>docking.rendered(),
    materialize:request=>materializeProgressionProposal(currentContext(),request),
    apply:request=>{
      const result=materializeProgressionProposal(currentContext(),request);
      if(result.changed){
        commitComposition(result.score,result.settings,state.practice,result.label);
        const beats=result.affectedChordBeats;
        if(beats?.length){
          const first=measureAt(beats[0]),last=measureAt(beats.at(-1));
          state.selectionMode='chords';
          useSelection({kind:'chord',first,last,anchor:first,chordBeats:beats},{inspector:'guitar',scroll:true});
          scrollToMeasure(first);
        }
        notify(result.label,false,{actions:[['undo','Ongedaan maken']]});
      }else notify('De passage is behouden.');
    },
    advancedWalkdown:()=>{
      if(!state.activeSelection){
        const grid=state.edited.score.measures;
        useSelection({kind:'measure',first:0,last:grid.length-1,anchor:0},{inspector:'guitar'});
      }
      openHarmonyTool('walkdown',{inRibbon:state.ribbonTab==='chords'});
    },
    insertMeasure:(index,request)=>{
      const pending=request?materializeProgressionProposal(currentContext(),request):null;
      const basis=pending?.score??compositionBasis();
      const cards=builderFromScore(basis,state.partId),meter=(cards.bars[index-1]??cards.bars[0]).meter;
      const model=insertBuilderBar(cards,index,{meter,chords:[{symbol:'N.C.',duration:[meter[0]*4,meter[1]],sourcePlaceholder:true}]});
      const material=composerMaterial({basis,model,fromWorkspace:true},{settings:pending?.settings??state.settings});
      commitComposition(material.score,material.settings,material.practice,'Maat aan alle partijen toevoegen',{partStates:material.partStates});
      useSelection({kind:'measure',first:index,last:index,anchor:index},{scroll:true});
    },
    audition:async(score,options={})=>{const partId=options.partId||state.partId;const model={...score,parts:score.parts.filter(p=>p.id===partId)};await player.start(planPractice(model,{...options,firstMeasure:options.firstMeasure||1,lastMeasure:options.lastMeasure||model.measures.length}),{click:false,backing:true,instrumentProgram:state.practice.instrumentPreset??state.practice.instrumentProgram??24});},
  });
  if(showGrips)workbench.openGrips().catch(error=>notify(error.message,true));
  if(mount){
    mount.hidden=false;
    inlineProgression={mount,workbench,score:state.edited.score,selection:JSON.stringify(state.activeSelection),partId:state.partId,tab:state.ribbonTab};
    $('.workspace-body')?.setAttribute('data-ribbon-progression','');
    mount.scrollIntoView({block:'nearest'});
  }
  return workbench;
}

function noteEditContext(){return {part:state.edited?.part,score:state.edited?.score,settings:state.settings,revision:state.edited?.score,selectedNoteIds:selectedNoteIds()};}
function planNoteEdit(selection,operation){
  const result=applyArrangedCompositionOperation(state.score,state.partId,state.edited,state.settings,selection,operation,state.practice);
  return withEditedMeasureRhythm(state.score,state.partId,state.edited,result,selection,operation);
}
function commitInsertedNote(result){
  const partStates={...state.partStates};
  for(const [id,mapping] of result.partMappings??[]){
    if(id!==state.partId&&partStates[id])partStates[id]=remapArrangementState(partStates[id],mapping).state;
  }
  commitComposition(result.score,result.settings,result.practice??state.practice,result.label,{partStates,preserveWorkspace:true});
  const ids=new Set(result.noteIds);
  const notes=state.edited.part.notes.filter(note=>ids.has(note.editId)||(note.pitchEditIds??[]).some(id=>ids.has(id)));
  if(notes.length)selectScoreNotes(notes,{scroll:true});
}
const noteInsertion=createNoteInsertionMenu(document,{
  context:noteEditContext,plan:operation=>planNoteEdit({noteIds:[],measureIndices:[]},operation),commit:commitInsertedNote,pitchLabel,
  copiedNotes:()=>clipboardNotesAt(0),
  onError:error=>notify(error.message,true),
});
function openNoteInsertion(target,event){
  if(!target||state.busy||!hasPart()||state.sheetView==='ensemble'||activeD5Station()!=='write'||state.selectionMode==='measures')return false;
  event.preventDefault();
  try{noteInsertion.open(target,event);}catch(error){noteInsertion.close();notify(error.message,true);}
  return true;
}
function paintNoteEntryCursor({focus=false}={}){
  const cursor=noteEntry.cursor;if(!cursor||!hasPart())return;
  const nodes=[...document.querySelectorAll('#sheet [data-entry-kind]')];let active;
  for(const node of nodes){const matches=entryCursorMatches(node,cursor);node.toggleAttribute('data-entry-selected',matches);if(matches)active??=node;}
  if(focus&&active&&!document.querySelector('dialog[open]')){active.focus({preventScroll:true});active.scrollIntoView({block:'nearest',inline:'nearest'});}
}
const noteEntry=createNoteEntryController({
  getContext:noteEditContext,
  apply:({selection,operation,label,group})=>{
    const result=planNoteEdit(selection,operation);
    if(result.changed)commitComposition(result.score,result.settings,state.practice,label||result.label,{coalesceKey:group,preserveWorkspace:true});
    state.noteSelection=[...(result.noteIds||[])];return result;
  },
  onCursor:(cursor,{message}={})=>{
    if(!cursor||!hasPart()){document.querySelectorAll('#sheet [data-entry-selected]').forEach(node=>node.removeAttribute('data-entry-selected'));return;}
    if(cursor.noteId&&state.edited.part.notes.some(n=>n.editId===cursor.noteId||(n.pitchEditIds||[]).includes(cursor.noteId)))chooseSheetItem('note',cursor.noteId,false,{keepCursor:true});
    else {state.noteSelection=[];state.sheetItem=null;const index=measureAt(cursor.beat);if(index>=0)useSelection({kind:'measure',first:index,last:index,anchor:index},{inspector:'measure',keepCursor:true});}
    if(message)notify(message);
    requestAnimationFrame(()=>paintNoteEntryCursor({focus:true}));
  },
  onError:error=>notify(error.message||String(error),true),
});
function compositionBasis() {
  return buildCompositionBasis(state);
}

function composerMaterial(builder,{settings=state.settings}={}) {
  return buildComposerMaterial(state,builder,{settings,defaults,defaultPractice});
}

function openComposer(){
  if(!hasPart())return;stopPractice();
  const basis=compositionBasis(),model=builderFromScore(basis,state.partId);
  const first=state.activeSelection?.first??state.measure,last=state.activeSelection?.last??first;
  state.builder=initializeComposer(model,{fromWorkspace:true,basis,selectedBars:state.activeSelection?model.bars.slice(first,last+1).map(b=>b.id):[]});
  state.view='music';setDirty(state.dirty);render();
  if(state.activeSelection)requestAnimationFrame(()=>$(`[data-builder-measure="${first}"]`)?.scrollIntoView({block:'center'}));
}
async function commitComposer(){
  const b=state.builder;updateBuilderPreview();if(!b?.valid)return;
  if(b.fromWorkspace){
    const material=!b.dirty&&b.savedMaterial?b.savedMaterial:composerMaterial(b);
    const changed=Boolean(b.savedMaterial)||JSON.stringify(composerSnapshot(b))!==b.initial;
    const chosen=b.model.bars.flatMap((bar,index)=>b.selectedBars.includes(bar.id)?[index]:[]);
    if(chosen.length){state.measure=chosen[0];const contiguous=chosen.at(-1)-chosen[0]+1===chosen.length;state.activeSelection=contiguous?{kind:'measure',first:chosen[0],last:chosen.at(-1),anchor:chosen[0]}:null;}else state.activeSelection=null;
    state.builder=null;state.view='edit';state.ribbonTab='compose';state.inspector='measure';state.selectionMode='auto';
    if(changed)commitComposition(material.score,material.settings,material.practice,'Compositie aanpassen',{partStates:material.partStates});
    if(b.savedMaterial){
      state.projectFileId=b.projectFileId;
      state.projectName=workspaceSaveTitle();state.isExample=false;setDirty(b.dirty);
    }else if(!changed){setDirty(state.dirty);render();}
    return;
  }
  const score=b.score,dirty=b.dirty;
  await startProject(score,score.parts[0].id,dirty?null:b.savedMaterial,{builderCommit:true,pristine:!dirty,projectFileId:b.projectFileId,initialSettings:{mode:'accompaniment',family:'open',sheetStyle:'acoustic',notation:'both'}});
}
async function previewExample(){
  const waiting=dialog({title:'Voorbeeld bekijken',body:`<div class="gc-example-tools">${select('Voorbeeld','exampleChoice','starter',[['starter','Eerste akkoorden · C majeur'],['jazz','Jazz-omloop · B♭ majeur']])}<button type="button" class="button" data-example-listen>${uiIcon('play')}Luisteren</button><span data-example-status role="status"></span></div><div id="example-preview" class="sheet-root"></div>`,buttons:[['cancel','Sluiten'],['try','Zelf proberen',true]]});
  const preview=$('#example-preview'),form=preview.closest('form'),status=form.querySelector('[data-example-status]'),listen=form.querySelector('[data-example-listen]');
  let score,id,settings;
  const stop=bindDialogAudition(listen,status,()=>({score:arrangeScore(score,id,settings).score,options:{click:false,backing:true}}));
  const show=()=>{
    stop();
    score=parseChordText(examples[form.elements.exampleChoice.value]);id=score.parts[0].id;
    settings={...defaults(score,id),mode:'accompaniment',family:'open',notation:'both'};
    renderSheet(preview,arrangeScore(score,id,settings).score,{...settings,editable:false});
    for(const page of preview.querySelectorAll('.paper'))page.style.zoom=Math.min(.8,(preview.clientWidth-24)/794);
  };
  form.elements.exampleChoice.addEventListener('change',show);
  show();
  const choice=await waiting;
  stop();
  if(choice?.result==='try')await startProject(score,id,null,{pristine:true,isExample:true,initialSettings:settings});
}

function musicHome({searchOnly=false}={}) {
  if(state.builder)return chordBuilderView();
  const result=state.results;
  state.searchGroups=groupedResults(result?.rows);
  state.alternativeGroups=groupedResults(result?.alternatives);
  const filters=[['Artiest','artist'],['Componist','composer'],['Uitvoering','version']];
  const filterCount=filters.filter(([,name])=>state.query[name]).length;
  const cards=(rows,alternative=false)=>rows.map((item,index)=>{
    const description=[item.artist||item.composer,item.version].filter(Boolean).join(' · ');
    const uncertain=!alternative&&item.editions.some(row=>row.match!=='exact');
    return `<article class="edition-card"><button type="button" class="edition-open" data-action="${alternative?'alternative':'edition'}:${index}">
      <span class="result-icon" aria-hidden="true">${uiIcon('score-file')}</span><span><strong>${escape(item.title)}</strong>${description?`<small>${escape(description)}</small>`:''}${uncertain?'<small class="edition-unconfirmed">Uitvoering nog te bevestigen</small>':''}</span><span aria-hidden="true">→</span>
    </button><details><summary>Herkomst</summary>${item.editions.map(row=>`<a href="${safeExternal(row.url)}" target="_blank" rel="noopener">${escape(row.provider||'Bron')} ↗</a>`).join(' · ')}</details></article>`;
  }).join('');
  const resultCount=state.searchGroups.length;
  const results=result?`<section class="entry-results" aria-label="Zoekresultaten">
    <h2>${resultCount?`${resultCount} ${resultCount===1?'stuk':'stukken'} gevonden`:result.status==='incomplete'?'Zoeken kon niet worden voltooid':'Geen passende bladmuziek gevonden'}</h2>
    ${result.issues?.length?'<p class="source-status" role="status">Niet alle bronnen konden worden gecontroleerd.</p>':''}
    ${resultCount?cards(state.searchGroups):`<p>Gezocht naar “${escape(state.query.title)}”${state.query.artist?' van '+escape(state.query.artist):''}.</p><div class="source-search-actions">${filterCount?action('clear-filters','Zoek met alleen de titel'):''}${action('open','Open eigen muziek','','open')}</div>`}
    ${state.alternativeGroups.length?`<h3>Andere uitgaven</h3><p>Bekijk een uitgave en kies zelf of die past.</p>${cards(state.alternativeGroups,true)}`:''}
    ${result.issues?.length?`<details><summary>Details zoekbronnen</summary><ul>${result.issues.map(issue=>`<li>${escape(issue.message||issue.error||issue)}</li>`).join('')}</ul></details>`:''}
  </section>`:'';
  const search=`<section class="home-search source-search"><form id="search-form"><div class="search-main"><input id="search-title" name="title" type="search" placeholder="Nummer of artiest" aria-label="Nummer of artiest" required maxlength="140" value="${escape(state.query.title)}"><button type="submit" class="button primary">${uiIcon('search')}Zoeken</button></div><details class="filters" ${filterCount?'open':''}><summary>Verfijnen${filterCount?` <span class="source-filter-count">${filterCount}</span>`:''}</summary><div class="fields">${filters.map(([label,name])=>field(label,name,state.query[name],'text','maxlength="120"')).join('')}</div></details></form>
    <details class="search-coverage"><summary>Zoekbronnen</summary><p>De catalogus bevat vooral oudere bladmuziek.</p><div class="source-search-actions">${action('music-website:songsterr','Songsterr · opent in browser','','open')}${action('music-website:imslp','IMSLP · opent in browser','','open')}</div><p>Bestand gedownload? ${action('open','Bestand openen','text-button','score-file')}</p></details>
  </section>${results}`;
  if(searchOnly)return search;
  const searching=state.homeRoute==='search'||Boolean(result);
  return `<div class="home-heading"><h1>Jouw muziek</h1></div>${hasPart()?`<section class="home-current"><div>${uiIcon('file')}<span><small>Nu geopend</small><strong>${escape(state.settings.title||state.score.title)}</strong></span></div>${action('resume-current','Naar huidige muziek','primary','play')}</section>`:''}
    <div class="home-choices" aria-label="Beginnen"><button type="button" data-action="home:search" class="home-choice ${searching?'chosen':''}" aria-pressed="${searching}">${uiIcon('search')}<strong>Zoeken</strong><span>Vind bladmuziek</span></button><button type="button" data-action="open" class="home-choice">${uiIcon('open')}<strong>Openen</strong><span>Een muziekbestand</span></button><button type="button" data-action="own" class="home-choice">${uiIcon('chords')}<strong>Maken</strong><span>Je eigen akkoordschema</span></button></div>${searching?search:''}${state.recentProjects.length?recentProjectsView():''}<div class="home-secondary">${action('example','Voorbeeld proberen','text-button','play')}</div>`;
}

function renderLibraryOverlay(){
  let modal=$('#workspace-library');
  if(!hasPart()||state.builder||!['music','parts'].includes(state.view)) {modal?.remove();return;}
  if(state.busy){if(modal?.open)modal.close();return;}
  if(!modal){
    modal=document.createElement('dialog');modal.id='workspace-library';modal.className='workspace-library-dialog';
    modal.innerHTML=`<header><h2></h2>${iconAction('library-close','Terug naar het blad','close')}</header><div class="library-content"></div>`;
    modal.addEventListener('cancel',event=>{event.preventDefault();actions('library-close');});document.body.append(modal);
  }
  const title=state.view==='parts'?'Partijen uit de bron':state.homeRoute==='recent'?'Recente werkmappen':'Muziek zoeken';modal.setAttribute('aria-label',title);modal.querySelector('h2').textContent=title;
  let content;
  if(state.view==='parts')content=partsView();
  else if(state.homeRoute==='recent')content=recentProjectsView({heading:false});
  else{
    state.homeRoute='search';content=musicHome({searchOnly:true});
  }
  const body=modal.querySelector('.library-content');
  if(body.dataset.content!==content){const active=modal.contains(document.activeElement)?document.activeElement:null,id=active?.id;body.innerHTML=content;body.dataset.content=content;if(id)body.querySelector('#'+CSS.escape(id))?.focus({preventScroll:true});}
  if(!modal.open){modal.showModal();body.querySelector('#search-title,.recent-project,.part-card:not(:disabled)')?.focus({preventScroll:true});}
}

const {chooseInstrumentPart,configurePart,manageParts,saveCurrentPart,partsView}=createWorkspacePartsPanel({
  action,adoptPartsWorkspace,api,bindDialogAudition,dialog,escape,field,notify,playablePart,select,workspaceDocument,
  getPartContext:()=>({score:state.score,partId:state.partId,pending:state.pending,edition:state.edition,hasSelectedPart:hasPart()}),
  sourceReviewOpen:()=>activeD5Station()==='sources'&&Boolean(activeSourceScore().recognition),
  rememberExport:saved=>{state.exports=[saved,...state.exports].slice(0,8);},
  removeSoloPart:id=>state.soloParts.delete(id),
  runAction:actions,
});

const keys = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const families = [['auto','Automatisch'],['open','Open akkoorden'],['barre','Barré'],['power','Powerchords'],['shell','Shell voicings']];
const genres = [['any','Alle genres'],['rock','Rock'],['acoustic','Acoustic'],['jazz','Jazz'],['blues','Blues'],['classical','Klassiek']];

const { layoutContext, layoutControls, updateLayout } = createPageLayout({
  readSheet: () => $('#sheet'),
  readSettings: () => state.settings,
  readSelection: () => layoutSelection,
  readPage: () => state.page,
  widgets: { action, escape, get, input, select },
  labels: { measureLabel, measureRangeLabel },
  edits: {
    setMeasure: index => { state.measure = index; },
    selectBreak: selectLayoutBreak, selectPage: selectLayoutPage, setOptions,
  },
});

function queueLayoutChange(form, name) {
  queueSheetFormChange(form, () => {
    if (form.dataset.form === 'sheet') applySheetStyle(form);
    else updateLayout(form,name);
  }, () => state.busy, notify);
}

function measureAt(beat) {
  return state.edited.score.measures.findIndex(item => item.start <= beat && item.start + item.length > beat);
}

function measureLabel(index) {
  return state.edited.score.measures[index]?.label ?? String(index+1);
}

function measureInput(label,name,index) {
  const grid = state.edited.score.measures;
  return grid.some((bar,i)=>String(bar.label ?? i+1) !== String(i+1)) ?
    select(label,name,index+1,grid.map((_,i)=>[i+1,measureLabel(i)])) : input(label,name,index+1,1,grid.length);
}

function namedSections() {
  const measures = state.edited.score.measures;
  const annotations = new Map(state.settings.sections.map(row=>[row.measure,row.text]));
  const starts = measures.flatMap((bar,i)=>{
    const name = [bar.sectionLetter,bar.sectionName || bar.section || annotations.get(i)].filter(Boolean).join(' · ');
    return name ? [{first:i,name}] : [];
  });
  return starts.map((section,i)=>({...section,last:(starts[i+1]?.first ?? measures.length)-1}));
}

function scopedWalkdowns() {
  const search = state.walkdownSearch;
  return search && !state.walkdownPick ? walkdownsInMeasures(state.edited,search.first,search.last,search.basis) : [];
}

function walkdownPanel() {
  if(!state.activeSelection)return `<p class="hint">Selecteer eerst de maten die je wilt onderzoeken. Klik op het eerste maatnummer en daarna met Shift op het laatste.</p>${action('walkdown-pick','Kies een passage op het blad')}`;
  const search = state.walkdownSearch;
  const first = state.activeSelection?.first ?? state.walkdownAnchor ?? search?.first ?? state.measure;
  const last = state.activeSelection?.last ?? state.walkdownAnchor ?? search?.last ?? state.measure;
  const choices = scopedWalkdowns();
  const results = choices.map((row,index) => {
    const from = measureAt(row.from.beat), to = measureAt(row.to.beat);
    const route = row.from.symbol ? `${row.from.symbol} → ${row.to.symbol}` : `${pitchLabel(row.from.midi)} → ${pitchLabel(row.to.midi)}`;
    const where = from === to ? `Maat ${measureLabel(from)}` : `Maten ${measureLabel(from)}–${measureLabel(to)}`;
    const description = [where,row.applied ? 'Toegepast' : row.choice === 'skip' ? 'Overgeslagen' : row.variants.length && search.basis !== 'notes' ? `${row.variants.length} varianten` : 'In de bronnoten'].join(' · ');
    return `<article class="walkdown"><strong>${escape(route)}</strong><small>${escape(description)}</small>${action(`walkdown:${index}`,'Bekijk','compact')}</article>`;
  }).join('');
  const status = state.walkdownPick ? (state.walkdownAnchor === null ? 'Klik op het eerste maatnummer in het blad.' : 'Klik op het laatste maatnummer in het blad.') :
    search ? `${choices.length} ${choices.length === 1 ? 'mogelijkheid' : 'mogelijkheden'} · ${first === last ? `maat ${measureLabel(first)}` : `maten ${measureLabel(first)}–${measureLabel(last)}`}` : 'Kies eerst de maten die je wilt onderzoeken.';
  const sections = namedSections();
  const currentSection = sections.find(section=>section.first === first && section.last === last);
  const sectionChoice = sections.length ? select('Sectie','walkdownSection',currentSection?.first ?? '',
    [['','Kies zelf maten'],...sections.map(({first,last,name})=>[first,`${name} · ${measureLabel(first)}–${measureLabel(last)}`])]) : '';
  return `<form id="walkdown-search" data-form="genre">${sectionChoice}<div class="fields">${measureInput('Van maat','first',first)}${measureInput('Tot maat','last',last)}</div><div class="tool-actions">${action('walkdown-pick',state.walkdownPick ? 'Annuleer selectie' : 'Kies maten op het blad','text-button')}${search ? action('walkdown-clear','Wis resultaten','text-button') : ''}</div>${select('Zoek op','walkdownBasis',state.walkdownDraft?.basis ?? search?.basis ?? 'both',[['both','Noten en akkoorden'],['notes','Bronnoten'],['chords','Akkoordwisselingen']])}${select('Genre','walkdownGenre',state.walkdownDraft?.genre ?? state.settings.walkdownGenre,genres)}<button class="button" type="submit">Zoek walkdowns</button></form><p id="walkdown-status" aria-live="polite">${escape(status)}</p><div class="walkdowns">${results || (search && !state.walkdownPick ? '<p>Geen passende walkdowns binnen dit bereik.</p>' : '')}</div>`;
}

function searchWalkdowns(first,last,form) {
  if (!state.edited.score.measures[first] || !state.edited.score.measures[last] || first > last) throw new Error('Kies een geldig maatbereik.');
  const basis = get(form,'walkdownBasis'), genre = get(form,'walkdownGenre');
  state.walkdownPick = false;
  state.walkdownAnchor = null;
  state.walkdownDraft = null;
  state.walkdownSearch = {first,last,basis};
  state.measure = first;
  state.activeSelection=normalizeSelection({kind:'measure',first,last,anchor:first},state.edited.score.measures.length);
  state.measureSpan=[first,last];state.selection=selectionSummary().chordBeats;state.inspector='walkdowns';
  if (state.settings.walkdownGenre !== genre) setOptions({walkdownGenre:genre});
  else render();
  scrollToMeasure(first);
}

function selectedGripPreview(chord){
  const preferences=mixedChordPreferences(state.settings,[chord]);
  const row=state.settings.fingeringOverrides?.find(row=>Math.abs(row.beat-chord.beat)<.00001);
  const manualFingers=Object.fromEntries((row?.fingers??[]).flatMap((finger,index)=>finger?[[6-index,finger]]:[]));
  return chordGripPreview({symbol:chord.symbol,notes:state.edited.part.notes.filter(note=>Math.abs(note.beat-chord.beat)<.00001),tuning:state.edited.part.tuning,capo:state.settings.capo,maxFret:state.settings.maxFret,interactive:true,family:preferences.family,neckPosition:preferences.neckPosition,manualFingers,scope:'selection'});
}

function changeNeckPosition(value,scope){
  const inputFocused=document.activeElement?.matches('[data-neck-input]');
  const maximum=Math.min(21,state.settings.maxFret,24-state.settings.capo);
  if(value!=='auto'&&(!Number.isInteger(value)||value<1||value>maximum))throw Error(`Kies een halspositie van 1 tot ${maximum}, of Automatisch.`);
  if(scope==='selection'&&state.selection.length)setOptions({harmonyOverrides:updateChordPreferences(state.settings.harmonyOverrides,state.selection,{neckPosition:value})});
  else setOptions({neckPosition:value});
  document.querySelector(inputFocused?`[data-neck-input][data-neck-scope="${scope==='selection'?'selection':'global'}"]`:`[data-action="neck-position:${value}"][data-neck-scope="${scope==='selection'?'selection':'global'}"]`)?.focus({preventScroll:true});
}

function changeGripFinger(string,finger){
  if(state.selection.length!==1)return;
  const beat=state.selection[0],old=state.settings.fingeringOverrides?.find(row=>row.beat===beat),fingers=[...(old?.fingers??[0,0,0,0,0,0])];
  if(!Number.isInteger(string)||string<1||string>6||!Number.isInteger(finger)||finger<0||finger>4)throw Error('Kies een vinger van 1 tot en met 4.');
  fingers[6-string]=finger;
  const manual=Object.fromEntries(fingers.flatMap((number,index)=>number?[[6-index,number]]:[]));
  const validation=validateGripFingers(state.edited.part.notes.filter(note=>Math.abs(note.beat-beat)<.00001),manual,{tuning:state.edited.part.tuning,capo:state.settings.capo,complete:false});
  if(!validation.valid)throw Error(validation.message);
  const rows=(state.settings.fingeringOverrides??[]).filter(row=>row.beat!==beat);
  if(fingers.some(Boolean))rows.push({beat,fingers});
  setOptions({fingeringOverrides:rows},{layoutOnly:true});
  const select=document.querySelector(`[data-finger-string="${string}"]`);
  select?.closest('details')?.setAttribute('open','');select?.focus({preventScroll:true});
}

function currentHarmonyContext(){
  const summary=selectionSummary(),grid=state.edited?.score.measures||[];
  const range=state.activeSelection&&grid[summary.first]&&grid[summary.last]?{startBeat:grid[summary.first].start,endBeat:grid[summary.last].start+grid[summary.last].length,label:summary.label}:null;
  const noteIds=selectedNoteIds();
  const definition=instrumentDefinition(state.edited.part,state.settings),analysis=scoreTheory(state.edited.score);
  const context=harmonyContext({edited:definition.guitarCapable?state.edited:{...state.edited,part:analysis.part},settings:state.settings,selection:noteIds.length?[]:state.selection,noteIds,range});
  const center=analysis.centers[summary.first??0];
  return {...context,key:center?.key??context.key,keyMode:center?.mode??context.keyMode,guitarCapable:definition.guitarCapable,percussion:definition.percussion,level:theoryLevel()};
}
function openHarmonyTool(id,{inRibbon=false}={}){
  stopPractice();
  const mount=inRibbon?$('#ribbon-inline-editor'):null;
  const openingScore=state.score;
  const openingSettings=state.settings;
  const openingSelection=JSON.stringify([state.partId,state.selection,state.noteSelection,state.activeSelection]);
  return openHarmonyWorkbench(id,currentHarmonyContext(),{
    ...(mount?{show:editor=>showRibbonEditor(editor,mount)}:{}),
    rendered:()=>docking.rendered(),stop:()=>player.stop(),
    materialPreview:(request,range)=>{const result=materializeHarmonyEdit({source:state.score,partId:state.partId,edited:state.edited,settings:state.settings,request});return harmonyPassageNotes(result.score.parts.find(part=>part.id===state.partId).notes,range);},
    audition:async(notes,options)=>{
      const shift=writtenInterval(state.edited.part.notationTransposition)?.semitones??0;
      const score=harmonyAuditionScore(notes.map(note=>({...note,midi:note.midi+shift})),options);
      await player.start(planPractice(score),{click:false,backing:true,instrumentProgram:mixerPreset(state.edited.part).id});
    },
    apply:async request=>{
      if(state.score!==openingScore||state.settings!==openingSettings||JSON.stringify([state.partId,state.selection,state.noteSelection,state.activeSelection])!==openingSelection)throw Error('De muziek of selectie is gewijzigd. Open de bewerking opnieuw.');
      const context=currentHarmonyContext();
      if(['connection','transpose','refinger','rename','reharmonize'].includes(request.kind)||request.kind==='voicings'&&['original','melody'].includes(state.settings.mode)){
        const result=materializeHarmonyEdit({source:state.score,partId:state.partId,edited:state.edited,settings:state.settings,request});
        if(!result.changed){notify('De muziek is al zo ingesteld.');return;}
        commitComposition(result.score,result.settings,state.practice,result.label);
      }else setOptions(harmonySettingsPatch(context,request));
      notify(request.kind==='preferences'?'Voorkeur bewaard. Eerder gekozen grepen blijven behouden.':'De gekozen wijziging is toegepast.');
    },
  });
}

function inspectScoreTheory(control){
  if(control?.dataset.theoryBeat!==undefined){
    const partId=control.dataset.theoryPart;
    const track=state.partId===partId?{arranged:state.edited,settings:state.settings}:arrangedPlaybackTracks().find(({arranged})=>arranged.part.id===partId);
    if(track)return show(track.arranged,track.settings,undefined,Number(control.dataset.theoryBeat),[]);
  }
  const selected=state.activeSelection;
  return show(state.edited,state.settings,selected?.first??state.measure,selected?.kind==='chord'?state.selection[0]:undefined,selectedNoteIds());

  function show(arranged,settings,index,beat,noteIds){
    const {part,score}=arranged,definition=instrumentDefinition(part,settings);
    if(index===undefined){const grid=part.measures??score.measures;index=grid.findLastIndex(bar=>bar.start<=beat+1e-7);}
    stopPractice();
    openScoreTheory({score,index,beat,noteIds,genre:projectGenre(state.score),octaveShift:definition.writtenOctaveShift,percussion:definition.percussion,
      stop:()=>player.stop(),play:async (notes,{part:instrument,polyphonic})=>{
        const preview=harmonyAuditionScore(notes,{tempo:84});
        await player.start(planPractice(preview),{click:false,backing:true,instrumentProgram:polyphonic?0:mixerPreset(instrument).id});
      }});
  }
}

function authoredTempoRows(){return state.settings?.tempoOverrides??state.practice.tempoEdits??[];}

function addTempoPoint(measure){
  if(!Number.isInteger(measure)||measure<1||measure>state.edited.score.measures.length)throw Error('Kies een bestaande maat op de tempolijn.');
  const points=authoredTempoRows();
  if(points.some(row=>row.measure===measure)){notify('Deze maat heeft al een eigen tempo. Pas de BPM bij dat punt aan.');return;}
  if(points.length>=64)throw Error('Gebruik maximaal 64 eigen tempopunten.');
  const bar=state.edited.score.measures[measure-1],sourceMark=state.edited.score.tempoMap?.find(p=>p.beat===bar.start);
  const bpm=tempoAt(scoreTempoPoints(state.edited.score),bar.start);
  if(!Number.isFinite(bpm)||bpm<15||bpm>1000)throw Error('Stel eerst een geldig oefentempo van 15 tot en met 1.000 BPM in.');
  state.practice.tempoEdits=[];delete practiceDraft.tempoEdits;setOptions({tempoOverrides:[...points,{measure,bpm,...(sourceMark?.transition?{transition:sourceMark.transition}:{}),...(sourceMark?.beforeBpm===undefined?{}:{beforeBpm:sourceMark.beforeBpm})}].sort((a,b)=>a.measure-b.measure)});
}

function refreshTempoGraph(){
  if(pendingPointerAction){pendingTempoGraph=true;return;}
  pendingTempoGraph=false;
  const target=$('#tempo-line-view');if(!target||!hasPart())return;
  const p=practiceFields();
  const restoreCursor=target.contains(document.activeElement)&&document.activeElement.matches('[data-tempo-cursor]');
  try{target.innerHTML=tempoLine({score:state.edited.score,points:state.settings.tempoOverrides?[]:authoredTempoRows(),authoredMeasures:state.settings.tempoOverrides?.map(row=>row.measure)||[],firstMeasure:state.practice.firstMeasure,lastMeasure:state.practice.lastMeasure,bpm:state.practice.followTempo===false?state.practice.bpm:undefined,tempoPercent:state.practice.tempoPercent??100,selectedMeasure:state.tempoCursor??state.measure+1});
    const button=target.nextElementSibling;if(button?.dataset.action?.startsWith('tempo-add-at:'))button.dataset.action='tempo-add-at:'+(state.tempoCursor??state.measure+1);
    if(restoreCursor)target.querySelector('[data-tempo-cursor]')?.focus({preventScroll:true});
  }catch(error){target.textContent=error.message;}
}

function editPanel() { return harmonyRibbonSummary(currentHarmonyContext()); }

function syncChordControls() {
  const form=$('[data-form="chord-settings"]');if(!form)return;
  const selected=state.edited.part.chords.filter(row=>state.selection.includes(row.beat)),common=mixedChordPreferences(state.settings,selected);
  form.elements.family.value=common.inherited.family?'inherit':common.family;
  form.elements.neckPosition.value=common.inherited.neckPosition?'inherit':common.neckPosition;
  form.elements.inversions.checked=common.inversions===true;
  form.elements.inversions.indeterminate=common.inversions==='mixed';
}

function practiceFields() {
  return { ...state.practice, listen:captureMic, headphones,
    tempoEdits:(state.practice.tempoEdits || []).map(change => `${change.measure}:${change.bpm}`).join(', '), ...practiceDraft };
}

function practiceRepeatInput(name,loops){
  return `<input type="number" name="${name}" min="1" step="1" value="${escape(loops)}" placeholder="∞" aria-label="Aantal herhalingen" title="Leeg betekent doorlopend herhalen">`;
}

function practiceRepeatCount(control){
  if(control.value===''&&!control.validity.badInput)return null;
  const count=control.valueAsNumber;
  if(!Number.isSafeInteger(count)||count<1)throw Error('Vul een positief geheel aantal herhalingen in of laat het veld leeg.');
  return count;
}

function commitPracticeRepeats(control){
  if(!control.reportValidity())return;
  setPracticeRepeats(practiceRepeatCount(control));
}

function setPracticeRepeats(loops){
  delete practiceDraft.loops;
  if(loops===state.practice.loops&&state.practice.loopCountSet)return;
  if(state.playing)stopPractice();
  Object.assign(state.practice,{loops,loopCountSet:true});
  editHistory?.commit(workspaceSnapshot(),{label:'Herhalingen wijzigen'});
  setDirty(true);
  render({keepPanel:state.inspector!=='tempo'&&state.inspector!=='practice'});
}

function practiceSpan(firstMeasure, lastMeasure) {
  const first = Number(firstMeasure), last = Number(lastMeasure);
  const count = state.edited?.score.measures.length;
  return Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last >= first && last <= count
    ? [first-1,last-1] : null;
}

function selectPracticeRange(first, last) {
  Object.assign(state.practice,{firstMeasure:first,lastMeasure:last});
  delete practiceDraft.firstMeasure;
  delete practiceDraft.lastMeasure;
}

function rememberPracticeControl(control) {
  if (control.form?.id !== 'practice-form' || !control.name || state.busy) return;
  if(control.dataset.tempoField)return;
  practiceDraft[control.name] = control.type === 'checkbox' ? control.checked : control.value;
  if (control.name === 'firstMeasure' || control.name === 'lastMeasure') highlight();
}

function practicePanel() {
  const p=practiceFields(),count=state.edited.score.measures.length,target=practiceDestination();
  const bpm=openingTempo(p),speed=p.tempoPercent??100,loops=target.loops;
  const summary=summarizeAttempts(Array.isArray(p.attempts)?p.attempts:[],{partId:state.edited.part.id});
  const option=(name,label,on)=>`<button type="button" class="button" data-action="${name}" aria-pressed="${on}">${label}</button>`;
  const repeats=[1,2,4,8].map(value=>option('repeat-times:'+value,value+'×',value===loops)).join('');
  const speeds=[100,80,70].map(value=>option('tempo-percent:'+value,value+'%',value===speed)).join('');
  const latest=lastGrade?`<span class="c-practice-review">Laatste poging · ${lastGrade.matched} passend · ${lastGrade.missed} gemist · ${lastGrade.uncertain} onzeker</span>`:'';
  const suggestion=summary.suggestion?action('practice-suggestion',`Oefen maat ${summary.suggestion.measure}`):'';
  const mic=statusPracticeMic();
  return `<form id="practice-form" data-form="practice" class="c-practice-fields">
    <fieldset><legend>Bereik</legend><div class="c-practice-inline">
      ${input('Van maat','firstMeasure',p.firstMeasure,1,count)}${input('Tot maat','lastMeasure',p.lastMeasure,1,count)}
      <button type="button" class="button" data-action="loop-lock" aria-pressed="${state.loopLocked}">${state.loopLocked?'Loslaten':'Vastzetten'}</button>
    </div><small data-practice-target>${escape(target.scope)}</small></fieldset>
    <fieldset><legend>Oefentempo</legend><div class="c-practice-inline">
      <div class="c-practice-presets" role="group" aria-label="Oefentempo als percentage">${speeds}</div>
      ${input('Zelf (%)','transportTempoPercent',speed,20,200,'any')}
      <output id="effective-transport-bpm">${bpm} × ${speed}% = ${effectiveOpeningTempo(p)} BPM</output>
    </div><details class="c-tempo-override"><summary>Ander begintempo</summary><div class="c-practice-inline">
      ${input('Begin (BPM)','transportBpm',p.bpm,15,1000,'any')}${action('tempo-original','Oorspronkelijk tempo')}
    </div></details></fieldset>
    <fieldset><legend>Herhalingen</legend><div class="c-practice-inline">
      <div class="c-practice-presets" role="group" aria-label="Aantal rondes">${repeats}${option('repeat-times:infinite','∞',loops===null)}</div>
      <label class="field"><span>Zelf</span>${practiceRepeatInput('loops',loops)}</label>
    </div></fieldset>
    <fieldset><legend>Metronoom, aftellen en meeluisteren</legend><div class="c-practice-inline">
      ${select('Aftellen','countInBars',p.countInBars??0,[[0,'Uit'],[1,'1 maat'],[2,'2 maten'],[3,'3 maten'],[4,'4 maten']])}
      ${check('Metronoom','click',p.click)}${check('Meeluisteren','listen',p.listen,state.playing)}
    </div><small id="practice-microphone-status" role="status">${escape(mic)}</small>
      <details class="c-listen-settings"><summary>Microfoon en timing</summary><div class="c-practice-inline">
        ${check('Ik gebruik een koptelefoon','headphones',p.headphones)}
        ${input('Correctie (ms)','latencyMs',p.latencyMs,-300,300)}${action('latency-guide','Test microfoon')}
      </div><small>Na het spelen zie je per tel welke inzetten op tijd, te vroeg of te laat waren.</small></details>
    </fieldset>
  </form>${latest||suggestion?`<div class="c-practice-feedback">${latest}${suggestion}</div>`:''}`;
}

function practiceFromSheet() {
  if (state.measureSpan) {
    const [first,last] = state.measureSpan;
    selectPracticeRange(first+1,last+1);
  } else if (state.sheetTab === 'content' && selectedSheetItem()) {
    selectPracticeRange(state.measure+1,state.measure+1);
  }
}

const { sheetAppearance, sheetStyleControls, syncSizeControls, selectSize, applySheetStyle } = createSheetAppearance({
  readSettings: () => state.settings,
  readPreview: () => sizePreview,
  refresh: () => refreshEditorPreview(),
  setOptions,
  widgets: { action, check, field, get, select },
  styles: [['standard', 'Standaard'], ...genres.slice(1)],
});

function selectedSheetItem() {
  const item = state.sheetItem;
  if (!item) return null;
  return state.edited.part[item.kind === 'note' ? 'notes' : 'chords'].find(row => row.editId === item.id);
}

function sheetSelection() {
  const row = selectedSheetItem();
  if (!row) return '<p class="sheet-edit-prompt">Klik op een noot, fretgetal of akkoordnaam in het blad om die aan te passen.</p>';
  const o = state.settings;
  const label = measureLabel(measureAt(row.beat));
  if (state.sheetItem.kind === 'chord') {
    const modified = o.chordSymbolOverrides?.some(edit => edit.id === row.editId) || o.chordRootOverrides.some(edit => edit.beat === row.beat);
    return `<div class="sheet-edit-card"><p class="sheet-item-location">Akkoord · maat ${escape(label)}</p><form data-form="chord-symbol" data-target="${escape(row.editId)}">${field('Akkoordnaam','symbol',asciiPitchText(row.symbol),'text','maxlength="60" required aria-describedby="chord-entry-hint"')}<p id="chord-entry-hint" class="hint">Bijvoorbeeld Dm7, G7 of C/E</p><p class="sheet-edit-error" role="alert"></p><div class="tool-actions"><span class="hint">Tab of Enter verwerkt je wijziging.</span>${modified ? action('sheet-item-reset','Bron herstellen','text-button') : ''}</div></form></div>`;
  }
  const instrument=instrumentDefinition(state.edited.part,o);
  if(instrument.percussion){
    const sound=row.percussionKeyUnknown?'Onbekende slagwerkstem':`MIDI-slagwerkstem ${row.midi}`;
    return `<div class="sheet-edit-card"><p class="sheet-item-location">Slagwerk · maat ${escape(label)}</p><p class="sheet-pitch"><strong>${escape(sound)}</strong></p><p class="hint">Kies bovenaan een slagwerkstem en wijs die toe aan de selectie.</p></div>`;
  }
  const { min:minimum,max:maximum } = instrument.guitarCapable
    ? editablePitchRange(state.edited.part,o)
    : {min:0,max:127};
  const [min,max] = [Math.min(minimum,row.midi),Math.max(maximum,row.midi)];
  const ids = row.pitchEditIds ?? [row.editId];
  const modified = o.noteOverrides?.some(edit=>ids.includes(edit.id));
  const position = Number.isInteger(row.fret) ? ` · snaar ${row.string}, fret ${row.fret}` : '';
  return `<div class="sheet-edit-card"><p class="sheet-item-location">Noot · maat ${escape(label)}</p><p class="sheet-pitch"><strong>${pitchLabel(row.midi)}</strong>${position}</p><div class="pitch-actions">${action('note-step:-1','↓ Halve toon lager')}${action('note-step:1','↑ Halve toon hoger')}</div><form data-form="note-pitch" data-target="${escape(row.editId)}"><div class="fields">${select('Toonhoogte','pitch',row.midi,Array.from({length:max-min+1},(_,index)=>[min+index,pitchLabel(min+index)]))}</div><p class="sheet-edit-error" role="alert"></p></form>${modified ? action('sheet-item-reset','Bron herstellen','text-button') : ''}</div>`;
}

const structureTextFields = [
  ['sectionLetter','clearSectionLetter','Sectieletter','A',12],
  ['sectionName','clearSectionName','Sectienaam','Intro',70],
  ['text','clearText','Tekst bij de eerste maat','Break',120],
];

function measureText(measure,name) {
  const index=state.edited?.score.measures.indexOf(measure);
  if(name==='sectionName')return measure?.sectionName||state.settings.sections.find(row=>row.measure===index)?.text||measure?.section;
  if(name==='text')return [measure?.text,...state.settings.annotations.filter(row=>row.measure===index).map(row=>row.text)].filter(Boolean).join(' · ');
  return measure?.[name];
}

function measureMarks(measure) {
  if (!measure) return '';
  return [measure.sectionLetter,measureText(measure,'sectionName'),measureText(measure,'text'),measure.breakMark ? 'Break' : '',
    Array.isArray(measure.volta) && measure.volta.length ? `Slot ${measure.volta.join(', ')}` : '',measure.repeatStart ? 'Herhaling begint' : '',
    measure.repeatEnd ? `Herhaling eindigt (${measure.repeatEnd === true ? 2 : measure.repeatEnd}×)` : '',
    measure.coda ? 'Codateken' : '',measure.toCoda ? 'Naar coda' : '',
    measure.doubleBarline ? 'Dubbele maatstreep' : '',measure.finalBarline ? 'Slotstreep' : '',
    measure.beginBarline === 'none' ? 'Open begin' : '',measure.beginBarline === 'double' ? 'Dubbel begin' : '',
    measure.endBarline === 'none' ? 'Open einde' : ''].filter(Boolean).join(' · ');
}

function measureRangeLabel(first,last) {
  return first === last ? `Maat ${measureLabel(first)}` : `Maten ${measureLabel(first)}–${measureLabel(last)}`;
}

function structureClear(clearName,label,value) {
  return value ? check(`Wis ${label.toLowerCase()}`,clearName,false) : '';
}

function measureNotationChoices(first,last) {
  const {measures} = state.edited.score;
  const from = measures[first], to = measures[last];
  const mark = (field,value,label,glyph,pressed) => `<button type="button" data-measure-mark="${field}:${value}" aria-label="${label}" title="${label}" aria-pressed="${pressed}">${glyph}</button>`;
  const icon = id => uiIcon(id);
  const barline = (field,side,current,options) => options.map(([value,label])=>mark(field,value,`${side} · ${label}`,barlineExample(value,field==='beginBarline'?'start':'end'),current===value)).join('');
  const bars = [['none','Open'],['single','Enkele streep'],['double','Dubbele streep']];
  const begin = from.beginBarline ?? 'single';
  const end = to.endBarline ?? (to.finalBarline ? 'final' : to.doubleBarline ? 'double' : 'single');
  return `<div class="editor-markings">
    <fieldset><legend>Begin · ${escape(measureLabel(first))}</legend>
      ${barline('beginBarline','Begin',begin,bars)}
      ${mark('repeatStart',from.repeatStart?'off':'on','Herhaling openen',icon('repeat-start'),Boolean(from.repeatStart))}
      ${mark('coda',from.coda?'off':'on','Codateken',icon('coda'),Boolean(from.coda))}
      ${mark('breakMark',from.breakMark?'off':'on','Break',icon('break'),Boolean(from.breakMark))}
      <button type="button" data-editor-focus="measure-markup:volta" aria-label="Alternatieve eindes bewerken" title="Alternatieve eindes bewerken">${icon('ending')}</button>
    </fieldset>
    <fieldset><legend>Einde · ${escape(measureLabel(last))}</legend>
      ${barline('endBarline','Einde',end,[...bars,['final','Slotstreep']])}
      ${mark('repeatEnd',to.repeatEnd?'0':'2','Herhaling sluiten',icon('repeat-end'),Boolean(to.repeatEnd))}
      ${mark('toCoda',to.toCoda?'off':'on','Naar coda',icon('to-coda'),Boolean(to.toCoda))}
    </fieldset>
  </div>`;
}

function structurePanel({illustrated=false}={}) {
  const [first,last] = state.measureSpan ?? [state.measure,state.measure];
  const measure = state.edited.score.measures[first];
  const marks = measureMarks(measure);
  const [letter,name,annotation] = structureTextFields.map(([key,clearName,label,placeholder,max])=>{
    const value = measureText(measure,key);
    return `<div>${field(label,key,'','text',`maxlength="${max}" placeholder="${escape(value || placeholder)}"`)}<div data-clear-mark="${key}">${structureClear(clearName,label,value)}</div></div>`;
  });
  const barlines = [['','Behouden'],['single','Enkele streep'],['double','Dubbele streep'],['none','Open · zonder streep']];
  return `<form data-form="measure-markup" data-target="${first}-${last}" data-mark-measure="${first}" class="editor-block">
    ${illustrated?'':'<h3>Tekst en markeringen</h3>'}<p class="sheet-item-location">${escape(measureRangeLabel(first,last))}</p>
    <p class="measure-existing" ${marks ? '' : 'hidden'}>${escape(marks)}</p>
    <div class="fields">${measureInput('Van maat','first',first)}${measureInput('Tot maat','last',last)}</div>
    <div class="fields">${letter}${name}</div>${annotation}
    ${illustrated ? `${measureNotationChoices(first,last)}<details data-editor-details="markings"><summary>Meer markeringen en herhalingen</summary>` : ''}
    ${select('Break bij de eerste maat','breakMark','',[['','Behouden'],['on','Break tonen'],['off','Break weghalen']])}
    <div class="fields">${select('Begin van de eerste maat','beginBarline','',barlines)}${select('Einde van de laatste maat','endBarline','',[...barlines,['final','Slotstreep']])}</div>
    <div class="fields">${select('Herhaling openen','repeatStart','',[['','Behouden'],['on','Toevoegen'],['off','Wissen']])}${select('Herhaling sluiten','repeatEnd','',[['','Behouden'],['0','Wissen'],...Array.from({length:15},(_,i)=>[i+2,`${i+2}× spelen`])])}</div>
    <div class="fields">${select('Codateken bij de eerste maat','coda','',[['','Behouden'],['on','Tonen'],['off','Wissen']])}${select('Naar coda bij de laatste maat','toCoda','',[['','Behouden'],['on','Tonen'],['off','Wissen']])}</div>
    ${field('Alternatieve eindes','volta','','text','placeholder="1 of 2,3" maxlength="48" aria-describedby="ending-hint"')}
    ${field('Tekst boven het alternatieve einde','endingText',measure.endingText??'','text','placeholder="Automatische rondenummers" maxlength="120"')}
    <p id="ending-hint" class="hint">Vul de rondes in waarin je deze maten speelt. Gebruik 0 om de eindes te wissen.</p>
    ${illustrated?'</details>':''}
    <div class="tool-actions"><span class="hint">Tab of Enter verwerkt je wijziging.</span>${action('measure-reset','Bronmarkeringen herstellen','text-button')}</div>
  </form>`;
}

function syncStructureTarget(form,{select=true} = {}) {
  const first = Number(form.elements.first.value)-1, last = Number(form.elements.last.value)-1;
  const grid = state.edited.score.measures;
  const valid = grid[first] && grid[last] && first <= last;
  const measure = grid[first], marks = measureMarks(measure);
  form.querySelector('.sheet-item-location').textContent = valid ? measureRangeLabel(first,last) : 'Kies een geldig maatbereik.';
  const existing = form.querySelector('.measure-existing');
  existing.textContent = marks;
  existing.hidden = !marks;
  const changed = Number(form.dataset.markMeasure) !== first;
  form.dataset.markMeasure = String(first);
  for (const [name,clearName,label,placeholder] of structureTextFields) {
    const value = measureText(measure,name);
    form.elements[name].placeholder = value || placeholder;
    if (changed) form.querySelector(`[data-clear-mark="${name}"]`).innerHTML = structureClear(clearName,label,value);
  }
  if (select && valid) {
    const key = sheetDraftKey(form);
    form.dataset.target = `${first}-${last}`;
    if (key !== sheetDraftKey(form)) sheetDrafts.delete(key);
    for (const control of [form.elements.first,form.elements.last]) {
      if (control.options) for (const option of control.options) option.defaultSelected = option.selected;
      else control.defaultValue = control.value;
    }
    state.measure = first;
    state.measureSpan = [first,last];
    state.activeSelection=normalizeSelection({kind:'measure',first,last,anchor:first},grid.length);
    syncSelectionDependents();
    state.markupAnchor = first;
    if (discardOutOfRangeItem(first,last)) {
      captureSheetDrafts($('#sheet-selection'));
      $('#sheet-selection').innerHTML = sheetSelection();
    }
    highlight();
    updateMeasureButton();
    refreshEditorPreview();
  }
}

function discardOutOfRangeItem(first,last) {
  const item = selectedSheetItem();
  if (!item) return false;
  const measure = measureAt(item.beat);
  if (measure >= first && measure <= last) return false;
  state.sheetItem = null;
  state.sheetTab = 'structure';
  return true;
}

function selectLayoutPage(page) {
  Object.assign(layoutSelection,{page,measure:null,split:null});
  const bars=[...document.querySelectorAll('#sheet .paper')[page-1]?.querySelectorAll('.music-bar')||[]];
  if(bars.length){state.activeSelection=normalizeSelection({kind:'page',page,first:Number(bars[0].dataset.measureIndex),last:Number(bars.at(-1).dataset.measureIndex)},state.edited.score.measures.length);state.measure=state.activeSelection.first;syncSelectionDependents();highlight();}
  openPaperPage(page);
  refreshSheetDialog();
}

function selectLayoutBreak(index) {
  const field = $('[data-form="layout-line"] [name="breakMeasure"]');
  if (!field) return;
  layoutSelection.split = index;
  field.value = index ?? field.options[0].value;
  $('[data-action="layout-break"]').textContent = `Nieuwe regel vanaf maat ${measureLabel(Number(field.value))}`;
}

function changeLayoutScope(scope,{focus=false,preview=true}={}) {
  if (!layoutSelection || !layoutScopes.some(([id])=>id===scope)) return;
  const window = $('#sheet-dialog');
  layoutSelection.scope = scope;
  for (const tab of window.querySelectorAll('[data-layout-scope]')) {
    const active = tab.dataset.layoutScope === scope;
    tab.setAttribute('aria-selected',String(active));
    tab.tabIndex = active ? 0 : -1;
    window.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden = !active;
    if (active && focus) tab.focus({preventScroll:true});
  }
  if (preview) refreshEditorPreview();
}

function handleEditorChoice(event) {
  const target = event.target.closest('button');
  if (!target) return;
  const {layoutScope,sheetChoice,measureMark,editorFocus} = target.dataset;
  if (layoutScope) changeLayoutScope(layoutScope,{focus:true});
  else if (sheetChoice) {
    const [name,value] = sheetChoice.split(':');
    const field = target.closest('form').elements[name];
    if (field.value !== value) {
      field.value = value;
      queueLayoutChange(field.form,name);
    }
  } else if (measureMark) {
    const [name,value] = measureMark.split(':');
    const field = target.closest('form').elements[name];
    field.value = value;
    try {
      commitWorkspaceControl(field.form,field);
      const current = $(`#sheet-dialog [data-measure-mark="${measureMark}"]`) ?? $(`#sheet-dialog [data-measure-mark^="${name}:"]`);
      current?.focus({preventScroll:true});
    } catch (error) { showEditorError(target,error); }
  } else if (editorFocus) {
    const [name,field] = editorFocus.split(':');
    const scope = {layout:'sheet','layout-line':'line','layout-page':'page'}[name];
    if (scope) changeLayoutScope(scope);
    const selector = name==='preview' ? '#editor-preview [data-note-id][role="button"],#editor-preview [data-chord-id]' : `#editor-controls [data-form="${name}"] [name="${field}"],#editor-controls #${name} [name="${field}"]`;
    const input = $(selector);
    const visual = input?.closest('fieldset.editor-visual-choices');
    const chosen = visual?.querySelector('[aria-pressed="true"]');
    const control = chosen ?? input;
    for (let details=control?.closest('details');details;details=details.parentElement.closest('details')) details.open = true;
    control?.focus();
    event.stopPropagation();
  }
}

function selectLayoutRow(measure) {
  if (!layoutSelection) return;
  const source = $(`#sheet .music-bar[data-measure-index="${measure}"]`)?.closest('.music-line');
  if (!source) return;
  const first = Number(source.dataset.rowStart), split = measure === first ? null : measure;
  const sameRow = first === layoutContext().first;
  const newScope = layoutSelection.scope !== 'line';
  if (newScope) changeLayoutScope('line',{preview:false});
  Object.assign(layoutSelection,{measure:first,split});
  state.measure = measure;
  state.activeSelection=normalizeSelection({kind:'line',first,last:first+source.children.length-1,anchor:first},state.edited.score.measures.length);
  syncSelectionDependents();
  highlight();
  updateMeasureButton();
  if (sameRow) {
    if (newScope) refreshEditorPreview();
    $('#editor-preview .paper').dataset.layoutAnchor = measure;
    selectLayoutBreak(split);
    return;
  }
  scrollToMeasure(measure);
  refreshSheetDialog();
}

const refreshEditorPreview = createSheetEditorPreview({
  readPage: () => state.page,
  readMeasureRange: () => state.measureSpan ?? [state.measure, state.measure],
  readLayout: () => ({ context: layoutContext(), selection: layoutSelection }),
  readSizes: () => sizePreview,
  readReport: () => sheetReport,
  measureRangeLabel,
});

function refreshSheetDialog() {
  const window = $('#sheet-dialog[open]');
  if (!window) return;
  const controls = $('#editor-controls');
  const focus = activeLayoutControl();
  const scroll = controls.scrollTop;
  const openControlDetails = [...controls.querySelectorAll('details[open][data-editor-details]')].map(item=>item.dataset.editorDetails);
  const kind = window.dataset.sheetWindow;
  captureSheetDrafts(controls);
  if (kind === 'layout') controls.innerHTML = layoutControls();
  else if (kind === 'dimensions') {
    if ($('#sheet-layout')) syncSizeControls();
    else controls.innerHTML = sheetAppearance();
  }
  else if (kind === 'style') controls.innerHTML = sheetStyleControls();
  else {
    if (discardOutOfRangeItem(...(state.measureSpan ?? [state.measure,state.measure]))) highlight();
    controls.innerHTML = `<section id="sheet-selection" class="editor-block">${sheetSelection()}</section><section id="sheet-structure">${structurePanel({illustrated:true})}</section>`;
  }
  restoreSheetDrafts(controls);
  for (const id of openControlDetails) {
    const detail = controls.querySelector(`[data-editor-details="${id}"]`);
    if (detail) detail.open = true;
  }
  controls.scrollTop = scroll;
  syncHistoryControls();
  reportSheetFit();
  refreshEditorPreview();
  if (focus) $(focus)?.focus({preventScroll:true});
}

function openSheetDialog(kind,{inRibbon=false,enlarged=false}={}) {
  if (!Object.hasOwn(editorWindows,kind) || !partReady()) return;
  if (!ensurePartSheet()) return;
  const mount=inRibbon?$('#ribbon-inline-editor'):null;
  const existing = $('#sheet-dialog');
  if (existing) {
    if (existing.dataset.sheetWindow===kind&&Boolean(existing.dataset.ribbonEditor)===Boolean(mount)) { refreshSheetDialog();return; }
    if(existing.dataset.ribbonEditor){
      existing.addEventListener('close',()=>openSheetDialog(kind,{inRibbon,enlarged}),{once:true});
      existing.close();
    }
    return;
  }
  const title = editorWindows[kind];
  const isLayout = kind === 'layout';
  const dimensions = kind === 'dimensions';
  if (dimensions) sizePreview = {page:state.page,zoom:'page',selected:null};
  if (isLayout) {
    const page = document.querySelectorAll('#sheet .paper')[state.page-1];
    const visibleMeasure = page?.querySelector(`.music-bar[data-measure-index="${state.measure}"]`);
    const selectionKind = state.activeSelection?.kind;
    const scope = selectionKind === 'page' || selectionKind === 'line' ? selectionKind : 'sheet';
    layoutSelection = {page:state.page,measure:visibleMeasure ? state.measure : null,split:visibleMeasure ? state.measure : null,zoom:'page',guide:null,scope};
  }
  const trigger = captureWorkspaceFocus($('#app'));
  const window = document.createElement('dialog');
  window.id = 'sheet-dialog';
  window.className = 'editor-dialog sheet-editor'+(enlarged?' c-enlarged':'');
  window.dataset.sheetWindow = kind;
  window.setAttribute('aria-labelledby','editor-title');
  const diagram = `<figure id="editor-diagram" aria-label="Klikbare uitleg">${editorDiagram(kind)}</figure>`;
  const previewTools = `<div class="layout-preview-toolbar">
    <div class="layout-page-navigation"><button type="button" class="button" id="layout-previous-page" data-action="layout-page:previous" aria-label="Vorige pagina">‹</button><h3 id="editor-preview-label">Voorvertoning</h3><button type="button" class="button" id="layout-next-page" data-action="layout-page:next" aria-label="Volgende pagina">›</button></div>
    <div class="layout-preview-zoom" role="group" aria-label="Voorvertoning vergroten">${action('layout-preview:page','Hele pagina')}${action('layout-preview:width','Paginabreedte')}</div>
  </div>`;
  const dimensionTools = `<div class="layout-preview-toolbar">
    <div class="layout-page-navigation"><button type="button" class="button" id="dimensions-previous-page" data-action="dimensions-page:previous" aria-label="Vorige pagina">‹</button>
      <select id="dimensions-page-select" aria-label="Voorbeeldpagina"></select>
      <button type="button" class="button" id="dimensions-next-page" data-action="dimensions-page:next" aria-label="Volgende pagina">›</button></div>
    <div class="layout-preview-zoom" role="group" aria-label="Voorvertoning vergroten">${action('dimensions-preview:page','Hele pagina')}${action('dimensions-preview:width','Paginabreedte')}</div>
  </div><h3 id="editor-preview-label" class="dimensions-page-label">Voorvertoning</h3>`;
  window.innerHTML = `<header class="editor-dialog-heading ui-panel-head"><div><h2 id="editor-title" tabindex="-1">${title}</h2><p class="c-print-note">Wijzigingen gelden direct.</p></div>
    <div class="tool-actions">${iconAction('undo','Ongedaan maken','undo')}${iconAction('redo','Opnieuw uitvoeren','redo')}${mount?action('sheet-dialog:enlarge','Vergroot','','window-restore'):''}${action('sheet-dialog-close','Gereed','primary')}</div></header>
    <div class="editor-dialog-body"><section class="editor-preview-side" aria-label="Uitleg en voorvertoning">
      ${isLayout ? `${previewTools}<details id="layout-help"><summary>Uitleg over de indeling</summary>${diagram}</details>` : dimensions ? `${dimensionTools}<details id="dimensions-help"><summary>Uitleg over afmetingen</summary>${diagram}</details>` : `<details><summary>Uitleg</summary>${diagram}</details><h3 id="editor-preview-label">Voorvertoning</h3>`}
      <div id="editor-preview" data-editor-preview></div>
    </section><section id="editor-controls" aria-label="Instellingen"></section></div>
    <footer class="editor-dialog-status"><p class="sheet-fit-status" role="status"></p><p id="editor-message" role="status"></p></footer>`;
  window.addEventListener('click',handleEditorChoice);
  if (isLayout) window.addEventListener('keydown',event=>{
    const scope = event.target.dataset.layoutScope;
    if (!scope || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const index = layoutScopes.findIndex(([id])=>id===scope);
    const last = layoutScopes.length-1;
    const next = event.key==='Home'?0:event.key==='End'?last:(index+(event.key==='ArrowRight'?1:last))%layoutScopes.length;
    changeLayoutScope(layoutScopes[next][0],{focus:true});
  });
  window.addEventListener('close',()=>{
    captureSheetDrafts(window);
    window.remove();
    if (trigger) restoreWorkspaceFocus($('#app'),trigger);
    else $('[data-action="sheet-dialog:measures"]')?.focus({preventScroll:true});
    if (isLayout) layoutSelection = null;
    if (dimensions) {
      sizePreview = null;
      cancelAnimationFrame(sizeFrame);
      sizeGesture = null;
    }
  },{once:true});
  if(mount)showRibbonEditor(window,mount);
  else { document.body.append(window);window.showModal(); }
  window.querySelector('.editor-preview-side > details')?.addEventListener('toggle',refreshEditorPreview);
  refreshSheetDialog();
  $('#editor-title').focus();
}

function reportSheetFit() {
  if (!sheetReport) return;
  for(const fit of document.querySelectorAll('.sheet-fit-status')){
  fit.textContent = '';
  fit.classList.remove('fit-warning');
  if (sheetReport.fit) {
    const {target,reached,scale} = sheetReport.fit;
    fit.textContent = reached ? `Het hele stuk past op ${sheetReport.pages} ${sheetReport.pages === 1 ? 'pagina' : 'pagina’s'}${scale < .99 ? ` · schaal ${Math.round(scale*100)}%` : ''}.${scale < .65 ? ' De notatie wordt klein.' : ''}` :
      `Doel ${target}. Met deze opmaak gebruikt het blad ${sheetReport.pages} ${sheetReport.pages === 1 ? 'pagina' : 'pagina’s'}.`;
    fit.classList.toggle('fit-warning', !reached || scale < .65);
  } else if (sheetReport.automaticScale != null) {
    fit.textContent = `Op ${Math.round(sheetReport.automaticScale*100)}% zodat alle regels op het papier passen.`;
    fit.classList.add('fit-warning');
  }
  }
}

function updateMeasureButton() {
  const [first,last] = state.measureSpan ?? [state.measure,state.measure];
  const label=`Bewerk ${measureRangeLabel(first,last).toLowerCase()}`;
  for(const button of document.querySelectorAll('#app [data-action="sheet-dialog:measures"]')){
    button.title=label;button.setAttribute('aria-label',label);
    if(!button.classList.contains('icon-button'))button.textContent=label;
  }
}

function outputPanel() {
  const [first,last] = state.measureSpan ?? [state.measure,state.measure];
  return `<div class="panel-heading"><h2>Bladeditor</h2>${action('undo','Ongedaan maken','icon-quiet','undo')}</div>
    <div class="sheet-window-links">${action('sheet-dialog:layout','Pagina-indeling','','parts')}${action('sheet-dialog:dimensions','Weergave en afmetingen','','edit')}${action('sheet-dialog:style','Bladstijl, titel en akkoordnotatie','','file')}</div>
    <div class="sheet-measure-action">${action('sheet-dialog:measures',`Bewerk ${measureRangeLabel(first,last).toLowerCase()}`,'amber','edit')}<p class="hint">Klik op een maatnummer. Met Shift kies je een reeks.</p></div>
    <details class="sheet-warnings"><summary>Bron- en bladinformatie</summary><div id="sheet-warnings"></div></details>
    <div class="export-actions sheet-export">${action('export-dialog:pdf','PDF exporteren','primary','output')}${action('export-dialog:xml','MusicXML exporteren','','output')}${action('export-dialog:midi','MIDI exporteren','','output')}</div>`;
}

function activeD5Station(){
  return state.d5Station??stationForRibbon(state.ribbonTab)??'write';
}

function activateD5Station(name){
  const desk=D5_STATIONS.find(row=>row.id===name);
  if(desk)setRibbon(desk.ribbon);
}

function prepareSourceReview(){
  Object.assign(state,{d5Station:'sources',ribbonTab:'files',inspector:'files',panelOpen:true,
    selectionMode:'auto',sheetView:'part'});
}

function activeSourceReviewContext(){
  const partId=state.partId, parts=state.score.parts;
  const index=parts.findIndex(part=>part.id===partId);
  return {source:activeSourceScore(),score:state.edited.score,partId,measure:state.measure,
    partName:partDisplayNames(parts)[index], review:state.settings.sourceReview,
    originalScore:state.score,partStates:state.partStates,documents:state.documents,
    readSource:()=>getWorkspacePartSource(workspaceDocument(),partId),
    attached:state.documents?.[parts[index]?.sourceId]};
}

function renderD5Stage(station){
  const stage=$('#d5-workspace-content'),slot=$('#d5-original-slot'),region=slot.parentElement;
  let desk=null, center='';
  if(station==='chords')center=chordDesk.stage();
  if(station==='practice')center=d5Practice.stage();
  if(station==='output')center=d5Output.stage();
  if(station==='sources'){
    desk=sourceDesk.view(activeSourceReviewContext());
    if(desk.initialMeasure!==undefined){
      const index=desk.initialMeasure;
      applySelection({kind:'measure',first:index,last:index,anchor:index});
    }
    center=desk.top;
  }else sourceDesk.unmount();
  updateChrome(stage,center);
  const original=desk?.original??'';
  slot.hidden=!original;
  region.classList.toggle('d5-source-split',Boolean(original));
  updateChrome(slot,original);
  $('#music-sheet').setAttribute('aria-label',desk?.library?'Bibliotheektranscriptie':desk?.recognized?'Herkende partij':'Partituur');
  if(desk)void sourceDesk.mount(slot.querySelector('[data-d5-source-original]'),desk);
  return desk;
}

function drawD5CompositionTool(entry,{compact=false}={}){
  const availability=compositionAvailability(entry);
  if(!availability.enabled)return '';
  const label=entry.label;
  const icon=notationIconFor(entry.id,entry.icon);
  const operation=entry.command.operation,notes=operation?.type==='set-duration'?selectedNotes():[];
  const pressed=notes.length ? notes.every(note=>Math.abs(note.duration-operation.duration)<1e-7) : compositionPressed(entry);
  return iconAction(entry.action,label,icon,compact?'':`aria-pressed="${pressed}"`);
}


let d5TheoryScore, d5TheoryData;
function d5NoteTheory(note){
  if(d5TheoryScore!==state.edited.score){
    d5TheoryScore=state.edited.score;
    d5TheoryData=scoreTheory(d5TheoryScore);
  }
  const theory=describeTheorySelection(d5TheoryData,{index:measureAt(note.beat),beat:note.beat,
    genre:projectGenre(state.score),noteIds:note.pitchEditIds??[note.editId],octaveShift:state.settings.octaveShift,
    percussion:instrumentDefinition(state.edited.part,state.settings).percussion});
  return theory?.advanced||theory?.beginner||'';
}

function d5Inspector(station,desk){
  if(station==='sources')return desk?.panel??'';
  if(station==='chords')return chordDisplayOptions(state.settings,check)+chordDesk.panel({canDetach:docking.supported});
  if(station==='practice')return d5Practice.panel();
  if(station==='output')return d5Output.panel();
  const notes=selectedNotes(), single=notes.length===1?notes[0]:null;
  const type=state.activeSelection?.kind, summary=selectionSummary();
  const rest=selectedRest();
  const instrument=instrumentDefinition(state.edited.part,state.settings);
  const positions=single&&instrument.guitarCapable
    ? noteFretPositions(state.edited.part,state.settings,single)
    : [];
  const timed=single??rest;
  const selectionLabel=timed
    ? `Maat ${measureLabel(measureAt(timed.beat))} · tel ${d5NoteBeat(timed)}`
    : summary.label;
  return d5WritePanel({
    notes,rest,draw:drawD5CompositionTool,positions,selectionLabel,action,iconAction,escape,
    measureSelected:['measure','line','page','text','clef'].includes(type),
    copyMeasures:Boolean(clipboardMeasureSelection()),clipboardKind:keyboardClipboard?.kind,
    chordEditor:type==='chord'&&selectedSheetItem()?sheetSelection():'',
    cursor:noteEntry.cursor,hasNotes:state.edited.part.notes.length>0,
    theory:single?d5NoteTheory(single):'',allowPitch:!instrument.percussion,
  });
}

function d5NoteBeat(note){
  const bar=state.edited.score.measures[measureAt(note.beat)];
  return Number((1+(note.beat-bar.start)*bar.denominator/4).toFixed(2));
}

function syncD5NoteTools(){
  const toolbar=$('#d5-note-tools');
  if(!toolbar)return;
  toolbar.hidden=true;
  syncRestSelection();
  if(activeD5Station()!=='write'||state.playing||state.busy)return;
  const notes=selectedNotes();
  if(notes.length!==1||$('#paper-view').hidden)return;
  const id=CSS.escape(notes[0].editId);
  const target=$(`#sheet [data-entry-note-id="${id}"]`)||$(`#sheet [data-note-id="${id}"]`);
  if(!target)return;
  const parent=toolbar.parentElement.getBoundingClientRect(), view=$('#paper-view').getBoundingClientRect();
  const mark=target.getBoundingClientRect();
  if(mark.bottom<view.top||mark.top>view.bottom||mark.right<view.left||mark.left>view.right)return;
  updateChrome(toolbar,d5NoteQuickActions(entry=>drawD5CompositionTool(entry,{compact:true}))
    +iconAction('entry-delete','Noot in rust veranderen','rest'));
  toolbar.hidden=false;
  placeD5NoteTools(toolbar,target,mark,parent,view);
}

function placeD5NoteTools(toolbar,target,mark,parent,view){
  const width=toolbar.offsetWidth,height=toolbar.offsetHeight;
  const center=mark.left+mark.width/2-width/2;
  const left=Math.min(parent.right-width-5,Math.max(parent.left+5,center));
  const number=target.closest('.music-system,.music-row,.paper')?.querySelectorAll('[data-select-measure]')??[];
  const heads=[...number].map(node=>node.getBoundingClientRect());
  const candidates=[mark.top-height-14,mark.bottom+14];
  const top=candidates.find(y=>y>=view.top&&y+height<=view.bottom&&heads.every(box=>
    box.right+14<left||box.left-14>left+width||box.bottom+14<y||box.top-14>y+height));
  if(top===undefined){toolbar.hidden=true;return;}
  toolbar.style.left=Math.round(left-parent.left)+'px';
  toolbar.style.top=Math.round(top-parent.top)+'px';
}

async function d5ProjectMenu(){
  const entries=[
    ['library-search','Muziek zoeken','search'],
    ['open-project','Bestand openen','project-folder'],
    ['new-score','Nieuw blad','note-add'],
    ['parts-manager','Partijen beheren','manage-parts'],
    ['save-project','Opslaan','save'],
    ['save-project-as','Opslaan als','save-as'],
  ];
  const choice=await dialog({title:'Stuk',body:`<div class="d5-menu">${entries.map(([id,label,icon])=>`<button class="button" type="submit" value="${id}" ${shortcutAttributes(id,label)}>${uiIcon(icon)}${label}</button>`).join('')}</div>`,buttons:[['cancel','Sluiten']]});
  if(choice?.result&&choice.result!=='cancel')await actions(choice.result);
}

async function d5Settings(){
  const {scale,theme}=readInterfaceAppearance();
  const genre=projectGenre(state.score);
  const pending=dialog({title:'Instellingen',body:`<div class="d5-settings-dialog">
    ${select('Thema','interfaceTheme',theme,interfaceThemes)}
    ${select('Schaal','interfaceScale',scale,interfaceScales.map(value=>[value,`${value}%`]))}
    <fieldset class="d5-genre-options"><legend>Genre van dit muziekstuk</legend>
    ${ICON_GENRES.map(id=>`<button class="button ui-choice" type="button" data-project-genre="${id}" aria-pressed="${genre===id}">${uiIcon('genre-'+id,id)}${ICON_GENRE_LABELS[id]}</button>`).join('')}
    </fieldset>
    </div>`,buttons:[['cancel','Gereed',true]]});
  const picker=$('dialog[open] .d5-genre-options');
  picker?.addEventListener('click',event=>{
    const option=event.target.closest('[data-project-genre]');
    if(!option||!hasPart()||state.busy)return;
    const next=option.dataset.projectGenre;
    if(!ICON_GENRES.includes(next)||projectGenre(state.score)===next)return;
    const changed=changeProjectGenre(state,next);
    commitComposition(changed.score,changed.settings,state.practice,'Projectgenre wijzigen',{partStates:changed.partStates,preserveWorkspace:true});
    for(const button of picker.querySelectorAll('[data-project-genre]'))button.setAttribute('aria-pressed',String(button===option));
  });
  await pending;
}

async function d5ExactPitch(){
  const note=selectedNotes()[0];
  if(!note||selectedNotes().length!==1)return;
  const definition=instrumentDefinition(state.edited.part,state.settings);
  const {min,max}=definition.guitarCapable?editablePitchRange(state.edited.part,state.settings):{min:0,max:127};
  const pitches=Array.from({length:max-min+1},(_,index)=>[min+index,pitchLabel(min+index)]);
  const result=await dialog({title:'Toonhoogte',body:select('Toonhoogte','d5Pitch',note.midi,pitches),
    buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]});
  if(result?.result==='apply')runNoteOperation({type:'set-note-pitch',midi:Number(result.fields.get('d5Pitch'))});
}

function d5ChooseNotePosition(name){
  const notes=selectedNotes();
  if(notes.length!==1)return;
  const [,string,fret]=name.split(':').map(Number);
  const note=notes[0];
  if(!noteFretPositions(state.edited.part,state.settings,note).some(row=>row.string===string&&row.fret===fret))return;
  if(note.string!==string||note.fret!==fret)runNoteOperation({type:'set-note-pitch',midi:note.midi,string,fret});
}

async function d5SourceAction(name){
  const [,operation,raw]=name.split(':'), index=Number(raw);
  if(!Number.isInteger(index)||!state.edited.score.measures[index])return;
  if(operation==='measure'){
    useSelection({kind:'measure',first:index,last:index,anchor:index},{scroll:true});
    return;
  }
  if(operation==='listen'){
    stopPractice();
    const {score,part}=state.edited;
    await player.start(planPractice(score,{partId:part.id,firstMeasure:index+1,lastMeasure:index+1,loops:1}),
      {click:false,backing:true,instrumentProgram:mixerPreset(part).id});
    return;
  }
  if(operation==='edit'){
    applySelection({kind:'measure',first:index,last:index,anchor:index});
    activateD5Station('write');
    scrollToMeasure(index);
    return;
  }
  if(operation==='checked'||operation==='uncheck'||operation==='later'){
    const review=sourceDesk.changeReview(index,operation==='checked'?'confirmed':operation==='later'?'later':null);
    if(review)setOptions({sourceReview:review},{layoutOnly:true});
  }
}

async function d5Audition(notes,options){
  if(!notes.length)return;
  stopPractice();
  const score=harmonyAuditionScore(notes,options);
  await player.start(planPractice(score),{click:false,backing:true,instrumentProgram:mixerPreset(state.edited.part).id});
}

const sourceDesk=createSourceWorkspace();


function workspace() {
  return `<div id="workspace" class="companion-shell" data-workspace data-station="${activeD5Station()}">
    <header class="workspace-header">
      <div class="d5-project"></div><div id="part-tabs"></div>
      <div class="workspace-top-actions">${d5PaletteButton()}${iconAction('undo','Ongedaan maken','undo')}${iconAction('redo','Opnieuw uitvoeren','redo')}${iconAction('save-project','Opslaan · Ctrl+S','save')}</div>
    </header>
    <div class="workspace-body">
      <div class="workspace-rail ribbon-primary"></div>
      <aside class="workspace-tools" aria-label="Bediening voor de huidige selectie">
        <div id="edit-side-panel"><div id="ribbon-progression" hidden></div><div id="ribbon-inline-editor"></div><div class="ribbon-tool-actions"></div><section id="tool-panel" class="ribbon-properties inspector-content tool-panel" aria-label="Eigenschappen"></section></div>
        <section id="practice-side-panel" aria-label="Oefenbediening" hidden>
          <section id="practice-mixer" aria-label="Instrumentmixer" hidden></section>
        </section>
      </aside>
      <div class="d5-center">
        <div id="d5-workspace-content"></div>
        <div class="d5-score-region">
          <div id="d5-original-slot" hidden></div>
          <main id="music-sheet" class="music-canvas sheet-editor" aria-label="Partituur" tabindex="-1">
            <nav class="score-outline" aria-label="Structuur van het stuk" hidden></nav>
        <div class="selection-bar"></div>
        <div class="sheet-tools"><span id="sheet-status" role="status">Partituur</span><div id="c-score-tools"></div>${scoreZoomControls()}<label data-part-sheet-tool>Pagina <select id="page-select"></select></label></div>
        <div class="sheet-scroll" id="paper-view"><div id="c-start"></div><div id="c-first-note"></div><div id="sheet" class="sheet-root"></div></div>
        <div class="sheet-scroll" id="ensemble-view" hidden><div id="ensemble-sheet"></div></div>
        <section id="practice-next-system" aria-label="Volgende muziekregel" hidden><header></header><div class="practice-next-score" inert></div></section>
            <p class="c-key-help" aria-hidden="true"></p>
            <div id="d5-note-tools" role="toolbar" aria-label="Snelle nootbewerking" hidden></div>
          </main>
        </div>
      </div>
    </div>
    <div class="practice-console"><div id="c-workspace-status"></div><footer class="transport-bar" aria-label="Oefenen en afspelen"></footer>
      <section id="transport-practice-panel" aria-labelledby="practice-settings-title" hidden></section></div>
  </div>`;
}

function selectionSummary() {
  return getSelectionSummary({measures:state.edited?.score.measures,selection:state.activeSelection,chords:state.edited?.part.chords});
}

function selectedPlaybackRange(){
  const kind=state.activeSelection?.kind;
  const measures=state.edited.score.measures;
  let items=[];
  if(kind==='note')items=selectedNotes();
  if(kind==='chord'){
    const selected=new Set(state.selection);
    const chords=state.edited.part.chords;
    items=chords.flatMap((chord,index)=>{
      if(!selected.has(chord.beat))return [];
      const next=chords[index+1]?.beat??Infinity;
      return [{beat:chord.beat,end:chord.duration>0?Math.min(next,chord.beat+chord.duration):next}];
    });
  }
  return itemPracticeRange({measures,items,kind});
}

function playbackSelectionRange(){
  if(state.activeSelection)return selectedPlaybackRange();
  if(playbackStartAfterClear!==null&&measureAt(playbackStartAfterClear)>=0)return {start:playbackStartAfterClear,tail:true};
  return null;
}

function syncSelectionDependents() {
  const summary=selectionSummary();
  if(['line','page'].includes(state.activeSelection?.kind))state.sheetItem=null;
  state.measureSpan=state.activeSelection?[summary.first,summary.last]:null;
  state.selection=summary.chordBeats;
  if(!state.loopLocked){
    const range=playbackSelectionRange(),grid=state.edited.score.measures;
    selectPracticeRange((range?measureAt(range.start):summary.first??0)+1,
      (range?(range.tail?grid.length-1:measureAt(range.end-.000001)):summary.last??grid.length-1)+1);
  }
  if(state.walkdownSearch&&(state.walkdownSearch.first!==summary.first||state.walkdownSearch.last!==summary.last))state.walkdownSearch=null;
}

function applySelection(selection,{item=null,notes=[],inspector,keepCursor=false,startAfterClear=null}={}) {
  state.activeSelection=normalizeSelection(selection,state.edited.score.measures.length);
  playbackStartAfterClear=startAfterClear;
  if(state.activeSelection?.kind!=='note'&&!keepCursor)noteEntry.reset();
  state.noteSelection=notes;
  syncSelectionDependents();
  const summary=selectionSummary();
  state.selection=summary.chordBeats;
  state.anchor=state.selection[0]??null;
  state.measureSpan=state.activeSelection?[summary.first,summary.last]:null;
  if(state.activeSelection)state.measure=summary.first;
  state.markupAnchor=state.activeSelection?.anchor??null;
  state.sheetItem=item;
  if(inspector&&inspector!=='practice'){
    state.inspector=inspector;
    if(inspector==='guitar')state.ribbonTab='chords';
    if(inspector==='measure'&&!notationAreas.has(state.ribbonTab)&&!['layout','output','view','tempo','files'].includes(state.ribbonTab))state.ribbonTab='compose';
    state.panelOpen=true;
  }
  if(state.activeSelection?.kind==='chord')state.guitarScope='selection';
  return summary;
}

function useSelection(selection,options={}) {
  const summary=applySelection(selection,options);
  render();
  if(options.scroll&&state.activeSelection)scrollToMeasure(summary.first);
}

function activeSourceScore(){
  const part=state.score.parts.find(p=>p.id===state.partId),document=state.documents?.[part?.sourceId];
  const source=part?.independent?{...state.score,title:part.title??state.score.title,origin:part.origin||{},recognition:part.recognition,performanceOrder:part.performanceOrder,warnings:part.warnings||[],reviewInformation:part.reviewInformation||[],compositionEdits:part.compositionEdits}:state.score;
  if(document)return {...source,origin:{...source.origin,filename:document.name,...(document.sha256?{sourceSha256:document.sha256}:{})}};
  return part?.origin?.sourceSha256?{...source,origin:{...source.origin,...part.origin}}:source;
}
function activeSourceLabel(){
  const source=activeSourceScore(),part=state.score.parts.find(p=>p.id===state.partId);
  if(usesSampledLibraryReview(source))return 'Steekproef gecontroleerd';
  if(source.origin?.format==='Audio')return 'Concept uit opname. Controleer instrumenten en partijen.';
  const edits=[source.compositionEdits,state.score.noteCompositionEdits,state.score.structureCompositionEdits];
  if(part.composed||edits.some(row=>row&&(!row.partId||row.partId===state.partId))){
    if(source.recognition&&!source.recognition.sourceVerified)return 'Bewerkt herkenningsconcept';
    return source.origin?.filename||source.recognition?'Bewerkte partij · bron behouden':'Eigen compositie';
  }
  if(state.settings.tempoOverrides?.length)return 'Eigen tempobewerking';
  if(source.performanceOrder&&!state.edited.score.performanceOrder)return 'Eigen route · controleren';
  return source.recognition?.sourceVerified?'Bron gecontroleerd':source.recognition?'Herkend concept':'Notatiebestand';
}
function activeKeyLabel(){
  const {score,part}=state.edited;
  const written=writtenKeyName(score.key,part.notationTransposition);
  return displayMusicText(written===score.key?score.key:`${written} geschreven · ${score.key} klinkend`);
}
function workspaceHeader() {
  const saved=state.dirty?'Niet opgeslagen':state.isExample?'Voorbeeld':state.projectName?'Opgeslagen':'Nieuw muziekstuk';
  const audioConcept=activeSourceScore().origin?.format==='Audio';
  return `<span class="d5-project-genre">${iconAction('d5-settings','Genre · '+ICON_GENRE_LABELS[projectGenre(state.score)],'genre')}</span>
    ${action('d5-project-menu','Stuk','','project-folder')}
    <div class="workspace-title"><h1 title="${escape(activeSheetTitle())}">${escape(activeSheetTitle())}</h1>
    <p id="project-state" title="${escape(activeSourceLabel())}">${audioConcept?'Audioconcept · ':''}<span data-project-save-state>${saved}${sheetDrafts.size?' · onvoltooide invoer':''}</span></p></div>`;
}

const chromeSnapshots=new WeakMap();
function updateChrome(target,html,{preserveValues=false}={}){
  const key=preserveValues?html.replace(/value="[^"]*"/g,'value=""'):html;
  if(chromeSnapshots.get(target)!==key){target.innerHTML=html;chromeSnapshots.set(target,key);return;}
  if(preserveValues){const parsed=document.createElement('template');parsed.innerHTML=html;for(const next of parsed.content.querySelectorAll('input[name]')){const current=target.querySelector(`input[name="${next.name}"]`);if(current&&current!==document.activeElement){current.value=next.value;current.defaultValue=next.value;}}}
}

function updateWorkspaceHeader(){
  const header=$('.workspace-header');
  const project=header?.querySelector('.d5-project');
  if(!project)return;
  updateChrome(project,workspaceHeader());
  header.querySelector('[data-action="save-project"]').classList.toggle('amber',state.dirty);
}

function revealCurrentPartTab(list=$('#part-tabs [role=tablist]')){
  list?.querySelector('[data-current-part]')?.scrollIntoView({
    block:'nearest',inline:'nearest',container:'nearest',behavior:'instant',
  });
}

function updatePartTabs(ensemble){
  const host=$('#part-tabs'),previous=host.querySelector('[role=tablist]');
  const activeAction=previous?.querySelector('[data-current-part]')?.dataset.action;
  const focused=previous?.contains(document.activeElement)?document.activeElement?.dataset.action:null;
  const scroll=previous?.scrollLeft??0;
  updateChrome(host,partTabsMarkup(state.score.parts,state.partId,ensemble,partMonitoring()));
  const list=host.querySelector('[role=tablist]');
  if(list===previous)return;
  list.scrollLeft=scroll;
  const tab=list.querySelector('[data-current-part]');
  const changed=tab?.dataset.action!==activeAction;
  if(focused)list.querySelector(`[data-action="${CSS.escape(changed?tab?.dataset.action??focused:focused)}"]`)?.focus({preventScroll:true});
  if(changed)revealCurrentPartTab(list);
}

const specialistChordTasks=new Set(['chords:akkoord-bouwen','chords:grepen-zoeken','chords:ladders-en-functies','chords:verbinden-en-moduleren']);
const rememberedRibbonTasks=new Map(Object.entries(readRibbonPreference('disclosures',{})));
const ribbonTaskOpen=id=>rememberedRibbonTasks.get(id)??!specialistChordTasks.has(id);
let compositionInputRequest=null;

function compositionContext(notes=selectedNotes()){
  const chosen=state.activeSelection;
  return {notes,part:state.edited?.part,hasRange:Boolean(chosen),selectionKind:chosen?.kind??null,
    measureIndices:chosen?Array.from({length:chosen.last-chosen.first+1},(_,index)=>chosen.first+index):[],
    measures:state.edited?.score.measures||[],scoreKey:state.edited?.score.key,performanceOrder:state.edited?.score.performanceOrder};
}
function clefStaffNumbers(part,measures){
  return Array.from({length:staffCount(part,measures)},(_,i)=>i+1)
    .filter(staff=>staffClefAt(part,measures,state.settings,staff,measures[0].start).sign!=='TAB');
}
function compositionAvailability(entry,context=compositionContext()){
  if(entry.id==='cards'&&!instrumentDefinition(context.part,state.settings).guitarCapable)return {enabled:false,reason:'Kies een gitaarpartij om akkoordgrepen te bewerken.'};
  if(entry.id==='staff-clef'&&context.measures.length&&!clefStaffNumbers(context.part,context.measures).length)return {enabled:false,reason:'Voeg een notenbalk toe om de sleutel te wijzigen.'};
  if(entry.id==='delete-measures'&&context.measureIndices.length&&context.measureIndices.length===context.measures.length)return {enabled:false,reason:'Selecteer minder maten. Er moet minstens één maat overblijven.'};
  return compositionToolAvailability(entry,context);
}
function compositionPressed(entry,notes=selectedNotes()){
  const command=entry.command;
  if(command.type==='expression-toggle')return notes.length>0&&notes.every(note=>expressionMarkActive(note.expression,command.field,command.value));
  if(command.type==='expression-set'&&command.patch.dynamic)return notes.length>0&&notes.every(note=>note.expression?.dynamic===command.patch.dynamic);
  if(entry.id==='metronome')return state.practice.click;
  if(entry.id==='select-notes'||entry.id==='select-measures')return state.selectionMode===(entry.id==='select-notes'?'auto':'measures');
  return null;
}
function compositionToolButton(entry,context){
  const available=compositionAvailability(entry,context),pressed=compositionPressed(entry,context.notes);
  const allPartEdits=['insert-measure','insert-measure-before','duplicate-measures','delete-measures'];
  const effect=allPartEdits.includes(entry.id)?` · Alle ${state.score.parts.length} ${state.score.parts.length===1?'partij':'partijen'}`:entry.id==='repeat-end'?' · Standaard twee speelronden':'';
  const description=entry.label+effect+(available.enabled?'':' · '+available.reason);
  return `<button type="button" class="button composition-tool-button" data-action="${entry.action}" data-composition-tool="${entry.id}" ${shortcutAttributes(entry.action,description,true)} aria-label="${escape(description)}" ${available.enabled?'':'disabled'} ${pressed===null?'':`aria-pressed="${Boolean(pressed)}"`}>${uiIcon(notationIconFor(entry.id,entry.icon))}<span>${escape(entry.label)}</span></button>`;
}
function closeCompositionInput(result=null,{redraw=true,restoreFocus=true}={}){
  const request=compositionInputRequest;if(!request)return;
  compositionInputRequest=null;
  request.resolve(result);
  if(redraw)render();
  if(restoreFocus&&request.trigger)requestAnimationFrame(()=>restoreWorkspaceFocus($('#app'),request.trigger));
}
function compositionInput(config,{kind,setup}={}){
  if(!notationAreas.has(state.ribbonTab)||state.builder){
    const pending=dialog(config);setup?.($('dialog.modal:last-of-type form'));return pending;
  }
  closeCompositionInput(null,{redraw:false,restoreFocus:false});
  return new Promise(resolve=>{
    compositionInputRequest={config,kind,resolve,setup,score:state.edited.score,partId:state.partId,ribbonTab:state.ribbonTab,
      selection:JSON.stringify([state.activeSelection,state.noteSelection]),trigger:captureWorkspaceFocus($('#app'))};
    render();
    requestAnimationFrame(()=>{
      const form=$('[data-form="composition-inline"]');if(!form)return;
      form.scrollIntoView({block:'nearest'});
      form.querySelector('input:not([type="hidden"]),select,textarea,button')?.focus({preventScroll:true});
    });
  });
}
function compositionInputView(){
  const request=compositionInputRequest;if(!request)return '';
  const {title,body,buttons}=request.config;
  const actions=buttons.map(([value,label,primary,{icon='check',hidden=false}={}])=>
    value==='cancel'||value==='close'?action('composition-inline-close',label,'','close'):
    `<button type="submit" value="${escape(value)}" class="button ${primary?'primary':''}" title="${escape(label+(primary?' · Enter':''))}" ${hidden?'hidden disabled':''}>${uiIcon(icon)}<span>${escape(label)}</span></button>`);
  return `<form data-form="composition-inline" data-inline-kind="${escape(request.kind)}" class="composition-inline-form"><h3>${escape(title)}</h3>${body}<div class="tool-actions">${actions.join('')}</div></form>`;
}
function commitStaffClef(staff,beat,clef,index){
  const operation={type:'set-staff-clef',staff,beat,clef};
  const result=applyArrangedCompositionOperation(state.score,state.partId,state.edited,state.settings,{noteIds:[],measureIndices:[index]},operation);
  if(result.changed)commitComposition(result.score,result.settings,state.practice,result.label,{preserveWorkspace:true});
  scrollToMeasure(index);
  if(result.changed)notify(result.label);
  else if(clef!==null)notify('Deze sleutel is hier al actief.');
}
async function openStaffClefEditor(){
  const {part,score:{measures}}=state.edited;
  const staves=clefStaffNumbers(part,measures);
  const note=state.activeSelection?.kind==='note'?selectedNotes()[0]:null;
  const cursor=state.activeSelection?noteEntry.cursor:null;
  const position=state.activeSelection?.kind==='clef'?state.activeSelection:note??cursor;
  const selectedIndex=position?measureAt(position.beat):state.activeSelection?.first;
  const index=Math.max(0,selectedIndex??0);
  const bar=measures[index];
  const beat=position&&selectedIndex>=0?Number((1+(position.beat-bar.start)*bar.denominator/4).toFixed(7)):1;
  const staff=staves.includes(position?.staff)?position.staff:staves[0];
  const current=(staffNumber,at)=>staffClefAt(part,measures,state.settings,staffNumber,at);
  const place=Number.isInteger(selectedIndex)&&selectedIndex>=0?'beat':'start';
  const start=measures[0].start;
  const initialClef=current(staff,place==='beat'?(position?.beat??bar.start):start).clef;
  const body=`<div class="staff-clef-fields" data-composition-dialog="staff-clef">
    ${select('Notenbalk','clefStaff',staff,staves.map(number=>[number,`Balk ${number}`]))}
    ${select('Plaats','clefPlacement',place,[['start','Begin van de partij'],['beat','Op een tel']])}
    <div data-clef-position class="staff-clef-position" ${place==='start'?'hidden':''}>
      ${select('Maat','clefMeasure',index+1,measures.map((_,i)=>[i+1,measureLabel(i)]))}
      ${input('Tel','clefBeat',beat,1,bar.length*bar.denominator/4+1,'any')}
    </div>
    <div class="staff-clef-choice">${select('Sleutel','staffClef',initialClef,[['','Kies een sleutel'],...STAFF_CLEF_CHOICES])}<div data-clef-preview></div></div>
  </div>`;
  const positionBeat=(measure,tel)=>measure.start+(tel-1)*4/measure.denominator;
  const buttons=[['cancel','Annuleren'],['apply','Sleutel toepassen',true],['remove','Sleutelwissel verwijderen',false,{icon:'delete',hidden:true}]];
  const choice=await compositionInput({title:'Sleutel per balk',body,buttons},{kind:'staff-clef',setup:form=>{
    const staffField=form.elements.namedItem('clefStaff');
    const placementField=form.elements.namedItem('clefPlacement');
    const measureField=form.elements.namedItem('clefMeasure');
    const beatField=form.elements.namedItem('clefBeat');
    const clefField=form.elements.namedItem('staffClef');
    const applyButton=form.querySelector('button[value="apply"]');
    const removeButton=form.querySelector('button[value="remove"]');
    const positionFields=form.querySelector('[data-clef-position]');
    const preview=form.querySelector('[data-clef-preview]');
    let chosen=false;
    const refresh=({pickCurrent=false}={})=>{
      const timed=placementField.value==='beat';
      const measure=measures[Number(measureField.value)-1];
      positionFields.hidden=measureField.disabled=beatField.disabled=!timed;
      const end=1+measure.length*measure.denominator/4;
      beatField.max=end;
      beatField.setCustomValidity(timed&&beatField.valueAsNumber>=end?'Kies een tel vóór het einde van de maat.':'');
      const valid=!timed||beatField.validity.valid;
      const at=timed?positionBeat(measure,valid?beatField.valueAsNumber:1):start;
      const active=current(Number(staffField.value),at);
      if(pickCurrent&&!chosen){
        clefField.value=active.clef;
      }
      preview.innerHTML=clefField.value?clefDiagram(clefField.value):'';
      applyButton.disabled=!clefField.value;
      const canRemove=valid&&at>start+1e-7&&active.exact&&active.sign!=='TAB';
      removeButton.hidden=removeButton.disabled=!canRemove;
    };
    for(const field of [staffField,placementField,measureField,beatField])field.addEventListener('change',()=>refresh({pickCurrent:true}));
    beatField.addEventListener('input',()=>refresh());
    clefField.addEventListener('change',()=>{chosen=Boolean(clefField.value);refresh();});
    refresh();
  }});
  if(!['apply','remove'].includes(choice?.result))return;
  const data=choice.fields;
  const targetIndex=data.get('clefPlacement')==='start'?0:Number(data.get('clefMeasure'))-1;
  const target=measures[targetIndex];
  const at=positionBeat(target,Number(data.get('clefBeat')??1));
  commitStaffClef(Number(data.get('clefStaff')),at,choice.result==='remove'?null:data.get('staffClef'),targetIndex);
}
function runNoteOperation(operation){
  if(!hasPart())return;
  const originalKind=state.activeSelection?.kind;
  const originalMeasure=state.measure;
  const selection={noteIds:selectedNoteIds(),measureIndices:state.activeSelection?Array.from({length:state.activeSelection.last-state.activeSelection.first+1},(_,i)=>state.activeSelection.first+i):[]};
  const result=planNoteEdit(selection,operation);
  if(!result.changed){notify(operation.type==='clear-measures'?'De geselecteerde maten zijn al leeg.':'De selectie heeft deze instelling al.');return;}
  commitComposition(result.score,result.settings,state.practice,result.label,{preserveWorkspace:true});
  const ids=new Set(result.noteIds);
  const notes=state.edited.part.notes.filter(note=>ids.has(note.editId)||note.pitchEditIds?.some(id=>ids.has(id)));
  if(notes.length)selectScoreNotes(notes);
  else if(result.restIds?.length)selectScoreRest(result.restIds[0]);
  else if(originalKind==='note'||originalKind==='rest')useSelection(null,{inspector:'measure'});
  else render();
  scrollToMeasure(Math.min(originalMeasure,state.edited.score.measures.length-1));
  if(operation.type==='clear-measures')notify(result.label,false,{actions:[['undo','Ongedaan maken']]});
  else notify(result.label);
}
function clearSelectedMeasureContent(){
  if(compositionAvailability(getCompositionTool('clear-measure-content')).enabled)runNoteOperation({type:'clear-measures'});
}
async function runCompositionTool(id){
  const entry=getCompositionTool(id);if(!entry)return;
  const available=compositionAvailability(entry);if(!available.enabled){notify(available.reason,true);return;}
  const command=entry.command;
  if(command.type==='action'){if(id==='select-measures'){state.selectionMode='measures';state.inspector='measure';render();return;}await actions(command.action);return;}
  if(command.type==='operation'){runNoteOperation(command.operation);return;}
  if(command.type==='expression-dialog'){if(['hairpin','tremolo','whammy','grace'].includes(command.kind))await compositionExpressionDialog(command.kind,entry.defaultValue);else await noteChoices(command.kind);return;}
  if(command.type==='expression-set'){patchSelectedNotes(command.patch);return;}
  if(command.type==='expression-toggle'){
    const remove=compositionPressed(entry);let overrides=state.settings.expressionOverrides||[];
    for(const note of selectedNotes()){const values=expressionMarkValues(note.expression,command.field,command.value,remove);overrides=updateNoteExpressionOverrides(note.pitchEditIds||[note.editId],overrides,{[command.field]:values});}
    setOptions({expressionOverrides:overrides});return;
  }
  throw Error('Deze bewerking is niet beschikbaar.');
}
async function compositionExpressionDialog(kind,defaultValue){
  const chosen=selectedNotes();if(!chosen.length)return;
  const ordered=[...chosen].sort((a,b)=>a.beat-b.beat),first=ordered[0],span=Math.max(...chosen.map(note=>note.beat+note.duration))-first.beat;
  const config={
    tremolo:{title:'Tremolo-aanslag',body:select('Herhaalde aanslag','strokes',first.expression?.tremolo?.strokes||3,[[1,'Achtsten · 1 streep'],[2,'Zestienden · 2 strepen'],[3,'Tweeëndertigsten · 3 strepen'],[4,'Vierenzestigsten · 4 strepen'],[5,'Honderdachtentwintigsten · 5 strepen']])},
    whammy:{title:'Tremolohendel',body:`${input('Halve tonen','semitones',first.expression?.whammy?.semitones??-2,-12,12,.5)}${check('Terug naar de geschreven toon','release',first.expression?.whammy?.release??true)}`},
    grace:{title:'Voorslag',body:`${select('Toonhoogte','midi',Math.max(0,first.midi-2),Array.from({length:128},(_,midi)=>[midi,pitchLabel(midi)]))}${select('Plaats','placement','before',[['before','Voor de tel'],['on','Op de tel']])}${check('Doorgestreepte voorslag','slash',true)}`},
    hairpin:{title:'Geleidelijke dynamiek',body:`${select('Richting','kind',defaultValue||first.expression?.hairpin?.kind||'crescendo',[['crescendo','Crescendo · sterker'],['diminuendo','Diminuendo · zachter']])}${input('Lengte in kwarttellen','beats',Math.min(50000,span,state.edited.score.measures.at(-1).start+state.edited.score.measures.at(-1).length-first.beat),.00001,Math.min(50000,state.edited.score.measures.at(-1).start+state.edited.score.measures.at(-1).length-first.beat),'any')}${select('Einddynamiek','toDynamic','',[['','Geen vaste einddynamiek'],...NOTE_DYNAMICS])}`},
  }[kind];if(!config)return;
  const choice=await compositionInput({title:config.title,body:`<div data-composition-dialog="${kind}">${config.body}</div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind});
  if(choice?.result!=='apply')return;const data=choice.fields;
  const value=kind==='tremolo'?{strokes:Number(data.get('strokes'))}:kind==='whammy'?{semitones:Number(data.get('semitones')),release:data.get('release')==='on'}:kind==='grace'?{midi:Number(data.get('midi')),placement:data.get('placement'),slash:data.get('slash')==='on'}:{kind:data.get('kind'),beats:Number(data.get('beats')),...(data.get('toDynamic')?{toDynamic:data.get('toDynamic')}:{})};
  if(kind==='hairpin')setOptions({expressionOverrides:updateNoteExpressionOverrides([first.pitchEditIds?.[0]||first.editId],state.settings.expressionOverrides||[],{hairpin:value})});
  else if(kind==='grace'){let overrides=state.settings.expressionOverrides||[];for(const note of chosen)overrides=updateNoteExpressionOverrides(note.pitchEditIds||[note.editId],overrides,{grace:{...value,anchorMidi:note.midi}});setOptions({expressionOverrides:overrides});}
  else patchSelectedNotes({[kind]:value,...(kind==='whammy'?{bend:null}:{})});
}
function commitStructurePatch(index,patch,label){
  const score=structuredClone(state.score),part=score.parts.find(part=>part.id===state.partId),grid=part.measures||score.measures;
  const apply=bar=>{
    for(const [key,value] of Object.entries(patch))if(value===null||value===false||value==='')delete bar[key];else bar[key]=value;
    if(!bar.fine)delete bar.fineOffset;
  };
  apply(grid[index]);
  if(!part.independent&&grid!==score.measures&&score.measures[index])apply(score.measures[index]);
  if(Object.keys(patch).some(key=>['segno','fine','coda','toCoda','daCapo','dalSegno','repeatAfterJump'].includes(key))){
    delete part.performanceOrder;
    if(!part.independent)delete score.performanceOrder;
  }
  score.structureCompositionEdits={version:1,edits:[...(score.structureCompositionEdits?.edits||[]),{measure:index,fields:patch}].slice(-200)};
  const settings={...state.settings,measureOverrides:(state.settings.measureOverrides||[]).map(row=>row.measure===index?Object.fromEntries(Object.entries(row).filter(([name])=>!Object.hasOwn(patch,name))):row)};
  commitComposition(score,settings,state.practice,label);
}
async function compositionDialog(name){
  if(name==='compose-transpose'){
    const choice=await compositionInput({title:'Transponeren',body:`<div data-composition-dialog="transpose">${input('Halve tonen','semitones',2,-48,48,1)}</div>`,buttons:[['cancel','Annuleren'],['apply','Transponeren',true]]},{kind:'transpose'});if(choice?.result==='apply')runNoteOperation({type:'transpose',semitones:Number(choice.fields.get('semitones'))});return;
  }
  if(name==='compose-tuplet'){
    const count=new Set(selectedNotes().map(note=>note.beat.toFixed(7))).size;
    const choice=await compositionInput({title:'Antimetrische figuur',body:`<div data-composition-dialog="tuplet"><div class="fields">${input('Geselecteerde nootbeginnen','actual',count,count,count)}${input('In de tijd van','normal',Math.max(1,count-1),1,16)}</div></div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind:'tuplet'});if(choice?.result==='apply')runNoteOperation({type:'tuplet',actual:count,normal:Number(choice.fields.get('normal'))});return;
  }
  if(!state.activeSelection){notify('Selecteer eerst een maat.',true);return;}
  const index=state.activeSelection.first,bar=state.edited.score.measures[index];
  if(name==='compose-insert-note'){
    const cursor=noteEntry.cursor,selected=selectedNotes()[0],origin=selected?.beat??cursor?.beat??bar.start,offset=Math.max(0,Math.min(bar.length-.000001,origin-bar.start));
    const unit=(bar.denominator??4)/4;
    const choice=await compositionInput({title:`Noot of rust · maat ${measureLabel(index)}`,body:`<div data-composition-dialog="insert">${check('Rust · maak deze periode stil in deze partij','rest',false)}<div class="fields">${input('Vanaf tel','beat',1+offset*unit,1,1+bar.length*unit,'any')}${input('Duur in kwartnoten','duration',Math.min(1,bar.length-offset),.000001,256,'any')}</div><div class="fields">${select('Toonhoogte','midi',selected?.midi??cursor?.midi??64,Array.from({length:128},(_,midi)=>[midi,pitchLabel(midi)]))}${select('Notatiestem','voice','1',['1','2','3','4'])}</div></div>`,buttons:[['cancel','Annuleren'],['apply','Invoegen',true]]},{kind:'insert',setup:form=>{
      const rest=form.elements.rest,sync=()=>{form.elements.midi.disabled=form.elements.voice.disabled=rest.checked;};
      rest.addEventListener('change',sync);sync();
    }});if(choice?.result!=='apply')return;
    const data=choice.fields,beat=bar.start+(Number(data.get('beat'))-1)/unit,duration=Number(data.get('duration'));runNoteOperation(data.get('rest')==='on'?{type:'clear-range',startBeat:beat,endBeat:beat+duration,explicitRest:true}:{type:'insert-note',beat,duration,midi:Number(data.get('midi')),voice:data.get('voice')});return;
  }
  if(name==='compose-key'){
    await changeMeasureKey(index);
    return;
  }
  if(name==='compose-navigation'){
    const command=bar.daCapo?'dc-'+bar.daCapo:bar.dalSegno?'ds-'+bar.dalSegno:'';
    const choice=await compositionInput({title:`Sprongen · maat ${measureLabel(index)}`,body:`<div data-composition-dialog="navigation">${select('Terugspringen','navigation',command,[['','Geen sprong'],['dc-end','D.C.'],['dc-fine','D.C. al Fine'],['dc-coda','D.C. al Coda'],['ds-end','D.S.'],['ds-fine','D.S. al Fine'],['ds-coda','D.S. al Coda']])}${check('Segno','segno',Boolean(bar.segno))}${check('Fine','fine',Boolean(bar.fine))}${check('Coda','coda',Boolean(bar.coda))}${check('Naar coda','toCoda',Boolean(bar.toCoda))}${check('Herhalingen opnieuw na de sprong','repeatAfterJump',Boolean(bar.repeatAfterJump))}</div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind:'navigation'});if(choice?.result==='apply'){const data=choice.fields,value=data.get('navigation'),[kind,mode]=value.split('-');commitStructurePatch(index,{daCapo:kind==='dc'?mode:null,dalSegno:kind==='ds'?mode:null,segno:data.get('segno')==='on',fine:data.get('fine')==='on',coda:data.get('coda')==='on',toCoda:data.get('toCoda')==='on',repeatAfterJump:data.get('repeatAfterJump')==='on'},'Afspeelsprongen wijzigen');}return;
  }
}
async function changeMeasureKey(index){
  const {key,mode}=measureTonalities(state.edited.score,state.edited.part)[index];
  const genre=projectGenre(state.score);
  const body=`<div data-composition-dialog="key">${keySelect('Toonsoort','key',key,compositionKeys)}${select('Toongeslacht','mode',mode,[['major','Majeur'],['minor','Mineur']])}<p class="hint" role="status" data-rock-accidentals-hint hidden>${rockAccidentalsExplanation}</p></div>`;
  const choice=await compositionInput({title:`Toonsoort vanaf maat ${measureLabel(index)}`,body,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind:'key',setup:form=>{
    const keyField=form.elements.namedItem('key'),modeField=form.elements.namedItem('mode');
    const hint=form.querySelector('[data-rock-accidentals-hint]');
    const update=()=>{hint.hidden=!rockExplicitKey({key:keyField.value,mode:modeField.value},genre);};
    form.addEventListener('change',update);
    update();
  }});
  if(choice?.result!=='apply')return;
  const selected=String(choice.fields.get('key')),selectedMode=String(choice.fields.get('mode'));
  if(!selected)return;
  commitStructurePatch(index,{key:transposeChord(selected,-state.edited.transposition,selected.includes('b')),mode:selectedMode},'Toonsoort wijzigen');
  notify(`${index===0?'Toonsoort is nu':`Vanaf maat ${measureLabel(index)}`} ${tonalityLabel({key:selected,mode:selectedMode},genre)}.`);
}
function toolPaneActions(){return '';}
function viewPanel(){
  const windows=DOCK_TOOLS.map(key=>{
    const own=docking.windows.find(row=>row.key===key),detached=docking.isDetached(key);
    const [label,picture]=detached?(own?.visible?['Los venster','window-restore']:['Verborgen','window-hidden']):['In het lint','dock'];
    return `<div class="tool-window-row"><span class="tool-window-state" role="img" aria-label="${label}" title="${label}">${uiIcon(picture)}</span><strong>${ribbonNames[key]}</strong>${iconAction('dock-open:'+key,detached?'Venster naar voren':'Open als los venster',detached?'window-restore':'undock',docking.supported?'':'disabled')}${detached?iconAction('dock-place:'+key+':'+docking.area(key),'Terug in het lint','dock'):''}${detached&&own?.visible?iconAction('dock-hide:'+key,'Venster verbergen','window-close'):''}</div>`;
  }).join('');
  const {scale,theme}=readInterfaceAppearance();
  return `<section class="tool-window-list">${windows}</section>
    <fieldset class="interface-appearance"><legend>Interface</legend>
      ${select('Schaal','interfaceScale',scale,interfaceScales.map(value=>[value,`${value}%`]))}
      ${select('Thema','interfaceTheme',theme,interfaceThemes)}
      <p class="hint">Deze instellingen gelden voor de bediening. De afdruk behoudt de bladinstellingen.</p>
    </fieldset>`;
}

const ribbonNames=WORKSPACE_RIBBONS;
const areaInspector=area=>notationAreas.has(area)?'measure':area==='chords'?'guitar':area==='output'?'export':area;
function setRibbon(tab){
  const before=activeD5Station();
  state.compactPane=true;
  tab=tab==='notes'?'compose':tab==='practice'?'tempo':tab;
  if(!ribbonNames[tab])return;
  state.d5Station=stationForRibbon(tab)??activeD5Station();
  state.practicePanelOpen=false;
  state.mixerOpen=false;
  state.ribbonCollapsed=false;
  state.ribbonTab=tab;state.view=tab==='layout'?'output':['practice','tempo'].includes(tab)?'practice':'edit';
  state.selectionMode=tab==='chords'?'chords':['practice','tempo'].includes(tab)?'measures':'auto';
  state.inspector=areaInspector(tab);state.panelOpen=true;render();
  if(before!==activeD5Station()&&$('.workspace-tools'))$('.workspace-tools').scrollTop=0;
}
function selectedNotes(){const ids=new Set(state.noteSelection||[]);return state.edited?.part.notes.filter(n=>ids.has(n.editId)||(n.pitchEditIds||[]).some(id=>ids.has(id)))||[];}
function selectedNoteIds(){return [...new Set(selectedNotes().flatMap(n=>n.pitchEditIds||[n.editId]))];}
function workspaceTabs(){
  return d5Rail(activeD5Station());
}

function rememberRibbonTasks(){
  const root=$('#ribbon-tools');
  if(!root||root.querySelector('[data-c-filter]')?.value.trim())return;
  let changed=false;
  for(const task of root.querySelectorAll('details[data-ribbon-task], details[data-ribbon-more]')){
    const id=task.dataset.ribbonTask??task.dataset.ribbonMore;
    const initial=!task.dataset.ribbonMore&&!specialistChordTasks.has(id);
    if((rememberedRibbonTasks.get(id)??initial)===task.open)continue;
    rememberedRibbonTasks.set(id,task.open);
    changed=true;
  }
  if(changed)setRibbonPreference('disclosures',Object.fromEntries(rememberedRibbonTasks));
}
function revealRibbonTask(id){
  const task=$(`[data-ribbon-task="${id}"]`);
  if(task)task.open=true;
  rememberedRibbonTasks.set(id,true);
  setRibbonPreference('disclosures',Object.fromEntries(rememberedRibbonTasks));
}
function showRibbonEditor(editor,mount){
  inlineProgression?.workbench.close({restoreFocus:false});
  for(const previous of mount.querySelectorAll('dialog[open]'))previous.close();
  editor.dataset.ribbonEditor=state.ribbonTab;
  editor.dataset.ribbonPart=state.partId;
  editor.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!editor.open)return;
    event.preventDefault();event.stopPropagation();editor.close();
  });
  mount.append(editor);
  editor.show();
  editor.scrollIntoView({block:'nearest',inline:'nearest'});
}
function updateWorkspaceTools(){
  for(const editor of document.querySelectorAll('#ribbon-inline-editor dialog[open]')){
    if(editor.dataset.ribbonEditor!==state.ribbonTab||editor.dataset.ribbonPart!==state.partId||state.ribbonCollapsed||state.mixerOpen) editor.close();
  }
  const request=compositionInputRequest;
  if(request&&(state.ribbonTab!==request.ribbonTab||state.ribbonCollapsed||request.partId!==state.partId||request.score!==state.edited.score||request.selection!==JSON.stringify([state.activeSelection,state.noteSelection]))){
    closeCompositionInput(null,{redraw:false,restoreFocus:false});
  }
  const passage=inlineProgression;
  if(passage&&(!passage.mount.isConnected||state.ribbonTab!==passage.tab||state.ribbonCollapsed||state.mixerOpen||passage.score!==state.edited.score||passage.partId!==state.partId||passage.selection!==JSON.stringify(state.activeSelection))){
    passage.workbench.close({restoreFocus:false});
  }
  updateChrome($('.ribbon-primary'),workspaceTabs());
  updateChrome($('.ribbon-tool-actions'),activeD5Station()==='write'?compositionInputView():'');
  const form=$('[data-form="composition-inline"]');
  if(form&&compositionInputRequest.activeForm!==form){
    compositionInputRequest.activeForm=form;
    compositionInputRequest.setup?.(form);
  }
}

function updateCommandFilter(root=$('#ribbon-tools')){
  filterRibbonCommands(root,state.commandFilters.get(state.ribbonTab));
}

function setCommandLegend(button){
  updateRibbonLegend($('#ribbon-tools'),button);
}

function ribbonLayerButtons(definition){
  const notation=state.settings.notation;
  const layers=[['notes','Noten','notes',['staff','both'].includes(notation)],['tab','Tablatuur','tab',['tab','both'].includes(notation)],['chords','Akkoordsymbolen','chord-names',state.settings.showChords]];
  return Object.fromEntries(layers.map(([id,label,icon,visible])=>['layer:'+id,iconAction('layer:'+id,label+' tonen of verbergen',icon,`${id==='tab'&&!definition.tabCapable?'disabled ':''}aria-pressed="${visible}"`)]));
}

const structureSummaries=new WeakMap();
function playingOrderSummary(score){
  if(structureSummaries.has(score))return structureSummaries.get(score);
  let summary;
  try{
    const visits=performedPracticeMeasures(score.measures,score.parts[0]?.performanceOrder??score.performanceOrder);
    const sections=[];
    for(const index of visits){
      const prior=sections.at(-1);
      if(prior&&index===prior.last+1)prior.last=index;
      else sections.push({first:index,last:index});
    }
    const phrases=[];
    for(const {first,last} of sections){
      const label=first===last?measureLabel(first):`${measureLabel(first)}–${measureLabel(last)}`;
      if(phrases.at(-1)?.label===label)phrases.at(-1).rounds++;
      else phrases.push({label,rounds:1});
    }
    summary='Speelvolgorde · '+phrases.slice(0,12).map(({label,rounds})=>label+(rounds>1?` (${rounds}×)`:'')).join(', ')+(phrases.length>12?' …':'');
  }catch(error){summary='Speelvolgorde · '+error.message;}
  structureSummaries.set(score,summary);
  return summary;
}

function workspaceTools({tab=state.ribbonTab,commandIndex=false}={}){
  const context=compositionContext(),has=context.hasRange,notes=context.notes.length>0;
  const definition=instrumentDefinition(state.edited.part,state.settings);
  const tool=(command,label,icon,enabled=true,reason='')=>iconAction(command,label,icon,enabled?'':'disabled',!enabled&&reason?`${label} · ${reason}`:label);
  const selectionReason='Selecteer eerst een maat of passage.';
  const add=(action,label,icon,enabled,reason)=>[action,tool(action,label,icon,enabled,reason)];
  const selectedPart=state.edited.part;
  const canPlay=!state.playing;
  const explicit=[
    add('entry-add','Noot invoeren op de notenbalk','nt-entry-cursor',noteEntry.cursor?.kind==='staff','Klik eerst op een plek op de notenbalk.'),
    add('entry-delete','Geselecteerde noten verwijderen','nt-delete',notes||Boolean(noteEntry.cursor?.noteId),'Selecteer eerst een noot.'),
    add('manual-score-entry','Noten invoeren op leeg blad','edit',canWriteManualPart(),'Kies eerst een lege partij.'),
    add('composer-open','Maten en akkoorden bewerken','nt-arrange-chords'),
    add('sheet-dialog:measures','Maattekens en teksten','edit',has,selectionReason),
    add('progression:cards','Akkoordkaarten en grepen voorstellen','chords',definition.guitarCapable,'Kies een gitaarpartij.'),
    add('progression:choose','Voorstellen voor de akkoordprogressie','nt-suggest-progression',has&&definition.guitarCapable,definition.guitarCapable?selectionReason:'Kies een gitaarpartij.'),
    add('progression:walkdowns','Walkdown voor deze passage','walkdown',has&&definition.guitarCapable,definition.guitarCapable?selectionReason:'Kies een gitaarpartij.'),
    add('progression:voice-leading','Omkeringen en kleine bewegingen in de passage','next-chord',has&&definition.guitarCapable,definition.guitarCapable?selectionReason:'Kies een gitaarpartij.'),
    add('harmony-group:all','Akkoordbewerking zoeken','search',definition.guitarCapable,'Kies een gitaarpartij.'),
    add('harmony-select:chords','Akkoorden selecteren','chord-names'),
    add('harmony-select:notes','Noten selecteren','notes'),
    add('select-all','Hele partij als matenbereik selecteren','barline'),
    add('clear-selection','Selectie wissen','close',has,'Er is geen selectie om te wissen.'),
    add('tempo-add','Tempowissel toevoegen','tempo'),
    add('tempo-percent:80','Oefenen op 80% van het tempo','percent'),
    add('tempo-original','Oorspronkelijke snelheid · 100%','original-tempo'),
    ['tempo-countin',iconAction('tempo-countin','Aftellen aan of uit','countin',`aria-pressed="${Boolean(state.practice.countInBars)}"`)],
    ['tempo-click',iconAction('tempo-click','Metronoom aan of uit','metronome',`aria-pressed="${Boolean(state.practice.click)}"`)],
    add('ribbon:practice','Oefeninstellingen','settings'),
    add('mixer-toggle','Instrumentmixer tonen of verbergen','instrument-library'),
    add('transport-play','Afspelen starten','play',canPlay,'De muziek speelt al.'),
    add('practice-pause',player.paused?'Verder spelen':'Pauzeren',player.paused?'play':'pause',!canPlay,'Start eerst het afspelen.'),
    add('practice-stop','Afspelen stoppen','stop',!canPlay,'Start eerst het afspelen.'),
    ['loop-lock',iconAction('loop-lock',state.loopLocked?'Oefenlus loslaten':'Oefenlus vastzetten',state.loopLocked?'lock':'unlock',`aria-pressed="${state.loopLocked}"`)],
    add('sheet-dialog:layout','Pagina-indeling en marges','layout'),
    add('sheet-dialog:dimensions','Grootte van ieder onderdeel','settings'),
    add('sheet-dialog:style','Titel, stijl, lettertypes en akkoordnotatie','text'),
    add('export-pdf','PDF','score-preview'),
    add('export-xml','MusicXML','nt-export-xml'),
    add('export-midi','MIDI','music'),
    add('inspector:export','Uitvoer en exportgeschiedenis','history'),
    add('toggle-outline','Structuur van het stuk tonen of verbergen','parts'),
    add('dock-show-all','Alle losse vensters naar voren','window-restore',docking.supported),
    add('dock-all','Alle losse vensters vastzetten','dock',docking.supported),
    add('dock-reset','Standaard vensterindeling herstellen','view',docking.supported),
    add('ribbon-more','Meer of minder ruimte voor instellingen','next'),
    add('toggle-inspector','Aanvullende instellingen tonen of verbergen','settings'),
    add('toggle-ribbon','Bediening inklappen','back'),
    add('selected-text-edit','Tekst wijzigen','nt-text-edit',state.activeSelection?.kind==='text','Selecteer een tekstmarkering op het blad.'),
    add('notes-technique','Speeltechniek kiezen','guitar-technique',notes&&definition.guitarCapable,'Selecteer noten van een gitaarpartij.'),
    add('notes-expression-reset','Bronexpressie herstellen','undo',notes,'Selecteer eerst een noot.'),
    add('notes-duration','Nootwaarde kiezen','duration',notes,'Selecteer eerst een noot.'),
  ];
  if(definition.percussion){
    const voices=percussionInstrumentVoices(selectedPart);
    const selected=state.settings.entryDrumPitch??selectedPart.defaultDrumPitch??38;
    const drumVoice=voices.some(([key])=>key===selected)?selected:voices[0][0];
    explicit.push(['control:entryDrumPitch',select('Stem','entryDrumPitch',drumVoice,voices)],
      add('entry-drum-assign','Geselecteerde noten aan deze slagwerkstem toewijzen','check',notes,'Selecteer eerst een slagwerknoot.'));
  }
  if(state.score.parts.length>1)explicit.push(['ensemble-view',iconAction('ensemble-view','Alle partijen onder elkaar tonen','parts',`aria-pressed="${state.sheetView==='ensemble'}"`)]);
  const commands=new Map(explicit);
  const panelSlot=inspector=>(commandIndex?areaInspector(tab):state.inspector)===inspector?`<div class="ribbon-inspector-slot" data-inspector-slot="${inspector}"></div>`:'';
  const showNotationInspector=(commandIndex||state.panelOpen)&&(notes||['text','clef'].includes(context.selectionKind));
  const names=tab==='files'?partDisplayNames(state.score.parts):[];
  const native=new Map([
    ['panel:source',panelSlot('source')],
    ['panel:notation',showNotationInspector?panelSlot('measure'):''],
    ['panel:measure-markings',panelSlot('measure')],
    ['panel:harmony-context',definition.guitarCapable?panelSlot('guitar'):tool('part-add','Een gitaarpartij toevoegen','plus')],
    ['panel:tempo',panelSlot('tempo')],
    ['panel:layout',panelSlot('layout')],
    ['panel:export-history',panelSlot('export')],
    ['panel:windows',tab==='view'?viewPanel():''],
    ['panel:practice',tool('ribbon:practice','Oefeninstellingen openen','settings')],
    ['panel:mixer',tool('mixer-toggle','Mixer met de instellingen per partij openen','instrument-library')],
    ['context:all-grips',tool('progression:all-grips','Grepen voorstellen voor de hele gitaarpartij','harmony-voicing',definition.guitarCapable,selectionReason)],
    ['part-switch:',names.map((name,index)=>{
      const part=state.score.parts[index];
      return `<button type="button" class="button icon-button" data-action="part-switch:${escape(encodeURIComponent(part.id))}" aria-label="${escape(name)}" title="${escape(name)}" aria-pressed="${state.partId===part.id&&state.sheetView==='part'}">${partSymbol(part)}</button>`;
    }).join('')],
    ['control:zoom',select('Zoom','ribbonZoom',state.zoom,zoomOptions())],
    ['control:page-select',select('Pagina','ribbonPage',state.page,Array.from({length:sheetReport?.pages??1},(_,i)=>[String(i+1),String(i+1)]))],
    ['control:selectionLoops',`<label class="field"><span>Aantal herhalingen</span>${practiceRepeatInput('selectionLoops',practiceFields().loops)}</label>`],
    ['context:composer-existing',tool('composer-open','Bestaand schema bewerken','nt-arrange-chords')],
    ['section:',state.outlineOpen?'<span class="ribbon-context-hint">Kies een sectie naast het werkblad.</span>':''],
  ]);
  const harmony=tab==='chords'?currentHarmonyContext():null;
  const markupFor=key=>{
    if(tab==='chords'){
      if(key==='progression:cards'&&definition.guitarCapable)return chordWorkflowMarkup({ribbon:true})+action('harmony-group:all','Akkoordbewerking zoeken','chord-command-search','search');
      if(['composition-tool:cards','context:composer-existing','context:all-grips','harmony-group:all','harmony-tool:walkdown','harmony-tool:walkup'].includes(key))return '';
    }
    if(tab==='measures'&&key==='composition-tool:tempo-ramp')return '';
    if(tab==='view'&&['control:zoom','control:page-select','layer:chords','layer:notes','layer:tab','ensemble-view','toggle-outline','section:'].includes(key))return '';
    if(tab==='output'&&['export-pdf','export-xml','export-midi'].includes(key)){
      const format=key.slice(7);
      const [label,icon]={pdf:['PDF','score-preview'],xml:['MusicXML','nt-export-xml'],midi:['MIDI','music']}[format];
      return tool('export-dialog:'+format,label,icon);
    }
    if(commands.has(key))return commands.get(key);
    if(Object.hasOwn(fileRibbonControls,key))return fileRibbonControls[key];
    if(native.has(key))return native.get(key);
    if(key.startsWith('composition-tool:')){
      const entry=getCompositionTool(key.slice(17));
      return entry?compositionToolButton(entry,context):'';
    }
    if(key.startsWith('harmony-tool:')&&harmony){
      const entry=harmonyTool(key.slice(13));
      if(!entry)return '';
      const available=harmonyToolAvailability(entry,harmony);
      if(available.instrumentOnly)return '';
      return tool(key,harmonyToolLabel(entry,harmony),notationIconFor(key,entry.icon),available.enabled,available.reason).replace('data-action=',`data-harmony-tool="${entry.id}" data-action=`);
    }
    return '';
  };
  const list=state.commandList;
  let tools=workspaceTasks(tab).map(task=>{
    const id=`${tab}:${task.id}`;
    if(tab==='tempo'){
      if(task.id==='mixer')return ribbonTaskMarkup(id,task,[{id:'main',label:'Mixer',scope:'V',body:'<span class="ribbon-context-hint">Open Mixer in de balk onder het blad voor volume, solo en dempen per partij.</span>'}],{open:ribbonTaskOpen(id)});
      if(task.id!=='tempo-en-metronoom')return '';
      return ribbonTaskMarkup(id,{...task,label:'Tempoverloop en ritme'},[{id:'tempo-editor',label:'Geschreven tempo en eigen ritme',scope:'S',body:panelSlot('tempo')}],{open:ribbonTaskOpen(id)});
    }
    if(tab==='files'&&task.id==='starten')return auditStart(state.recentProjects)+`<div class="c-start-secondary">${action('own','Akkoordschema maken','','chords')}</div>`;
    const groups=task.groups.map(group=>{
      const entries=group.actions.map(key=>ribbonCommand(tab==='output'&&key.startsWith('export-')?'export-dialog:'+key.slice(7):key,markupFor(key))).filter(Boolean);
      if(!entries.length)return null;
      const moreId=`${id}:${group.id}`;
      const more=list&&!group.alwaysShow&&entries.length>5&&entries.every(entry=>entry.includes(' data-c-command'));
      const body=more?`${entries.slice(0,5).join('')}<details data-ribbon-more="${moreId}"${rememberedRibbonTasks.get(moreId)?' open':''}><summary>Meer · ${entries.length-5}</summary><div>${entries.slice(5).join('')}</div></details>`:entries.join('');
      return {...group,body};
    }).filter(Boolean);
    const empty=tab==='chords'&&task.id==='grepen-zoeken'&&!definition.guitarCapable?'Grepen zijn beschikbaar voor gitaarpartijen.':'';
    const order=tab==='measures'&&task.id==='herhalen-en-springen'?`<p class="c-route-order">${escape(playingOrderSummary(state.edited.score))}</p>`:'';
    return groups.length||empty?order+ribbonTaskMarkup(id,task,groups,{open:ribbonTaskOpen(id),empty}):'';
  }).join('');
  if(commandIndex)return tools;
  if(docking.isDetached(tab))tools=`<div class="detached-ribbon-notice" aria-label="${escape(ribbonNames[tab])} staat in een los venster">${tool('dock-focus:'+tab,'Toon los venster','window-restore')}${tool('dock-place:'+tab+':ribbon','Zet venster vast in het lint','dock')}</div>`;
  const voices=[...new Set(context.notes.map(note=>note.voice??1))].sort((a,b)=>a-b);
  const count=notes?` · ${context.notes.length} ${context.notes.length===1?'noot':'noten'}`:state.activeSelection?.kind==='chord'?` · ${state.selection.length} ${state.selection.length===1?'akkoord':'akkoorden'}`:'';
  const selected=has?`${measureRangeLabel(state.activeSelection.first,state.activeSelection.last)}${count}${voices.length?` · ${voices.length===1?'stem':'stemmen'} ${voices.join(', ')}`:''}`:'Kies op het blad of sleep een kader';
  const selectionLabel=escape(`${selectedPart.name} · ${selected}`);
  const scope=escape(ribbonNames[tab]);
  const listControls=`<div class="c-command-filter"><input type="search" data-c-filter placeholder="Zoek in ${scope}" aria-label="Zoek een opdracht in ${scope}" aria-keyshortcuts="Control+k" title="Zoek in ${scope} · Ctrl+K" value="${escape(state.commandFilters.get(tab)??'')}"><button type="button" class="button c-command-search-all" data-action="c-search-all" aria-label="Zoek in alle tabbladen" title="Zoek in alle tabbladen">${uiIcon('search')}<span>Alle tabbladen</span></button><button type="button" class="button" data-action="c-command-list" title="${list?'Compact raster':'Lijst met namen'}">${uiIcon(list?'chords':'parts')} ${list?'Raster':'Lijst'}</button>${tool('c-keyboard-help','Hulp en sneltoetsen · F1','info')}</div>`;
  const defaultHint=(tab==='compose'||tab==='expression')&&!notes
    ?state.edited.part.notes.length?'Selecteer een noot om noten te bewerken.':'Klik eerst op de notenbalk om een noot toe te voegen.'
    :tab==='measures'&&!has?selectionReason:'';
  const description=escape(defaultHint||describeRibbonCommand());
  return `<div id="ribbon-tools" class="ribbon-tools expanded-ribbon" role="tabpanel" aria-labelledby="tab-${tab}" data-command-list="${list}" data-c-search-scope="${scope}"><div class="ribbon-sticky"><div class="ribbon-view-tools"><div class="c-target" role="group" aria-label="Bewerkbereik">${has?`<button class="button text-button" data-action="show-target" title="Breng de selectie in beeld">${selectionLabel}</button>`:`<span>${selectionLabel}</span>`}${has?tool('clear-selection','Selectie wissen','close'):''}</div>${DOCK_TOOLS.includes(tab)?tool('dock-open:'+tab,ribbonNames[tab]+' losmaken','undock',docking.supported):''}${tool('ribbon-more','Paneel breder of smaller','next')}${tool('toggle-inspector','Meer opties','settings')}</div>${listControls}<div class="c-command-status"><p id="c-command-legend" role="status" tabindex="0" data-default="${escape(defaultHint)}" title="${description}">${description}</p><button type="button" class="button text-button${ribbonLegendShowsScore(defaultHint)?' c-command-available':''}" data-action="c-focus-score">Naar het blad</button></div><p id="c-command-results" data-c-command-results role="status" hidden></p></div>${notationAreas.has(tab)?compositionInputView():''}<div class="ribbon-action-groups">${tools}</div></div>`;
}

function selectionBar(){ return ''; }

function outlineView() {
  const grid=state.edited.score.measures,sections=namedSections();
  return `<div class="outline-heading"><strong>Dit stuk</strong><small>${grid.length} maten</small></div>${action('select-all','Hele partij','text-button')}<div class="outline-sections">${sections.length?sections.map(row=>`<button type="button" class="outline-item" data-action="section:${row.first}:${row.last}" aria-current="${state.activeSelection?.first===row.first?'true':'false'}"><strong>${escape(row.name||row.text||measureRangeLabel(row.first,row.last))}</strong><small>${escape(measureRangeLabel(row.first,row.last))}</small></button>`).join(''):Array.from({length:Math.ceil(grid.length/8)},(_,i)=>`<button class="outline-item" data-action="section:${i*8}:${Math.min(grid.length-1,i*8+7)}">${escape(measureRangeLabel(i*8,Math.min(grid.length-1,i*8+7)))}</button>`).join('')}</div>${action('inspector:source','Bron bekijken','text-button','file')}<p class="hint">Klik of Shift-klik op maten. Sleep een vak rond akkoorden.</p>`;
}

function sourcePanel() {
  const source=activeSourceScore(),origin=source.origin??{};
  const warnings=[...new Set([...(source.reviewInformation??[]),...(source.warnings??[]),...(state.edited.warnings??[])])];
  const attached=state.documents?.[state.score.parts.find(part=>part.id===state.partId)?.sourceId];
  const pdfName=attached?.name||origin.filename;
  const sourceStatus=usesSampledLibraryReview(source)?'Steekproef gecontroleerd':source.recognition?.sourceVerified?'Gecontroleerd aan de oorspronkelijke bron':source.recognition?'Wacht op controle':source.compositionEdits?'Eigen bewerkingen':origin.filename?'Ingelezen uit bestand':'Geen bronbestand';
  const needsCompare=source.recognition||/\.pdf$/i.test(pdfName||'');
  return `<section class="source-inspector"><h2>Bron en controle</h2><div class="source-file-summary">${uiIcon('score-file')}<div><strong>${escape(pdfName||source.title)}</strong><p class="source-status">${sourceStatus}</p></div></div>
    <div class="source-search-actions">${action('source-compare',needsCompare?'Bron vergelijken':'PDF koppelen','primary','score-preview')}${action('view:parts','Andere partij kiezen','','parts')}</div>
    ${origin.match==='candidate'?'<p class="hint">Uitvoering nog te bevestigen.</p>':origin.match==='different'?'<p class="hint">Andere uitgave · door jou gekozen.</p>':''}
    ${origin.url?`<a href="${safeExternal(origin.url)}" target="_blank" rel="noopener">Oorspronkelijke uitgave ↗</a>`:''}
    <div id="sheet-warnings">${warnings.length||source.recognition?.reviewScope?`<details><summary>Herkenningsdetails${warnings.length?` · ${warnings.length}`:''}</summary>${source.recognition?.reviewScope?`<p class="hint">${escape(source.recognition.reviewScope)}</p>`:''}${warnings.map(w=>`<p class="hint">${escape(w)}</p>`).join('')}</details>`:''}</div>
  </section>`;
}

function layoutInspector() {
  const o=state.settings;
  return `<form data-form="quick-layout">${select('Aantal pagina’s','fitPages',o.fitPages,[['0','Automatisch'],...Array.from({length:20},(_,i)=>[i+1,`${i+1} pagina${i?'’s':''}`])])}${select('Bladstijl','sheetStyle',o.sheetStyle,[['standard','Standaard'],...genres.slice(1)])}</form><p class="sheet-fit-status" role="status"></p>`;
}

function exportPanel({formats:showFormats=true}={}) {
  const part=state.edited.part.name,parts=state.score.parts.length;
  const formats=[['export-dialog:pdf','PDF','Afdrukken','output',part],['export-dialog:xml','MusicXML','Bewerken','score-file',part],['export-dialog:midi','MIDI','Afspelen','music',part],['save-project','.guitarist','Project opslaan','project-folder',`${parts} ${parts===1?'partij':'partijen'}`]];
  const tiles=formats.map(([id,format,purpose,picture,scope])=>`<button type="button" class="button export-tile" data-action="${id}" aria-label="${escape(`${format} · ${purpose} · ${scope}`)}">${uiIcon(picture)}<strong>${format}</strong><span>${purpose}</span><small>${escape(scope)}</small></button>`).join('');
  const completed=(entry,i)=>`<article class="export-card" title="${escape(entry.location||'Lokaal opgeslagen')}">${uiIcon('check')}<strong>${escape(entry.name)}</strong>${entry.fileId?`${iconAction(`saved-open:${i}`,'Open bestand','score-file')}${iconAction(`saved-folder:${i}`,'Toon map','project-folder')}`:''}</article>`;
  return `${showFormats?`<div class="export-choices">${tiles}</div>`:''}${state.exports.length?`<div class="export-history">${completed(state.exports[0],0)}${state.exports.length>1?`<details><summary>Eerdere bestanden · ${state.exports.length-1}</summary>${state.exports.slice(1).map((entry,i)=>completed(entry,i+1)).join('')}</details>`:''}</div>`:'<p class="ribbon-context-hint">Er zijn nog geen uitvoerbestanden.</p>'}`;
}

function compositionInspector(){
  const notes=selectedNotes();
  if(state.activeSelection?.kind==='text')return `<p class="inspector-selection-label">${escape(selectionSummary().label)}</p>${action('selected-text-edit','Tekst wijzigen','','nt-text-edit')}`;
  if(state.activeSelection?.kind==='clef')return `<p class="inspector-selection-label">${escape(selectionSummary().label)}</p>${iconAction('composition-tool:staff-clef','Sleutel per balk','staff-clef')}`;
  if(state.ribbonTab==='measures')return state.activeSelection?structurePanel():'';
  return notes.length?`<p class="inspector-selection-label">${notes.length} ${notes.length===1?'noot':'noten'}</p>${notes.length===1?`<section id="sheet-selection">${sheetSelection()}</section>`:''}<div class="note-selection-tools">${iconAction('notes-expression-reset','Terug naar bronexpressie','score-file')}</div>`:'';
}
function patchSelectedNotes(patch){
  const ids=selectedNoteIds();if(!ids.length)return false;
  setOptions({expressionOverrides:updateNoteExpressionOverrides(ids,state.settings.expressionOverrides||[],patch)},{validate:edited=>{
    verifyScore(edited.score);const end=edited.score.measures.at(-1).start+edited.score.measures.at(-1).length;
    if(edited.part.notes.some(n=>n.beat+n.duration>end+.00001))throw Error('Deze nootwaarde loopt voorbij de laatste maat. Voeg eerst een maat toe.');
  }});return true;
}
function expressionIcon(kind,value){const entry=COMPOSITION_GROUPS.flatMap(group=>group.tools).find(tool=>tool.command.type==='expression-toggle'&&tool.command.field===(kind==='articulation'?'articulations':kind==='ornament'?'ornaments':'techniques')&&tool.command.value===value);const icon=kind==='dynamic'?'dynamic-'+value:entry?.icon||value;return uiIcon(hasUiIcon(icon)?icon:kind==='dynamic'?'dynamic':'guitar-technique');}
async function noteChoices(kind){
  if(!selectedNoteIds().length)return;
  if(kind==='duration'){
    const choice=await compositionInput({title:'Nootwaarde van de selectie',body:durationChoices({current:selectedNotes()[0]?.duration}),buttons:[['cancel','Sluiten']]},
      {kind:'duration',setup:form=>bindCompositionChoice(form,'[data-duration-id]',button=>button.dataset.durationId)});
    if(choice?.result.startsWith('choice:'))runNoteOperation({type:'set-duration',duration:chordDurationBeats(choice.result.slice(7))});return;
  }
  if(kind==='text'||kind==='fingering'||kind==='bend'){
    const names={text:'Tekst boven de noten',fingering:'Vingerzetting',bend:'Noot verbuigen'};
    const current=selectedNotes()[0]?.expression;
    const body=kind==='text'?field('Tekst','text',current?.text||'','text','maxlength="160"'):kind==='fingering'?select('Vinger','fingering',current?.fingering??'', [['','Automatisch'],...NOTE_FINGERINGS]):`${input('Halve tonen omhoog','semitones',current?.bend?.semitones??1,0,12,.5)}${check('Terugbuigen','release',current?.bend?.release??false)}`;
    const choice=await compositionInput({title:names[kind],body:`<div data-composition-dialog="${kind}">${body}</div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind});
    if(choice?.result==='apply')patchSelectedNotes(kind==='bend'?{bend:{semitones:Number(choice.fields.get('semitones')),release:choice.fields.get('release')==='on'},whammy:null}:{[kind]:choice.fields.get(kind)||null});return;
  }
  if(['tremolo','whammy','grace','hairpin'].includes(kind)){await compositionExpressionDialog(kind);return;}
  const labels={'accent':'Accent','staccato':'Staccato','tenuto':'Tenuto','let-ring':'Laat uitklinken','vibrato':'Vibrato','tremolo':'Tremolo','dead-note':'Dode noot','muted':'Gedempt','palm-mute':'Palm mute','release':'Terugbuigen','slide':'Slide','hammer-on':'Hammer-on','pull-off':'Pull-off','natural-harmonic':'Natuurlijke flageolet','pinch-harmonic':'Pinch harmonic','tap':'Tapping','slap':'Slap','pop':'Pop'};

  Object.assign(labels,NOTE_EXPRESSION_LABELS.dynamic,NOTE_EXPRESSION_LABELS.articulations,NOTE_EXPRESSION_LABELS.techniques,NOTE_EXPRESSION_LABELS.ornaments);
  const markField=kind==='articulation'?'articulations':kind==='ornament'?'ornaments':'techniques';
  const rows=kind==='dynamic'?NOTE_DYNAMICS:kind==='articulation'?NOTE_ARTICULATIONS:kind==='ornament'?NOTE_ORNAMENTS:NOTE_TECHNIQUES.filter(value=>value!=='tremolo');
  const notes=selectedNotes();
  const body=`<div class="expression-choices">${rows.map(value=>`<button type="button" class="button expression-choice" data-expression-value="${value}" aria-pressed="${kind==='dynamic'?notes.every(note=>note.expression?.dynamic===value):notes.every(note=>expressionMarkActive(note.expression,markField,value))}" title="${labels[value]||value}" aria-label="${labels[value]||value}"><strong>${expressionIcon(kind,value)}</strong><small>${escape(labels[value]||value)}</small></button>`).join('')}${kind==='technique'?`<button type="button" class="button expression-choice" data-expression-bend title="Verbuigen"><strong>${uiIcon('bend')}</strong><small>Snaarbuiging</small></button>`:''}</div>`;
  const choice=await compositionInput({title:kind==='dynamic'?'Dynamiek':kind==='articulation'?'Articulatie':kind==='ornament'?'Versieringen':'Gitaartechnieken',body,buttons:[['cancel','Sluiten']]},
    {kind,setup:form=>bindCompositionChoice(form,'[data-expression-value],[data-expression-bend]',button=>button.dataset.expressionValue??'bend-settings')});
  if(!choice?.result.startsWith('choice:'))return;
  const value=choice.result.slice(7);
  if(value==='bend-settings'){await noteChoices('bend');return;}
  if(kind==='dynamic'){patchSelectedNotes({dynamic:value});return;}
  const remove=notes.every(note=>expressionMarkActive(note.expression,markField,value));
  let overrides=state.settings.expressionOverrides||[];
  for(const note of notes)overrides=updateNoteExpressionOverrides(note.pitchEditIds||[note.editId],overrides,{[markField]:expressionMarkValues(note.expression,markField,value,remove)});
  setOptions({expressionOverrides:overrides});
}
function bindCompositionChoice(form,selector,valueOf){
  for(const button of form.querySelectorAll(selector))button.addEventListener('click',()=>{
    const result='choice:'+valueOf(button);
    if(form.dataset.form==='composition-inline')closeCompositionInput({result},{restoreFocus:false});
    else form.closest('dialog')?.close(result);
  });
}
function markMeasures(field,value){
  if(!state.activeSelection)return;const {first,last}=selectionSummary(),items=[...(state.settings.measureOverrides||[])];
  const target=['repeatEnd','toCoda','endBarline'].includes(field)?last:first,all=field==='breakMark'||field==='volta';
  const indices=field==='text'&&state.activeSelection.kind==='text'?state.activeSelection.textMeasures:all?Array.from({length:last-first+1},(_,index)=>first+index):[target];
  const grid=state.edited.score.measures;
  const mark=value??(field==='repeatEnd'?(grid[target].repeatEnd?0:2):!indices.every(index=>Boolean(grid[index][field])));
  for(const index of indices){
    const old=items.find(row=>row.measure===index)||{measure:index};const next={...old,[field]:mark};
    const at=items.findIndex(row=>row.measure===index);if(at>=0)items[at]=next;else items.push(next);
  }
  const changed=new Set(indices);
  setOptions({measureOverrides:items,
    ...(field==='text'?{annotations:state.settings.annotations.filter(row=>!changed.has(row.measure))}:{}),
    ...(field==='sectionName'?{sections:state.settings.sections.filter(row=>!changed.has(row.measure))}:{})});
}
async function editMeasureField(field){
  if(!state.activeSelection)return;
  const {first,last}=selectionSummary(),grid=state.edited.score.measures,bar=grid[field==='endBarline'?last:first];
  const names={sectionLetter:'Sectieletter',sectionName:'Sectienaam',text:'Tekst bij de maat',endBarline:'Maatstreep aan het einde',volta:'Alternatieve eindes'};
  const controls=field==='endBarline'?select('Maatstreep','endBarline',bar.finalBarline?'final':bar.endBarline||'single',[['single','Enkele streep'],['double','Dubbele streep'],['none','Open · zonder streep'],['final','Slotstreep']]):
    field==='volta'?field('Ronden voor dit einde','volta',Array.isArray(bar.volta)?bar.volta.join(','):bar.volta??'','text','maxlength="48" placeholder="Bijvoorbeeld 1, 3"'):
    fieldInput(names[field],'value',measureText(bar,field),field==='sectionLetter'?12:120);
  const buttons=[['cancel','Annuleren'],...(field==='volta'?[['clear','Einde wissen']]:[]),['apply','Toepassen',true]];
  const result=await compositionInput({title:names[field],body:`<div data-composition-dialog="${field}">${controls}</div>`,buttons},{kind:field});
  if(result?.result==='clear'){markMeasures(field,[]);return;}
  if(result?.result==='apply'){
    const raw=String(result.fields.get(field==='endBarline'||field==='volta'?field:'value')??'');
    markMeasures(field,field==='volta'?parseAlternateEndings(raw):raw);
  }
}
function fieldInput(label,name,value,max){return field(label,name,value,'text',`maxlength="${max}"`);}
function parseAlternateEndings(raw){
  if(!raw.trim()||raw.trim()==='0')return [];
  const values=raw.split(',').map(value=>/^\s*\d+\s*$/.test(value)?Number(value):NaN);
  if(values.some(value=>!Number.isInteger(value)||value<1||value>16))throw new Error('Gebruik slotnummers van 1 tot en met 16, gescheiden door komma’s.');
  return [...new Set(values)].sort((a,b)=>a-b);
}
function insertSelectedMeasure({before=false}={}){
  if(!hasPart())return;
  const {first,last}=selectionSummary();
  if(before&&first===null)return;
  const basis=compositionBasis(),model=builderFromScore(basis,state.partId);
  const neighbor=before?first:(last??state.measure);
  const index=before?neighbor:neighbor+1,meter=model.bars[neighbor].meter;
  const bar={meter,chords:[{symbol:'N.C.',duration:[meter[0]*4,meter[1]],sourcePlaceholder:true}]};
  const material=composerMaterial(initializeComposer(insertBuilderBar(model,index,bar),{fromWorkspace:true,basis}));
  commitComposition(material.score,material.settings,material.practice,'Maat aan alle partijen toevoegen',{partStates:material.partStates});
  useSelection({kind:'measure',first:index,last:index,anchor:index},{inspector:'measure',scroll:true});
}
async function editSelectedMeter(){
  const {first,last}=selectionSummary();if(first===null)return;
  const bar=state.edited.score.measures[first];
  const body=`<div data-composition-dialog="meter"><div class="fields">${input('Tellen','meterNumerator',bar.numerator,1,32)}${select('Telwaarde','meterDenominator',bar.denominator,[1,2,4,8,16,32,64])}</div>${select('Verdeling','strategy','scale',[['scale','Duur in verhouding aanpassen'],['repartition','Akkoordwaarden opnieuw verdelen']])}</div>`;
  const range=measureRangeLabel(first,last).toLowerCase();
  const choice=await compositionInput({title:`Maatsoort · ${range}`,body,buttons:[['cancel','Annuleren'],['apply',`Toepassen op ${range}`,true]]},{kind:'meter'});
  if(choice?.result!=='apply')return;
  const meter=['meterNumerator','meterDenominator'].map(name=>Number(choice.fields.get(name)));
  const grid=state.edited.score.measures;
  if(grid.slice(first,last+1).every(row=>row.numerator===meter[0]&&row.denominator===meter[1]))return;
  const basis=compositionBasis(),model=builderFromScore(basis,state.partId),indices=Array.from({length:last-first+1},(_,index)=>first+index);
  const updated=changeMeter(model,meter,{strategy:choice.fields.get('strategy'),barIndices:indices});
  const material=composerMaterial(initializeComposer(updated,{fromWorkspace:true,basis}));
  const label=`Maatsoort ${bar.numerator}/${bar.denominator} → ${meter.join('/')} · ${range}`;
  commitComposition(material.score,material.settings,material.practice,label,{partStates:material.partStates});
  scrollToMeasure(first);
  notify(label,false,{actions:[['undo','Ongedaan maken']]});
}
async function composeTempoForm(kind){
  const countIn=kind==='count-in',percent=kind==='tempo-percent',index=state.activeSelection?.first;
  if(!countIn&&!percent&&index===undefined)return;
  const points=authoredTempoRows(),previous=points.find(row=>row.measure===index+1);
  const initial=countIn?state.practice.countInBars??0:percent?state.practice.tempoPercent??100:tempoAt(scoreTempoPoints(state.edited.score),state.edited.score.measures[index].start);
  const controls=countIn?input('Maten vooraf aftellen','countInBars',initial,0,4):percent?input('Speelsnelheid (%)','tempoPercent',initial,20,200,'any'):
    input('Tempo (BPM)','bpm',previous?.bpm??Number(initial.toFixed(3)),15,1000,'any')+
    select('Overgang','transition',kind==='tempo-ramp'?'linear':previous?.transition??'step',[['step','Abrupt'],['linear','Geleidelijk naar dit tempo']]);
  const title=countIn?'Vooraf aftellen':percent?'Oefensnelheid':`Tempo bij maat ${measureLabel(index)}`;
  const choice=await compositionInput({title,body:`<div data-composition-dialog="${kind}">${controls}</div>`,buttons:[['cancel','Annuleren'],['apply','Toepassen',true]]},{kind});
  if(choice?.result!=='apply')return;
  const data=choice.fields;
  if(percent){await actions('tempo-percent:'+data.get('tempoPercent'));return;}
  if(countIn){
    state.practice.countInBars=Number(data.get('countInBars'));delete practiceDraft.countInBars;
    editHistory?.commit(workspaceSnapshot(),{label:'Aftellen wijzigen'});setDirty(true);render();return;
  }
  const transition=data.get('transition'),bpm=Number(data.get('bpm')),point={measure:index+1,bpm};
  if(transition==='linear'){
    point.transition=transition;
    if(previous?.bpm===bpm&&previous.beforeBpm!==undefined)point.beforeBpm=previous.beforeBpm;
  }
  const validated=validateTempoRows([...points.filter(row=>row.measure!==point.measure),point],state.edited.score.measures.length);
  if(!validated.valid)throw Error(validated.errors.map(row=>row.message).join(' '));
  state.practice.tempoEdits=[];delete practiceDraft.tempoEdits;
  setOptions({tempoOverrides:validated.rows});
}
async function deleteSelectedMeasures(){
  if(!state.activeSelection)return;const {first,last}=selectionSummary();if(last-first+1>=state.edited.score.measures.length)return;
  const basis=compositionBasis(),model=builderFromScore(basis,state.partId);let changed=model;for(let index=last;index>=first;index--)changed=removeBuilderBar(changed,index);
  const b=initializeComposer(changed,{fromWorkspace:true,basis}),material=composerMaterial(b);commitComposition(material.score,material.settings,material.practice,'Maten verwijderen',{partStates:material.partStates});
  const index=Math.min(first,state.edited.score.measures.length-1);
  useSelection({kind:'measure',first:index,last:index,anchor:index},{inspector:'measure'});
}
async function chordBuilderTool(){
  const selected=state.edited.part.chords.filter(c=>state.selection.includes(c.beat));if(!selected.length)return;
  const first=parseChord(selected[0].symbol),roots=keys;
  const result=await dialog({title:'Akkoorden opbouwen',body:`<p>${selected.length} geselecteerde ${selected.length===1?'akkoord':'akkoorden'}</p>${select('Grondtoon','root',first?.name||'C',roots)}${select('Opbouw','quality','',CHORD_QUALITIES)}${select('Basnoot','bass','',[['','Grondtoon'],...roots])}`,buttons:[['cancel','Annuleren'],['apply','Akkoord toepassen',true]]});
  if(result?.result!=='apply')return;
  const symbol=buildChordSymbol(String(result.fields.get('root')),String(result.fields.get('quality')),String(result.fields.get('bass'))),ids=new Set(selected.map(c=>c.editId));
  const overrides=(state.settings.chordSymbolOverrides||[]).filter(row=>!ids.has(row.id));for(const c of selected)overrides.push({id:c.editId,symbol,transposition:state.edited.transposition});
  setOptions({chordSymbolOverrides:overrides,voicingOverrides:(state.settings.voicingOverrides||[]).filter(row=>!state.selection.includes(row.beat))});
}
async function theoryTool(kind){
  const {key}=measureTonalities(state.edited.score,state.edited.part)[state.measure];
  const waiting=dialog({title:kind==='scales'?'Toonladders en akkoordtonen':'Modulatie',body:`${keySelect('Grondtoon','root',key||state.settings.targetKey,keys)}${kind==='scales'?select('Toonladder','scale','major',[['major','Majeur'],['minor','Natuurlijk mineur'],['dorian','Dorisch'],['mixolydian','Mixolydisch'],['blues','Blues'],['pentatonic','Majeur pentatonisch']]):keySelect('Naar toonsoort','target','G',keys)}<div id="theory-result" role="status"></div>`,buttons:[['cancel','Gereed']]});
  const modal=document.querySelector('dialog.modal:last-of-type'),target=modal.querySelector('#theory-result');
  const refresh=()=>{const root=modal.querySelector('[name="root"]').value;if(kind==='scales'){const notes=scaleNotes(root,modal.querySelector('[name="scale"]').value);target.innerHTML=`<div class="theory-notes">${notes.map(n=>`<span><strong>${escape(n.name)}</strong><small>${n.degree}</small></span>`).join('')}</div>`;}else{const pivot=modulationPivots(root,modal.querySelector('[name="target"]').value);target.innerHTML=`<h3>Gemeenschappelijke tonen</h3><p>${escape(pivot.commonNotes.join(' · ')||'Geen')}</p><h3>Gemeenschappelijke akkoorden</h3><div class="theory-notes">${pivot.pivotChords.map(name=>`<span><strong>${escape(name)}</strong></span>`).join('')||'<p>Geen diatonisch drieklankakkoord gemeenschappelijk.</p>'}</div>`;}};
  for(const control of modal.querySelectorAll('select'))control.addEventListener('change',refresh);refresh();await waiting;
}

function gripPosition(frets){const held=frets.filter(fret=>Number.isInteger(fret)&&fret>0);return held.length?`Fret ${Math.min(...held)}${Math.max(...held)!==Math.min(...held)?'–'+Math.max(...held):''}`:'Open snaren';}
async function smartChords(){
  const selected=state.edited.part.chords.filter(c=>state.selection.includes(c.beat));if(!selected.length)return;
  let suggestions=[],active=0;
  const waiting=dialog({title:'Slimme akkoorden',body:`<div class="smart-options"><label class="field"><span>Akkoord</span><select id="smart-chord-index">${selected.map((c,i)=>`<option value="${i}">${escape(c.symbol)} · maat ${measureAt(c.beat)+1}</option>`).join('')}</select></label>${['original','melody'].includes(state.settings.mode)?select('Uitvoering','smartMode','combined',[['combined','Melodie met akkoordbegeleiding'],['accompaniment','Alleen akkoordbegeleiding']]):''}${select('Greepvorm','smartFamily',state.settings.family,families)}${select('Basnoot','smartBass','root',[['root','Grondtoon als bas'],['any','Alle theoretisch passende omkeringen']])}${check('Alle akkoordtonen aanwezig','smartStrict',false)}</div><div id="smart-status" role="status"></div><div id="smart-grips" class="smart-grips"></div>`,buttons:[['cancel','Sluiten'],['all','Beste grepen op hele selectie',true]]});
  const modal=document.querySelector('dialog.modal:last-of-type'),status=modal.querySelector('#smart-status'),grips=modal.querySelector('#smart-grips');
  const config=()=>({playMode:modal.querySelector('[name="smartMode"]')?.value||state.settings.mode,family:modal.querySelector('[name="smartFamily"]').value,bassMode:modal.querySelector('[name="smartBass"]').value,strictTones:modal.querySelector('[name="smartStrict"]').checked,tuning:state.edited.part.tuning,capo:state.settings.capo,neckPosition:state.settings.neckPosition});
  const at=(chord,previous)=>{const index=state.edited.part.chords.indexOf(chord),prior=state.edited.part.chords[index-1],next=state.edited.part.chords[index+1];return suggestVoicings({...config(),symbol:chord.symbol,previous:previous||state.edited.part.notes.filter(n=>n.role==='accompaniment'&&prior&&Math.abs(n.beat-prior.beat)<.0001),following:state.edited.part.notes.filter(n=>n.role==='accompaniment'&&next&&Math.abs(n.beat-next.beat)<.0001)});};
  const apply=(rows)=>{const beats=new Set(rows.map(row=>row.beat)),overrides=(state.settings.voicingOverrides||[]).filter(row=>!beats.has(row.beat)).concat(rows);setOptions({mode:config().playMode,voicingOverrides:overrides,harmonyOverrides:updateChordPreferences(state.settings.harmonyOverrides,[...beats],{inversions:config().bassMode==='any'})});};
  const refresh=async()=>{active=Number(modal.querySelector('#smart-chord-index').value);status.textContent='Grepen berekenen…';await new Promise(resolve=>requestAnimationFrame(resolve));try{suggestions=at(selected[active]);grips.innerHTML=suggestions.map((option,i)=>`<button type="button" class="smart-grip" data-smart-voicing="${i}" aria-label="${escape(option.symbol)} met ${option.bass} als bas, ${gripPosition(option.frets)}">${chordGripPreview({symbol:option.symbol,notes:option.notes.map(n=>({...n,string:n.str,role:'accompaniment'})),tuning:state.edited.part.tuning,capo:state.settings.capo,compact:true})}<span>${escape(option.bass)} als bas · ${gripPosition(option.frets)}</span>${option.missingTones.length?`<small>Weggelaten: ${escape(option.missingTones.join(' · '))}</small>`:''}</button>`).join('');status.textContent=suggestions.length?'Dezelfde akkoordnaam, verschillende speelbare grepen.': 'Geen greep met deze combinatie. Kies een andere greepvorm of sta omkeringen toe.';for(const button of grips.querySelectorAll('[data-smart-voicing]'))button.addEventListener('click',()=>{const choice=suggestions[Number(button.dataset.smartVoicing)];try{apply([{beat:selected[active].beat,frets:choice.frets}]);modal.close('chosen');}catch(error){status.textContent=error.message;}});}catch(error){status.textContent=error.message;}};
  for(const control of modal.querySelectorAll('select,input'))control.addEventListener('change',refresh);await refresh();const choice=await waiting;
  if(choice?.result==='all'){let previous=null,rows=[];for(const chord of selected){const option=at(chord,previous)[0];if(!option)throw Error(`Geen passende greep voor ${chord.symbol}. De bestaande grepen blijven behouden.`);rows.push({beat:chord.beat,frets:option.frets});previous=option.notes;}apply(rows);}
}
function commitTempoControl(control){
  const form=control.form;if(!form?.reportValidity())return;
  if(control.hasAttribute('data-tempo-field')){
    const previous=authoredTempoRows();
    const rows=[...form.querySelectorAll('[data-tempo-row]')].map((row,index)=>{const point={measure:Number(row.querySelector('[data-tempo-field="measure"]').value),bpm:Number(row.querySelector('[data-tempo-field="bpm"]').value),...(row.querySelector('[data-tempo-field="transition"]').value==='linear'?{transition:'linear'}:{})};const old=previous[index];if(old?.beforeBpm!==undefined&&old.measure===point.measure&&old.bpm===point.bpm&&old.transition===point.transition)point.beforeBpm=old.beforeBpm;return point;});
    const checked=validateTempoRows(rows,state.edited.score.measures.length);const error=$('#tempo-error');if(!checked.valid){if(error)error.textContent=checked.errors.map(e=>e.message||e).join(' ');return;}state.practice.tempoEdits=[];delete practiceDraft.tempoEdits;stopPractice();setOptions({tempoOverrides:rows},{preservePanel:true});return;
  }
  const name=control.name;if(!name)return;
  if(name==='mode'){changePracticeMode(control.value);return;}
  if(name==='click'){applyMetronome(control.checked);return;}
  if(name==='bpm'){const value=Number(control.value);state.practice.followTempo=true;state.practice.bpm=value;delete practiceDraft.bpm;setOptions({tempo:value,...(state.settings.tempoOverrides?.some(row=>row.measure===1)?{tempoOverrides:state.settings.tempoOverrides.map(row=>row.measure===1?{...row,bpm:value}:row)}:{})},{preservePanel:true});return;}
  const value=control.type==='checkbox'?control.checked:Number(control.value);
  const previous=state.practice[name]??(name==='clickOffsetMs'?CLICK_OFFSET_MS.default:undefined);
  if(previous===value)return;
  state.practice[name]=value;if(name==='bpm')state.practice.followTempo=false;delete practiceDraft[name];
  if(name==='followTempo'&&value){state.practice.bpm=state.edited.score.tempo;delete practiceDraft.bpm;}
  stopPractice();
  editHistory?.commit(workspaceSnapshot(),{label:name==='clickOffsetMs'?'Metronoom afstellen':'Tempo wijzigen'});setDirty(true);render();
}
function tempoPanel(){
  const p=practiceFields(),points=authoredTempoRows(),bar=state.edited.score.measures[state.activeSelection?.first??state.measure]||state.edited.score.measures[0],percent=p.tempoPercent??100;
  const clickAdjust=`<details class="metronome-options"><summary>Metronoom afstellen</summary><div class="metronome-offset">${input('Klikcorrectie (ms)','clickOffsetMs',p.clickOffsetMs??CLICK_OFFSET_MS.default,CLICK_OFFSET_MS.min,CLICK_OFFSET_MS.max)}${iconAction('click-alignment-reset','Klikcorrectie herstellen naar 0 ms','undo')}</div><p class="hint">− eerder · + later</p><div class="fields">${input('Tellen','metronomeNumerator',p.metronomeNumerator??bar.numerator,1,32)}${select('Telwaarde','metronomeDenominator',p.metronomeDenominator??bar.denominator,[1,2,4,8,16,32,64])}</div></details>`;
  const transitions=points.map((row,i)=>{
    const mode=row.transition==='linear'?'linear':'step';
    return `<div data-tempo-row="${i}" class="tempo-edit-row"><label class="field"><span>Maat</span><input type="number" value="${row.measure}" min="1" max="${state.edited.score.measures.length}" data-tempo-field="measure" required></label><label class="field"><span>BPM</span><input type="number" value="${row.bpm}" min="15" max="1000" step="any" data-tempo-field="bpm" required></label><div class="tempo-transition" role="group" aria-label="Tempo-overgang"><input type="hidden" data-tempo-field="transition" value="${mode}">${iconAction(`tempo-transition:${i}:step`,'Abrupte tempo-overgang','tempo-step',`aria-pressed="${mode==='step'}"`)}${iconAction(`tempo-transition:${i}:linear`,'Geleidelijke tempo-overgang','tempo-ramp',`aria-pressed="${mode==='linear'}"`)}</div>${iconAction('tempo-remove:'+i,'Tempowissel verwijderen','close')}</div>`;
  }).join('');
  let hits=[];try{hits=readManualHits(p.manual||manualHitsFromGrid(beatGrid(bar).filter(row=>row.main).map(row=>row.offset),bar));}catch{}
  const rhythm=p.mode==='manual'?`<div class="beat-grid" role="group" aria-label="Aanslagen per tel">${beatGrid(bar).map(row=>`<button type="button" data-action="beat:${row.offset}" data-beat-offset="${row.offset}" aria-label="Aanslag op tel ${row.beat}${row.main?'':' en'}" aria-pressed="${hits.includes(row.offset)}" class="button beat-cell ${row.main?'main-beat':''}">${row.label}</button>`).join('')}</div>`:'';
  return `<form data-form="tempo-settings"><div class="tempo-basics">${input('Geschreven begintempo (BPM)','bpm',state.edited.score.tempo,15,1000,'any')}${clickAdjust}
    <div class="c-practice-mode">${select('Oefen met','mode',p.mode,[['score','Muziek'],['metronome','Alleen metronoom'],['manual','Eigen ritme']])}${rhythm}</div></div>
    <section class="inspector-section tempo-changes"><div id="tempo-line-view">${tempoLine({score:state.edited.score,points:state.settings.tempoOverrides?[]:points,authoredMeasures:state.settings.tempoOverrides?.map(row=>row.measure)||[],firstMeasure:p.firstMeasure,lastMeasure:p.lastMeasure,bpm:p.followTempo===false?p.bpm:undefined,tempoPercent:percent,selectedMeasure:state.tempoCursor??state.measure+1})}</div><div class="tempo-edit-controls">${action('tempo-add','Tempowissel','','plus')}<div class="tempo-rows">${transitions}</div><p id="tempo-error" role="status"></p></div></section></form>`;
}
function workspaceInspector(key=state.inspector,tab=state.ribbonTab){
  const title=key==='guitar'?ribbonNames.chords:key==='measure'?ribbonNames[tab]:ribbonNames[key]??(key==='walkdowns'?'Walkdowns':key==='source'?'Bron en controle':'Uitvoerbestanden');
  if(key==='view')return '';
  const body=key==='files'?'':key==='tempo'?tempoPanel():key==='layout'?layoutInspector():key==='source'?sourcePanel():key==='export'?exportPanel({formats:false}):key==='walkdowns'?walkdownPanel():key==='measure'?compositionInspector():editPanel();
  return `<div class="inspector-heading" data-tool="${key}"><h2>${title}</h2>${toolPaneActions()}</div><div class="inspector-body">${body}</div>`;
}

function openingTempo(practice) {
  const measure=Number(practice.firstMeasure)||1;
  const score=state.edited.score,beat=score.measures[measure-1]?.start??0;
  const override=state.practice.tempoEdits?.find(point=>point.measure===measure);
  return override?.bpm??(state.practice.followTempo===false?Number(practice.bpm):tempoAt(scoreTempoPoints(score),beat));
}
const effectiveOpeningTempo=practice=>Number((openingTempo(practice)*(practice.tempoPercent??100)/100).toFixed(2));

function practiceDestination() {
  const practice=state.practice;
  const item=state.loopLocked||practice.mode==='manual'?null:playbackSelectionRange();
  const first=practice.firstMeasure-1,last=practice.lastMeasure-1;
  const label=measureRangeLabel(first,last).toLowerCase();
  const loops=item?.automaticLoop&&!practice.loopCountSet&&practice.loops===1?null:practice.loops;
  if(item?.tail){
    const bar=state.edited.score.measures[first];
    const beat=Number((1+(item.start-bar.start)*bar.denominator/4).toFixed(2));
    return {item,loops,title:`Speel vanaf maat ${measureLabel(first)}`,scope:`Vanaf maat ${measureLabel(first)}${beat===1?'':` · tel ${beat}`}`};
  }
  if(state.loopLocked||state.activeSelection){
    const willRepeat=loops===null||loops>1;
    return {item,loops,title:`${willRepeat?'Herhaal':'Speel'} ${label}`,scope:state.loopLocked?`${label[0].toUpperCase()+label.slice(1)} vast`:selectionSummary().label};
  }
  const all=state.score.parts.length>1;
  return {item,loops,title:loops===null||loops>1?`Herhaal ${all?'stuk':'partij'}`:`Speel ${all?'stuk':'partij'}`,scope:all?'Hele stuk':'Hele partij'};
}

function statusPracticeMic(){
  return state.practiceMicStatus||(captureMic?'Klaar om mee te luisteren.':'Microfoon uit.');
}

function setPracticeMicStatus(text){
  state.practiceMicStatus=text;
  const status=$('#practice-microphone-status');
  if(status)status.textContent=statusPracticeMic();
  const checkbox=$('#practice-form [name="listen"]');
  if(checkbox){checkbox.checked=captureMic;checkbox.disabled=state.playing;}
  d5Practice.syncMic();
}

function currentPlayTitle(){
  if(player.paused)return playbackFrame?`Verder · maat ${measureLabel(playbackFrame.measure-1)}`:'Verder spelen';
  if(state.playLoading)return 'Bezig met starten…';
  return state.playing?'Aan het spelen':practiceDestination().title;
}

function transportView() {
  const p=practiceFields(),target=practiceDestination(),title=currentPlayTitle();
  const range=state.playing&&state.playRange?state.playRange:target.scope;
  const repetitions=target.loops===null?'∞':target.loops+'×';
  return `<div class="transport-controls">
    <button id="transport-play" type="button" class="button primary" data-action="transport-play" ${state.playing&&!player.paused?'disabled':''}>${uiIcon('play')}<span>${escape(title)}</span></button>
    ${iconAction('practice-pause','Pauzeren','pause',`id="transport-pause" ${state.playing&&!state.playLoading&&!player.paused?'':'disabled'}`)}
    ${iconAction('practice-stop','Afspelen stoppen','stop',`id="transport-stop" ${state.playing?'':'disabled'}`)}
  </div><span class="transport-range">${escape(range)}</span>
  <span class="c-transport-summary">${p.tempoPercent??100}% · ${effectiveOpeningTempo(p)} BPM · ${escape(repetitions)}</span>
  <div class="transport-beat-controls">
    <span class="transport-beats" id="transport-beats" aria-hidden="true"></span>
    <span id="transport-countdown" aria-label="Resterende tellen" hidden>${uiIcon('countdown')}<b></b></span>
  </div><span id="transport-position" role="status">${escape(state.playPosition||'Klaar om te spelen')}</span>
  <div class="transport-actions">
    <button type="button" class="button" data-action="mixer-toggle" aria-expanded="${state.mixerOpen}" aria-controls="practice-mixer">${uiIcon('instrument-library')} Mixer</button>
    <button type="button" class="button" data-action="ribbon:practice" aria-expanded="${state.practicePanelOpen}" aria-controls="transport-practice-panel">${uiIcon('settings')} Oefeninstellingen</button>
  </div>`;
}

function syncPauseControl() {
  if(!hasPart())return;
  const paused=player.paused,label=paused?'Verder spelen':'Pauzeren';
  const play=$('#transport-play');
  if(play){play.disabled=state.playing&&!paused;play.lastElementChild.textContent=currentPlayTitle();}
  for(const control of document.querySelectorAll('[data-action="practice-pause"]')){
    control.disabled=!state.playing||state.playLoading||paused;
    control.title=label;
    control.setAttribute('aria-label',label);
    control.innerHTML=uiIcon(paused?'play':'pause');
  }
}

function paintBeatPulse(frame=playbackBeatFrame) {
  const countdown=$('#transport-countdown');
  if(countdown){
    const left=frame?.metronome?.remainingPulses??frame?.remainingPulses;
    countdown.hidden=!(left>0);
    if(left>0&&countdown.lastElementChild.textContent!==String(left))countdown.lastElementChild.textContent=left;
  }
  const indicator=$('#transport-beats');
  if(!indicator)return;
  const pulse=state.practice.click||frame?.metronome?.countIn?frame?.metronome:null;
  const measure=state.edited.score.measures[(frame?.measure??state.practice.firstMeasure)-1];
  const count=pulse?.pulseCount??state.practice.metronomeNumerator??measure?.numerator??4;
  const show=Boolean(frame&&(frame.countIn||pulse));
  indicator.hidden=!show;
  if(!show)return;
  const dots=count<=12?count:1;
  if(indicator.childElementCount!==dots){
    indicator.replaceChildren(...Array.from({length:dots},()=>document.createElement('i')));
  }
  const current=pulse?Math.min(dots,pulse.pulse)-1:-1;
  const flash=pulse?.pulsePhase<.15;
  const key=`${dots}:${current}:${flash}`;
  if(indicator.dataset.pulseKey===key)return;
  indicator.dataset.pulseKey=key;
  for(const [index,dot] of Array.from(indicator.children).entries()){
    dot.toggleAttribute('data-current',index===current);
    dot.toggleAttribute('data-click',flash&&index===current);
  }
}

function applyMetronome(enabled) {
  const changed=state.practice.click!==enabled;
  state.practice.click=enabled;
  delete practiceDraft.click;
  player.changeMetronome(enabled);
  for(const control of document.querySelectorAll('#practice-form [name="click"],[data-form="tempo-settings"] [name="click"]')){
    control.checked=enabled;
    control.defaultChecked=enabled;
  }
  for(const button of document.querySelectorAll('[data-action="tempo-click"]'))button.setAttribute('aria-pressed',String(enabled));
  paintBeatPulse();
  if(changed){
    editHistory?.commit(workspaceSnapshot(),{label:'Metronoom wijzigen'});
    setDirty(true);
    updateWorkspaceHeader();
    syncHistoryControls();
    docking.rendered();
  }
}

const revealChordSystem=createChordScoreFocus();
function d5ChordSystem(){
  if(activeD5Station()!=='chords')return undefined;
  const index=$('#d5-workspace-content > [data-score-measure]')?.dataset.scoreMeasure;
  return index===undefined?undefined:soloSystems[Number(index)];
}

function scoreZoomControls() {
  return `<div class="score-zoom-controls" role="group" aria-label="Zoom">
    ${iconAction('zoom-out','Uitzoomen','zoom-out')}
    <select id="zoom" aria-label="Zoom">${zoomOptions().map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select>
    ${iconAction('zoom-in','Inzoomen','zoom-in')}
    ${iconAction('zoom-fit','Paginabreedte','zoom-fit')}
  </div>`;
}

function zoomOptions() {
  return typeof state.zoom==='number' ? [...ZOOM_PRESETS, [state.zoom,`Aangepast · ${Math.round(state.zoom*100)} %`]] : ZOOM_PRESETS;
}

function syncZoomControls() {
  for(const control of document.querySelectorAll('#zoom,[name="ribbonZoom"]')){
    const key=String(state.zoom);
    if(typeof state.zoom==='number'&&!Array.from(control.options).some(option=>option.value===key)){
      while(control.options.length>ZOOM_PRESETS.length)control.remove(ZOOM_PRESETS.length);
      control.add(new Option(zoomOptions().at(-1)[1],key));
    }else if(typeof state.zoom!=='number'&&control.options.length>ZOOM_PRESETS.length)control.remove(ZOOM_PRESETS.length);
    control.value=key;
  }
}

function currentZoomView() {
  return $('#ensemble-view:not([hidden])')??$('#paper-view:not([hidden])');
}

function setSheetZoom(value,view=currentZoomView(),point) {
  if(!view||view.hidden)return;
  const rect=view.getBoundingClientRect();
  const anchor=point??{x:rect.left+view.clientWidth/2,y:rect.top+view.clientHeight/2};
  const surface=view.querySelector(view.id==='ensemble-view'?'#ensemble-sheet':'#sheet');
  zoomAtPoint(view,anchor,view.id==='ensemble-view'?'.ensemble-system':'.paper',()=>{
    state.zoom=value;
    zoom();
  },typeof value==='number'?surface:null);
  if(typeof value!=='number'&&surface)for(const property of ['paddingLeft','paddingTop','paddingRight','paddingBottom'])surface.style[property]='';
  syncPageNumber($('#paper-view'));
  syncD5NoteTools();
}

function zoomBy(view,point,delta) {
  const item=view.querySelector(view.id==='ensemble-view'?'.ensemble-stack':'.paper');
  if(!item)return;
  setSheetZoom(wheelScale(Number(item.style.zoom||1),delta),view,point);
}

function zoom() {
  const area = $('#paper-view');
  if (!area) return;
  if(!area.hidden){
    const padding=getComputedStyle(area);
    $('#sheet')?.style.setProperty('--zoom-content-width',Math.max(0,area.clientWidth-parseFloat(padding.paddingLeft)-parseFloat(padding.paddingRight))+'px');
  }
  const chordLimit=state.zoom==='fit'?chordSystemZoomLimit(area,d5ChordSystem()):Infinity;
  for (const page of area.querySelectorAll('.paper')) {
    const width = parseInt(page.style.getPropertyValue('--paper-width'));
    const height=parseInt(page.style.getPropertyValue('--paper-height'));
    const value=paperScale(state.zoom,area,{width,height},chordLimit);
    if(Math.abs(Number(page.style.zoom||1)-value)>.00005)page.style.zoom=String(value);
  }
  const ensemble=$('#ensemble-view');
  const stack=ensemble?.querySelector('.ensemble-stack');
  if(stack){
    const height=stack.querySelector('.ensemble-system')?.offsetHeight||1;
    const width=renderedEnsemble?.width||ensemble.clientWidth;
    stack.style.width=width+'px';
    stack.style.zoom=String(ensembleScale(state.zoom,ensemble.clientHeight,height));
  }
  syncZoomControls();
}

function highlight() {
  const sheet=$('#sheet');if(!sheet)return;
  const item=state.sheetItem,itemNotes=new Set(state.noteSelection?.length?state.noteSelection:item?.kind==='note'?selectedSheetItem()?.pitchEditIds??[item.id]:[]);
  const selectedChords=new Set(state.selection),symbols=new Map(state.edited.part.chords.map(chord=>[chord.beat,chord.symbol]));
  const chosen=state.activeSelection,range=state.inspector==='walkdowns'?state.walkdownSearch:null;
  sheet.classList.toggle('walkdown-focus',Boolean(range));
  for(const node of sheet.querySelectorAll('[data-chord-beat]')){
    const beat=Number(node.dataset.chordBeat),selected=selectedChords.has(beat),symbol=symbols.get(beat)||node.textContent;
    node.setAttribute('aria-pressed',String(selected));
    node.setAttribute('title',(selected?'Geselecteerd: ':'Selecteer akkoord ')+symbol+' · Shift voor meerdere akkoorden');
    node.toggleAttribute('data-grip-changed',Boolean(state.gripChanges?.includes(Number(node.dataset.chordBeat))));
  }
  for(const node of sheet.querySelectorAll('[data-note-id][role="button"]'))node.setAttribute('aria-pressed',String(itemNotes.has(node.dataset.noteId)));
  for(const node of sheet.querySelectorAll('[data-select-clef]'))node.setAttribute('aria-pressed',String(chosen?.kind==='clef'&&chosen.staff===Number(node.dataset.clefStaff)&&chosen.beat===Number(node.dataset.clefBeat)));
  const textMeasures=new Set(chosen?.textMeasures);
  for(const node of sheet.querySelectorAll('[data-select-text]'))node.setAttribute('aria-pressed',String(textMeasures.has(Number(node.dataset.selectText))));
  for(const node of sheet.querySelectorAll('.music-bar')){
    const index=Number(node.dataset.measureIndex);
    node.toggleAttribute('data-selected',Boolean(chosen&&!['note','chord','text','clef'].includes(chosen.kind)&&index>=chosen.first&&index<=chosen.last));
    node.toggleAttribute('data-walkdown-range',Boolean(range&&index>=range.first&&index<=range.last));
  }
  paintScoreAids(sheet);
  for(const node of sheet.querySelectorAll('.practice-tempo-mark'))node.remove();
  for(const point of state.practice.tempoEdits||[]){const node=sheet.querySelector(`.music-bar[data-measure-index="${point.measure-1}"] .bar-prelude`);if(node){const tag=document.createElement('span');tag.className='practice-tempo-mark';tag.textContent=`Oefentempo ♩=${point.bpm}`;node.append(tag);}}
  for(const node of sheet.querySelectorAll('[data-walkdown-possible]')){delete node.dataset.walkdownPossible;node.removeAttribute('title');}
  if(range)for(const candidate of scopedWalkdowns())for(const endpoint of [candidate.from,candidate.to]){const index=measureAt(endpoint.beat),node=sheet.querySelector(`.music-bar[data-measure-index="${index}"]`);if(node){node.dataset.walkdownPossible='';node.title='Hier is een walkdown mogelijk. Vergelijk de varianten in het paneel.';}}
}

function paintScoreAids(sheet){
  for(const node of sheet.querySelectorAll('.practice-loop-marker,.practice-results,.entry-keys'))node.remove();
  const p=practiceFields(),span=practiceSpan(p.firstMeasure,p.lastMeasure),loops=practiceDestination().loops;
  const unlimited=loops===null;
  const selectedLoop=span&&(state.loopLocked||unlimited||loops>1||state.practicePanelOpen&&state.activeSelection);
  const results=Map.groupBy(lastGrade?.results??[],row=>row.measure);
  for(const prelude of sheet.querySelectorAll('.music-bar>.bar-prelude')){
    const index=Number(prelude.parentElement.dataset.measureIndex),bar=state.edited.score.measures[index];
    if(selectedLoop&&index>=span[0]&&index<=span[1]){
      const marker=document.createElement('div');marker.className='practice-loop-marker';marker.dataset.screenOnly='';
      marker.toggleAttribute('data-start',index===span[0]);marker.toggleAttribute('data-end',index===span[1]);
      marker.textContent=index===span[1]?`×${unlimited?'∞':loops}`:'';
      marker.title='Oefenlus · '+measureRangeLabel(...span);prelude.append(marker);
    }
    const beats=results.get(index+1);
    if(beats?.length){
      const feedback=document.createElement('div');feedback.className='practice-results';feedback.dataset.screenOnly='';
      const show=Map.groupBy(beats,row=>row.beat);
      for(const group of show.values()){
        const graded=group.at(-1),beat=Math.round((graded.beat*(bar.denominator/4)+1)*100)/100;
        const [symbol,description]=graded.status==='uncertain'?['?','Onzeker']:graded.status==='different'?['≠','Andere tonen']:graded.status==='missed'?['×','Gemiste inzet']:
          graded.timingMs<=-55?['‹','Vroeg']:graded.timingMs>=55?['›','Laat']:['✓','Op tijd'];
        const tag=document.createElement('span');tag.className='practice-annotation';tag.textContent=`${beat}${symbol}`;
        tag.title=`${description} · tel ${beat}${graded.timingMs==null?'':' · '+graded.timingMs+' ms'}`;
        tag.setAttribute('aria-label',tag.title);feedback.append(tag);
      }
      prelude.append(feedback);
    }
  }
}

function syncPageNumber(view) {
  if (!view.isConnected || view.hidden) return;
  const pages = view.querySelectorAll('.paper');
  if (!pages.length) return;
  const top = view.getBoundingClientRect().top + 26;
  let first = 0, last = pages.length - 1;
  if (view.scrollTop > 0 && view.scrollHeight - view.clientHeight - view.scrollTop < 2) first = last;
  while (first < last) {
    const next = Math.ceil((first + last) / 2);
    if (pages[next].getBoundingClientRect().top <= top) first = next;
    else last = next-1;
  }
  state.page = first+1;
  $('#page-select').value = String(state.page);
  const ribbonPage=$('[name="ribbonPage"]');if(ribbonPage)ribbonPage.value=String(state.page);
}

function paperAnchor() {
  const view = $('#paper-view');
  if (!view?.scrollTop || view.hidden) return null;
  const visible = view.getBoundingClientRect();
  const current = view.querySelector(`.music-bar[data-measure-index="${state.measure}"]`);
  const selected = current?.getBoundingClientRect();
  if (selected && selected.top >= visible.top && selected.bottom <= visible.bottom) {
    return {measure:state.measure,offset:selected.top-visible.top};
  }
  const paper = view.querySelectorAll('.paper')[state.page-1];
  for (const mark of paper?.querySelectorAll('.music-bar') ?? []) {
    const row = mark.getBoundingClientRect();
    if (row.bottom > visible.top) return {measure:Number(mark.dataset.measureIndex),offset:row.top-visible.top};
  }
  return null;
}

function scrollToMeasure(index, offset) {
  const ensemble = $('#ensemble-view');
  if(ensemble && !ensemble.hidden){
    const position=renderedEnsemble?.report.ensureMeasure(index);
    if(!position) return;
    const system=position.closest('.ensemble-system');
    const visible = ensemble.getBoundingClientRect(), target = system.getBoundingClientRect();
    if(offset!=null || target.top<visible.top || target.top>=visible.bottom || target.bottom>visible.bottom&&target.height<visible.height)ensemble.scrollTop+=target.top-visible.top-(offset??8);
    const column=position.getBoundingClientRect();
    if(column.left<visible.left)ensemble.scrollLeft+=column.left-visible.left;
    else if(column.right>visible.left+ensemble.clientWidth)ensemble.scrollLeft+=Math.min(column.left-visible.left,column.right-visible.left-ensemble.clientWidth);
    return;
  }
  const view = $('#paper-view'), mark = $(`#sheet .music-bar[data-measure-index="${index}"]`);
  if (!view || !mark) return;
  const visible = view.getBoundingClientRect(), target = mark.getBoundingClientRect();
  if (offset != null || target.top < visible.top || target.bottom > visible.bottom) {
    view.scrollTop += target.top - visible.top - (offset ?? 28);
  }
  if(offset==null&&state.playing){
    if(target.left<visible.left)view.scrollLeft+=target.left-visible.left;
    else if(target.right>visible.left+view.clientWidth)view.scrollLeft+=Math.min(target.left-visible.left,target.right-visible.left-view.clientWidth);
  }
  syncPageNumber(view);
  refreshEditorPreview();
}

function openPaperPage(number) {
  const area = $('#paper-view'), page = area?.querySelectorAll('.paper')[number-1];
  if (!page) return;
  area.scrollTop += page.getBoundingClientRect().top - area.getBoundingClientRect().top - 12;
  syncPageNumber(area);
  refreshEditorPreview();
}

function inspectorDisclosures(panel){
  const counts=new Map();
  return new Map([...panel?.querySelectorAll('details')??[]].map(item=>{
    const name=item.querySelector(':scope > summary')?.textContent.trim()||'',index=counts.get(name)||0;counts.set(name,index+1);
    return [name+':'+index,item.open];
  }));
}

function restoreInspectorDisclosures(panel,values){
  const counts=new Map();
  for(const item of panel.querySelectorAll('details')){
    const name=item.querySelector(':scope > summary')?.textContent.trim()||'',index=counts.get(name)||0;counts.set(name,index+1);
    const key=name+':'+index;if(values.has(key))item.open=values.get(key);
  }
}

function renderEnsembleView(view) {
  const root=view.firstElementChild, {score,edited,settings,partStates}=state;
  const width=view.clientWidth,compact=compactEnsembleHeight(view.parentElement.clientHeight);
  if(renderedEnsemble?.root!==root || renderedEnsemble.score!==score || renderedEnsemble.edited!==edited || renderedEnsemble.settings!==settings || renderedEnsemble.partStates!==partStates || renderedEnsemble.analysis!==state.analysisVisible || renderedEnsemble.compact!==compact || renderedEnsemble.width!==width){
    const before=view.getBoundingClientRect(),position=[...root.querySelectorAll('.ensemble-system')].find(system=>system.getBoundingClientRect().bottom>before.top);
    const anchor=position?{measure:Number(position.dataset.ensembleFirst),offset:position.getBoundingClientRect().top-before.top}:null;
    renderedEnsemble?.report.destroy();
    renderedEnsemble=null;
    try{
      const tracks=arrangedPlaybackTracks().map(({arranged,settings})=>({score:arranged.score,settings:{...settings,projectGenre:projectGenre(state.score)},
        ...(state.analysisVisible?{analysisBands:scoreTheoryBands(arranged.score,edited.score.measures)}:{})}));
      const report=renderEnsembleSheet(root,{tracks,activePartId:state.partId,width,height:view.parentElement.clientHeight,initialMeasure:(playbackFrame?.measure??state.measure+1)-1,...(state.analysisVisible?{analysisBand:scoreTheoryBand}:{})});
      renderedEnsemble={root,score,edited,settings,partStates,compact,width,report,analysis:state.analysisVisible};
      if(anchor&&!playbackFrame)scrollToMeasure(anchor.measure,anchor.offset);
    }catch(error){root.textContent=`De partijen kunnen niet samen worden weergegeven. ${error.message}`;}
  }
  const report=renderedEnsemble?.report;
  $('#sheet-status').textContent=report?`${score.parts.length} partijen · ${report.measures} maten`:'Alle partijen';
  report?.setSelection(state.activeSelection,{noteIds:state.noteSelection,chordBeats:state.selection});
}

function clearPlaybackFrame() {
  playbackFrame=null;
  playbackBeatFrame=null;
  playbackPlan=null;
  d5Practice.syncFrame(null);
  playbackCursor.clear();
  practiceLookahead.clear();
  updatePracticeWorkspace();
  if(hasPart())paintBeatPulse();
}

function updatePracticeWorkspace(){
  const body=$('.workspace-body');
  if(!body)return;
  body.removeAttribute('data-reading');
  body.removeAttribute('data-ribbon-collapsed');
  body.removeAttribute('data-practice-controls');
  $('#edit-side-panel').hidden=false;
  $('#practice-side-panel').hidden=true;
}

function paintPlaybackFrame(frame,{force=false}={}) {
  const index=frame.measure-1;
  const ensemble=$('#ensemble-view');
  const showingEnsemble=ensemble&&!ensemble.hidden;
  const report=showingEnsemble?renderedEnsemble?.report:null;
  const target=showingEnsemble?report?.ensureMeasure(index):$(`#sheet .music-bar[data-measure="${frame.measure}"]`);
  const changed=playbackCursor.update(target,state.edited.score.measures[index],frame.beat);
  if(!target||!playbackPlan)return;
  practiceLookahead.follow({
    playback:playbackPlan,visit:frame.visitIndex,loop:frame.loop,revision:report||sheetReport,
    view:report?ensemble:$('#paper-view'),panel:$('#practice-next-system'),
    systemFor:report?report.systemForMeasure:measure=>soloSystems[measure],
    materialize:system=>{if(report)report.ensureMeasure(Number(system.dataset.ensembleFirst));},
    keepCurrent:()=>scrollToMeasure(index),
    label:system=>report?measureRangeLabel(Number(system.dataset.ensembleFirst),Number(system.dataset.ensembleLast)):measureRangeLabel(Number(system.dataset.rowStart),Number([...system.querySelectorAll('.music-bar')].at(-1)?.dataset.measureIndex??system.dataset.rowStart)),
    force:force||changed,
  });
}

function ensurePartSheet(){
  const sheet=$('#sheet'),{score}=state.edited;
  const printTheory=Boolean(state.settings.printTheory);
  const showTheory=state.analysisVisible||printTheory;
  if(!sheet)return false;
  if(renderedSheet===sheet&&renderedScore===score&&renderedSettings===state.settings&&sheet.hasAttribute('data-analysis-layer')===showTheory&&sheet.hasAttribute('data-print-theory')===printTheory)return true;
  try{
    sheetReport=renderSheet(sheet,score,{...state.settings,editable:true,projectGenre:projectGenre(state.score)},{reuseEngraving:true,
      ...(showTheory?{analysisBands:scoreTheoryBands(score),
        analysisBand:band=>scoreTheoryBand(band,{editable:!printTheory,printable:printTheory})}:{})});
    soloSystems=[];
    for(const row of sheet.querySelectorAll('.music-line'))for(const measure of row.querySelectorAll('.music-bar[data-measure-index]'))soloSystems[Number(measure.dataset.measureIndex)]=row;
    renderedSheet=sheet;renderedScore=score;renderedSettings=state.settings;
    sheet.toggleAttribute('data-analysis-layer',showTheory);
    sheet.toggleAttribute('data-print-theory',printTheory);
    sheet.dataset.pages=sheetReport.pages;
    $('#page-select').replaceChildren(...Array.from({length:sheetReport.pages},(_,i)=>new Option(String(i+1),String(i+1))));
    state.page=Math.min(sheetReport.pages,state.page);
    $('#page-select').value=String(state.page);
    return true;
  }catch(error){
    sheet.textContent=`Dit blad kan niet worden weergegeven. ${error.message}`;
    renderedSheet=null;
    return false;
  }
}

function render({fresh = false, keepPanel = false, restoreFocus = true} = {}) {
  if(pendingPointerAction&&!fresh){pendingRender={fresh,keepPanel,restoreFocus};return;}
  pendingRender=null;
  const genre=projectGenre(state.score);
  if(document.documentElement.dataset.genre!==genre){
    setIconGenre(genre);
    document.documentElement.dataset.genre=genre;
    refreshUiIcons(document);
  }
  genreTextView.setGenre(genre);
  rememberRibbonTasks();
  if(!state.builder){builderPreviewObserver?.disconnect();builderPreviewTarget=null;}
  const focusAnchor=fresh||!restoreFocus?null:captureWorkspaceFocus($('#app'));
  captureSheetDrafts($('#tool-panel'));
  for(const control of document.querySelectorAll('[data-busy-disabled]')){control.disabled=false;delete control.dataset.busyDisabled;}
  const working=hasPart()&&!state.builder;
  if(fresh||!working){
    inlineProgression?.workbench.close({restoreFocus:false});
    for(const editor of document.querySelectorAll('#ribbon-inline-editor dialog[open]'))editor.close();
  }
  const anchor=!fresh?paperAnchor():null;
  const previousScroll=fresh?0:$('#paper-view')?.scrollTop||0;
  const panelScroll=$('#tool-panel')?.scrollTop||0;
  const station=activeD5Station();
  if(fresh)sourceDesk.resetSelection();
  const panelDisclosure=$('#tool-panel')?.dataset.context===station?inspectorDisclosures($('#tool-panel')):new Map();
  const existing=$('#workspace');
  if(working){
    syncSelectionDependents();
    if(!existing||fresh){
      resizeObserver?.disconnect();
      renderedEnsemble?.report.destroy();
      renderedEnsemble=null;
      $('#app').innerHTML=workspace();
      renderedSheet=null;
      const paperView=$('#paper-view'),ensembleView=$('#ensemble-view');
      for(const view of [paperView,ensembleView])attachWheelZoom(view,{
        accepts:event=>Boolean(resolveWheelShortcut(event,['score'])),
        guard:()=>!state.busy&&!$('dialog[open]'),
        change:zoomBy,
      });
      paperView.addEventListener('scroll',()=>{
        syncPageNumber(paperView);
        if(activeD5Station()==='output')d5Output.syncPage();
        syncD5NoteTools();
      },{passive:true});
      resizeObserver=new ResizeObserver(()=>{
        cancelAnimationFrame(resizeFrame);
        resizeFrame=requestAnimationFrame(()=>{
          if(!paperView.isConnected)return;
          if(!paperView.hidden){zoom();if(!state.playing)revealChordSystem(paperView,d5ChordSystem());syncPageNumber(paperView);}
          else if(renderedEnsemble&&(renderedEnsemble.width!==ensembleView.clientWidth||renderedEnsemble.compact!==compactEnsembleHeight(ensembleView.parentElement.clientHeight))){
            renderEnsembleView(ensembleView);zoom();
          }
          if(playbackFrame)paintPlaybackFrame(playbackFrame,{force:true});
          syncD5NoteTools();
        });
      });
      resizeObserver.observe($('#music-sheet'));
    }
    const ensemble=state.sheetView==='ensemble'&&state.score.parts.length>1;
    const paperView=$('#paper-view'),ensembleView=$('#ensemble-view');
    paperView.hidden=ensemble;
    ensembleView.hidden=!ensemble;
    for(const control of document.querySelectorAll('[data-part-sheet-tool]'))control.hidden=ensemble;
    updateWorkspaceHeader();
    updatePartTabs(ensemble);
    const shell=$('#workspace');
    shell.dataset.station=station;
    shell.dataset.ribbonTab=state.ribbonTab;
    shell.toggleAttribute('data-d5-practice-focus',station==='practice'&&d5Practice.focused);
    const desk=renderD5Stage(station);
    updateChrome($('#c-start'),state.offerStart&&station==='write'&&!noteEntry.cursor?auditStart(state.recentProjects):'');
    const definition=instrumentDefinition(state.edited.part,state.settings);
    const emptyPart=state.edited.part.composed&&!state.edited.part.notes.length&&!state.edited.part.chords.length;
    updateChrome($('#c-first-note'),station==='write'&&emptyPart&&!state.offerStart&&!noteEntry.cursor?emptyEntryGuide(state.settings.notation):'');
    const analysis=action('analysis-toggle','Analyse','','harmony-function').replace('data-action=',`aria-pressed="${state.analysisVisible}" title="Harmonische functies op het blad tonen of verbergen" data-action=`);
    const chordChanges=station==='chords'
      ? iconAction('chord-changes-only',chordChangesOnlyLabel,'next-chord',`aria-pressed="${chordChangesOnlyEnabled(state.settings)}"`)
      : '';
    updateChrome($('#c-score-tools'),`<div class="ribbon-group" role="group" aria-label="Lagen op het blad">${Object.values(ribbonLayerButtons(definition)).join('')}${chordChanges}${analysis}</div>${iconAction('score-theory','Wat is dit? · Muzikale uitleg bij de selectie','harmony-explain')}${action('toggle-outline','Structuur','','parts').replace('data-action=',`aria-expanded="${state.outlineOpen}" title="Structuur van het stuk" data-action=`)}`);
    updateWorkspaceTools();
    updateChrome($('.selection-bar'),selectionBar(),{preserveValues:true});
    $('#workspace').dataset.selectionMode=state.selectionMode;
    const body=$('.workspace-body');
    body.toggleAttribute('data-c-pane-open',state.compactPane);
    body.toggleAttribute('data-tool-detached',docking.isDetached(state.ribbonTab));body.dataset.dockArea='ribbon';body.toggleAttribute('data-ribbon-expanded',Boolean(state.ribbonExpanded));
    body.toggleAttribute('data-panel-closed',!state.panelOpen);
    body.toggleAttribute('data-panel-open',state.panelOpen);
    body.toggleAttribute('data-outline-open',state.outlineOpen);
    updatePracticeWorkspace();
    const outline=$('.score-outline');
    outline.hidden=!state.outlineOpen;
    updateChrome(outline,state.outlineOpen?outlineView():'');
    const sheet=$('#sheet');
    if(!ensemble||$('#sheet-dialog[open]'))ensurePartSheet();
    if(ensemble)renderEnsembleView(ensembleView);
    if(!ensemble&&renderedSheet&&sheetReport)$('#sheet-status').textContent=`${sheetReport.measures} maten · ${sheetReport.pages} ${sheetReport.pages===1?'pagina':'pagina’s'}`;
    if(!ensemble&&['line','page'].includes(state.activeSelection?.kind)){
      const selection=state.activeSelection;
      const parent=selection.kind==='line'?sheet.querySelector(`.music-bar[data-measure-index="${selection.first}"]`)?.closest('.music-line'):sheet.querySelectorAll('.paper')[selection.page-1];
      const bars=[...parent?.querySelectorAll('.music-bar')||[]];
      if(bars.length){state.activeSelection=normalizeSelection({...selection,first:Number(bars[0].dataset.measureIndex),last:Number(bars.at(-1).dataset.measureIndex)},state.edited.score.measures.length);syncSelectionDependents();updateWorkspaceTools();}
    }
    $('#page-select').value=String(state.page);
    zoom();
    if(!ensemble)paperView.scrollTop=previousScroll;
    const panel=$('#tool-panel');
    if(!keepPanel||panel.dataset.context!==station){
      const sameContext=panel.dataset.context===station;
      updateChrome(panel,d5Inspector(station,desk),{preserveValues:true});
      panel.dataset.context=station;
      panel.scrollTop=sameContext?panelScroll:0;
      restoreSheetDrafts(panel);
      restoreInspectorDisclosures(panel,panelDisclosure);
      if(station==='sources')sourceDesk.mountLicenses(panel);
    }

    for(const control of panel.querySelectorAll('[data-mixed="true"]'))if(control.type==='checkbox')control.indeterminate=true;
    for(const option of panel.querySelectorAll('option[value="mixed"]'))option.disabled=true;
    if(state.inspector==='guitar')syncChordControls();
    updateChrome($('.transport-bar'),transportView(),{preserveValues:true});
    const practicePanelNode=$('#transport-practice-panel');
    practicePanelNode.hidden=!state.practicePanelOpen;
    if(state.practicePanelOpen){
      const disclosures=inspectorDisclosures(practicePanelNode);
      updateChrome(practicePanelNode,`<header><strong id="practice-settings-title">Oefeninstellingen</strong>${iconAction('practice-settings-close','Oefeninstellingen sluiten','close')}</header>${practicePanel()}`);
      restoreInspectorDisclosures(practicePanelNode,disclosures);
    }else updateChrome(practicePanelNode,'');
    if(station==='practice') {
      d5Practice.syncFrame(playbackBeatFrame);
      d5Practice.syncMic();
    }
    if(station==='output')d5Output.syncPage();
    paintBeatPulse();
    syncHistoryControls();
    if(!ensemble){highlight();paintNoteEntryCursor();updateMeasureButton();reportSheetFit();}
    refreshTempoGraph();
    if(anchor&&renderedSheet&&!ensemble)scrollToMeasure(anchor.measure,anchor.offset);
    if(!state.playing)revealChordSystem(paperView,d5ChordSystem());
    if(desk?.initialMeasure!==undefined)scrollToMeasure(desk.initialMeasure);
    sourceDesk.paintMeasure(desk?.selected);
    if(state.settings.sourceReview||sheet.querySelector('[data-d5-source-later],[data-d5-source-confirmed]'))
      sourceDesk.paintReview(sheet,activeSourceReviewContext());
    syncPageNumber(paperView);
    if(playbackFrame)paintPlaybackFrame(playbackFrame,{force:true});
    syncD5NoteTools();
  }else{
    sourceDesk.unmount();
    resizeObserver?.disconnect();renderedSheet=null;
    renderedEnsemble?.report.destroy();
    renderedEnsemble=null;
    const header=state.builder?composerHeader(state.builder):`<button class="workspace-brand" data-action="view:music" aria-label="Muziek">GC</button><div class="workspace-title"><h1>Guitarist Companion</h1></div><div class="workspace-top-actions">${action('open-project','Muziekstuk openen','','open')}</div>`;
    $('#app').innerHTML=`<div class="companion-shell${state.builder?' composer-score-shell':''}"><header class="workspace-header">${header}</header><main class="music-entry">${state.view==='parts'?partsView():musicHome()}</main></div>`;
    if(state.builder)updateBuilderPreview();
  }
  let notice=$('#notice');
  if(!notice){notice=document.createElement('div');notice.id='notice';notice.setAttribute('role','status');}
  const noticeHost=$('#c-workspace-status')??document.body;
  if(notice.parentElement!==noticeHost)noticeHost.append(notice);
  syncNotice(notice);
  $('#busy-strip')?.remove();
  if(state.busy){const strip=document.createElement('div');strip.id='busy-strip';strip.className='busy-strip task-progress';strip.setAttribute('role','dialog');strip.setAttribute('aria-modal','true');strip.setAttribute('aria-label',state.busy.initial);strip.innerHTML=taskProgressView();document.body.append(strip);strip.querySelector('button')?.focus({preventScroll:true});updateTaskProgress();}
  if(state.busy)document.querySelectorAll('#app button:not([data-action="cancel"]):not([data-action="practice-stop"]),#app [name],#zoom,#page-select').forEach(item=>{if(!item.disabled)item.dataset.busyDisabled='';item.disabled=true;});
  $('#app').inert=Boolean(state.busy);
  $('#import-failure')?.remove();
  refreshSheetDialog();
  restoreWorkspaceFocus($('#app'),focusAnchor);
  docking.rendered();renderLibraryOverlay();
  if(state.importFailure){
    const error=document.createElement('section');
    error.id='import-failure';error.className='import-error';error.setAttribute('role','alert');
    const failure=state.importFailure;
    error.innerHTML=`<div><h2>${failure.name?`Kan ${escape(failure.name)} niet openen`:'De bron kon niet worden geopend'}</h2><p data-import-cause>${escape(failure.message)}</p>${hasPart()?'<p>Je huidige project is ongewijzigd.</p>':''}</div><div>${state.retryImport?action('import-retry','Opnieuw proberen'):''}${action('open','Ander bestand kiezen')}${action('import-error-close','Melding sluiten','text-button')}</div>`;
    const library=$('#workspace-library[open] .library-content');
    if(library)library.prepend(error);
    else{
      const shell=$('#app .companion-shell');
      shell?.insertBefore(error,shell.querySelector(':scope > .workspace-body,:scope > .music-entry'));
    }
  }
}

function chooseChord(beat,extend) {
  noteEntry.reset();
  const beats=[...new Set(state.edited.part.chords.map(row=>row.beat))];
  const anchor=extend&&state.activeSelection?.kind==='chord'?(state.anchor??beat):beat;
  let chosen=extend?beats.filter(value=>value>=Math.min(beat,anchor)&&value<=Math.max(beat,anchor)):[beat];
  if(state.selectionMode==='chords'&&!extend){const previous=state.activeSelection?.kind==='chord'?state.selection:[];chosen=previous.includes(beat)?previous.filter(value=>value!==beat):[...previous,beat].sort((a,b)=>a-b);if(!chosen.length){useSelection(null,{inspector:'guitar'});return;}}
  const first=measureAt(Math.min(...chosen)),last=measureAt(Math.max(...chosen));
  useSelection({kind:'chord',first,last,anchor:first,chordBeats:chosen},{inspector:'guitar'});
  state.anchor=anchor;
}

function chooseSheetItem(kind,id,extend=false,{keepCursor=false}={}) {
  if(!id)return;
  const previous=[...(state.noteSelection||[])];
  state.sheetItem={kind,id};
  const row=selectedSheetItem(),index=row?measureAt(row.beat):-1;
  if(index<0)return;
  state.sheetTab='content';
  if(kind==='note'){
    const all=state.edited.part.notes,anchor=new Set(previous),old=all.findIndex(n=>anchor.has(n.editId)),current=all.indexOf(row);
    selectScoreNotes(extend&&old>=0?all.slice(Math.min(old,current),Math.max(old,current)+1):[row],{scroll:true,keepCursor});
  }else useSelection({kind:'chord',first:index,last:index,anchor:index,chordBeats:[row.beat]},{item:{kind,id},inspector:state.ribbonTab==='chords'?'guitar':'measure',scroll:true});
  refreshSheetDialog();
}

function selectScoreNotes(notes,{scroll=false,keepCursor=false}={}){
  if(!keepCursor)noteEntry.reset();
  const inspector=state.ribbonTab==='chords'&&state.selectionMode==='auto'?'guitar':'measure';
  if(!notes.length){useSelection(null,{inspector});return;}
  let earliest=Infinity,latest=-Infinity;
  for(const note of notes){earliest=Math.min(earliest,note.beat);latest=Math.max(latest,note.beat);}
  const first=measureAt(earliest),last=measureAt(latest);
  if(first<0||last<0)return;
  state.selectionMode='auto';
  useSelection({kind:'note',first,last,anchor:first},{
    item:{kind:'note',id:notes[0].editId},notes:notes.flatMap(note=>[note.editId,...note.pitchEditIds??[]]).filter(Boolean),
    inspector,scroll,
  });
}

function selectScoreText(indices){
  const first=Math.min(...indices),last=Math.max(...indices);
  state.selectionMode='auto';
  useSelection({kind:'text',first,last,anchor:first,textMeasures:indices},{inspector:'measure'});
}
function selectStaffClef(glyph){
  const index=Number(glyph.closest('.music-bar')?.dataset.measureIndex);
  if(!Number.isInteger(index))return;
  useSelection({kind:'clef',first:index,staff:Number(glyph.dataset.clefStaff),beat:Number(glyph.dataset.clefBeat)},{inspector:'measure'});
  glyph.focus({preventScroll:true});
}

function selectedRest(){
  const id=state.activeSelection?.restId;
  return id&&state.edited?restForId(state.edited.score,state.partId,id):null;
}

function syncRestSelection(){
  const id=state.activeSelection?.restId;
  for(const glyph of document.querySelectorAll('#sheet [data-rest-id][aria-pressed="true"]')){
    if(glyph.dataset.restId===id)continue;
    glyph.removeAttribute('data-entry-selected');
    glyph.setAttribute('aria-pressed','false');
  }
  const active=id&&$(`#sheet [data-rest-id="${CSS.escape(id)}"]`);
  active?.setAttribute('data-entry-selected','');
  active?.setAttribute('aria-pressed','true');
}

function selectScoreRest(restId){
  const rest=restForId(state.edited.score,state.partId,restId);
  if(!rest)return;
  const first=rest.measureIndex;
  useSelection({kind:'rest',first,restId},{inspector:'measure'});
  currentZoomView()?.querySelector(`[data-rest-id="${CSS.escape(restId)}"]`)?.focus({preventScroll:true});
}

function changeRestDuration(duration){
  const rest=selectedRest();
  if(rest)runNoteOperation({type:'set-rest-duration',restId:rest.id,duration});
}

function readMeasureSpan(form) {
  const first = number(form,'first')-1, last = number(form,'last')-1;
  const grid = state.edited.score.measures;
  if (!grid[first] || !grid[last] || first > last) throw new Error('Kies een geldig maatbereik.');
  return [first,last];
}

function updateMeasureSpan(form,{reset = false,preservePanel=false,changedField} = {}) {
  const [first,last] = readMeasureSpan(form);
  syncStructureTarget(form,{select:false});
  const existing = state.settings.measureOverrides ?? [];
  if (reset) {
    const remaining = existing.filter(row=>row.measure < first || row.measure > last);
    if (remaining.length === existing.length) { discardSheetDraft(form); return false; }
    state.measure = first;
    state.measureSpan = [first,last];
    state.markupAnchor = first;
    setOptions({measureOverrides:remaining,annotations:state.settings.annotations.filter(row=>row.measure<first||row.measure>last),sections:state.settings.sections.filter(row=>row.measure<first||row.measure>last)},{focusMeasure:first,draftForm:form});
    return true;
  }
  const start = {};
  if(changedField==='endingText')start.endingText=get(form,'endingText');
  for (const [name,clearName] of [['sectionLetter','clearSectionLetter'],['sectionName','clearSectionName'],['text','clearText']]) {
    const value = get(form,name);
    if (value) start[name] = value;
    else if (form.elements[clearName]?.checked) start[name] = '';
  }
  const end = {};
  const beginBarline = get(form,'beginBarline'), breakMark = get(form,'breakMark');
  const repeatStart = get(form,'repeatStart'), repeatEnd = get(form,'repeatEnd'), endBarline = get(form,'endBarline'), raw = get(form,'volta');
  if (beginBarline) start.beginBarline = beginBarline;
  if (breakMark) start.breakMark = breakMark === 'on';
  if (repeatStart) start.repeatStart = repeatStart === 'on';
  const coda = get(form,'coda'), toCoda = get(form,'toCoda');
  if (coda) start.coda = coda === 'on';
  if (toCoda) end.toCoda = toCoda === 'on';
  if (repeatEnd) end.repeatEnd = Number(repeatEnd);
  if (endBarline) end.endBarline = endBarline;
  const volta=raw?parseAlternateEndings(raw):undefined;
  if (!Object.keys(start).length && !Object.keys(end).length && !volta) return false;
  const edits = new Map(existing.map(row=>[row.measure,row]));
  for (let measure=first; measure<=last; measure++) {
    const patch = {...(measure === first ? start : {}),...(measure === last ? end : {}),...(volta ? {volta} : {})};
    if (Object.keys(patch).length) edits.set(measure,{...edits.get(measure),measure,...patch});
  }
  state.measure = first;
  state.measureSpan = [first,last];
  state.markupAnchor = first;
  setOptions({measureOverrides:[...edits.values()].sort((a,b)=>a.measure-b.measure),
    ...(changedField==='text'?{annotations:state.settings.annotations.filter(row=>row.measure!==first)}:{}),
    ...(changedField==='sectionName'?{sections:state.settings.sections.filter(row=>row.measure!==first)}:{})},{focusMeasure:first,draftForm:preservePanel?null:form,preservePanel});
  const existingLabel=form.querySelector('.measure-existing');
  if(preservePanel&&existingLabel){existingLabel.textContent=measureMarks(state.edited.score.measures[first]);existingLabel.hidden=!existingLabel.textContent;}
  return true;
}

function walkdownOriginal(row,edited=state.edited) {
  const first=measureAt(row.from.beat),last=measureAt(row.to.beat),grid=edited.score.measures.slice(first,last+1);
  const offset=grid[0].start,end=grid.at(-1).start+grid.at(-1).length;
  const notes=edited.part.notes.filter(note=>note.beat<end&&note.beat+note.duration>offset).map(note=>({...note,beat:Math.max(note.beat,offset)-offset,duration:Math.min(end,note.beat+note.duration)-Math.max(offset,note.beat)}));
  const chords=edited.part.chords.filter(chord=>chord.beat>=offset&&chord.beat<end).map(chord=>({...chord,beat:chord.beat-offset}));
  const measures=grid.map(bar=>({start:bar.start-offset,length:bar.length,numerator:bar.numerator,denominator:bar.denominator,label:bar.label,key:bar.key}));
  const active=edited.score.measures.slice(0,first+1).findLast(bar=>bar.key),initialTempo=edited.score.tempoMap?.findLast(point=>point.beat<=offset)?.bpm??edited.score.tempo;
  const tempoMap=[{beat:0,bpm:initialTempo},...(edited.score.tempoMap??[]).filter(point=>point.beat>offset&&point.beat<end).map(point=>({...point,beat:point.beat-offset}))];
  return {title:'Nu in je partij',key:active?.key??edited.score.key,mode:active?.mode??edited.score.mode,tempo:initialTempo,tempoMap,measures,parts:[{...edited.part,measures,notes,chords}],previewOffset:offset};
}

async function showWalkdown(index) {
  const row=scopedWalkdowns()[index];if(!row)return;
  stopPractice();
  const original=walkdownOriginal(row),variants=state.walkdownSearch?.basis==='notes'?[]:row.variants;
  const observed=state.walkdownSearch?.basis!=='chords'&&row.observed?.length;
  const canApply=variants.length&&['accompaniment','combined'].includes(state.settings.mode);
  const body=`<p>${escape(row.from.symbol||pitchLabel(row.from.midi))} → ${escape(row.to.symbol||pitchLabel(row.to.midi))} · ${escape(measureRangeLabel(measureAt(row.from.beat),measureAt(row.to.beat)))}</p>${select('Vergelijk met','variant','__original__',[['__original__','Huidige partij behouden'],...variants.map(variant=>[variant.id,'Voorstel · '+(variant.name||variant.id)]),...(observed?[['__observed__','Bestaande loop in de bronnoten']]:[])])}${select('Speel de overgang als','texture','notes',[['notes','Losse noten'],['chords','Akkoordgrepen'],['combined','Noten en akkoorden']])}<p id="walkdown-path" role="status">Kies een voorstel om het verschil te zien.</p><div class="walkdown-comparison"><figure class="walkdown-side"><figcaption>Nu in je partij</figcaption><div id="walkdown-original" class="walkdown-fragment"></div><button type="button" class="button" id="audition-original">▷ Huidige partij horen</button></figure><figure class="walkdown-side"><figcaption id="walkdown-variant-name">Huidige partij behouden</figcaption><div id="walkdown-preview" class="walkdown-fragment"></div><button type="button" class="button" id="audition">▷ Vergelijking horen</button></figure></div><p class="hint">Gemarkeerde tonen verschillen van je huidige partij. Er verandert pas iets wanneer je bewust een voorstel toepast.</p>${variants.length&&!canApply?'<p>Kies akkoordbegeleiding of melodie met akkoorden om een nieuwe overgang toe te passen.</p>':''}`;
  const pending=dialog({title:'Walkdowns vergelijken',body,buttons:[['cancel','Gereed'],['skip','Geen walkdown'],...(canApply?[['apply','Dit voorstel toepassen',true]]:[])]});
  let candidate=original;
  const draw=(target,score,differences=false)=>{
    renderSheet(target,score,{notation:'both',showChords:true,margin:24,measuresPerLine:original.measures.length,noteSize:105,editable:false});
    for(const paper of target.querySelectorAll('.paper'))paper.style.zoom=Math.min(1,(target.clientWidth-10)/parseInt(paper.style.getPropertyValue('--paper-width')));
    if(differences)for(const note of score.parts[0].notes){
      if(!original.parts[0].notes.some(before=>Math.abs(note.beat-before.beat)<.00001&&note.midi===before.midi&&note.string===before.string&&note.fret===before.fret))for(const mark of target.querySelectorAll('[data-note-id],[data-render-note-id]'))if((mark.dataset.noteId??mark.dataset.renderNoteId)===note.editId)mark.classList.add('proposal-difference');
    }
  };
  const update=()=>{
    player.stop();const form=$('#audition').form,variant=get(form,'variant'),isOriginal=variant==='__original__',isObserved=variant==='__observed__';
    form.elements.texture.disabled=isOriginal||isObserved;
    if(isOriginal||isObserved)form.elements.texture.value='notes';
    const apply=form.querySelector('[value="apply"]');if(apply)apply.disabled=isOriginal||isObserved;
    try{
      if(isOriginal)candidate=original;
      else{
        if(isObserved){candidate=walkdownOriginal(row,arrangeScore(state.score,state.partId,{...state.settings,mode:'original'}));candidate.title='Bestaande bronloop';}
        else{
          const choices=[...state.settings.walkdownChoices.filter(choice=>choice.id!==row.id),{id:row.id,variant,texture:get(form,'texture'),action:'apply'}];
          const targetBar=state.edited.score.measures[measureAt(row.to.beat)];
          const settings={...state.settings,walkdownChoices:choices,...(!canApply?{mode:get(form,'texture')==='combined'?'combined':'accompaniment',range:{startBeat:row.from.beat,endBeat:Math.min(targetBar.start+targetBar.length,row.to.beat+1)}}:{})};
          const proposed=arrangeScore(state.score,state.partId,settings);
          if(!proposed.walkdowns.some(item=>item.id===row.id&&item.applied))throw Error('Deze variant past niet bij de gekozen partij. Kies een andere mogelijkheid.');
          candidate=walkdownOriginal(row,proposed);candidate.title=canApply?'Voorgestelde overgang':'Voorbeeld als akkoordbegeleiding';
        }
      }
      const path=variants.find(value=>value.id===variant)?.path??(isObserved?row.observed:[]);
      $('#walkdown-path').textContent=isOriginal?'Je huidige partij blijft behouden.':path.map(point=>`${pitchLabel(point.midi)}${Number.isInteger(point.fret)?' · fret '+point.fret:''}`).join(' → ');
      $('#walkdown-variant-name').textContent=isOriginal?'Huidige partij behouden':isObserved?'Bestaande loop in de bronnoten':'Voorstel · nieuwe overgang';
      draw($('#walkdown-preview'),candidate,!isOriginal);$('#audition').disabled=false;
    }catch(error){candidate=null;$('#walkdown-preview').textContent=error.message;$('#audition').disabled=true;if(apply)apply.disabled=true;}
  };
  const form=$('#audition').form;form.addEventListener('change',update);
  draw($('#walkdown-original'),original);update();
  for(const[id,getScore]of [['audition-original',()=>original],['audition',()=>candidate]])$('#'+id).addEventListener('click',async()=>{try{const score=getScore();if(score)await player.start(planPractice(score),{click:false,backing:true,instrumentProgram:state.practice.instrumentPreset??state.practice.instrumentProgram??24});}catch(error){notify(error.message,true);}});
  const chosen=await pending;stopPractice();if(!chosen)return;
  const variant=chosen.fields.get('variant'),items=state.settings.walkdownChoices.filter(entry=>entry.id!==row.id);
  items.push({id:row.id,variant:variant?.startsWith('__')?null:variant,texture:chosen.fields.get('texture')||'notes',action:chosen.result});
  setOptions({walkdownChoices:items},{validate:edited=>{if(chosen.result==='apply'&&!edited.walkdowns.some(value=>value.id===row.id&&value.applied))throw Error('Dit voorstel past niet bij deze partij. Kies een andere variant.');}});
  notify(chosen.result==='skip'?'Geen walkdown toegepast.':'Gekozen walkdown toegepast.');
}

async function openCatalogPart(choice,index,previousPages) {
  if (!choice) return;
  let acceptedAlternative = false;
  if (choice.requiresConsent) {
    acceptedAlternative = Boolean(await dialog({ title:'Deze andere uitgave gebruiken?', body:`<p>${escape(choice.sourceName || choice.filename)}</p>`, buttons:[['cancel','Annuleren'],['use','Gebruik deze uitgave',true]] }));
    if (!acceptedAlternative) return;
  }
  state.retryImport=()=>selectPartAt(index,{previousPages});
  let scan={};
  if(/\.(pdf|png|jpe?g|tiff?)$/i.test(choice.filename)){
    let file;
    await task(async context=>{file=await previewMusicPart(choice,{request,acceptedAlternative,...context});},'Bronvoorbeeld downloaden…',true,{importName:choice.filename});
    if(!file)return;
    scan=await chooseScan(file,previousPages);
  }
  if(!scan){notify('Geannuleerd. Je project is ongewijzigd.');return;}
  const scanApproval=scan.recognize?await confirmScanImport():undefined;
  if(scanApproval===false)return;
  state.retryImport=()=>selectPartAt(index,{previousPages:scan.pages??''});
  await task(async context => {
    const resolved = await resolveMusicPart(choice, { request, acceptedAlternative, ...scan, ...context });
    context.signal.throwIfAborted();
    if (!resolved) return 'Geannuleerd. Je project is ongewijzigd.';
    if (resolved.partId&&!getRecognizedScoreChoices(resolved.score)) await startProject(resolved.score, resolved.partId,null,{scanApproval});
    else await chooseImported(resolved.score,scanApproval);
  }, 'Partij uit de bron openen…',true,{recognizing:Boolean(scan.recognize),importName:choice.filename});
}

async function selectPartAt(index,{previousPages=''}={}) {
  if (state.pending?.scan) {
    const pending=state.pending, candidate=pending.scan.candidates[index];
    if(!candidate)return;
    if(await chooseImported(candidate.score,pending.scanApproval,{mode:pending.scan.mode,partId:candidate.partId})&&state.pending===pending){
      state.pending=null;state.view='edit';render();
    }
    return;
  }
  if (state.pending?.choices) return openCatalogPart(state.pending.choices[index],index,previousPages);
  const score = state.pending?.score || state.score, id = score?.parts[index]?.id;
  if (!id) return;
  if (!state.pending && id === state.partId) { changeView('edit'); return; }
  await startProject(score, id,null,{scanApproval:state.pending?.scanApproval});
}

function commitWorkspaceControl(form,control) {
  if(!form||!control||state.busy||!form.reportValidity())return;
  const name=control.name,type=form.dataset.form;
  if(type==='edit-settings'){
    const values={mode:get(form,'mode'),targetKey:get(form,'targetKey'),tempo:number(form,'tempo'),family:get(form,'family'),inversions:form.elements.inversions.checked,tuning:get(form,'tuning'),capo:number(form,'capo'),neckPosition:get(form,'neckPosition')==='auto'?'auto':number(form,'neckPosition')};
    setOptions(values,{preservePanel:name!=='mode',draftForm:form});
  }else if(type==='chord-settings'){
    if(!state.selection.length||!['family','inversions','neckPosition'].includes(name)||control.value==='mixed')return;
    const value=name==='inversions'?control.checked:control.value==='inherit'?null:name==='neckPosition'&&control.value!=='auto'?Number(control.value):control.value;
    setOptions({harmonyOverrides:updateChordPreferences(state.settings.harmonyOverrides,state.selection,{[name]:value})},{preservePanel:true,draftForm:form});
    const common=mixedChordPreferences(state.settings,state.edited.part.chords.filter(row=>state.selection.includes(row.beat)));
    const label=families.find(([id])=>id===common.family)?.[1]||'Verschillende greepvormen';
    const origin=$('[data-local-origin]');if(origin)origin.textContent=`${state.selection.length} akkoorden · ${label} · ${Object.values(common.inherited).every(Boolean)?'volgt algemeen':'eigen voorkeur'}`;

  }else if(type==='quick-layout'){
    setOptions({fitPages:number(form,'fitPages'),sheetStyle:get(form,'sheetStyle')},{layoutOnly:true,preservePanel:true});
  }else if(type==='note-pitch'){
    changeNotePitch(number(form,'pitch'),form);
  }else if(type==='chord-symbol'){
    replaceChord(get(form,'symbol'),form);
  }else if(type==='measure-markup'){
    if(['first','last'].includes(name)){syncStructureTarget(form);return;}
    if(['text','sectionLetter','sectionName'].includes(name)&&!get(form,name)){
      const clearName=structureTextFields.find(([key])=>key===name)?.[1];
      if(clearName&&!form.elements[clearName]){const c=document.createElement('input');c.type='checkbox';c.name=clearName;c.hidden=true;c.checked=true;form.append(c);}
      else if(clearName)form.elements[clearName].checked=true;
    }
    updateMeasureSpan(form,{preservePanel:true,changedField:name});
  }
  const key=sheetDraftKey(form);if(key)sheetDrafts.delete(key);
  for(const item of editorControls(form)){
    if(item.type==='checkbox')item.defaultChecked=item.checked;
    else if(item.options)for(const option of item.options)option.defaultSelected=option.selected;
    else item.defaultValue=item.value;
  }
  setDirty(state.dirty);
}

function commitPracticeControl(control) {
  const form=control.form;if(form?.id!=='practice-form'||state.busy)return;
  if(control.dataset.tempoField){
    const points=[...form.querySelectorAll('[data-tempo-row]')].map(row=>({measure:Number(row.querySelector('[data-tempo-field="measure"]').value),bpm:Number(row.querySelector('[data-tempo-field="bpm"]').value)}));
    const result=validateTempoRows(points,state.edited.score.measures.length);
    $('#tempo-error').textContent=result.errors.map(row=>row.message||row).join(' ');
    if(!result.valid)return;
    if(JSON.stringify(result.rows)===JSON.stringify(state.practice.tempoEdits??[]))return;
    state.practice.tempoEdits=result.rows;delete practiceDraft.tempoEdits;form.elements.tempoEdits.value=result.rows.map(row=>`${row.measure}:${row.bpm}`).join(', ');setDirty(true);highlight();refreshTempoGraph();return;
  }
  const name=control.name;
  if(name==='loops'){commitPracticeRepeats(control);return;}
  if(!control.checkValidity())return;
  if(name==='click'){applyMetronome(control.checked);return;}
  if(['firstMeasure','lastMeasure'].includes(name)){
    const span=practiceSpan(form.elements.firstMeasure.value,form.elements.lastMeasure.value);if(!span)return;
    state.loopLocked=true;state.practice.loopLocked=true;
    selectPracticeRange(span[0]+1,span[1]+1);
    editHistory?.commit(workspaceSnapshot(),{label:'Oefenbereik vastzetten'});setDirty(true);render({keepPanel:true});return;
  }
  if(['latencyMs','countInBars'].includes(name)){
    const value=Number(control.value);
    if(name==='countInBars'&&value!==state.practice.countInBars&&state.playing)stopPractice();
    if(name==='latencyMs'&&state.playing){control.value=state.practice.latencyMs;delete practiceDraft[name];return;}
    state.practice[name]=value;
    delete practiceDraft[name];
    editHistory?.commit(workspaceSnapshot(),{label:name==='countInBars'?'Aftellen wijzigen':'Microfooncorrectie wijzigen'});
    setDirty(true);
  }else if(name==='listen'){
    captureMic=control.checked;
    delete practiceDraft.listen;
    setPracticeMicStatus('');
  }else if(name==='headphones'){
    headphones=control.checked;
    delete practiceDraft.headphones;
  }
  syncHistoryControls();
  refreshTempoGraph();
}

function changePracticeMode(mode){
  if(!['score','metronome','manual'].includes(mode)||mode===state.practice.mode)return;
  if(state.playing)stopPractice();
  state.practice.mode=mode;
  state.practice.backing=mode!=='metronome';
  if(mode==='manual'&&!state.practice.manual){
    const measure=state.edited.score.measures[state.activeSelection?.first??state.measure];
    state.practice.manual=manualHitsFromGrid(beatGrid(measure).filter(row=>row.main).map(row=>row.offset),measure);
  }
  editHistory?.commit(workspaceSnapshot(),{label:'Oefenwijze wijzigen'});setDirty(true);render();
}

async function transportPlay() {
  if(player.paused){await player.resume();syncPauseControl();return;}
  if(state.playing)return;
  const form=$('#practice-form'),p=practiceFields();
  if(form&&!form.reportValidity())return;
  if(!practiceSpan(p.firstMeasure,p.lastMeasure))throw Error('De beginmaat moet vóór of op de eindmaat staan.');
  syncSelectionDependents();
  dismissNotice();
  await startPractice();
}

function syncBuilderInput(control) {
  const b=state.builder;if(!b)return;
  const before=JSON.stringify(b.model),beforeDraft=b.textDraft;
  try{
    if(control.hasAttribute('data-builder-text')){
      b.textDraft=control.value;
      try{
        b.model=b.fromWorkspace?mergeCompositionText(b.model,control.value):builderFromText(control.value);b.textError=null;
        const fields=control.form.elements,{key,title,tempo,meter}=b.model.metadata;
        if(fields.builderKey.value!==key)fields.builderKey.innerHTML=scoreKeyOptions(key);
        fields.title.value=title;fields.bpm.value=tempo;
        fields.meterNumerator.value=meter[0];fields.meterDenominator.value=meter[1];
      }catch(error){b.textError=error.message;}
    }else{
      if(b.mode==='text'&&b.textError){const meta=b.model.metadata;control.value=control.name==='builderKey'?meta.key:control.name==='title'?meta.title:control.name==='bpm'?meta.tempo:control.name==='meter'?meta.meter.join('/'):control.value;updateBuilderPreview();return;}
      const index=Number(control.closest('[data-builder-measure]')?.dataset.builderMeasure);
      if(control.hasAttribute('data-builder-chord'))b.model=updateBuilderChord(b.model,index,Number(control.dataset.builderChord),{symbol:control.value});
      else if(control.hasAttribute('data-builder-duration'))b.model=updateBuilderChord(b.model,index,Number(control.dataset.builderDuration),{duration:control.value});
      else if(control.name==='title')b.model=updateBuilderMetadata(b.model,{title:control.value});
      else if(control.name==='bpm')b.model=updateBuilderMetadata(b.model,{tempo:Number(control.value)});
      else if(control.name==='builderKey')b.model=updateBuilderMetadata(b.model,{key:control.value});
      else if(control.name==='meter')b.model=updateBuilderMetadata(b.model,{meter:control.value},{fitDurations:false});
      b.textDraft=null;b.textError=null;
      if(b.mode==='text'){
        b.textDraft=b.fromWorkspace?compositionToText(b.model):builderToText(b.model);
        const editor=$('[data-builder-text]');if(editor)editor.value=b.textDraft;
      }
    }
    if(JSON.stringify(b.model)!==before||b.textDraft!==beforeDraft)composerChanged('Akkoorden invoeren',{coalesceKey:control.name+':'+(control.closest('[data-builder-measure]')?.dataset.barId||'')+':'+(control.dataset.builderChord??'')});
    updateBuilderPreview();
  }catch(error){b.valid=false;b.textError=error.message;b.dirty=true;setDirty(state.dirty);updateBuilderPreview();}
}

async function inputGuide() {
  stopPractice();
  const controller=new AbortController();let check;
  const choice=dialog({title:'Microfoon en timing',body:`<div class="practice-steps"><span role="img" aria-label="Koptelefoon" title="Gebruik een koptelefoon">${uiIcon('headphones')}</span><span aria-hidden="true">→</span><span role="img" aria-label="Microfoon">${uiIcon('microphone')}</span><span aria-hidden="true">→</span><meter id="input-check-level" min="0" max="1" value="0" aria-label="Microfoonsignaal"></meter></div><button type="button" class="button" id="input-check-start">${uiIcon('microphone')} Microfoon inschakelen</button><p id="input-check-status" role="status">De microfoon staat uit.</p><details><summary>Timing controleren</summary><p>Sla één snaar aan en controleer de meter. Speel daarna een korte passage met de metronoom en stel de invoercorrectie zo nodig in.</p></details>`,buttons:[['cancel','Gereed',true]]});
  $('#input-check-start').addEventListener('click',async event=>{
    event.currentTarget.disabled=true;$('#input-check-status').textContent='Wacht op microfoontoegang…';
    try{check=await startInputCheck({signal:controller.signal,onLevel:level=>{if(!$('#input-check-level'))return;$('#input-check-level').value=Math.min(1,level.rms*8);$('#input-check-status').textContent=level.clipping?'Te hard · zet de invoer zachter':level.active?'Gitaar of ander geluid wordt ontvangen':'Nog weinig signaal · sla een snaar aan';},onError:error=>{if($('#input-check-status'))$('#input-check-status').textContent=error.message;}});}
    catch(error){if($('#input-check-status')){$('#input-check-status').textContent=error.message;$('#input-check-start').disabled=false;}}
  });
  await choice;controller.abort();check?.stop();
}

async function actions(name, control) {
  if(name==='mixer-toggle'&&!state.busy){
    activateD5Station('practice');
    $('#tool-panel .d5-practice-mixer')?.scrollIntoView({block:'nearest'});
    return;
  }
  if(!state.busy&&['inspector:source','inspector:export'].includes(name)){
    activateD5Station(name.endsWith('source')?'sources':'output');
    return;
  }
  await commandRegistry.run(name, control);
}

function arrangedPlaybackTracks() {
  return state.score.parts.map(part=>{
    const isActive=part.id===state.partId;
    const {settings,practice}=isActive?state:state.partStates[part.id]??{};
    const arranged=isActive?state.edited:arrangeScore(state.score,part.id,settings);
    return {arranged,settings,practice};
  });
}

function ensemblePracticeScore() {
  const parts=arrangedPlaybackTracks().map(({arranged,practice})=>{
    const {measures,performanceOrder,tempo,tempoMap,rhythmUnknown}=arranged.score;
    return {...arranged.part,measures,performanceOrder,tempo,tempoMap,rhythmUnknown,practiceInstrumentPreset:practice?.instrumentPreset??practice?.instrumentProgram};
  });
  return {...state.edited.score,parts};
}

function showPlayPosition(text){
  if(state.playPosition===text)return;
  state.playPosition=text;
  for(const node of document.querySelectorAll('#practice-position,#transport-position'))node.textContent=text;
  docking.rendered();
}

async function startPractice() {
  const setting={...state.practice};
  if (!Number.isFinite(setting.latencyMs) || Math.abs(setting.latencyMs) > 300) throw new Error('Kies een invoervertraging tussen -300 en 300 ms.');
  const destination=practiceDestination();
  const scope=state.score.parts.length>1&&setting.mode==='score'?'all':'part';
  const score=scope==='all'?ensemblePracticeScore():state.edited.score;
  const plan = planPractice(score,{...setting,partId:state.partId,scope,beatRange:destination.item??undefined,loops:destination.loops,
    streamRepeats:true,bpm:setting.followTempo===false?setting.bpm:undefined,manualHits:setting.mode==='manual'?readManualHits(setting.manual):undefined});
  const listen = captureMic && plan.cues.length > 0;
  const run=++practiceRun;
  let micActive=false;
  Object.assign(state,{playing:true,playLoading:true,playRange:destination.scope});
  playbackPlan=plan;
  setPracticeMicStatus(listen?'Wachten op microfoontoegang…':captureMic?'Hier zijn geen aanslagen om te vergelijken.':'');
  updatePracticeWorkspace();
  syncPauseControl();
  if($('#practice-run'))$('#practice-run').disabled = true;
  if($('#practice-stop'))$('#practice-stop').disabled = false;
  if($('.transport-range'))$('.transport-range').textContent=state.playRange;
  if($('#transport-stop'))$('#transport-stop').disabled=false;
  const backing=setting.backing&&setting.mode!=='metronome';
  showPlayPosition(backing?'Instrumentklanken laden…':'Afspelen voorbereiden…');
  try {
    const ready=await player.start(plan,{
      instrumentProgram:setting.instrumentPreset??setting.instrumentProgram,listen,click:setting.click,liveMetronome:true,backing,headphones,
      mix:Object.fromEntries(state.score.parts.map(part=>[part.id,monitoredPracticeMix(mixerPractice(part.id)?.mix,part.id,state.soloParts)])),
      onMicrophone(status){
        if(run!==practiceRun)return;
        micActive=status==='active';
        if(micActive)setPracticeMicStatus('Microfoon actief.');
        else{
          captureMic=false;
          const message=status==='denied'?'Microfoontoegang geweigerd.':'Microfoon niet beschikbaar.';
          setPracticeMicStatus(message+' Afspelen gaat door.');
          notify(message+' Afspelen gaat door.');
        }
      },
      onLoadProgress({completed,total}){
        showPlayPosition(`Klanken laden · ${completed} van ${total}`);
      },
      onRecordingNotice(unavailable){
        if(run!==practiceRun||!unavailable.size)return;
        const names=partDisplayNames(state.score.parts);
        const details=state.score.parts.flatMap((part,index)=>unavailable.has(part.id)?
          [`${names[index]} · ${unavailable.get(part.id)}`]:[]);
        if(details.length)notify(details.join(' '));
      },
      onRangeNotice(outside) {
        const counts=[...outside].map(([name,count])=>`${name} (${count})`);
        notify(`Noten buiten het opnamebereik · ${counts.join(', ')}`,true);
      },
      onTick(frame) {
        d5Practice.syncFrame(frame);
        if (!frame) return;
        playbackBeatFrame=frame;
        paintBeatPulse(frame);
        if(frame.waiting)return;
        if(frame.countIn){showPlayPosition(`Vooraf aftellen · tel ${frame.metronome?.countIn?frame.metronome.pulse:frame.pulse}`);return;}
        const { measure, pulse, loop } = frame;
        playbackFrame=frame;
        paintPlaybackFrame(frame);
        showPlayPosition(`Maat ${measureLabel(measure-1)} · tel ${pulse} · ronde ${loop}`);
      },
      onComplete(observations, meta) {
        if(micActive){
          lastGrade = gradePractice(plan, observations, { ...meta, latencyMs:setting.latencyMs });
          state.practice.attempts = [...(state.practice.attempts || []), recordAttempt(plan,lastGrade)].slice(-24);
        }
        stopPractice();
        render();
        notify(micActive?`Laatste poging · ${lastGrade.matched} passend · ${lastGrade.missed} gemist · ${lastGrade.uncertain} onzeker`:'Oefening afgerond.');
      },
      onError(error) { stopPractice(); notify(error.message, true); },
    });
    if(run===practiceRun){state.playLoading=false;if(!ready)stopPractice();else syncPauseControl();}
  } catch(error) { if(run===practiceRun){stopPractice();throw error;} }
}

async function submitted(form,submitter) {
  if (state.busy) return;
  if(form.dataset.form==='composition-inline'){
    if(form.reportValidity())closeCompositionInput({result:submitter?.value||'apply',fields:new FormData(form)},{restoreFocus:false});
    return;
  }
  if(form.dataset.form==='chord-builder'){await commitComposer();return;}
  if (form.id === 'search-form') {
    clearUnchosenSource();
    state.query = Object.fromEntries(['title','artist','composer','version'].map(name => [name,get(form,name)]));
    state.results = null;
    await task(async context => { state.results = await searchMusic({ ...state.query, terms:state.query.version }, { request, ...context }); }, 'Openbare catalogus zoeken…');
    return;
  }
  if(['edit-settings','chord-settings','quick-layout','note-pitch','chord-symbol','measure-markup'].includes(form.dataset.form)){
    const controls=editorControls(form),changed=controls.find(control=>(control.type==='checkbox'?control.checked:control.value)!==defaultControlValue(control));
    if(changed)commitWorkspaceControl(form,changed);
    return;
  }
  const o = state.settings;
  switch (form.dataset.form) {
    case 'genre': searchWalkdowns(...readMeasureSpan(form),form); return;
    case 'range': {
      const first = number(form,'first')-1, last = number(form,'last')-1, measures = state.edited.score.measures;
      if (get(form,'scope') === 'all') { setOptions({ range:null }); break; }
      if (last < first || !measures[first] || !measures[last]) throw new Error('Kies een geldig maatbereik.');
      setOptions({ range:{ startBeat:measures[first].start, endBeat:measures[last].start + measures[last].length } });
      break;
    }
    case 'annotation': {
      const measure = number(form,'measure')-1;
      const next = (items,text) => items.filter(item=>item.measure!==measure).concat(text ? [{measure,text}] : []);
      setOptions({ annotations:next(o.annotations,get(form,'text')), sections:next(o.sections,get(form,'section')) });
      break;
    }
    case 'sheet': applySheetStyle(form); return;
    case 'measure-markup': if (!updateMeasureSpan(form)) return; break;
    case 'practice': await transportPlay(); return;
    default: return;
  }
  notify('Bewerking bijgewerkt.');
}

const inWorkspace = node => node.closest?.('#app, #sheet-dialog, #busy-strip, #workspace-library, #notice');

function activateEnsemblePart(partId){
  if(partId!==state.partId)adoptPartsWorkspace(switchWorkspacePart(workspaceDocument(),partId),{changed:false});
}

function selectEnsembleItem(target,extend){
  const bar=target.closest('.ensemble-track-bar[data-measure-index]');
  if(!bar)return false;
  const item=state.selectionMode!=='measures'&&target.closest('[data-note-id],[data-chord-beat],[data-rest-id]');
  if(item){
    activateEnsemblePart(bar.closest('[data-ensemble-part]').dataset.ensemblePart);
    if(item.dataset.restId!==undefined)selectScoreRest(item.dataset.restId);
    else if(item.dataset.noteId!==undefined)chooseSheetItem('note',item.dataset.noteId,extend);
    else chooseChord(Number(item.dataset.chordBeat),extend);
    return true;
  }
  const index=Number(bar.dataset.measureIndex),anchor=extend?(state.activeSelection?.anchor??index):index;
  useSelection({kind:'measure',first:Math.min(anchor,index),last:Math.max(anchor,index),anchor});
  return true;
}

document.addEventListener('click', event => {
  if (!inWorkspace(event.target)) return;
  if(dragCompleted&&event.target.closest('#sheet,#ensemble-sheet,#editor-preview')){event.preventDefault();return;}
  const printedSize = event.target.closest('#editor-preview [data-size]');
  if (printedSize && sizePreview && !state.busy) {
    event.preventDefault();
    selectSize(printedSize.dataset.size,{fromPreview:true});
    return;
  }
  const row = event.target.closest('[data-layout-row]');
  if (row && layoutSelection && !state.busy) {
    event.preventDefault();
    const first = Number(row.dataset.rowStart);
    const measure = Number(event.target.closest('.music-bar')?.dataset.measureIndex ?? first);
    setTimeout(()=>selectLayoutRow(measure),0);
    return;
  }
  const target=event.target.closest('[data-action],[data-editor-focus],[data-select-measure],[data-note-id],[data-chord-beat]');
  if(state.busy){if(['cancel','practice-stop'].includes(target?.dataset.action))actions(target.dataset.action);return;}
  if(target?.disabled)return;
  const ensembleMeasure=event.target.closest('[data-ensemble-select-measure]');
  if(ensembleMeasure){
    const index=Number(ensembleMeasure.dataset.ensembleSelectMeasure);
    const anchor=event.shiftKey?(state.activeSelection?.anchor??index):index;
    useSelection({kind:'measure',first:Math.min(anchor,index),last:Math.max(anchor,index),anchor});
    return;
  }
  if(state.sheetView==='ensemble'&&selectEnsembleItem(event.target,event.shiftKey)){event.preventDefault();return;}
  const pickedBar=event.target.closest('#sheet .music-bar');
  const number=event.target.closest('#sheet [data-select-measure]');
  if(number){event.preventDefault();selectWrittenMeasure(number,event.shiftKey);return;}
  const rest=event.target.closest('#sheet [data-rest-id]');
  if(rest&&state.selectionMode!=='measures'){event.preventDefault();selectScoreRest(rest.dataset.restId);return;}
  const clef=event.target.closest('#sheet [data-select-clef]');
  if(clef){event.preventDefault();selectStaffClef(clef);return;}
  const text=event.target.closest('#sheet [data-select-text],#sheet-dialog[data-sheet-window="measures"] #editor-preview [data-select-text]');
  if(text){selectScoreText([Number(text.dataset.selectText)]);if(text.closest('#editor-preview'))refreshSheetDialog();return;}
  if(!event.shiftKey&&openNoteInsertion(event.target.closest('#sheet [data-note-insert-before]'),event))return;
  if(!event.shiftKey&&!dragCompleted&&hasPart()&&state.selectionMode!=='measures'&&event.target.closest('#sheet')&&noteEntry.selectFromTarget(event.target,event)){event.preventDefault();return;}
  if(state.selectionMode==='measures'&&pickedBar&&!target?.dataset.action){event.preventDefault();const index=Number(pickedBar.dataset.measureIndex),anchor=event.shiftKey?(state.activeSelection?.anchor??index):index;useSelection({kind:'measure',first:Math.min(anchor,index),last:Math.max(anchor,index),anchor},{inspector:state.ribbonTab==='compose'?'measure':'practice'});return;}
  if(target){
    event.preventDefault();
    if(target.dataset.editorFocus){const[form,field]=target.dataset.editorFocus.split(':');const input=form==='preview'?$('#editor-preview [data-note-id][role="button"],#editor-preview [data-chord-id]'):$(`#editor-controls [data-form="${form}"] [name="${field}"],#editor-controls #${form} [name="${field}"]`);input?.closest('details.size-group')?.setAttribute('open','');input?.focus();return;}
    if(target.dataset.action){actions(target.dataset.action,target).catch(error=>showEditorError(target,error));return;}
    if(target.dataset.noteId!==undefined){chooseSheetItem('note',target.dataset.noteId,event.shiftKey);return;}
    if(target.dataset.chordId!==undefined&&target.closest('#editor-preview')){chooseSheetItem('chord',target.dataset.chordId);return;}
    if(target.dataset.chordBeat!==undefined){chooseChord(Number(target.dataset.chordBeat),event.shiftKey);return;}
    if(target.dataset.selectMeasure!==undefined){
      selectWrittenMeasure(target,event.shiftKey);return;
    }
  }
  const printed=event.target.closest('#sheet [data-size]');
  if(printed&&state.view==='output'&&!event.target.closest('.music-bar')){openSheetDialog('dimensions');selectSize(printed.dataset.size,{fromPreview:true});return;}
  const measure=event.target.closest('#sheet .music-bar');
  if(measure&&!dragCompleted){const index=Number(measure.dataset.measureIndex),anchor=event.shiftKey?(state.activeSelection?.anchor??index):index;useSelection({kind:'measure',first:Math.min(anchor,index),last:Math.max(anchor,index),anchor},{inspector:state.ribbonTab==='chords'?'guitar':state.view==='practice'?'practice':state.view==='output'?'layout':'measure'});}
  dragCompleted=false;

});
function selectWrittenMeasure(target,extend){
  const index=Number(target.dataset.selectMeasure);
  if(state.walkdownPick){
    if(state.walkdownAnchor===null){state.walkdownAnchor=index;useSelection({kind:'measure',first:index,last:index,anchor:index},{inspector:'walkdowns'});}
    else searchWalkdowns(Math.min(state.walkdownAnchor,index),Math.max(state.walkdownAnchor,index),$('#walkdown-search'));
    return;
  }
  const anchor=extend?(state.activeSelection?.anchor??index):index;
  useSelection({kind:'measure',first:Math.min(anchor,index),last:Math.max(anchor,index),anchor},{inspector:state.ribbonTab==='chords'?'guitar':state.view==='practice'?'practice':state.view==='output'?'layout':'measure'});
  refreshSheetDialog();
}
function showEditorError(target,error) {
  const message = target.closest('.sheet-edit-card')?.querySelector('.sheet-edit-error');
  if (message) message.textContent = error.message;
  else notify(error.message,true);
}
document.addEventListener('submit', event => {
  if (event.defaultPrevented||!inWorkspace(event.target)) return;
  event.preventDefault();
  if (event.target.id !== 'sheet-layout') submitted(event.target,event.submitter).catch(error=>showEditorError(event.target,error));
});
document.addEventListener('input', event => {
  if(event.target.matches?.('[data-c-filter]')){state.commandFilters.set(state.ribbonTab,event.target.value);updateCommandFilter();return;}
  if (!inWorkspace(event.target)) return;
  if(event.target.matches('[data-mix-field]')){mixSliderChanged(event.target,false);return;}
  if(event.target.form?.dataset.form==='chord-builder'){if(['meterNumerator','meterDenominator'].includes(event.target.name))return;if(event.target.matches('[data-builder-select],[data-builder-select-all]'))return;syncBuilderInput(event.target);return;}
  rememberPracticeControl(event.target);
  if (event.target.form?.id === 'sheet-layout' && (event.target.type === 'range' || event.target.dataset.sizeNumber)) {
    previewSheetSize(event.target);
  }
});
document.addEventListener('focusout',event=>{
  if (event.target.dataset.sizeNumber && sizeGesture?.control === event.target) finishNumericSize(event.target,false);
});
document.addEventListener('focusout',event=>{if(event.target.form?.dataset.form==='chord-builder'&&['meterNumerator','meterDenominator'].includes(event.target.name)&&!event.target.closest('.custom-meter').contains(event.relatedTarget)){setTimeout(()=>{if(state.builder&&!document.querySelector('dialog[open]'))changeComposerMeter().catch(error=>notify(error.message,true));},0);}});

document.addEventListener('focusin', event => {
  if (sizePreview && event.target.form?.id === 'sheet-layout') {
    const name = event.target.dataset.sizeNumber || event.target.name;
    if (Object.hasOwn(sheetScale,name)) selectSize(name);
  }
  if (!layoutSelection || !event.target.closest('#sheet-dialog')) return;
  const {form,name} = event.target;
  const guide = form?.dataset.form === 'layout' && Object.hasOwn(layoutUnits,name) ? name : null;
  if (guide === layoutSelection.guide) return;
  layoutSelection.guide = guide;
  showLayoutGuide($('#editor-preview'),guide);
});
document.addEventListener('change', event => {
  if (!inWorkspace(event.target)) return;
  const chordDisplayControl = event.target.closest('#tool-panel .chord-display-options input[type="checkbox"]');
  if (chordDisplayControl) {
    if (state.busy || chordDisplayControl.disabled) return;
    const { name, checked } = chordDisplayControl;
    setOptions({ [name]: checked }, { layoutOnly: true });
    $(`#tool-panel .chord-display-options [name="${name}"]`)?.focus({ preventScroll: true });
    return;
  }
  if(event.target.matches('[data-mix-field]')){mixSliderChanged(event.target,true);return;}
  if(event.target.name==='entryDrumPitch'){const midi=Number(event.target.value);if(Number.isInteger(midi)&&midi>=0&&midi<=127)setOptions({entryDrumPitch:midi},{layoutOnly:true});return;}
  if(event.target.form?.dataset.form==='chord-builder'){
    const b=state.builder;
    if(event.target.matches('[data-builder-select]')){const id=b.model.bars[Number(event.target.dataset.builderSelect)].id;b.selectedBars=event.target.checked?[...new Set([...b.selectedBars,id])]:b.selectedBars.filter(v=>v!==id);render();return;}
    if(event.target.matches('[data-builder-select-all]')){b.selectedBars=event.target.checked?b.model.bars.map(bar=>bar.id):[];render();return;}
    if(['meterNumerator','meterDenominator'].includes(event.target.name))return;
    syncBuilderInput(event.target);return;
  }
  if(event.target.name==='selectionLoops'){
    try{commitPracticeRepeats(event.target);}catch(error){showEditorError(event.target,error);}
    return;
  }
  if(event.target.name==='selectionBpm'){
    const control=event.target,value=control.valueAsNumber;
    if(!control.reportValidity()||!Number.isFinite(value)||value<15||value>1000)return;
    if(state.playing)stopPractice();
    state.practice.bpm=value;
    state.practice.followTempo=false;
    delete practiceDraft.bpm;
    editHistory?.commit(workspaceSnapshot(),{label:'Oefeninstelling wijzigen'});
    setDirty(true);
    for(const field of document.querySelectorAll('[name="transportBpm"],#practice-form [name="bpm"],#app [name="selectionBpm"]'))if(field!==control)field.value=value;
    control.defaultValue=control.value;
    render({keepPanel:state.inspector!=='tempo'&&state.inspector!=='practice'});
    return;
  }
  if(['transportBpm','transportTempoPercent'].includes(event.target.name)){
    const control=event.target,value=control.valueAsNumber;
    if(!control.reportValidity()||!Number.isFinite(value))return;
    const name=control.name==='transportBpm'?'bpm':'tempoPercent';
    if(value===(state.practice[name]??100)&&!(name==='bpm'&&state.practice.followTempo))return;
    if(state.playing)stopPractice();
    state.practice[name]=value;
    if(name==='bpm')state.practice.followTempo=false;
    delete practiceDraft[name];
    editHistory?.commit(workspaceSnapshot(),{label:'Oefentempo wijzigen'});
    setDirty(true);
    control.defaultValue=control.value;
    if(name==='bpm'&&$('#practice-form [name="bpm"]'))$('#practice-form [name="bpm"]').value=control.value;
    render({keepPanel:state.inspector!=='tempo'});return;
  }
  if(event.target.matches('[data-neck-input]')){try{if(event.target.reportValidity())changeNeckPosition(event.target.value?Number(event.target.value):'auto',event.target.dataset.neckScope);}catch(error){notify(error.message,true);}return;}
  if(event.target.matches('[data-finger-string]')){try{changeGripFinger(Number(event.target.dataset.fingerString),Number(event.target.value));}catch(error){notify(error.message,true);render();}return;}
  if(event.target.matches('[data-tempo-cursor]')){state.tempoCursor=Number(event.target.value);refreshTempoGraph();return;}
  rememberPracticeControl(event.target);
  const {form,name} = event.target;
  if(form?.dataset.form==='tempo-settings'){try{commitTempoControl(event.target);}catch(error){showEditorError(event.target,error);}return;}
  if(form?.id==='practice-form'){try{commitPracticeControl(event.target);}catch(error){showEditorError(event.target,error);}return;}
  if(['edit-settings','chord-settings','quick-layout','note-pitch','chord-symbol','measure-markup'].includes(form?.dataset.form)){
    try{commitWorkspaceControl(form,event.target);}catch(error){showEditorError(event.target,error);}return;
  }
  if (!state.busy && form?.dataset.form === 'measure-markup' && ['first','last'].includes(name)) syncStructureTarget(form);
  if (!state.busy && (autoLayoutForms.has(form?.dataset.form) || form?.dataset.form === 'sheet')) queueLayoutChange(form,name);
  if (form?.id === 'sheet-layout' && !state.busy) {
    cancelAnimationFrame(sizeFrame);
    applySheetLayout(form,event.target);
  }
  if (event.target.form?.id === 'walkdown-search' && event.target.name === 'walkdownSection') {
    const section = namedSections().find(row=>String(row.first) === event.target.value);
    if (section) searchWalkdowns(section.first,section.last,event.target.form);
  }
  if(form?.id==='walkdown-search'&&['first','last'].includes(name)){
    try{
      const[first,last]=readMeasureSpan(form);
      state.activeSelection=normalizeSelection({kind:'measure',first,last,anchor:first},state.edited.score.measures.length);state.measure=first;
      state.walkdownDraft={basis:get(form,'walkdownBasis'),genre:get(form,'walkdownGenre')};syncSelectionDependents();
      render({keepPanel:true});
      if($('#walkdown-status'))$('#walkdown-status').textContent=`${measureRangeLabel(first,last)} · klaar om te onderzoeken.`;
      if($('.walkdowns'))$('.walkdowns').replaceChildren();
    }catch(error){notify(error.message,true);}
  }
  if(form?.id==='walkdown-search'&&['walkdownBasis','walkdownGenre'].includes(name)&&state.activeSelection){try{searchWalkdowns(...readMeasureSpan(form),form);}catch(error){notify(error.message,true);}}
  if (event.target.id === 'zoom'||event.target.name==='ribbonZoom') {
    const value=event.target.value;
    setSheetZoom(ZOOM_PRESETS.some(([key])=>key===value)?value:Number(value));
  }
  if (event.target.id === 'page-select'||event.target.name==='ribbonPage') openPaperPage(Number(event.target.value));
  if (event.target.id === 'dimensions-page-select' && sizePreview) {
    sizePreview.page = Number(event.target.value);
    refreshEditorPreview();
  }
});
document.addEventListener('pointerdown',event=>{
  if (event.target.type === 'range' && event.target.form?.id === 'sheet-layout') {
    if (sizeGesture?.control) finishNumericSize(sizeGesture.control,false);
    sizeGesture = {name:event.target.name,recorded:false};
  }
});
document.addEventListener('pointerup',()=>{
  const gesture = sizeGesture;
  if (gesture && !gesture.control) setTimeout(()=>{if (sizeGesture === gesture) sizeGesture=null;},0);
});
document.addEventListener('pointerdown', event => {
  if (event.button !== 0 || drag || state.busy) return;
  const surface = event.target.closest('#sheet-dialog[data-sheet-window="measures"] #editor-preview .paper')?.closest('#editor-preview') ??
    event.target.closest('#paper-view')?.querySelector('#sheet') ??
    (state.selectionMode!=='measures'?event.target.closest('#ensemble-view')?.querySelector('#ensemble-sheet'):null);
  if (surface) drag = {pointerId:event.pointerId, x:event.clientX, y:event.clientY, surface, box:null, tabPreview:new Set(), frame:0};
});
function sheetDragBounds(start, event) {
  const left = Math.min(start.x,event.clientX), top = Math.min(start.y,event.clientY);
  // A horizontal drag can select one string, and a vertical drag one onset.
  return {left, top, right:Math.max(left+1,start.x,event.clientX), bottom:Math.max(top+1,start.y,event.clientY)};
}
function sheetDragCandidates(surface,inside) {
  const ensemble=surface.id==='ensemble-sheet', matches=new Map();
  for (const paper of surface.querySelectorAll(ensemble?'[data-ensemble-part]':'.paper')) {
    if (!inside(paper)) continue;
    const partId=ensemble?paper.dataset.ensemblePart:state.partId;
    if(!matches.has(partId))matches.set(partId,{groups:{note:[],chord:[],text:[]},tabHits:[]});
    const {groups,tabHits}=matches.get(partId);
    for (const node of paper.querySelectorAll('[data-note-id][role="button"],[data-chord-beat],[data-select-text]')) {
      if (!inside(node)) continue;
      if (node.dataset.noteId !== undefined) {
        groups.note.push(node.dataset.noteId);
        if (node.dataset.entryKind === 'tab') tabHits.push(node);
      } else if (node.dataset.chordBeat !== undefined) groups.chord.push(Number(node.dataset.chordBeat));
      else groups.text.push(Number(node.dataset.selectText));
    }
  }
  return matches;
}
function sheetDragHits(surface, rect) {
  const view = (surface.closest('.sheet-scroll') ?? surface).getBoundingClientRect();
  const left = Math.max(rect.left,view.left), right = Math.min(rect.right,view.right);
  const top = Math.max(rect.top,view.top), bottom = Math.min(rect.bottom,view.bottom);
  if (left >= right || top >= bottom) return {winner:null, tabHits:[]};
  const inside = node => {
    const bounds = node.getBoundingClientRect();
    return bounds.width>0 && bounds.height>0 && bounds.right>left && bounds.left<right && bounds.bottom>top && bounds.top<bottom;
  };
  const preferred = state.activeSelection?.kind ?? (state.ribbonTab==='chords'?'chord':'note');
  let best={winner:null,tabHits:[]};
  for(const [partId,{groups,tabHits}] of sheetDragCandidates(surface,inside)){
    const winner=dominantSheetSelection(groups,preferred),count=winner?.values.length??0;
    if(count&&(count>(best.winner?.values.length??0)||count===best.winner?.values.length&&partId===state.partId))
      best={winner:{...winner,partId},tabHits};
  }
  return best;
}
document.addEventListener('pointermove', event => {
  if (!drag || drag.pointerId !== event.pointerId || Math.abs(event.clientX-drag.x)+Math.abs(event.clientY-drag.y)<9 && !drag.box) return;
  if (!drag.box) { drag.box = document.createElement('div'); drag.box.className = 'selection-box'; (drag.surface.closest('#sheet-dialog')??document.body).append(drag.box); }
  drag.bounds = sheetDragBounds(drag,event);
  const {left,top,right,bottom} = drag.bounds;
  drag.box.style.cssText = `left:${left}px;top:${top}px;width:${right-left}px;height:${bottom-top}px`;
  if (drag.frame) return;
  drag.frame = requestAnimationFrame(() => {
    drag.frame = 0;
    const {winner,tabHits} = sheetDragHits(drag.surface,drag.bounds);
    const marked = new Set(winner?.kind === 'note' ? tabHits : []);
    for (const node of drag.tabPreview) if (!marked.has(node)) node.removeAttribute('data-tab-box-hit');
    for (const node of marked) if (!drag.tabPreview.has(node)) node.setAttribute('data-tab-box-hit','');
    drag.tabPreview = marked;
  });
});
function clearSheetDrag() {
  if (!drag) return;
  cancelAnimationFrame(drag.frame);
  drag.box?.remove();
  for (const node of drag.tabPreview) node.removeAttribute('data-tab-box-hit');
  drag = null;
}
document.addEventListener('pointerup', event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const rect=sheetDragBounds(drag,event), {box,surface}=drag;
  clearSheetDrag();
  if(!box)return;
  dragCompleted=true;setTimeout(()=>{dragCompleted=false;},0);
  if(state.busy)return;
  const {winner}=sheetDragHits(surface,rect);
  if(!winner){useSelection(null);if(surface.id==='editor-preview')refreshSheetDialog();return;}
  if(surface.id==='ensemble-sheet')activateEnsemblePart(winner.partId);
  if(winner.kind==='note'){
    const ids=new Set(winner.values);
    selectScoreNotes(state.edited.part.notes.filter(note=>ids.has(note.editId)||note.pitchEditIds?.some(id=>ids.has(id))));
    if(surface.id!=='editor-preview')$('#music-sheet')?.focus({preventScroll:true});
  }else if(winner.kind==='chord'){
    const first=measureAt(Math.min(...winner.values)),last=measureAt(Math.max(...winner.values));
    state.selectionMode='chords';
    useSelection({kind:'chord',first,last,anchor:first,chordBeats:winner.values},{inspector:'guitar'});
  }else selectScoreText(winner.values);
  if(surface.id==='editor-preview')refreshSheetDialog();
});
document.addEventListener('pointercancel', event => {
  if (drag?.pointerId === event.pointerId) clearSheetDrag();
});
window.addEventListener('blur',clearSheetDrag);
const builderMime='application/x-guitarist-companion-card';
let builderDrag=null;
function clearBuilderDrop(){document.querySelectorAll('.builder-drop-active').forEach(el=>el.classList.remove('builder-drop-active'));}
function clearBuilderDrag(){builderDrag=null;clearBuilderDrop();document.querySelectorAll('.builder-dragging').forEach(el=>el.classList.remove('builder-dragging'));}
document.addEventListener('dragstart',event=>{
  const handle=event.target.closest('[data-builder-bar-handle],[data-builder-chord-handle]');
  if(!handle||!state.builder||state.busy)return;
  const bar=handle.closest('[data-builder-measure]'),fromBar=Number(bar.dataset.builderMeasure);
  builderDrag={kind:handle.hasAttribute('data-builder-chord-handle')?'chord':'bar',fromBar,fromChord:handle.hasAttribute('data-builder-chord-handle')?Number(handle.dataset.builderChordHandle):null,barId:state.builder.model.bars[fromBar].id};
  event.dataTransfer.setData(builderMime,JSON.stringify(builderDrag));event.dataTransfer.effectAllowed='move';
  const card=handle.closest('.builder-event')||bar;
  event.dataTransfer.setDragImage(card,18,18);
  card.classList.add('builder-dragging');
});
function builderDropTarget(event){
  if(!builderDrag||!state.builder||state.busy||!event.dataTransfer.types.includes(builderMime))return null;
  if(builderDrag.kind==='chord'){
    const zone=event.target.closest('[data-builder-chord-drop]');
    if(zone)return {element:zone,bar:Number(zone.dataset.builderDropBar),index:Number(zone.dataset.builderChordDrop)};
    const card=event.target.closest('.builder-event'),bar=event.target.closest('[data-builder-measure]');if(!bar)return null;
    const bi=Number(bar.dataset.builderMeasure),ci=card?Number(card.dataset.builderEvent)+(event.clientX>card.getBoundingClientRect().left+card.clientWidth/2?1:0):state.builder.model.bars[bi].chords.length;
    return {element:bar.querySelector(`[data-builder-chord-drop="${ci}"]`),bar:bi,index:ci};
  }
  const zone=event.target.closest('[data-builder-bar-drop]');if(zone)return {element:zone,index:Number(zone.dataset.builderBarDrop)};
  const bar=event.target.closest('[data-builder-measure]');if(!bar)return null;
  const index=Number(bar.dataset.builderMeasure)+(event.clientX>bar.getBoundingClientRect().left+bar.clientWidth/2?1:0);
  return {element:document.querySelector(`[data-builder-bar-drop="${index}"]`),index};
}
document.addEventListener('dragover',event=>{
  const target=builderDropTarget(event);if(!target)return;
  event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';clearBuilderDrop();target.element?.classList.add('builder-drop-active');
});
document.addEventListener('drop',event=>{
  const target=builderDropTarget(event);if(!target)return;
  event.preventDefault();event.stopPropagation();const source=builderDrag;clearBuilderDrag();
  if(state.builder.model.bars[source.fromBar]?.id!==source.barId)return;
  try{
    if(source.kind==='bar'){
      const to=target.index-(target.index>source.fromBar?1:0);if(to!==source.fromBar)mutateBuilder(m=>moveBuilderBar(m,source.fromBar,to));
    }else{
      const to=target.index-(target.bar===source.fromBar&&target.index>source.fromChord?1:0);
      if(target.bar!==source.fromBar||to!==source.fromChord)mutateBuilder(m=>moveBuilderChord(m,source.fromBar,source.fromChord,target.bar,to));
    }
  }catch(error){notify(error.message,true);}
});
document.addEventListener('dragend',clearBuilderDrag);
window.addEventListener('dragover', event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
window.addEventListener('drop', event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (!state.busy) {
    const file=event.dataTransfer.files[0];
    Promise.resolve(api?.readDroppedFile?.(file)).then(opened=>openLocal(opened??file)).catch(error=>notify(error.message,true));
  }
});
function moveKeyboardMeasure(mode) {
  const cursor=noteEntry.cursor,grid=state.edited.score.measures;
  const target=measureKeyboardTarget(grid,cursor?measureAt(cursor.beat):state.measure,mode,cursor?.duration||1);
  if(!target)return;
  if(!cursor){useSelection({kind:'measure',first:target.index,anchor:target.index},{scroll:true});return;}
  const {noteId,...position}=cursor;
  const note=state.edited.part.notes.find(row=>Math.abs(row.beat-target.beat)<1e-7&&(row.staff??1)===cursor.staff&&
    (cursor.kind==='tab'?row.string===cursor.string:String(row.voice??1)===cursor.voice));
  noteEntry.select({...position,beat:target.beat,...(note?{noteId:note.editId}:{}),
    ...(cursor.kind==='staff'?{clef:staffClefAt(state.edited.part,grid,state.settings,cursor.staff,target.beat).clef}:{})});
  scrollToMeasure(target.index);
}

function clearKeyboardSelection() {
  clearSheetDrag();
  state.walkdownPick=false;
  state.walkdownAnchor=null;
  const first=state.activeSelection?.first;
  const startAfterClear=selectedPlaybackRange()?.start??noteEntry.cursor?.beat??
    state.edited.score.measures[first]?.start??playbackStartAfterClear;
  useSelection(null,{startAfterClear});
  $('#music-sheet')?.focus({preventScroll:true});
}

function deleteKeyboardSelection(event,measureDialog) {
  const chosen=state.activeSelection;
  if(!measureDialog&&chosen?.kind==='clef'){
    commitStaffClef(chosen.staff,chosen.beat,null,chosen.first);
    $('#music-sheet')?.focus({preventScroll:true});
  }else if(chosen?.kind==='text'){
    markMeasures('text','');
    useSelection(null);
  }else if(chosen?.kind==='rest'){
    runNoteOperation({type:'delete-rests',restIds:[chosen.restId]});
  }else if(chosen?.kind==='note'&&selectedNotes().length>0){
    runNoteOperation({type:'delete-notes',explicitRest:true});
  }else if(event)noteEntry.handleKey(event);
}

function restKeyboardSelection() {
  const cursor=noteEntry.cursor;
  if(state.activeSelection?.kind==='note'){runNoteOperation({type:'delete-notes',explicitRest:true});return;}
  if(cursor){
    const bar=state.edited.score.measures[measureAt(cursor.beat)];
    const duration=Math.min(bar.start+bar.length-cursor.beat,cursor.duration);
    runNoteOperation({type:'insert-rest',beat:cursor.beat,duration,staff:cursor.staff,voice:cursor.voice});
    return;
  }
  if(state.activeSelection?.kind!=='rest')notify('Klik op de tel waar je een rust wilt plaatsen.');
}

function clipboardMeasureSelection(){
  const active=state.activeSelection;
  return ['measure','line','page'].includes(active?.kind)?active:null;
}
function sameClipboardProject(){
  return keyboardClipboard?.workspace===clipboardWorkspace||Boolean(state.projectFileId&&state.projectFileId===keyboardClipboard?.fileId);
}
function clipboardNotesAt(beat){
  if(keyboardClipboard?.kind!=='notes')return [];
  const snapshot=keyboardClipboard.snapshot;
  return pastedNotes(sameClipboardProject()?snapshot:{...snapshot,partId:null},beat,state.edited.part);
}
function copyClipboardSelection(mode){
  const measures=clipboardMeasureSelection(),project={workspace:clipboardWorkspace,fileId:state.projectFileId};
  if(measures&&mode==='copy'){
    const snapshot=copyMeasurePassage(compositionBasis(),state.partId,measures);
    keyboardClipboard={...project,kind:'measures',snapshot};
    notify(measures.first===measures.last?'Maat gekopieerd.':'Maten gekopieerd.');render();return;
  }
  const snapshot=copyNotePassage(selectedNotes(),state.edited.part);
  if(!snapshot){if(mode==='copy')notify('Selecteer eerst noten of een maat (klik op het maatnummer).');return;}
  keyboardClipboard={...project,kind:'notes',snapshot};
  if(mode==='cut')runNoteOperation({type:'delete-notes'});
  else {notify(snapshot.notes.length===1?'Noot gekopieerd.':'Noten gekopieerd.');render();}
}
function pasteClipboardMeasures(before){
  const selection=clipboardMeasureSelection();
  if(!selection){notify('Klik op een maatnummer om de gekopieerde maten te plakken.');return;}
  const operation=pasteMeasurePassage(compositionBasis(),state.partId,keyboardClipboard.snapshot,{
    measureIndex:before?selection.first:selection.last,side:before?'before':'after',matchParts:sameClipboardProject(),
  });
  const material=appliedCompositionMaterial(state,operation);
  commitComposition(material.score,material.settings,material.practice,operation.label,{partStates:material.partStates,preserveWorkspace:true});
  const first=operation.measureIndices[0],last=operation.measureIndices.at(-1);
  useSelection({kind:'measure',first,last,anchor:first},{inspector:'measure',scroll:true});
  notify(operation.label,false,{actions:[['undo','Ongedaan maken']]});
}
function useKeyboardClipboard(mode){
  if(!hasPart())return;
  if(mode==='copy'||mode==='cut'){copyClipboardSelection(mode);return;}
  if(!keyboardClipboard){notify('Kopieer eerst noten of maten.');return;}
  const between=mode==='paste-between';
  if(keyboardClipboard.kind==='measures'){pasteClipboardMeasures(between);return;}
  const beat=noteEntry.cursor?.beat??selectedNotes()[0]?.beat??state.edited.score.measures[state.measure]?.start;
  if(between){
    const result=planNoteEdit({noteIds:[],measureIndices:[]},
      {type:'insert-time',measureIndex:measureAt(beat),beat,notes:clipboardNotesAt(0)});
    commitInsertedNote(result);return;
  }
  runNoteOperation({type:'paste-notes',beat,notes:clipboardNotesAt(beat)});
}

async function playFromStart() {
  stopPractice();
  state.loopLocked=false;
  state.practice={...state.practice,loopLocked:false};
  state.measure=0;
  useSelection(null);
  await transportPlay();
}

function stepKeyboardNotes(direction,event) {
  if(!noteEntry.cursor||selectedNotes().length>1)runNoteOperation({type:'diatonic',steps:direction});
  else if(event)noteEntry.handleKey(event);
}

function positionKeyboardNotes(direction,extend,event) {
  if(noteEntry.cursor&&!extend&&event){noteEntry.handleKey(event);return;}
  const notes=adjacentNotes(state.edited.part.notes,selectedNotes(),direction,extend);
  if(notes.length){selectScoreNotes(notes,{scroll:true});return;}
  const range=state.activeSelection;
  if(!extend){moveKeyboardMeasure(direction<0?'previous':'next');return;}
  if(range?.kind==='measure'){
    const first=Math.max(0,range.first+Math.min(0,direction));
    const last=Math.min(state.edited.score.measures.length-1,range.last+Math.max(0,direction));
    useSelection({kind:'measure',first,last,anchor:range.anchor},{scroll:true});
  }
}

const keyboardActions=new Map([
  ['keyboard-rest',restKeyboardSelection],
  ['keyboard-clear',clearKeyboardSelection],
  ['keyboard-delete',deleteKeyboardSelection],
  ['keyboard-step-up',event=>stepKeyboardNotes(1,event)],
  ['keyboard-step-down',event=>stepKeyboardNotes(-1,event)],
  ['keyboard-position-previous',event=>positionKeyboardNotes(-1,false,event)],
  ['keyboard-position-next',event=>positionKeyboardNotes(1,false,event)],
  ['keyboard-extend-left',event=>positionKeyboardNotes(-1,true,event)],
  ['keyboard-extend-right',event=>positionKeyboardNotes(1,true,event)],
  ...['previous','next','start','end'].map(mode=>['keyboard-measure-'+mode,()=>moveKeyboardMeasure(mode)]),
  ...['copy','cut','paste','paste-between'].map(mode=>['keyboard-'+mode,()=>useKeyboardClipboard(mode)]),
  ['keyboard-play-pause',()=>actions(state.playing&&!player.paused?'practice-pause':'transport-play')],
  ['keyboard-play-start',playFromStart],
]);
const restDurationFactors=new Map([['composition-tool:duration-double',2],['composition-tool:duration-halve',.5],['composition-tool:dot',1.5]]);

async function executeWorkspaceKey(name,event,{measureDialog=false}={}) {
  const factor=restDurationFactors.get(name), rest=factor&&selectedRest();
  if(rest){changeRestDuration(rest.duration*factor);return;}
  if(name.startsWith('keyboard-fret:')){noteEntry.handleKey(event);return;}
  if(name==='entry-add'&&noteEntry.cursor?.kind==='staff'){noteEntry.handleKey(event);return;}
  if(state.builder&&['undo','redo'].includes(name)){composerHistory(name);return;}
  if(keyboardActions.has(name))await keyboardActions.get(name)(event,measureDialog);
  else if(name.startsWith('composition-tool:')&&!compositionAvailability(getCompositionTool(name.slice(17))).enabled)return;
  else await actions(name);
  if(measureDialog)refreshSheetDialog();
}

document.addEventListener('keydown',event=>{
  if(!event.ctrlKey&&!event.altKey&&!event.metaKey&&['Enter',' '].includes(event.key)&&
    openNoteInsertion(event.target.closest?.('#sheet [data-note-insert-before]'),event))event.stopImmediatePropagation();
},true);
bindWorkspaceKeyboard(document,{
  read:()=>({busy:Boolean(state.busy),builder:state.builder,scoreOpen:hasPart(),
    selection:state.activeSelection,cursor:noteEntry.cursor,playing:state.playing,ribbonTab:state.ribbonTab,
    practicePanel:state.practicePanelOpen,compositionInput:compositionInputRequest}),
  ribbonNames:()=>Object.keys(ribbonNames),setRibbon,
  closeCompositionInput,clearBuilderSelection:()=>{state.builder.selectedBars=[];render();},
  hasSizePreview:()=>Boolean(sizePreview),selectSize:size=>selectSize(size,{fromPreview:true}),
  hasLayoutSelection:()=>Boolean(layoutSelection),selectLayoutRow,
  selectText:(index,refresh)=>{selectScoreText([index]);if(refresh)refreshSheetDialog();},
  selectClef:selectStaffClef,
  selectRest:target=>{if(!selectEnsembleItem(target,false))selectScoreRest(target.dataset.restId);},
  selectNote:(target,event)=>{
    if(selectEnsembleItem(target,event.shiftKey))return;
    if(!target.closest('#sheet')||!noteEntry.selectFromTarget(target,event))chooseSheetItem('note',target.dataset.noteId);
  },
  run:(name,event,options)=>executeWorkspaceKey(name,event,options).catch(error=>notify(error.message,true)),
  editorConfirmations:{
    get busy(){return Boolean(state.busy);},
    changeComposerMeter,syncBuilderInput,commitTempoControl,commitPracticeControl,commitWorkspaceControl,
    showEditorError,queueLayoutChange,autoLayoutForms,finishNumericSize,onError:error=>notify(error.message,true),
  },
});
document.addEventListener('focusin',event=>{
  if(state.busy||state.builder||!event.target.closest?.('#sheet')||!event.target.matches?.('[data-entry-kind]'))return;
  if(event.target.matches('[data-rest-id]'))return;
  if(!event.target.matches(':focus-visible'))return;
  if(state.activeSelection?.kind==='note'&&state.noteSelection.length>1)return;
  if(!noteEntry.cursor||!entryCursorMatches(event.target,noteEntry.cursor))noteEntry.selectFromTarget(event.target);
});

function updateKeyHelp(target){
  const help=$('.c-key-help');
  if(!help)return;
  const active=Boolean(target?.closest?.('#music-sheet'));
  help.setAttribute('aria-hidden',String(!active));
  if(active)help.textContent=selectedRest()
    ?'Rust · +/− wijzigt de duur · Delete verwijdert de rust.'
    :noteEntry.cursor?.kind==='tab'
    ?'TAB · 0 open snaar · typ de fret · R plaatst een rust · Delete maakt een rust van de noot.'
    :'Notenbalk · 1 voegt een noot toe · ↑ ↓ wijzigt toonhoogte · R plaatst een rust · Delete maakt een rust van de noot.';
}
document.addEventListener('focusin',event=>{
  const button=event.target.closest?.('#ribbon-tools [data-c-command]');
  if(button)setCommandLegend(button);
  updateKeyHelp(event.target);
});
document.addEventListener('pointerover',event=>{
  const button=event.target.closest?.('#ribbon-tools [data-c-command]');
  if(button)setCommandLegend(button);
});
document.addEventListener('pointerout',event=>{
  const from=event.target.closest?.('#ribbon-tools [data-c-command]');
  if(from&&!from.dataset.cReason&&!from.contains(event.relatedTarget))setCommandLegend(document.activeElement?.closest('#ribbon-tools [data-c-command]'));
});
document.addEventListener('toggle',event=>{
  if(event.target.matches?.('#ribbon-tools details[data-ribbon-task], #ribbon-tools details[data-ribbon-more]'))rememberRibbonTasks();
},true);
document.addEventListener('pointerdown',event=>{
  if(state.compactPane&&matchMedia('(max-width:899px)').matches&&event.target.closest?.('#music-sheet')){
    state.compactPane=false;
    $('.workspace-body')?.removeAttribute('data-c-pane-open');
  }
},true);

window.addEventListener('resize',()=>{refreshEditorPreview();fitBuilderPreview();revealCurrentPartTab();});
document.addEventListener('click',event=>{const summary=event.target.closest?.('#tool-panel details>summary');if(summary&&!summary.parentElement.open&&!docking.isDetached(state.ribbonTab)&&!state.ribbonExpanded){const details=summary.parentElement;setTimeout(()=>{if(details.isConnected&&details.open){state.ribbonExpanded=true;render();}},0);}});
document.addEventListener('toggle',event=>{if(event.target.matches?.('dialog'))docking.rendered();if(event.target.matches?.('.builder-live-preview')&&event.target.open)updateBuilderPreview();},true);

let toolScoreRef=null,toolScoreRevision=0;
function toolContext(){if(toolScoreRef!==state.edited?.score){toolScoreRef=state.edited?.score;toolScoreRevision++;}return JSON.stringify([toolScoreRevision,state.partId,selectedNoteIds(),state.selection,state.activeSelection,noteEntry.cursor,Boolean(state.builder),Boolean(document.querySelector('dialog[open]')),state.busy?.initial]);}
function buildToolPanel(key){
  if(key==='chords'&&hasPart()){
    return {html:'<section class="d5-detached-cards">'+chordDesk.reference()+'</section>',
      selection:selectionSummary().label,appearance:readInterfaceAppearance(),
      disabled:Boolean(state.busy||document.querySelector('dialog[open]')),dockArea:'ribbon',commandTarget:null};
  }
  if(!hasPart()||state.builder)return {disabled:true,html:state.builder?'<p>Ga terug naar de bladmuziek om dit gereedschap te gebruiken.</p>':'<p>Open een muziekstuk om dit gereedschap te gebruiken.</p>',selection:state.builder?'Kaarteditor geopend':'Geen actieve partij'};
  const before={inspector:state.inspector,ribbonTab:state.ribbonTab};
  try{state.inspector=areaInspector(key);state.ribbonTab=key;
    const template=document.createElement('template');template.innerHTML=workspaceTools();
    const detached=docking.isDetached(key);
    docking.layout.tools[key].detached=false;
    try{template.innerHTML=workspaceTools();}finally{docking.layout.tools[key].detached=detached;}
    const tools=template.content.querySelector('#ribbon-tools');
    tools?.querySelector('.ribbon-view-tools')?.remove();
    tools?.querySelectorAll('[data-action="c-command-list"],[data-action="c-search-all"]').forEach(control=>control.remove());
    tools?.removeAttribute('aria-labelledby');
    tools?.setAttribute('aria-label',ribbonNames[key]);
    const inspector=document.createElement('section');
    inspector.className='tool-properties';
    inspector.innerHTML=workspaceInspector();
    const inspectorSlot=tools?.querySelector('.ribbon-inspector-slot');
    inspectorSlot?.append(inspector);
    const noteCount=selectedNoteIds().length;
    return {disabled:Boolean(state.busy||document.querySelector('dialog[open]')),dockArea:docking.area(key),html:`${tools?.outerHTML||''}${inspectorSlot?'':inspector.outerHTML}`,selection:noteCount?`${noteCount} geselecteerde ${noteCount===1?'noot':'noten'}`:state.activeSelection?selectionSummary().label:'Hele partij',appearance:readInterfaceAppearance(),commandTarget:ribbonDialogs.detachedTarget?.tab===key?ribbonDialogs.detachedTarget:null};
  }finally{Object.assign(state,before);}
}
const docking=createWorkspaceDocking({api,buildPanel:buildToolPanel,context:toolContext,activate:setRibbon,
  controls:()=>[...document.querySelectorAll('#ribbon-tools input,#ribbon-tools select,#ribbon-tools textarea,#tool-panel input,#tool-panel select,#tool-panel textarea')].filter(field=>!field.matches('[data-c-filter]')),action:actions,render,notify});
const ribbonDialogs = createRibbonCommandDialogs({
  $, dialog, docking, escape, hasCommand: d5CommandAllowed, notify, rememberRibbonTasks,
  stationLabel, executeCommand: actions,
  setCommandLegend, setRibbon, state, workspaceInspector, workspaceTools,
});
const { openGlobalRibbonSearch, openRibbonHelp } = ribbonDialogs;
const { filePicker, acceptOpenFile, openProjectFile, chooseScan, openChosenFile, openLocal, runSave, exportDialog } =
  createProjectFiles({
    activeSheetTitle, adoptPartsWorkspace, api, chooseImported, clearUnchosenSource, confirmScanImport, dialog, docking,
    ensurePartSheet, escape, field, hasPart, notify, openSheetDialog, refreshRecents, render, saveBuilderProject, select,
    setDirty, setRibbon, startProject, state, task, workspaceDocument, workspaceSaveTitle,
  });
const { mixerPractice, partMonitoring, mixerPreset, mixerView, updatePartMix, mixSliderChanged, partVolume, mixerProperties } =
  createWorkspaceMixer({
    get editHistory() { return editHistory; },
    get practiceDraft() { return practiceDraft; },
    $, action, dialog, escape, iconAction, player, render, setDirty, state, syncHistoryControls, workspaceSnapshot,
  });
const chordDesk=createChordWorkspace({
  read:()=>({source:state.score,partId:state.partId,edited:state.edited,settings:state.settings,selection:state.selection,measure:state.measure,busy:Boolean(state.busy)}),
  selectBeat:chooseChord, render, buildBasis:compositionBasis,
  buildMaterial:(basis,model)=>composerMaterial({basis,model,fromWorkspace:true}),
  commit:result=>commitComposition(result.score,result.settings,result.practice??state.practice,result.label,{...(result.partStates?{partStates:result.partStates}:{})}),
  audition:d5Audition, setOptions, notify,
  advancedTools:()=>workspaceTools({tab:'chords',commandIndex:true}),
});
const d5Practice=createD5Practice({
  state,readFields:practiceFields,readDestination:practiceDestination,openingTempo,mixerView,practicePanel,tempoPanel,
  selectRange:selectPracticeRange,stop:stopPractice,run:actions,render,player,
  commit:label=>{editHistory?.commit(workspaceSnapshot(),{label});setDirty(true);render();},
  setMic:enabled=>{captureMic=enabled;setPracticeMicStatus('');},
});
function d5WavMaterial(range='all'){
  const setting=state.practice,all=state.score.parts.length>1,score=all?ensemblePracticeScore():state.edited.score;
  const selection=range==='selection';
  const plan=planPractice(score,{...setting,mode:'score',partId:state.partId,scope:all?'all':'part',
    firstMeasure:selection?setting.firstMeasure:1,lastMeasure:selection?setting.lastMeasure:score.measures.length,
    beatRange:selection?practiceDestination().item??undefined:undefined,bpm:setting.followTempo===false?setting.bpm:undefined,
    countInBars:0,loops:1,streamRepeats:false});
  return {plan,hasSelection:Boolean(state.activeSelection||state.loopLocked),
    instrumentProgram:setting.instrumentPreset??setting.instrumentProgram,
    mix:Object.fromEntries(state.score.parts.map(part=>[part.id,monitoredPracticeMix(mixerPractice(part.id)?.mix,part.id,state.soloParts)]))};
}
const d5Output=createD5Output({
  state,readPages:()=>[...document.querySelectorAll('#sheet .paper')],setOptions,openPage:openPaperPage,run:actions,
  exports:()=>exportPanel({formats:false}),wav:d5WavMaterial,stop:stopPractice,api,
  onWavSaved:file=>{state.exports=[file,...state.exports].slice(0,8);render();notify('WAV opgeslagen · '+file.name);},
});
function d5CommandAllowed(name){
  return commandRegistry.has(name)&&!/^(?:dock-|ribbon-more$|toggle-ribbon$|c-command-list$|toggle-inspector$|show-workspace-windows$)/.test(name);
}


const commandRegistry = createCommandRegistry({
  isBusy: () => Boolean(state.busy),
  onDisabled: setCommandLegend,
  commands: [
    {prefixes:['station:'],run:name=>activateD5Station(name.slice(8))},
    {prefixes:['d5-chord:'],run:(name,control)=>chordDesk.handle(name,control)},
    {prefixes:['d5-source:'],run:d5SourceAction},
    {prefixes:['d5-note-position:'],run:d5ChooseNotePosition},
    {prefixes:['d5-rest-duration:'],run:name=>changeRestDuration(Number(name.slice('d5-rest-duration:'.length)))},
    {ids:['d5-project-menu'],run:d5ProjectMenu},
    {ids:['d5-settings'],run:d5Settings},
    {ids:['d5-note-pitch'],run:d5ExactPitch},
    {ids:['d5-note-listen'],run:()=>d5Audition(selectedNotes().slice(0,1).map(note=>({...note,beat:0})),{tempo:96})},
    {ids:['d5-card-window'],run:()=>docking.open('chords')},
    {ids:['zoom-fit'],run:()=>setSheetZoom('fit')},
    {ids:['zoom-in','zoom-out'],run:name=>{const view=currentZoomView();if(view)zoomBy(view,undefined,name==='zoom-in'?-95:95);}},
    {ids:[...keyboardActions.keys()],run:name=>executeWorkspaceKey(name)},
    ...d5Practice.routes,
    ...d5Output.routes,
    ...bindCommandContext(navigationCommands, {
      get editHistory() { return editHistory; },
      $, changeView, dialog, dismissNotice, docking, escape, inspectScoreTheory, manageParts, notify,
      openGlobalRibbonSearch, openRibbonHelp, practiceFromSheet, render, restoreWorkspace,
      clearKeyboardSelection, revealRibbonTask, scrollToMeasure, setRibbon, setRibbonPreference, state, useSelection,
    }),
    ...bindCommandContext(notationCommands, {
      $, changeNotePitch, closeCompositionInput, commitComposition, compositionDialog,
      clearSelectedMeasureContent, deleteSelectedMeasures, editMeasureField, editSelectedMeter, insertSelectedMeasure, markMeasures,
      noteChoices, noteEntry, notify, openManualNotes, openStaffClefEditor, resetSheetItem,
      runCompositionTool, runNoteOperation, selectScoreNotes, selectedNoteIds, selectedNotes,
      selectedSheetItem, setOptions, state, updateMeasureSpan, useSelection,
    }),
    ...bindCommandContext(practiceCommands, {
      get editHistory() { return editHistory; },
      get practiceDraft() { return practiceDraft; },
      $, addTempoPoint, applyMetronome, authoredTempoRows, commitTempoControl, composeTempoForm, docking,
      inputGuide, mixerPractice, mixerProperties, notify, partVolume, player, practiceFields,
      refreshTempoGraph, render, revealRibbonTask, selectPracticeRange, setDirty, setOptions,
      setPracticeRepeats, setRibbon, state, stopPractice, syncPauseControl, syncSelectionDependents,
      transportPlay, updatePartMix, useSelection, workspaceSnapshot,
    }),
    ...bindCommandContext(filesCommands, {
      get playbackFrame() { return playbackFrame; },
      $, adoptPartsWorkspace, allowNew, api, changeView, clearUnchosenSource, compareSource,
      configurePart, filePicker, get, hasPart, initializeComposer, manageParts, newEmptyWorkspace, notify,
      openChosenFile, openLocal, openProjectFile, previewExample, render, request, runSave,
      saveCurrentPart, scrollToMeasure, selectPartAt, setDirty, state, stopPractice, task,
      updateTaskProgress, workspaceDocument,
    }),
    ...bindCommandContext(guitarCommands, {
      $, changeNeckPosition, chordBuilderTool, currentHarmonyContext, docking, get, notify, openComposer,
      openHarmonyTool, openProgression, render, setOptions, showRibbonEditor, showWalkdown, smartChords,
      state, theoryTool,
    }),
    ...bindCommandContext(composerCommands, {
      $, builderArrangement, chooseBuilderDuration, commitComposition, composerHistory,
      confirmBuilderLeave, distributeBuilderRhythm, hasPart, mutateBuilder, notify, player, render,
      setDirty, state, stopPractice, workspaceSaveTitle,
    }),
    ...bindCommandContext(layoutCommands, {
      get layoutSelection() { return layoutSelection; },
      get sizePreview() { return sizePreview; },
      $, api, exportDialog, layoutContext, notationAreas, notify, openSheetDialog, refreshEditorPreview,
      runSave, selectLayoutPage, setOptions, state,
    }),
  ],
});
api?.onRecognitionProgress?.(event=>{
  if(!state.busy)return;
  state.busy.recognizing=true;state.busy.phase=event.phase;
  state.busy.status=event.detail||state.busy.status;
  state.busy.page=event.page;state.busy.pageCount=event.pageCount;
  updateTaskProgress();
});
api?.onSaveBeforeClose?.(async()=>{
  let saved=false;
  try{
    captureSheetDrafts($('#tool-panel'));
    captureSheetDrafts($('#sheet-dialog'));
    if(!state.builder&&sheetDrafts.size){notify('Rond de invoer op het blad af voordat je opslaat en sluit.',true);return;}
    saved=await runSave('project')===true;
    if(saved)await api.setDirty(needsCloseSave());
  }catch(error){notify(error.message,true);}
  finally{await api.completeCloseSave(saved).catch(error=>notify(error.message,true));}
});
document.addEventListener('change', event => {
  const name=event.target.name;
  if(name!=='interfaceScale'&&name!=='interfaceTheme')return;
  saveInterfaceAppearance(name==='interfaceScale'?{scale:event.target.value}:{theme:event.target.value});
  docking.rendered();
});
newEmptyWorkspace({choose:false}).catch(error=>{
  const status=document.querySelector('#boot-screen span')??document.querySelector('#app');
  status.textContent='De werkruimte kon niet worden geopend. '+error.message;
});
