// GM percussion keys are instrument identities, not chromatic pitches.
const drums={35:['F',4],36:['F',4],37:['C',5,'x'],38:['C',5],40:['C',5],41:['G',4],43:['A',4],45:['B',4],47:['D',5],48:['E',5],50:['F',5],42:['G',5,'x'],44:['G',5,'x'],46:['G',5,'x'],49:['A',5,'x'],51:['F',5,'x'],52:['A',5,'x'],55:['A',5,'x'],57:['A',5,'x'],59:['F',5,'x'],80:['A',5,'x'],81:['A',5,'x']};

export function percussionEntryDisplay(midi){
  const [displayStep,displayOctave,displayHead]=drums[midi]??['B',4];
  return {displayStep,displayOctave,...(displayHead?{displayHead}:{})};
}
