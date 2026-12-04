import {melodicInstrumentSymbol} from './recording-symbols-melodic.mjs';
import {percussionInstrumentSymbol} from './recording-symbols-percussion.mjs';
import {recordingBank} from './recording-library.mjs';

const categorySymbols={
  strings:'<g transform="rotate(38 16 16)"><path d="M14 12c-3.8-.5-5.8 2-4.2 4.8 1 1.7.7 2.6-.9 4.2C4.7 25.1 8 29.5 16 29.5s11.3-4.4 7.1-8.5c-1.6-1.6-1.9-2.5-.9-4.2 1.6-2.8-.4-5.3-4.2-4.8M14.4 5.8v11.5m3.2-11.5v11.5M13.8 1.8h4.4L18 5.8h-4zM12.8 25.4h6.4m-3.2-2v-5.2"/><circle cx="16" cy="20.1" r="2.4"/></g>',
  wind:'<path d="M2.6 12.7h3l1 1.7h13.1c3.1 0 6.1-1.6 9.7-4.3v10.6c-3.6-2.7-6.6-4.3-9.7-4.3H6.6l-1 1.7h-3zM9 16.5v4.8c0 2.8 2.5 4.6 5.3 4.6h2.2c3.7 0 6.1-3 6.1-6.1v-2.5m-2.1-.5v3.1a4 4 0 0 1-4 4h-2.2c-1.9 0-3.2-1.1-3.2-2.6v-4.8m1-2.1v-3.6m3.7 3.6v-3.6m3.7 3.6v-3.6m-8.7 0h2.6m1.1 0h2.6m1.1 0h2.6"/>',
  keys:'<rect x="2.5" y="7" width="27" height="18" rx="1.6"/><path d="M6.36 16.7V25m3.85-8.3V25m3.86-18v18m3.86-8.3V25m3.86-8.3V25m3.85-8.3V25"/><path fill="currentColor" stroke="none" d="M5.35 7h2v10h-2zm3.85 0h2v10h-2zm7.72 0h2v10h-2zm3.86 0h2v10h-2zm3.85 0h2v10h-2z"/>',
  percussion:'<ellipse cx="16" cy="16.4" rx="12.5" ry="4.2"/><path d="M3.5 16.4v7.1c0 2.3 5.6 4.2 12.5 4.2s12.5-1.9 12.5-4.2v-7.1M4.2 21c2.2 2 6.5 3 11.8 3s9.6-1 11.8-3M7.4 19.4v6.4m8.6-5v7m8.6-8.4v6.4M6.1 4.7l10.8 7.5m9-7.5-10.8 7.5"/><path d="M4.8 3.8l1.3.9m21.1-.9-1.3.9" stroke-width="2.6"/>',
  electronic:'<rect x="3" y="6" width="26" height="20" rx="2.5"/><rect x="6" y="9" width="20" height="11" rx="1"/><path d="M8.2 14.5h4l2.7-3.6 3.4 7.2 2.7-3.6h2.8M8 23h2m12 0h2"/>',
  generic:'<rect x="3" y="5" width="26" height="22" rx="3"/><path d="M7 11h18M7 16h18M7 21h18"/><circle cx="11" cy="11" r="2" fill="var(--sheet-white,white)"/><circle cx="20" cy="16" r="2" fill="var(--sheet-white,white)"/><circle cx="14" cy="21" r="2" fill="var(--sheet-white,white)"/>',
  legacy:'<path d="M3.5 12.5h5.1l6.9-5.5v18l-6.9-5.5H3.5zM20 12.1a5.5 5.5 0 0 1 0 7.8m3.5-11a10 10 0 0 1 0 14.2"/>',
};

const genericTypes={
  'piano-en-toetsen':['keys','piano'],'gestemd-slagwerk':['percussion','xylofoon'],
  'orgel-en-accordeon':['keys','orgel'],'gitaar':['strings','gitaar'],bas:['strings','basgitaar'],
  strijkers:['strings','viool'],'ensembles-en-stemmen':['strings','cello'],
  koperblazers:['wind','trompet'],'saxofoon-en-houtblazers':['wind','saxofoon'],fluiten:['wind','dwarsfluit'],
  synthsoloklanken:['electronic','fm-synthesizer'],synthachtergronden:['electronic',''],
  klankeffecten:['legacy',''],'wereldinstrumenten':['strings','ukulele'],
  slagwerkklanken:['percussion','bekken'],'omgeving-en-effecten':['electronic',''],
  'drumstellen-en-slagwerk':['percussion','drumstel'],
};

const techniqueSymbols={
  vibrato:'<path d="M0 4q1.2-4 2.4 0t2.4 0T7.2 4"/>',
  bowed:'<path d="M1 1l6 6M1 3l4 4M1 1v2m4 4h2"/>',
  pizzicato:'<path d="M1 6V1m3 5V1m3 5V1M2 3q4-3 5-1"/>',
  plectrum:'<path d="M1 1q3-1 6 0v2L4 7 1 3Z"/>',
  staccato:'<path d="M5 0v4m-1 4h.1"/><ellipse cx="3.7" cy="4.4" rx="1.6" ry=".9"/>',
};

function instrumentSymbol(category,type,bank){
  return category==='percussion'?percussionInstrumentSymbol(type,bank):melodicInstrumentSymbol(category,type,bank);
}

export function recordingSymbolContent(level,category,type,bank){
  const family=categorySymbols[category]??categorySymbols.legacy;
  if(level==='category')return family;
  if(category==='generic'&&genericTypes[type]){
    const [instrumentFamily,representative]=genericTypes[type];
    return instrumentSymbol(instrumentFamily,representative) || categorySymbols[instrumentFamily];
  }
  const base=instrumentSymbol(category,type);
  const exact=bank&&instrumentSymbol(category,type,bank);
  if(exact&&exact!==base)return exact;
  const parent=bank?.techniqueOf&&instrumentSymbol(category,type,recordingBank(`gc:${bank.techniqueOf}`));
  const symbol=parent||base||family;
  const technique=bank?.technique&&Object.hasOwn(techniqueSymbols,bank.technique)?techniqueSymbols[bank.technique]:null;
  return technique?`${symbol}<g transform="translate(22 22)" stroke-width="1.15"><rect width="9" height="9" rx="2" fill="white"/><g transform="translate(1 1)">${technique}</g></g>`:symbol;
}

export function recordingSymbol(content,take){
  // If two takes share a model and playing method, identify the take without inventing a physical difference.
  const badge=take?`<rect x="18" y="21" width="13" height="10" rx="2" fill="white" stroke-width="1"/><text x="24.5" y="28.4" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor" stroke="none">${take}</text>`:'';
  return `<svg class="recording-symbol" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}${badge}</svg>`;
}
