export const NAVIGATION_MODES = ['fine','coda','end'];

export const MAX_PERFORMANCE_MEASURES=10000;

/** A legacy Fine without an offset still stops after the written bar. */
export function validateFineOffset(bar){
  if(!Object.hasOwn(bar,'fineOffset'))return;
  if(bar.fine!==true||!Number.isFinite(bar.length)||!Number.isFinite(bar.fineOffset)||bar.fineOffset<=0||bar.fineOffset>bar.length){
    throw new Error('Plaats Fine na meer dan nul kwarttellen en binnen de maat.');
  }
}

/** One-based written measure visits, explicitly reviewed independently of signs. */
export function validatePerformanceOrder(order,measureCount){
  if(!Array.isArray(order)||!order.length||order.length>MAX_PERFORMANCE_MEASURES||
    !Number.isInteger(measureCount)||measureCount<1||
    order.some(number=>!Number.isInteger(number)||number<1||number>measureCount)){
    throw new Error('De expliciete uitvoeringsroute moet 1–10.000 bezoeken aan bestaande bronmaten bevatten.');
  }
  return order;
}

export function navigationCommand(bar) {
  if(bar?.daCapo) return {kind:'daCapo',mode:bar.daCapo};
  if(bar?.dalSegno) return {kind:'dalSegno',mode:bar.dalSegno};
  return null;
}

export function navigationLabel(bar) {
  const command=navigationCommand(bar);
  if(!command)return '';
  if(typeof bar.navigationText==='string'&&bar.navigationText.trim())return bar.navigationText.trim();
  const start=command.kind==='daCapo'?'D.C.':'D.S.';
  return start+(command.mode==='fine'?' al Fine':command.mode==='coda'?' al Coda':'');
}

export const fineLabel=bar=>typeof bar?.fineText==='string'&&bar.fineText.trim()?bar.fineText.trim():'Fine';
export const toCodaLabel=bar=>typeof bar?.toCodaText==='string'&&bar.toCodaText.trim()?bar.toCodaText.trim():'To Coda';

export function parseNavigationWords(text) {
  const words=String(text??'').trim();
  const match=/^(?:(D\s*\.?\s*C\s*\.?)|(D\s*\.?\s*S\s*\.?)|(Da\s+Capo)|(Dal\s+Segno))(?:\s+(?:al|to)\s+(Fine|Coda))?\s*[.!]?$/i.exec(words);
  if(!match)return null;
  return {kind:match[1]||match[3]?'daCapo':'dalSegno',mode:match[5]?.toLowerCase()??'end'};
}

const normalized=text=>String(text??'').trim().replace(/\s+/g,' ').toLowerCase();
export function isNavigationLabel(text,bar) {
  const value=normalized(text);
  if(!value)return false;
  if(bar?.toCoda&&(value===normalized(toCodaLabel(bar))||/^to coda[.!]?$/.test(value)))return true;
  if(bar?.fine&&value===normalized(fineLabel(bar)))return true;
  return Boolean(navigationCommand(bar)&&(value===normalized(navigationLabel(bar))||parseNavigationWords(text)));
}
