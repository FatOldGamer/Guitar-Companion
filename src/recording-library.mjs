import catalog from './recording-catalog.json' with {type:'json'};
import {MS_BASIC_LICENSE_SOURCE,recordingLicense} from './recording-licenses.mjs';

export const RECORDING_CATEGORIES = Object.freeze({
  aerophone:'Aerofonen', chordophone:'Chordofonen', idiophone:'Idiofonen',
  membranophone:'Membranofonen', electrophone:'Elektrofonen',
});
const categoryNames={aerophone:'aerofoon',chordophone:'chordofoon',idiophone:'idiofoon',membranophone:'membranofoon',electrophone:'elektrofoon'};

export const RECORDING_BANKS = Object.freeze(catalog.map(entry => Object.freeze({
  ...entry, label:entry.name, file:`recordings/${entry.file}`,
  range:Object.freeze(entry.range), aliases:Object.freeze(entry.aliases ?? []),
  techniques:Object.freeze(entry.techniques ?? []), source:Object.freeze(entry.source),
})));

export function recordingLicenseList() {
  return [...RECORDING_BANKS, {id:'ms-basic', name:'MS Basic · algemene klanken', source:MS_BASIC_LICENSE_SOURCE}]
    .map(({id,name,source,aliases})=>({id,name,source,aliases,license:recordingLicense(source)}))
    .sort((a,b)=>a.name.localeCompare(b.name,'nl'));
}

const byId = new Map(RECORDING_BANKS.map(bank => [`gc:${bank.id}`, bank]));
const parents = new Map(RECORDING_BANKS.map(bank => [bank.id,bank]));
const techniques = new Map(RECORDING_BANKS.filter(bank=>bank.techniqueOf&&bank.technique)
  .map(bank=>[`${bank.techniqueOf}:${bank.technique}`,bank]));
export const RECORDED_TECHNIQUES = Object.freeze([...new Set(['arco','fingerstyle','pick-down','pick-up',
  ...RECORDING_BANKS.map(bank=>bank.technique).filter(Boolean)])]);
for (const bank of RECORDING_BANKS) {
  if (bank.defaultFor !== undefined) byId.set(`0:0:${bank.defaultFor}:0`, bank);
  if (bank.isDrum && bank.id==='acoustic-jazz-drum-kit') {
    for(const program of [0,32])byId.set(`0:0:${program}:1`,bank);
  }
}

export function recordingBank(preset) {
  const id = typeof preset === 'string' ? preset : preset?.id;
  return byId.get(id);
}

// Deliberately keep the legacy banks' addresses and identifiers. Published
// projects can select a named recording while MIDI retains the GM program.
export function recordingAddress(bank) {
  return {bankMSB:bank.bankMSB, bankLSB:bank.bankLSB, program:bank.patchProgram ?? bank.program};
}

export function recordedInstrumentSearch(bank) {
  return [bank.name, bank.family, RECORDING_CATEGORIES[bank.category], categoryNames[bank.category],
    bank.excitation,bank.source.name,...bank.techniques,...bank.aliases].filter(Boolean).join(' ');
}

export function recordingTechnique(bank,technique) {
  if(!bank)return undefined;
  const parent = bank.techniqueOf ? parents.get(bank.techniqueOf) : bank;
  const mark=['pick-down','pick-up'].includes(technique)?'plectrum':technique;
  const toBase=mark==='arco'&&parent?.techniques?.includes('arco')||mark==='fingerstyle'&&parent?.id==='classical-nylon-guitar';
  const target=toBase?parent:techniques.get(`${parent?.id}:${mark}`);
  return target!==bank ? target : undefined;
}

