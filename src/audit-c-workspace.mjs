import {uiIcon} from './ui-icons.mjs';
import {asciiPitchText} from './project-genre.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const startRoutes=[
  ['library-search','search','Muziek zoeken'],
  ['open','score-file','Bestand openen'],
  ['new-score','file','Nieuw leeg blad'],
  ['example','score-preview','Voorbeeld proberen'],
];
const dateFormat=new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',year:'numeric'});

export function auditStart(recent=[]){
  return `<section class="c-start" aria-label="Starten">
    <div class="c-start-routes">${startRoutes.map(([id,icon,label])=>`<button type="button" class="button" data-action="${id}">${uiIcon(icon)}<strong>${label}</strong></button>`).join('')}</div>
    ${recent.length?`<div class="c-recents"><h3>Recent</h3>${recent.slice(0,5).map(row=>`<div><button type="button" class="button text-button" data-action="recent-open:${escape(row.fileId)}">${escape(row.title||row.name)}${row.missing?' · ontbreekt':''}</button>${Number.isFinite(Date.parse(row.lastOpened))?`<time datetime="${escape(row.lastOpened)}">${dateFormat.format(new Date(row.lastOpened))}</time>`:''}</div>`).join('')}</div>`:''}
  </section>`;
}

const principalLabels={
  'own':'Akkoordschema',
  'parts-manager':'Partijen beheren','part-add':'Partij toevoegen','inspector:source':'Bron bekijken',
  'composition-tool:select-notes':'Noten','composition-tool:select-measures':'Maten',
  'composition-tool:select-all':'Alle noten','select-all':'Alle maten',
  'composition-tool:insert-note':'Noot of rust','manual-score-entry':'Invoer met tekst',
  'entry-add':'Noot invoeren','entry-delete':'Noten wissen','composition-tool:delete-notes':'Noten → rusten',
  'composition-tool:semitone-down':'Halve toon lager','composition-tool:semitone-up':'Halve toon hoger',
  'composition-tool:duration-custom':'Nootwaarde','composition-tool:tie':'Overbinding',
  'composition-tool:insert-measure':'Maat erna','composition-tool:insert-measure-before':'Maat ervoor',
  'composition-tool:clear-measure-content':'Maatinhoud wissen','composition-tool:delete-measures':'Maten verwijderen',
  'composition-tool:meter':'Maatsoort','composition-tool:staff-clef':'Sleutel','composition-tool:repeat-start':'Herhaling begin','composition-tool:repeat-end':'Herhaling einde','composition-tool:navigation':'Sprongen',
  'composition-tool:dynamic':'Dynamiek','composition-tool:crescendo':'Crescendo','composition-tool:technique':'Gitaartechniek',
  'sheet-dialog:layout':'Pagina-indeling','sheet-dialog:dimensions':'Afmetingen','sheet-dialog:style':'Bladstijl en titel',
  'export-dialog:pdf':'PDF','export-dialog:xml':'MusicXML','export-dialog:midi':'MIDI',
  'save-project-as':'Opslaan als','part-export':'Partij opslaan','inspector:export':'Eerdere exports',
};

export function ribbonCommand(key,html){
  if(!html.startsWith('<button ')||!html.endsWith('</button>')||html.indexOf('</button>')!==html.length-9)return html;
  const openingEnd=html.indexOf('>');
  const attributes=html.slice(0,openingEnd);
  const text=attributes.match(/\baria-label="([^"]+)"/)?.[1];
  if(!text)return html;
  const label=principalLabels[key];
  const title=attributes.match(/\btitle="([^"]+)"/)?.[1];
  const unavailable=/\sdisabled(?:\s|$)/.test(attributes);
  const keypress=attributes.replace(/\sdisabled(?=\s|$)/,' aria-disabled="true"');
  const content=html.slice(openingEnd+1,-9);
  const iconAndText=content.replace(/<span>[^<]*<\/span>$/,'');
  const reason=unavailable&&title?.includes(' · ')?title.split(' · ').at(-1):'';
  return `${keypress} data-c-command${unavailable?` data-c-unavailable data-c-reason="${reason||'Kies een passende selectie om deze opdracht te gebruiken.'}"`:''}${key==='composition-tool:delete-measures'?' data-c-destructive':''}>${iconAndText}<span class="c-command-label">${label?escape(label):text.split(' · ')[0]}</span></button>`;
}

const commandAliases={
  'composition-tool:articulation-staccato':'staccato kort afkappen',
  'composition-tool:articulation-tenuto':'tenuto aanhouden',
  'composition-tool:barline':'maatstreep maatlijn barline',
  'composition-tool:delete-measures':'maat verwijderen weghalen',
  'composition-tool:clear-measure-content':'maat leegmaken wissen akkoorden noten rusten',
  'composition-tool:insert-measure':'maat toevoegen invoegen erna',
  'composition-tool:insert-measure-before':'maat toevoegen invoegen ervoor',
  'composition-tool:meter':'maatsoort maatwissel tijdsignatuur time signature',
  'composition-tool:repeat-end':'eindherhaling herhaalteken repeat',
  'composition-tool:repeat-start':'beginherhaling herhaalteken repeat',
  'composition-tool:staff-clef':'vioolsleutel bassleutel altsleutel g-sleutel f-sleutel c-sleutel clef',
  'composition-tool:tie':'boog verbinden verlengen tie',
  'composition-tool:slur':'legatoboog verbindingsboog slur',
  'harmony-tool:diatonic':'toonladder akkoorden toonsoort',
  'harmony-tool:inversions':'omkering inversie inversion',
  'harmony-tool:modes':'modus modi modaliteit modale toonladders',
  'harmony-tool:scales':'toonladder schaal toonreeks scales',
  'mixer-toggle':'volume geluid links rechts dempen solo',
  'ribbon:practice':'oefenen oefenen herhalen lus metronoom aftellen',
  'sheet-dialog:dimensions':'grootte tekst leesbaarheid',
  'sheet-dialog:layout':'marge regels maten pagina papier',
  'sheet-dialog:style':'titel lettertype stijl font akkoorddiagram',
};

const words=value=>asciiPitchText(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('nl').match(/[\p{L}\p{N}]+(?:#{1,2}[\p{L}\p{N}]*)?/gu)??[];

function oneTypo(term,word){
  if(term.length<4||Math.abs(term.length-word.length)>1)return false;
  const index=[...term].findIndex((letter,i)=>letter!==word[i]);
  if(index<0)return true;
  if(term.length>word.length)return term.slice(index+1)===word.slice(index);
  if(term.length<word.length)return term.slice(index)===word.slice(index+1);
  return term.slice(index+1)===word.slice(index+1)||
    term[index]===word[index+1]&&term[index+1]===word[index]&&term.slice(index+2)===word.slice(index+2);
}

export function commandMatches(action,label,query,group=''){
  const indexed=words(`${label} ${group} ${action.slice(action.indexOf(':')+1)} ${commandAliases[action]??''}`);
  return words(query).every(term=>indexed.some(word=>word.includes(term)||oneTypo(term,word)));
}

function ribbonCommandText(button){
  const accessible=button.getAttribute('aria-label')?.split(' · ')[0]??'';
  const label=button.querySelector('.c-command-label')?.textContent?.trim()||accessible||button.textContent.trim();
  const group=button.closest('.ribbon-button-group')?.getAttribute('aria-label')?.split(' · ')[0]??'';
  return {label,group,searchLabel:`${label} ${accessible}`};
}

export function ribbonCommandIndex(root,tab,label){
  return [...root.querySelectorAll('button[data-action]')].flatMap(button=>{
    const text=ribbonCommandText(button);
    return text.label?[{tab,tabLabel:label,action:button.dataset.action,...text}]:[];
  });
}

export function searchRibbonCommands(index,query){
  const phrase=words(query).join(' ');
  if(!phrase)return [];
  const best=new Map();
  for(const item of index){
    if(!commandMatches(item.action,item.searchLabel,query,item.group))continue;
    const label=words(item.searchLabel).join(' ');
    const rank=words(item.label).join(' ')===phrase?0:label.includes(phrase)?1:2;
    if(!best.has(item.action)||rank<best.get(item.action).rank)best.set(item.action,{item,rank});
  }
  return [...best.values()].sort((a,b)=>a.rank-b.rank).map(({item})=>item);
}

export function findRibbonCommand(root,action){
  if(!root)return null;
  const button=[...root.querySelectorAll('button[data-action]')].find(item=>item.dataset.action===action);
  if(!button)return null;
  for(let container=button.parentElement;container&&container!==root;container=container.parentElement){
    if(container.matches('details'))container.open=true;
  }
  return button;
}

const searchDisclosure = new WeakMap();
export function filterRibbonCommands(root,query){
  if(!root)return;
  const searching=words(query).length>0;
  let visible=0;
  for(const button of root.querySelectorAll('[data-c-command]')){
    const {searchLabel,group}=ribbonCommandText(button);
    button.hidden=searching&&!commandMatches(button.dataset.action,searchLabel,query,group);
    if(!button.hidden)visible++;
  }
  for(const region of root.querySelectorAll('.ribbon-button-group, details.ribbon-task, details[data-ribbon-more]')){
    const commands=region.querySelectorAll('[data-c-command]');
    region.hidden=searching&&commands.length>0&&![...commands].some(button=>!button.hidden);
    if(region.tagName!=='DETAILS'||!commands.length)continue;
    if(searching){
      if(!searchDisclosure.has(region))searchDisclosure.set(region,region.open);
      if(!region.hidden)region.open=true;
    }else if(searchDisclosure.has(region)){
      region.open=searchDisclosure.get(region);
      searchDisclosure.delete(region);
    }
  }
  const result=root.querySelector('[data-c-command-results]');
  if(result){
    const scope=result.closest('[data-c-search-scope]')?.dataset.cSearchScope;
    result.hidden=!searching;
    result.textContent=(visible===0?'Geen opdracht gevonden':`${visible} ${visible===1?'opdracht':'opdrachten'}`)+(scope?` in ${scope}`:'')+'.';
  }
}

export function describeRibbonCommand(button){
  return button?.title||button?.getAttribute('aria-label')||'Wijs een opdracht aan of gebruik Tab voor uitleg.';
}

export const ribbonLegendShowsScore=hint=>/^Selecteer|^Klik eerst/i.test(hint??'');

export function updateRibbonLegend(root,button){
  const legend=root?.querySelector('#c-command-legend');
  if(!legend)return;
  const hint=button?.dataset.cReason||(!button?legend.dataset.default:'');
  const description=hint||describeRibbonCommand(button);
  if(legend.textContent!==description){
    legend.textContent=description;
    legend.title=description;
    legend.scrollTop=0;
  }
  const pick=legend.parentElement.querySelector('[data-action="c-focus-score"]');
  pick?.classList.toggle('c-command-available',ribbonLegendShowsScore(hint));
}

export const tabReadability={
  normal:{tabNumberSize:100,tabHeight:100,noteSize:100,staffHeight:100,gripSize:100,legendGripSize:100},
  large:{tabNumberSize:125,tabHeight:125,noteSize:110,staffHeight:112,gripSize:125,legendGripSize:120},
  extra:{tabNumberSize:155,tabHeight:155,noteSize:125,staffHeight:125,gripSize:150,legendGripSize:140},
};
