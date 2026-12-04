import { instrumentPlaybackPreset } from './instruments.mjs';
import { recordingBank } from './recording-library.mjs';

// GM percussion keys are instrument identities, not chromatic pitches.
const drums={35:['F',4],36:['F',4],37:['C',5,'x'],38:['C',5],40:['C',5],41:['G',4],43:['A',4],45:['B',4],47:['D',5],48:['E',5],50:['F',5],42:['G',5,'x'],44:['G',5,'x'],46:['G',5,'x'],49:['A',5,'x'],51:['F',5,'x'],52:['A',5,'x'],55:['A',5,'x'],57:['A',5,'x'],59:['F',5,'x'],80:['A',5,'x'],81:['A',5,'x']};
const kitVoices=[[36,'Bassdrum'],[38,'Snare'],[42,'Gesloten hi-hat'],[46,'Open hi-hat'],[45,'Tom'],[51,'Ride'],[80,'Gedempte triangel'],[81,'Open triangel']];

export function percussionInstrumentVoices(part){
  const bank=recordingBank(instrumentPlaybackPreset(part));
  if(!bank?.keys?.length)return kitVoices;
  if(bank.isDrum)return kitVoices.filter(([key])=>bank.keys.includes(key));
  const note=part.defaultDrumPitch??bank.playbackKey??bank.keys[0];
  const playable=bank.keys.filter(key=>key!==note&&key!==bank.playbackKey);
  return [[note,'Standaardaanslag'],...playable.map(key=>[key,part.instrumentType==='triangle'?({80:'Gedempt',82:'Roffel'})[key]??`Aanslag ${key}`:`Aanslag ${key}`])];
}

export function percussionEntryDisplay(midi){
  const [displayStep,displayOctave,displayHead]=drums[midi]??['B',4];
  return {displayStep,displayOctave,...(displayHead?{displayHead}:{})};
}
