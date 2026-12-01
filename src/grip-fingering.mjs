const standard = [40,45,50,55,59,64];

/** Minimum independent fretting groups, allowing only unobstructed barres. */
export function minimumGripFingers(positions = []) {
  if(!Array.isArray(positions))return Infinity;
  const strings=new Map();
  for(const position of positions){
    if(!position||typeof position!=='object')return Infinity;
    const string=position.string??position.str,fret=position.fret;
    if(!Number.isInteger(string)||string<1||string>6||!Number.isInteger(fret)||fret<0||fret>24||strings.has(string)&&strings.get(string)!==fret)return Infinity;
    strings.set(string,fret);
  }
  let count=0;
  for(const fret of new Set([...strings.values()].filter(value=>value>0))){
    const at=[...strings].filter(([,value])=>value===fret).map(([string])=>string).sort((a,b)=>a-b);
    count++;
    for(let index=1;index<at.length;index++)for(let string=at[index-1]+1;string<at[index];string++)if(!strings.has(string)||strings.get(string)<fret){count++;break;}
  }
  return count;
}

/** Validate the actual sounding positions, without changing pitch or string. */
export function gripPositions(notes = [], {tuning = standard, capo = 0} = {}) {
  if (!Array.isArray(tuning) || tuning.length !== 6 || tuning.some(pitch=>!Number.isInteger(pitch) || pitch<24 || pitch>88) ||
      !Number.isInteger(capo) || capo<0 || capo>12) throw new Error('Kies een geldige zessnarige stemming en capo.');
  const positions = new Map();
  for (const note of Array.isArray(notes) ? notes.filter(row=>row?.role==='accompaniment') : []) {
    if (!Number.isInteger(note.string) || note.string<1 || note.string>6 || !Number.isInteger(note.fret) ||
        note.fret<0 || note.fret>24-capo || note.midi!==tuning[6-note.string]+capo+note.fret)
      throw new Error('De gespeelde noten hebben geen geldige snaar- en fretpositie.');
    if (positions.has(note.string) && positions.get(note.string).fret!==note.fret)
      throw new Error('Kies één akkoordaanzet om de vingers te bepalen.');
    positions.set(note.string,{string:note.string,fret:note.fret,midi:note.midi});
  }
  return [...positions.values()].sort((a,b)=>b.string-a.string);
}

function checkAssignment(positions, assignment, complete = true) {
  const fretted = positions.filter(row=>row.fret>0);
  const byString = new Map(positions.map(row=>[row.string,row]));
  const groups = new Map();
  for (const row of fretted) {
    const finger = assignment[row.string];
    if (finger==null && !complete) continue;
    if (!Number.isInteger(finger) || finger<1 || finger>4) return 'Gebruik vingers 1 tot en met 4.';
    const group = groups.get(finger) || [];
    group.push(row); groups.set(finger,group);
  }
  for (const rows of groups.values()) {
    if (rows.some(row=>row.fret!==rows[0].fret)) return 'Eén vinger kan niet tegelijk op verschillende frets staan.';
    if (rows.length<2) continue;
    const lo = Math.min(...rows.map(row=>row.string)), hi = Math.max(...rows.map(row=>row.string));
    for (let string=lo;string<=hi;string++) {
      const held = byString.get(string);
      if (!held || held.fret<rows[0].fret)
        return 'Deze barré zou een open of niet gespeelde snaar raken. Kies afzonderlijke vingers.';
    }
  }
  const assigned = fretted.filter(row=>assignment[row.string]!=null);
  for (const a of assigned) for (const b of assigned) {
    if (a.fret<b.fret && assignment[a.string]>=assignment[b.string])
      return 'Deze vingerzetting vraagt gekruiste vingers. Kies een andere verdeling.';
  }
  return '';
}

/** A conservative mechanical check, not an ergonomic guarantee. */
export function validateGripFingers(notes, fingers, options = {}) {
  try {
    const positions = gripPositions(notes,options);
    if (!fingers || typeof fingers!=='object' || Array.isArray(fingers)) throw new Error('Kies een vingerzetting.');
    for (const [string,finger] of Object.entries(fingers)) {
      if (!/^[1-6]$/.test(string) || !Number.isInteger(finger) || finger<1 || finger>4 ||
          !positions.some(row=>row.string===Number(string) && row.fret>0))
        throw new Error('Geef alleen een vinger aan voor een ingedrukte, gespeelde snaar.');
    }
    const message=checkAssignment(positions,fingers,options.complete!==false);
    return {valid:!message,message};
  } catch (error) { return {valid:false,message:error.message}; }
}

/** Suggest 1–4 and optional barrés for existing frets. Never invent pitches. */
export function suggestGripFingers(notes, {manualFingers = {}, ...options} = {}) {
  let positions;
  try { positions=gripPositions(notes,options); }
  catch(error) { return {status:'unavailable',fingers:{},barres:[],message:error.message,warnings:[]}; }
  const fretted=positions.filter(row=>row.fret>0);
  if (!positions.length) return {status:'unavailable',fingers:{},barres:[],message:'Kies één gespeelde akkoordgreep.',warnings:[]};
  const manual=validateGripFingers(notes,manualFingers,{...options,complete:false});
  if (!manual.valid) return {status:'unavailable',fingers:{},barres:[],message:manual.message,warnings:[]};
  if (fretted.length && Math.max(...fretted.map(row=>row.fret))-Math.min(...fretted.map(row=>row.fret))>4)
    return {status:'unavailable',fingers:{},barres:[],message:'Deze greep ligt te wijd voor een betrouwbaar voorstel. Kies een andere halspositie of greep.',warnings:[]};
  let best=null, bestCost=Infinity;
  const visit=(index,assignment)=>{
    if (index===fretted.length) {
      const groups=new Map();
      for(const row of fretted) {const rows=groups.get(assignment[row.string])||[];rows.push(row);groups.set(assignment[row.string],rows);}
      const minFret=fretted.length ? Math.min(...fretted.map(row=>row.fret)) : 0;
      const cost=fretted.reduce((sum,row)=>sum+Math.abs(assignment[row.string]-(row.fret-minFret+1))*.5,0)+
        [...groups.values()].reduce((sum,rows)=>sum+(rows.length>1 ? 1+(Math.max(...rows.map(row=>row.string))-Math.min(...rows.map(row=>row.string)))*.2 : 0),0);
      if (cost<bestCost) {bestCost=cost;best={...assignment};} return;
    }
    const row=fretted[index], fixed=manualFingers[row.string];
    for(const finger of fixed ? [fixed] : [1,2,3,4]) {
      const next={...assignment,[row.string]:finger};
      if(!checkAssignment(positions,next,false))visit(index+1,next);
    }
  };
  visit(0,{});
  if(!best)return {status:'unavailable',fingers:{},barres:[],message:'Geen eenvoudige verdeling over vier vingers gevonden. Verander de greep of je handmatige keuzes.',warnings:[]};
  const barres=[];
  for(const finger of [1,2,3,4]) {
    const rows=fretted.filter(row=>best[row.string]===finger);
    if(rows.length>1)barres.push({finger,fret:rows[0].fret,fromString:Math.max(...rows.map(row=>row.string)),toString:Math.min(...rows.map(row=>row.string))});
  }
  const warnings=[];
  if(fretted.length && Math.max(...fretted.map(row=>row.fret))-Math.min(...fretted.map(row=>row.fret))===4)
    warnings.push('Deze greep vraagt een grote spreiding van vijf fretposities.');
  return {status:Object.keys(manualFingers).length?'manual':'suggestion',fingers:best,barres,
    message:fretted.length?'Vingervoorstel: 1 wijsvinger · 2 middelvinger · 3 ringvinger · 4 pink. Controleer zelf of de greep comfortabel is.':'Deze greep gebruikt alleen open snaren.',warnings};
}
