/** Original, code-native diagrams. These render supplied musical facts; they do
 * not infer a key, choose an inversion or silently assign musical voices. */
const ESC={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>ESC[c]);
const mod=n=>((n%12)+12)%12;
const NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const NATURAL={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
const integer=(value,fallback)=>Math.trunc(finite(value,fallback));
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const fix=value=>Number(value.toFixed(2));

function pc(value){
  if(typeof value==='number'&&Number.isFinite(value))return mod(value);
  if(value&&typeof value==='object')return pc(value.pitchClass??value.pc??value.midi??value.name??value.note);
  const match=String(value??'').trim().replaceAll('♯','#').replaceAll('♭','b').match(/^([A-Ga-g])([#bx]*)(?:-?\d+)?$/);
  if(!match)return null;
  return mod(NATURAL[match[1].toUpperCase()]+[...match[2]].reduce((sum,a)=>sum+(a==='#'?1:a==='x'?2:-1),0));
}

function tone(value,index=0){
  const item=value&&typeof value==='object'?value:{pitchClass:pc(value)};
  const pitchClass=pc(item);
  return {...item,pitchClass,name:String(item.name??item.note??(pitchClass===null?'?':NAMES[pitchClass])),degree:String(item.label??item.degree??item.formula??''),index};
}

function normalTones(tones=[]){return (Array.isArray(tones)?tones:[]).map(tone).filter(t=>t.pitchClass!==null);}
function selectedPCs(selected){return new Set((Array.isArray(selected)?selected:selected===undefined?[]:[selected]).map(pc).filter(n=>n!==null));}
function noteName(midi){
  const nearest=Math.round(midi),cents=Math.round((midi-nearest)*100);
  return NAMES[mod(nearest)]+(Math.floor(nearest/12)-1)+(cents?` ${cents>0?'+':''}${cents}c`:'');
}
function xy(angle,radius,cx,cy){const a=(angle-90)*Math.PI/180;return {x:fix(cx+Math.cos(a)*radius),y:fix(cy+Math.sin(a)*radius)};}
function text(x,y,value,attrs=''){return `<text x="${x}" y="${y}" ${attrs}>${esc(value)}</text>`;}
function rootMark(x,y,radius=19){return `<circle class="harmony-root-ring" cx="${x}" cy="${y}" r="${radius}"/>`;}
function svg(viewBox,title,description,body,classes=''){
  return `<svg class="harmony-diagram ${classes}" xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${esc(title)}" focusable="false" pointer-events="none" style="pointer-events:none"><title>${esc(title)}</title><desc>${esc(description)}</desc>${body}</svg>`;
}

/** Twelve pitch classes around C at the top. Written names come from tones;
 * enharmonic variants are retained in the accessible description. */
export function pitchCircle({tones=[],root,selected=[],title='Tonen en akkoordgraden'}={}){
  const rows=normalTones(tones),byPC=new Map(rows.map(t=>[t.pitchClass,t]));
  const rootPC=pc(root??rows[0]),chosen=selectedPCs(selected),center=170,radius=112;
  const names=rows.map(t=>`${t.name}${t.degree?` (${t.degree})`:''}`).join(', ');
  let body='<circle class="harmony-orbit" cx="170" cy="170" r="112"/>';
  if(rows.length>1){
    const points=[...byPC.keys()].sort((a,b)=>a-b).map(n=>{const p=xy(n*30,radius,center,center);return p.x+','+p.y;}).join(' ');
    body+=`<polygon class="harmony-tone-polygon" points="${points}"/>`;
  }
  for(let n=0;n<12;n++){
    const p=xy(n*30,radius,center,center),item=byPC.get(n),active=Boolean(item),isRoot=n===rootPC;
    body+=`<g class="harmony-pitch-node ${active?'is-tone':''} ${isRoot?'is-root':''} ${chosen.has(n)?'is-selected':''}" data-pitch-class="${n}"><title>${esc(item?`${item.name}${item.degree?' · graad '+item.degree:''}`:NAMES[n])}</title>`;
    if(isRoot&&active)body+=rootMark(p.x,p.y,24);
    body+=`<circle class="harmony-tone-dot" cx="${p.x}" cy="${p.y}" r="19"/>`;
    body+=text(p.x,p.y+5,item?.name??NAMES[n],'text-anchor="middle" class="harmony-tone-label"');
    if(item?.degree){const d=xy(n*30,145,center,center);body+=text(d.x,d.y+4,item.degree,'text-anchor="middle" class="harmony-degree-label"');}
    body+='</g>';
  }
  const rootItem=rows.find(t=>t.pitchClass===rootPC);
  body+=text(center,166,rootItem?.name??(rootPC===null?'':NAMES[rootPC]),'text-anchor="middle" class="harmony-center-note"');
  body+=text(center,190,rootPC===null?'':'1','text-anchor="middle" class="harmony-center-degree"');
  return svg('0 0 340 340',title,names||'Geen toonhoogten opgegeven.',body,'harmony-pitch-circle');
}

/** Degree rows are chord construction, not an assertion about sounding register.
 * A row keeps a compound degree such as 9 distinct from the degree 2. */
export function intervalStack({tones=[],root,title='Akkoordopbouw'}={}){
  const rows=normalTones(tones),count=Math.max(1,rows.length),step=clamp(258/count,22,45),height=44+step*count;
  const rootPC=pc(root??rows[0]);
  let body='';
  if(!rows.length)body=text(180,height/2,'Geen tonen','text-anchor="middle" class="harmony-muted-label"');
  rows.slice().reverse().forEach((item,i)=>{
    const y=23+i*step,isRoot=item.pitchClass===rootPC;
    body+=`<g class="harmony-stack-tone ${isRoot?'is-root':''}" data-pitch-class="${item.pitchClass}"><title>${esc(`${item.degree?'Graad '+item.degree+' · ':''}${item.name}`)}</title>`;
    body+=`<path class="harmony-stack-line" d="M75 ${y+11}H285"/><rect class="harmony-degree-pill" x="22" y="${y-2}" width="58" height="27" rx="6"/>`;
    body+=text(51,y+16,item.degree||'·','text-anchor="middle" class="harmony-degree-label"');
    body+=`<rect class="harmony-note-pill" x="137" y="${y-4}" width="88" height="31" rx="7"/>`;
    body+=text(181,y+17,item.name,'text-anchor="middle" class="harmony-stack-name"');
    if(item.required===true)body+=`<path class="harmony-required-mark" d="m300 ${y+10} 5 5 9-11"/>`;
    body+='</g>';
  });
  return svg(`0 0 360 ${fix(height)}`,title,rows.map(t=>`${t.degree?`Graad ${t.degree}: `:''}${t.name}`).join('; ')||'Geen tonen opgegeven.',body,'harmony-interval-stack');
}

/** Guitar strings use the normal numbering: string 1 is the high e string in
 * standard tuning. Tuning is low-to-high; maxFret is the physical last fret.
 * Positions use capo-relative fret. An explicit [] means no known positions. */
export function guitarNeck({tuning=[40,45,50,55,59,64],capo=0,maxFret=24,startFret=0,endFret=12,physicalLabels=false,compact=false,tones=[],positions,selected=[],title='Tonen op de gitaarhals'}={}){
  const opens=(Array.isArray(tuning)?tuning:[]).filter(n=>Number.isInteger(n));
  if(!opens.length)return svg('0 0 880 180',title,'Geen geldige snaren opgegeven.',text(440,90,'Geen stemming','text-anchor="middle" class="harmony-muted-label"'),'harmony-neck');
  const capoAt=clamp(integer(capo,0),0,36),physicalLast=clamp(integer(maxFret,24),capoAt,48),last=physicalLast-capoAt;
  const first=clamp(integer(startFret,0),0,last),final=clamp(integer(endFret,12),first,last),fretCount=Math.max(1,final-first+1);
  const rows=normalTones(tones),byPC=new Map(rows.map(t=>[t.pitchClass,t])),rootPC=rows.find(t=>t.degree==='1')?.pitchClass;
  // A short fret region in a narrow controls column needs its own geometry;
  // shrinking the full 880px neck makes note names too small to read.
  const canvasWidth=compact?360:880,left=compact?38:66,right=compact?350:851,top=45,space=compact?29:36,width=right-left,height=top+(opens.length-1)*space+(compact?43:62);
  const cell=width/fretCount,xFor=fret=>left+cell*(fret-first+.5),yFor=string=>top+(string-1)*space;
  let points;
  if(Array.isArray(positions))points=positions.map(p=>({...p,string:integer(p.string??p.str,0),fret:integer(p.relativeFret??p.fret,-1)}));
  else {
    points=[];
    opens.forEach((open,index)=>{for(let fret=first;fret<=final;fret++)if(byPC.has(mod(open+capoAt+fret)))points.push({string:opens.length-index,fret,midi:open+capoAt+fret});});
  }
  points=points.filter(p=>p.string>=1&&p.string<=opens.length&&p.fret>=first&&p.fret<=final);
  const selectedRows=Array.isArray(selected)?selected:[selected],selectedKeys=new Set(selectedRows.filter(p=>p&&typeof p==='object').map(p=>`${p.string??p.str}:${p.relativeFret??p.fret}`)),selectedClasses=selectedPCs(selectedRows.filter(p=>typeof p!=='object'));
  let body=`<rect class="harmony-neck-background" x="${left}" y="${top-18}" width="${width}" height="${(opens.length-1)*space+36}" rx="5"/>`;
  for(let fret=first;fret<=final;fret++){
    const x=xFor(fret);
    if(fret>first)body+=`<path class="harmony-fret-line" d="M${fix(x-cell/2)} ${top-17}V${top+(opens.length-1)*space+17}"/>`;
    body+=text(fix(x),24,physicalLabels?fret+capoAt:fret,'text-anchor="middle" class="harmony-fret-label"');
    if([3,5,7,9,12,15,17,19,21,24].includes(fret+capoAt))body+=`<circle class="harmony-fret-marker" cx="${fix(x)}" cy="${height-22}" r="3"/>${(fret+capoAt)%12===0?`<circle class="harmony-fret-marker" cx="${fix(x+9)}" cy="${height-22}" r="3"/>`:''}`;
  }
  if(first===0)body+=`<path class="harmony-nut-line" d="M${fix(left+cell)} ${top-19}V${top+(opens.length-1)*space+19}"/>`;
  for(let string=1;string<=opens.length;string++){
    const y=yFor(string),midi=opens[opens.length-string]+capoAt;
    body+=`<path class="harmony-string-line" style="stroke-width:${fix(.7+string/opens.length*.9)}" d="M${left} ${y}H${right}"/>`;
    body+=text(compact?28:43,y+4,noteName(midi),'text-anchor="end" class="harmony-string-label"');
  }
  points.forEach(p=>{
    const midi=Number.isFinite(p.midi)?p.midi:opens[opens.length-p.string]+capoAt+p.fret,pitchClass=mod(midi),item=byPC.get(pitchClass),x=fix(xFor(p.fret)),y=yFor(p.string),isRoot=pitchClass===rootPC;
    const active=selectedKeys.has(`${p.string}:${p.fret}`)||selectedClasses.has(pitchClass);
    const label=String(p.name??item?.name??(Number.isInteger(pitchClass)?NAMES[pitchClass]:noteName(midi)));
    body+=`<g class="harmony-neck-note ${isRoot?'is-root':''} ${active?'is-selected':''}" data-string="${p.string}" data-fret="${p.fret}" data-midi="${midi}" data-pitch-class="${pitchClass}"><title>${esc(`${label} · snaar ${p.string} · fret ${p.fret}${capoAt?' · fysieke fret '+(p.fret+capoAt):''}`)}</title>`;
    if(isRoot)body+=rootMark(x,y,compact?13:16);
    body+=`<circle class="harmony-tone-dot" cx="${x}" cy="${y}" r="${compact?10.5:12.8}"/>`;
    body+=text(x,y+4,label,'text-anchor="middle" class="harmony-neck-note-label"');
    body+='</g>';
  });
  const description=points.length?points.map(p=>`snaar ${p.string}, relatieve fret ${p.fret}`).join('; '):'Geen posities in het getoonde gebied.';
  return svg(`0 0 ${canvasWidth} ${height}`,title,`${opens.length} snaren. ${capoAt?'Capo '+capoAt+'. ':''}${description}`,body,'harmony-neck');
}

/** Each input index is one declared voice, unless explicit voice/voiceId values are
 * supplied on both sides. No nearest-note assignment is inferred by the view. */
export function voiceLeadingDiagram({from=[],to=[],title='Stemmen verbinden'}={}){
  const rows=values=>(Array.isArray(values)?values:[]).map((value,index)=>typeof value==='number'?{midi:value,index}:{...value,index}).filter(n=>Number.isFinite(n.midi));
  const before=rows(from),after=rows(to),all=[...before,...after],min=Math.min(...all.map(n=>n.midi),48)-3,max=Math.max(...all.map(n=>n.midi),60)+3;
  const yFor=midi=>fix(270-(midi-min)/(max-min)*222),x1=125,x2=515;
  // Fixed note-name strips explain register and motion. They are labels in a
  // musical illustration, never connection ports or draggable editing handles.
  let body=[...new Set(all.map(n=>n.midi))].map(midi=>`<rect class="harmony-voice-register-band" x="40" y="${yFor(midi)-7}" width="560" height="14" fill="#f2f6f9"/>`).join('');
  // Event IDs identify attacks, not continuing voices. Never use note.id as a
  // voice identity: two consecutive notes normally have different event IDs.
  const identity=n=>n.voiceId??n.voice;
  const uniqueIdentities=notes=>notes.length>0&&notes.every(n=>identity(n)!==undefined)&&new Set(notes.map(identity)).size===notes.length;
  // One notated voice may contain an entire chord. Repeated voice numbers
  // therefore do not identify its individual strands; use the declared index
  // pairing rather than merging every source note into its first target.
  const useIds=uniqueIdentities(before)&&uniqueIdentities(after);
  const pairs=before.map((n,index)=>({from:n,to:useIds?after.find(t=>identity(t)!==undefined&&identity(t)===identity(n)):after[index]}));
  pairs.forEach((pair,index)=>{
    if(!pair.to)return;
    const y1=yFor(pair.from.midi),y2=yFor(pair.to.midi),same=pair.from.midi===pair.to.midi;
    body+=`<g class="harmony-voice-path ${same?'is-common':''}" data-voice-index="${index}"><title>${esc(`${pair.from.name??noteName(pair.from.midi)} naar ${pair.to.name??noteName(pair.to.midi)}${same?' · blijft liggen':''}`)}</title><path d="M192 ${y1}C275 ${y1} 365 ${y2} 448 ${y2}"/><path d="m443 ${y2-3} 5 3-5 3"/></g>`;
  });
  [[before,x1,'from'],[after,x2,'to']].forEach(([notes,x,side])=>{
    const seen=new Map();
    notes.forEach(n=>{
      const y=yFor(n.midi),count=notes.filter(t=>t.midi===n.midi).length,index=seen.get(n.midi)??0;
      seen.set(n.midi,index+1);
      if(index===0)body+=`<g class="harmony-voice-label" data-side="${side}" data-midi="${n.midi}"><rect class="harmony-voice-label-background" x="${x-67}" y="${y-11}" width="134" height="22" rx="2" fill="#e8f0f6"/>${text(x,y+4,(n.name??noteName(n.midi))+(count>1?' ×'+count:''),'text-anchor="middle" class="harmony-voice-name harmony-voice-note-label"')}</g>`;
    });
  });
  body+=text(x1,322,'A','text-anchor="middle" class="harmony-comparison-label"')+text(x2,322,'B','text-anchor="middle" class="harmony-comparison-label"');
  if(!all.length)body+=text(320,155,'Geen tonen om te vergelijken','text-anchor="middle" class="harmony-muted-label"');
  return svg('0 0 640 346',title,pairs.filter(p=>p.to).map(p=>`${p.from.name??noteName(p.from.midi)} naar ${p.to.name??noteName(p.to.midi)}`).join('; ')||'Geen stemkoppeling opgegeven.',body,'harmony-voice-leading');
}

/** Key roots arranged in ascending perfect fifths. This diagram is a map of
 * roots, not a claim that every adjacent chord has a dominant function. */
export function fifthsWheel({root='C',selected=[],title='Kwintrelaties'}={}){
  const values=[0,7,2,9,4,11,6,1,8,3,10,5],labels=['C','G','D','A','E','B','F#','Db','Ab','Eb','Bb','F'];
  const rootPC=pc(root),chosen=selectedPCs(selected),c=170,r=115;
  let body='<circle class="harmony-orbit" cx="170" cy="170" r="115"/><path class="harmony-fifths-arrow" d="M245 50q40 22 49 62m-10-5 10 5 2-11"/>';
  values.forEach((value,index)=>{
    const p=xy(index*30,r,c,c),isRoot=value===rootPC;
    const label=isRoot&&typeof root==='string'?root:labels[index];
    body+=`<g class="harmony-key-node ${isRoot?'is-root':''} ${chosen.has(value)?'is-selected':''}" data-pitch-class="${value}"><title>${esc(label)}</title>`;
    if(isRoot)body+=rootMark(p.x,p.y,25);
    body+=`<circle class="harmony-tone-dot" cx="${p.x}" cy="${p.y}" r="20"/>`+text(p.x,p.y+5,label,'text-anchor="middle" class="harmony-tone-label"')+'</g>';
  });
  body+=text(c,176,typeof root==='string'?root:rootPC===null?'':NAMES[rootPC],'text-anchor="middle" class="harmony-center-note"');
  return svg('0 0 340 340',title,'Grondtonen op reine kwintafstand: C, G, D, A, E, B, F# of Gb, Db, Ab, Eb, Bb, F.',body,'harmony-fifths-wheel');
}

export function toneLegend({tones=[],root}={}){
  const rows=normalTones(tones),rootPC=pc(root??rows[0]);
  return `<div class="harmony-tone-legend" aria-label="Tonen en graden">${rows.map(t=>`<span class="harmony-tone-token ${t.pitchClass===rootPC?'is-root':''}" data-pitch-class="${t.pitchClass}"><strong>${esc(t.name)}</strong>${t.degree?`<small>${esc(t.degree)}</small>`:''}</span>`).join('')}</div>`;
}
