import {CHORD_DURATIONS,chordDurationText,chordDurationBeats} from './chord-builder-model.mjs';
import {uiIcon} from './ui-icons.mjs';
import {strumSummary} from './strumming.mjs';
import {romanNumeral} from './harmony-theory.mjs';
import {scoreKeyOptions} from './new-score-ui.mjs';
import {asciiPitchText} from './project-genre.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const preset=value=>CHORD_DURATIONS.find(d=>chordDurationText(d.duration)===chordDurationText(value));
const iconButton=(action,label,icon,extra='')=>`<button type="button" class="button icon-button" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${uiIcon(icon)}</button>`;

export function composerChordDegree(symbol,key){
  if(!symbol||symbol==='N.C.')return '';
  try{
    const {label}=romanNumeral(symbol,{key:key.replace(/m$/,''),mode:key.endsWith('m')?'minor':'major'});
    return label==='?'?'':label;
  }catch{return '';}
}

export function composerHeader(b){
  return `<button type="button" class="button composer-back" data-action="builder-cancel">${uiIcon('back')}Terug naar bladmuziek</button>
    <div class="workspace-title"><h1>${b.fromWorkspace?'Compositie bewerken':'Akkoordschema maken'}</h1></div>
    <div class="workspace-top-actions">${iconButton('builder-undo','Ongedaan maken · Ctrl+Z','undo',b.history?.canUndo?'':'disabled')}${iconButton('builder-redo','Opnieuw uitvoeren · Ctrl+Y','redo',b.history?.canRedo?'':'disabled')}${iconButton('save-project','Muziekstuk opslaan · Ctrl+S','save')}</div>`;
}

/** A written note value, independent of installed music fonts. */
export function durationGlyph(value,{large=false}={}){
  const duration=preset(value),id=duration?.id||'',beats=chordDurationBeats(value);
  const open=id==='whole'||id.startsWith('half'),whole=id==='whole';
  const flags=id.startsWith('eighth')?1:id.startsWith('sixteenth')?2:id==='thirty-second'?3:0;
  const dot=id.includes('-dot'),triplet=id.includes('triplet');
  const custom=!duration;
  return `<svg class="duration-glyph${large?' large':''}" viewBox="0 0 54 72" aria-hidden="true" focusable="false"><ellipse cx="20" cy="51" rx="9" ry="6.2" transform="rotate(-18 20 51)" fill="${open?'none':'currentColor'}" stroke="currentColor" stroke-width="2.5"/>${whole?'':`<path d="M28 49V12" fill="none" stroke="currentColor" stroke-width="2.7"/>`}${Array.from({length:flags},(_,i)=>`<path d="M28 ${13+i*10}c3 7 16 10 8 22 3-10-6-10-8-15" fill="currentColor"/>`).join('')}${dot?'<circle cx="39" cy="49" r="3.2" fill="currentColor"/>':''}${triplet?'<text x="16" y="13" font-size="13" fill="currentColor">3</text>':''}${custom?`<text x="27" y="69" text-anchor="middle" font-size="10" fill="currentColor">${esc(Number(beats.toFixed(3)))}</text>`:''}</svg>`;
}

export function durationChoices({current,remaining}={}){
  return `<div class="duration-choice-grid" role="group" aria-label="Nootwaarde">${CHORD_DURATIONS.map(d=>{
    const selected=current&&chordDurationText(current)===chordDurationText(d.duration),completes=Number.isFinite(remaining)&&Math.abs(remaining-d.beats)<.000001;
    return `<button type="button" class="duration-choice" data-duration-id="${d.id}" ${completes?'data-completes="true"':''} aria-pressed="${Boolean(selected)}" title="${esc(d.label)}${completes?' · maakt de maat compleet':''}" aria-label="${esc(d.label)}${completes?' · maakt de maat compleet':''}">${durationGlyph(d.duration,{large:true})}</button>`;
  }).join('')}</div>`;
}

/** The strip uses literal timing even when a short card needs extra room for its controls. */
export function durationTrack(chords,capacity){
  const beats=chords.map(chord=>chordDurationBeats(chord.duration));
  const used=beats.reduce((sum,length)=>sum+length,0),length=Math.max(used,capacity);
  const segment=value=>`<span style="--time-share:${value/length*100}%"></span>`;
  return `<div class="chord-timing-track" aria-hidden="true" ${used>capacity+1e-7?'data-overflow':''}>${length?beats.map(segment).join(''):''}</div>`;
}

export function composerView(b,{guitarCapable=true}={}){
  const m=b.model,meta=m.metadata,text=b.mode==='text',selected=new Set(b.selectedBars||[]);
  const shownMeter=(selected.size?m.bars.find(bar=>selected.has(bar.id))?.meter:null)||meta.meter;
  const chord=(event,bi,ci)=>{
    const duration=chordDurationText(event.duration),label=preset(event.duration)?.label||duration+' kwarttellen',degree=composerChordDegree(event.symbol,m.bars[bi].key);
    const pattern=strumSummary(event.strumming);
    const strumming=guitarCapable?`<button type="button" class="button strumming-card-button" data-action="builder-strumming:${bi}:${ci}" aria-pressed="${Boolean(pattern)}" title="Aanslag per tel aanpassen" aria-label="Aanslag aanpassen · ${esc(event.symbol)}">${uiIcon('brush-down')}<span>${esc(pattern||'Aanslag')}</span></button>`:'';
    return `<div class="builder-event" data-builder-event="${ci}" style="--card-beats:${chordDurationBeats(event.duration)}"><div class="builder-event-top"><button type="button" class="drag-handle" draggable="true" data-builder-chord-handle="${ci}" aria-label="Akkoord ${ci+1} in maat ${bi+1} verslepen" title="Akkoord verslepen">${uiIcon('drag')}</button>${iconButton(`builder-chord-remove:${bi}:${ci}`,'Akkoord verwijderen','close')}</div><input name="chord" data-builder-chord="${ci}" value="${esc(asciiPitchText(event.symbol))}" aria-label="Akkoord ${ci+1} in maat ${bi+1}" aria-describedby="builder-degree-${bi}-${ci}" list="chord-ideas" maxlength="80" autocomplete="off">
    <span class="builder-event-function" id="builder-degree-${bi}-${ci}" data-builder-degree="${ci}" title="Akkoordtrap in ${esc(m.bars[bi].key)}">${esc(degree)}</span><button type="button" class="event-duration" data-action="builder-duration:${bi}:${ci}" data-builder-duration="${ci}" data-duration-value="${duration}" aria-label="Nootwaarde: ${esc(label)}" title="${esc(label)} · wijzigen">${durationGlyph(event.duration,{large:true})}</button>${strumming}</div>`;
  };
  const drop=(bi,ci)=>`<span class="chord-drop" data-builder-chord-drop="${ci}" data-builder-drop-bar="${bi}" aria-hidden="true"></span>`;
  const bars=m.bars.map((bar,i)=>`<div class="builder-measure-slot"><span class="bar-drop" data-builder-bar-drop="${i}" aria-hidden="true"></span><article class="chord-cell builder-measure" data-builder-measure="${i}" data-bar-id="${esc(bar.id)}" ${selected.has(bar.id)?'data-card-selected':''}><header><input type="checkbox" class="measure-checkbox" data-builder-select="${i}" aria-label="Maat ${i+1} selecteren" ${selected.has(bar.id)?'checked':''}><strong>Maat ${i+1}</strong><span class="builder-meter">${bar.meter.join('/')}</span>${iconButton(`builder-remove:${i}`,'Maat '+(i+1)+' verwijderen','close',m.bars.length<2?'disabled':'')}</header><div class="builder-events">${bar.chords.map((e,ci)=>drop(i,ci)+chord(e,i,ci)).join('')}${drop(i,bar.chords.length)}<button type="button" class="add-event" data-action="builder-chord-add:${i}" title="Akkoord toevoegen" aria-label="Akkoord toevoegen aan maat ${i+1}">${uiIcon('plus')}</button></div>${durationTrack(bar.chords,chordDurationBeats(bar.capacityDuration??[bar.meter[0]*4,bar.meter[1]]))}<div class="builder-card-footer"><button type="button" class="drag-handle" draggable="true" data-builder-bar-handle title="Maat verslepen" aria-label="Maat ${i+1} verslepen">${uiIcon('drag')}</button><details class="builder-card-menu"><summary title="Maat verplaatsen met toetsenbord" aria-label="Maat verplaatsen met toetsenbord">···</summary>${iconButton(`builder-left:${i}`,'Maat naar links','back',i?'':'disabled')}${iconButton(`builder-right:${i}`,'Maat naar rechts','next',i<m.bars.length-1?'':'disabled')}</details><span data-builder-fill="${i}" class="builder-beat-fill"></span></div><span class="builder-error" data-builder-error="${i}" id="builder-error-${i}" role="status"></span></article></div>`).join('');
  return `<section class="chord-builder composer-editor"><form id="chord-builder" data-form="chord-builder"><div class="builder-topline"><div class="builder-metadata"><label class="field"><span>Titel</span><input name="title" value="${esc(meta.title)}" maxlength="240" required></label><label class="field builder-key"><span>Toonsoort</span><select name="builderKey">${scoreKeyOptions(meta.key)}</select></label><label class="field"><span>BPM</span><input name="bpm" type="number" step="any" min="15" max="1000" value="${meta.tempo}" required></label><label class="field custom-meter"><span>Maatsoort</span><span><input type="number" name="meterNumerator" min="1" max="32" step="1" value="${shownMeter[0]}" aria-label="Aantal tellen" required><span>/</span><input type="number" name="meterDenominator" min="1" max="64" step="1" value="${shownMeter[1]}" aria-label="Telwaarde" required></span></label></div><div class="builder-mode-switch" role="group" aria-label="Invoerweergave"><button type="button" data-action="builder-mode:cards" aria-pressed="${!text}">${uiIcon('chords')}Kaarten</button><button type="button" data-action="builder-mode:text" aria-pressed="${text}">${uiIcon('text')}Tekst</button></div></div><datalist id="chord-ideas">${['C','Am','F','G7','Gm','Gm6','Dm','Em','Bb','Cm7','F7','Ab#5','C/E','N.C.'].map(v=>`<option value="${v}">`).join('')}</datalist>${text?`<div class="builder-text"><label for="builder-text-input">Eén maat tussen | tekens</label><textarea id="builder-text-input" name="chordText" data-builder-text rows="8" spellcheck="false">${esc(b.textDraft??b.canonicalText??'')}</textarea><details><summary>Tekst en nootwaarden</summary><p>| C | Am | F | G7 |. Met nootduur in kwarttellen: | Gm@3 Gm6@1 |.</p></details></div>`:`<div class="composer-selection-tools"><label class="check"><input type="checkbox" data-builder-select-all ${selected.size===m.bars.length?'checked':''}>Alle maten</label><button type="button" class="button" data-action="builder-rhythm">${durationGlyph([1,1])}${selected.size?'Geselecteerde maten verdelen':'Alle maten verdelen'}</button><span>${selected.size?selected.size+' geselecteerd':''}</span></div><div class="chord-cells builder-bars">${bars}<span class="bar-drop" data-builder-bar-drop="${m.bars.length}" aria-hidden="true"></span><button type="button" class="chord-cell add-cell" data-action="builder-add">${uiIcon('plus')}Maat</button></div>`}<div class="builder-bottom"><span id="builder-status" role="status"></span><div><button type="button" class="button" data-action="builder-listen">${uiIcon('play')}Luisteren</button><button type="button" class="button" data-action="builder-stop" title="Luisteren stoppen">${uiIcon('stop')}</button><button type="submit" data-builder-continue class="button primary">${uiIcon('file')}${b.fromWorkspace?'Wijzigingen in bladmuziek':'Bekijk bladmuziek'}</button></div></div></form><details class="builder-live-preview"><summary>Bladmuziek en grepen bekijken</summary><div class="builder-preview sheet-root" aria-label="Voorbeeld van je compositie"></div></details></section>`;
}
