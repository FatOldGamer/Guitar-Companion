export const TRUMPET_BANK=Object.freeze({id:'gc-solo-trumpet',file:'GC Solo Trumpet.sf3',label:'Trompet in Bes',bankMSB:110,bankLSB:0,program:56});
export const TROMBONE_BANK=Object.freeze({id:'gc-tenor-trombone',file:'GC Tenor Trombone.sf3',label:'Tenortrombone',bankMSB:110,bankLSB:0,program:57});

export const SOLO_RECORDING_BANKS=Object.freeze([TRUMPET_BANK,TROMBONE_BANK]);
const banksByPreset=new Map(SOLO_RECORDING_BANKS.map(bank=>[`0:0:${bank.program}:0`,bank]));

export const soloRecordingBank=preset=>banksByPreset.get(preset.id);
