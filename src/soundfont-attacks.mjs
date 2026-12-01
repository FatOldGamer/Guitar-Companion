// Bundled GM defaults, measured at MIDI velocity 88. Each entry is the
// first 5 ms RMS window at 35% of the initial 120 ms peak, less the click's
// 4 ms rise. Values are milliseconds for consecutive MIDI pitches 40–96.
const MS_BASIC_ATTACK_MS = {
  24:[7,6,6,5,16,15,14,13,12,3,3,3,2,2,5,4,4,3,3,5,4,4,4,5,5,4,4,3,2,2,2,3,3,3,2,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  56:[23,22,20,19,17,16,15,14,13,12,11,13,14,13,12,11,10,10,9,11,11,10,9,9,10,10,9,8,7,9,8,9,8,7,7,7,6,6,5,5,5,5,4,5,6,7,6,6,6,6,6,5,5,5,6,6,6],
  57:[26,24,24,22,32,30,29,37,35,33,37,35,41,39,36,25,23,22,20,34,32,27,25,23,19,18,33,31,26,23,23,28,26,14,14,16,16,15,14,14,13,13,12,11,11,11,14,14,14,13,12,12,11,10,10,9,9],
  65:[0,0,0,0,0,0,0,3,3,1,1,2,9,9,5,5,16,15,43,40,20,19,5,5,23,21,11,10,11,10,20,19,20,19,15,14,17,16,25,24,33,32,28,26,26,23,23,22,0,0,0,0,0,0,0,0,0],
};

export function soundfontAttackLead(preset, midi, library = 'ms-basic') {
  if(preset.isDrum||preset.bankMSB!==0||preset.bankLSB!==0)return 0;
  // Starts of the four ensemble presets are aligned in the recorded samples.
  if(library==='acoustic-ensemble')return 0;
  const profile=MS_BASIC_ATTACK_MS[preset.program];
  return (profile?.[midi-40]??0)/1000;
}

/** Trigger the sample before its perceptual attack, keeping the scored gate
 * on the musical clock. The sampler numbers same-pitch voices in onset order,
 * so distinct velocity layers must not reverse two successive triggers. */
export function samplerAttackSchedule(notes, leadForNote) {
  const leads=new WeakMap(),next=new WeakMap(),last=new Map();
  let maxLead=0,openingLead=0;
  for(const note of notes){
    const key=`${note.partId??''}\u0000${note.midi}`;
    const earlier=last.get(key);
    const desired=leadForNote(note);
    let lead=desired;
    if(earlier){
      next.set(earlier,note);
      const spacing=note.time-earlier.time;
      if(spacing>0)lead=Math.min(desired,Math.max(0,leads.get(earlier)+spacing-.003));
    }
    leads.set(note,lead);
    maxLead=Math.max(maxLead,lead);
    openingLead=Math.max(openingLead,lead-note.time);
    last.set(key,note);
  }
  const leadTime=note=>leads.get(note)??leadForNote(note);
  const schedule=(note,onset,duration)=>{
    const start=onset-leadTime(note),later=next.get(note);
    let end=onset+duration;
    if(later&&later.time>note.time&&later.time>=note.time+note.duration-1e-7){
      end=Math.min(end,onset+(later.time-note.time));
    }
    return {start,end};
  };
  return {schedule,leadTime,maxLead,openingLead};
}
