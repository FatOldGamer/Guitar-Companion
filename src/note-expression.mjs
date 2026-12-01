/** Expression belongs to one written note. Source IDs are `source:<array index>`;
 * arranged notes use their existing editId (including generated accompaniment).
 * No API reorders or removes notes, so these IDs survive every expression edit.
 */
export const NOTE_DYNAMICS = Object.freeze(['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff','sf','sfz','sfp','sfpp','fp','rf','rfz','sffz','fz','sfzp']);
export const NOTE_ARTICULATIONS = Object.freeze(['accent','staccato','tenuto','let-ring','marcato','staccatissimo','portato','spiccato','fermata','breath','caesura','scoop','plop','doit','falloff','stress','unstress']);
export const NOTE_ORNAMENTS = Object.freeze(['trill','turn','inverted-turn','delayed-turn','mordent','inverted-mordent','shake','schleifer']);
export const NOTE_TECHNIQUES = Object.freeze(['vibrato','tremolo','dead-note','muted','palm-mute','release','slide','hammer-on','pull-off','natural-harmonic','pinch-harmonic','tap','slap','pop',
  'wide-vibrato','tremolo-picking','whammy','shift-slide','legato-slide','slide-in-above','slide-in-below','slide-out-up','slide-out-down',
  'artificial-harmonic','tapped-harmonic','semi-harmonic','feedback','pick-down','pick-up','fingerstyle','brush-down','brush-up','arpeggio-down','arpeggio-up',
  'rasgueado','fade-in','fade-out','volume-swell','pick-scrape','dead-slap','arco','pizzicato']);
export const NOTE_FINGERINGS = Object.freeze(['0','1','2','3','4','5','p','i','m','a','c','T']);
export const NOTE_EXPRESSION_LABELS=Object.freeze({
  dynamic:Object.freeze(Object.fromEntries(NOTE_DYNAMICS.map(value=>[value,value]))),
  articulations:Object.freeze({accent:'Accent',staccato:'Staccato',tenuto:'Tenuto','let-ring':'Laat uitklinken',marcato:'Marcato',staccatissimo:'Staccatissimo',portato:'Portato',spiccato:'Spiccato',fermata:'Fermate',breath:'Ademteken',caesura:'Cesuur',scoop:'Scoop',plop:'Plop',doit:'Doit',falloff:'Fall-off',stress:'Nadruk',unstress:'Zonder nadruk'}),
  ornaments:Object.freeze({trill:'Triller',turn:'Dubbelslag','inverted-turn':'Omgekeerde dubbelslag','delayed-turn':'Vertraagde dubbelslag',mordent:'Mordent','inverted-mordent':'Omgekeerde mordent',shake:'Shake',schleifer:'Schleifer'}),
  techniques:Object.freeze({arco:'Met de strijkstok',pizzicato:'Snaar tokkelen (pizzicato)',vibrato:'Vibrato',tremolo:'Tremoloplectrum (bestaande notatie)','dead-note':'Dode noot',muted:'Gedempt','palm-mute':'Palm mute',release:'Bend loslaten',slide:'Slide','hammer-on':'Hammer-on','pull-off':'Pull-off','natural-harmonic':'Natuurlijke flageolet','pinch-harmonic':'Pinch harmonic',tap:'Tapping',slap:'Slap',pop:'Pop',
    'wide-vibrato':'Breed vibrato','tremolo-picking':'Tremoloplectrum',whammy:'Tremoloarm','shift-slide':'Slide met nieuwe aanslag','legato-slide':'Legatoslide','slide-in-above':'Slide in van boven','slide-in-below':'Slide in van onder','slide-out-up':'Slide uit omhoog','slide-out-down':'Slide uit omlaag',
    'artificial-harmonic':'Kunstmatige flageolet','tapped-harmonic':'Getapte flageolet','semi-harmonic':'Halve flageolet',feedback:'Feedback','pick-down':'Neerslag','pick-up':'Opslag',fingerstyle:'Vingerspel','brush-down':'Akkoord neerslaan','brush-up':'Akkoord opslaan','arpeggio-down':'Arpeggio omlaag','arpeggio-up':'Arpeggio omhoog',rasgueado:'Rasgueado','fade-in':'Aanzwellen','fade-out':'Uitsterven','volume-swell':'Volumegolf','pick-scrape':'Plectrumschraap','dead-slap':'Dode slag'}),
});
const fields = new Set(['dynamic','articulations','techniques','ornaments','bend','fingering','text','duration','tremolo','whammy','grace','hairpin']);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype,null].includes(Object.getPrototypeOf(value));
const own = (value,key) => Object.hasOwn(value,key);
const error = () => new Error('De nootexpressie bevat een ongeldige waarde.');
const safeText = (value,limit) => typeof value === 'string' && value.length <= limit && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const validId = value => safeText(value,200) && value.length > 0;

const exclusiveTechniqueGroups=[
  ['arco','pizzicato'],
  ['pick-down','pick-up','fingerstyle'],
  ['brush-down','brush-up','arpeggio-down','arpeggio-up','rasgueado'],
  ['slide-in-above','slide-in-below'],
  ['slide-out-up','slide-out-down'],
  ['slide','shift-slide','legato-slide'],
  ['vibrato','wide-vibrato'],
  ['natural-harmonic','artificial-harmonic','pinch-harmonic','tapped-harmonic','semi-harmonic'],
];
const exclusiveTechniques=new Map(exclusiveTechniqueGroups.flatMap(group=>group.map(value=>[value,group])));
const exclusiveArticulations=new Map([['scoop','plop'],['plop','scoop'],['doit','falloff'],['falloff','doit']]);

/** The editor shows one tremolo-picking choice while old projects remain valid. */
export function expressionMarkActive(expression,field,value){
  const values=expression?.[field]??[];
  return field==='techniques'&&value==='tremolo-picking'?values.includes('tremolo')||values.includes(value):values.includes(value);
}

/** Return the selected mark collection, without changing the note or parameters. */
export function expressionMarkValues(expression,field,value,remove){
  const values=expression?.[field]??[],alias=field==='techniques'&&value==='tremolo-picking';
  const alternatives=field==='techniques'?exclusiveTechniques.get(value):null;
  const opposite=field==='articulations'?exclusiveArticulations.get(value):null;
  const retained=values.filter(mark=>mark!==value&&!(alias&&mark==='tremolo')&&
    (remove||!(alternatives?.includes(mark)||mark===opposite)));
  return remove?retained:[...new Set([...retained,value])];
}

/** Strict bounded validation also protects reopened projects and XML metadata. */
export function validateNoteExpression(expression,{patch=false}={}) {
  if(!plain(expression) || Object.keys(expression).some(key=>!fields.has(key))) throw error();
  for(const [key,value] of Object.entries(expression)) {
    if(patch && value === null) continue;
    if(key === 'dynamic' && !NOTE_DYNAMICS.includes(value) ||
      key === 'fingering' && !NOTE_FINGERINGS.includes(value) ||
      key === 'text' && !safeText(value,160) ||
      key === 'duration' && (!Number.isFinite(value) || value <= 0 || value > 256)) throw error();
    if(key === 'articulations' || key === 'techniques' || key === 'ornaments') {
      const choices = key === 'articulations' ? NOTE_ARTICULATIONS : key === 'ornaments' ? NOTE_ORNAMENTS : NOTE_TECHNIQUES;
      if(!Array.isArray(value) || value.length > choices.length || new Set(value).size !== value.length || value.some(mark=>!choices.includes(mark))) throw error();
    }
    if(key === 'bend' && (!plain(value) || Object.keys(value).some(key=>!['semitones','release'].includes(key)) ||
      !Number.isFinite(value.semitones) || value.semitones < 0 || value.semitones > 12 ||
      own(value,'release') && typeof value.release !== 'boolean')) throw error();
    if(key==='tremolo'&&(!plain(value)||Object.keys(value).some(key=>key!=='strokes')||!Number.isInteger(value.strokes)||value.strokes<1||value.strokes>5))throw error();
    if(key==='whammy'&&(!plain(value)||Object.keys(value).some(key=>!['semitones','release'].includes(key))||!Number.isFinite(value.semitones)||value.semitones<-12||value.semitones>12||own(value,'release')&&typeof value.release!=='boolean'))throw error();
    if(key==='grace'&&(!plain(value)||Object.keys(value).some(key=>!['midi','placement','slash','anchorMidi'].includes(key))||!Number.isInteger(value.midi)||value.midi<0||value.midi>127||!['before','on'].includes(value.placement)||own(value,'slash')&&typeof value.slash!=='boolean'||own(value,'anchorMidi')&&(!Number.isInteger(value.anchorMidi)||value.anchorMidi<0||value.anchorMidi>127)))throw error();
    if(key==='hairpin'&&(!plain(value)||Object.keys(value).some(key=>!['kind','beats','toDynamic'].includes(key))||!['crescendo','diminuendo'].includes(value.kind)||own(value,'beats')&&(!Number.isFinite(value.beats)||value.beats<=0||value.beats>50000)||own(value,'toDynamic')&&!NOTE_DYNAMICS.includes(value.toDynamic)))throw error();
  }
  return expression;
}

export function noteExpressionBendTarget(note) {
  if(!note.expression?.bend&&!note.expression?.whammy)return null;
  validateNoteExpression(note.expression);
  for(const bend of [note.expression.bend,note.expression.whammy].filter(Boolean)){
    const target=note.midi+bend.semitones;
    if(!Number.isInteger(note.midi)||target<0||target>127)throw new Error('Het buigdoel valt buiten het toonbereik.');
  }
  return note.expression.bend?note.midi+note.expression.bend.semitones:null;
}

/** Preserve an ornament's pitch interval when its parent note moves. Bend and
 * whammy are already relative intervals and deliberately remain unchanged. */
export function transposeExpressionPitches(expression,delta){
  if(expression===undefined)return undefined;
  validateNoteExpression(expression);
  if(!Number.isInteger(delta)||delta<-127||delta>127)throw Error('Kies een geldige toonhoogteverplaatsing.');
  const result=structuredClone(expression);
  if(result.grace){result.grace.midi+=delta;delete result.grace.anchorMidi;validateNoteExpression(result);}
  return result;
}

function mergeExpression(expression={},patch={}) {
  validateNoteExpression(expression);
  validateNoteExpression(patch,{patch:true});
  const next = {...expression};
  for(const [key,value] of Object.entries(patch)) {
    if(value === null || Array.isArray(value) && !value.length || key === 'text' && value === '') delete next[key];
    else next[key] = Array.isArray(value) ? [...value] : plain(value) ? structuredClone(value) : value;
  }
  return next;
}

function withExpression(note,patch) {
  const expression = mergeExpression(note.expression,patch), next = {...note};
  if(expression.grace?.anchorMidi!==undefined){
    const {anchorMidi,...grace}=expression.grace;expression.grace={...grace,midi:grace.midi+note.midi-anchorMidi};
    validateNoteExpression(expression);
  }
  noteExpressionBendTarget({...note,expression});
  if(Object.keys(expression).length) next.expression = expression; else delete next.expression;
  if(expression.duration !== undefined) next.duration = expression.duration;
  // Arrangement identifiers deliberately are nonenumerable; preserve that contract.
  for(const field of ['editId','pitchEditIds']) {
    const descriptor = Object.getOwnPropertyDescriptor(note,field);
    if(descriptor) Object.defineProperty(next,field,descriptor);
  }
  return next;
}

function selectionIds(noteIds) {
  if(!Array.isArray(noteIds) || !noteIds.length || noteIds.length > 90000 || noteIds.some(id=>!validId(id)))
    throw new Error('Selecteer één of meer geldige noten.');
  return new Set(noteIds);
}

/** Return an immutable score edit. Every requested ID must resolve before any
 * change is made. To edit an entire tied sustain, pass all row.pitchEditIds. */
export function applyNoteExpression(score,partId,noteIds,patch) {
  validateNoteExpression(patch,{patch:true});
  const requested = selectionIds(noteIds), part = score?.parts?.find(row=>row.id === partId);
  if(!part || !Array.isArray(part.notes)) throw new Error('De gekozen notenpartij ontbreekt.');
  const found = new Set();
  const notes = part.notes.map((note,index)=>{
    const ids = [note.editId ?? `source:${index}`], matched = ids.filter(id=>requested.has(id));
    if(!matched.length) return note;
    matched.forEach(id=>found.add(id));
    return withExpression(note,patch);
  });
  if(found.size !== requested.size) throw new Error('Een geselecteerde noot bestaat niet meer. Selecteer de noten opnieuw.');
  return {...score,parts:score.parts.map(row=>row === part ? {...row,notes} : row)};
}

export function validateNoteExpressionOverrides(overrides) {
  if(!Array.isArray(overrides) || overrides.length > 90000) throw error();
  const seen = new Set();
  for(const row of overrides) {
    if(!plain(row) || Object.keys(row).some(key=>!['id','expression'].includes(key)) || !validId(row.id) || seen.has(row.id)) throw error();
    validateNoteExpression(row.expression,{patch:true});
    seen.add(row.id);
  }
  return overrides;
}

/** Persist nullable fields too: null explicitly clears imported expression. */
export function updateNoteExpressionOverrides(noteIds,overrides=[],patch) {
  const requested = selectionIds(noteIds);
  validateNoteExpressionOverrides(overrides);
  validateNoteExpression(patch,{patch:true});
  const next = overrides.filter(row=>!requested.has(row.id));
  const before = new Map(overrides.map(row=>[row.id,row.expression]));
  for(const id of requested) next.push({id,expression:{...before.get(id),...structuredClone(patch)}});
  return next;
}

/** Apply after arrangement exposes editId. Existing pitch/tie IDs are retained. */
export function applyExpressionOverrides(notes,overrides=[]) {
  validateNoteExpressionOverrides(overrides);
  const byId = new Map(overrides.map(row=>[row.id,row.expression]));
  return notes.map((note,index)=>{
    const patch = byId.get(note.editId ?? `source:${index}`);
    return patch ? withExpression(note,patch) : note;
  });
}

const dynamics = {pppp:16,ppp:26,pp:38,p:50,mp:62,mf:78,f:94,ff:110,fff:123,ffff:127,sf:108,sfz:116,sfp:108,sfpp:108,fp:100,rf:104,rfz:116,sffz:123,fz:112,sfzp:116};
export const dynamicVelocity=mark=>dynamics[mark];
export const midiVelocity=value=>value<=1?value*127:value;

/** Apply shared duration and velocity decisions after tied fragments have
 * been merged. Practice-only sample gestures are calculated separately. */
export function performedNoteExpression(note) {
  if(!note.expression) return note;
  const expression = validateNoteExpression(note.expression), articulations = expression.articulations ?? [], techniques = expression.techniques ?? [];
  let gate = 1;
  if(articulations.includes('staccato')) gate = .45;
  if(articulations.includes('staccatissimo'))gate=Math.min(gate,.25);
  if(articulations.includes('portato'))gate=Math.min(gate,.75);
  if(articulations.includes('spiccato'))gate=Math.min(gate,.35);
  if(techniques.includes('palm-mute')) gate = Math.min(gate,.55);
  if(techniques.some(mark=>['dead-note','muted','dead-slap'].includes(mark))) gate = Math.min(gate,.15);
  const next = {...note,duration:note.duration*gate};
  if(expression.dynamic || articulations.some(mark=>['accent','marcato','stress','unstress'].includes(mark))) {
    const velocity = expression.dynamic ? dynamics[expression.dynamic] : Number.isFinite(note.velocity) ? midiVelocity(note.velocity) : 78;
    const emphasis=articulations.includes('marcato')?20:articulations.includes('accent')||articulations.includes('stress')?12:articulations.includes('unstress')?-12:0;
    next.velocity = Math.max(1,Math.min(127,velocity+emphasis))/127;
  }
  return next;
}

const techniqueLabels = {arco:'arco',pizzicato:'pizz.','dead-note':'x (dead)',muted:'x',vibrato:'vib.',tremolo:'trem.', 'palm-mute':'P.M.',release:'release',slide:'gliss.', 'hammer-on':'H','pull-off':'P','natural-harmonic':'N.H.','pinch-harmonic':'P.H.',tap:'T',slap:'S',pop:'pop',
  'wide-vibrato':'wide vib.','tremolo-picking':'trem. picking',whammy:'whammy','shift-slide':'shift sl.','legato-slide':'legato sl.','slide-in-above':'↘ sl.','slide-in-below':'↗ sl.','slide-out-up':'sl. ↗','slide-out-down':'sl. ↘',
  'artificial-harmonic':'A.H.','tapped-harmonic':'T.H.','semi-harmonic':'S.H.',feedback:'feedback','pick-down':'Π','pick-up':'V',fingerstyle:'pima','brush-down':'brush ↓','brush-up':'brush ↑','arpeggio-down':'arp. ↓','arpeggio-up':'arp. ↑',rasgueado:'rasg.','fade-in':'fade in','fade-out':'fade out','volume-swell':'swell','pick-scrape':'pick scrape','dead-slap':'x slap'};
const ornamentLabels={trill:'tr','turn':'turn','inverted-turn':'inv. turn','delayed-turn':'delayed turn',mordent:'mord.','inverted-mordent':'inv. mord. ',shake:'shake',schleifer:'schleifer'};
/** Shared visible labels render in the score's existing technique lane and PDF. */
export function noteExpressionLabels(note) {
  if(!note.expression) return [];
  const expression = validateNoteExpression(note.expression), labels = [];
  if(expression.dynamic) labels.push(expression.dynamic);
  for(const articulation of expression.articulations ?? []) labels.push(({accent:'>',staccato:'·',tenuto:'—','let-ring':'let ring',marcato:'^',staccatissimo:'staccatiss.',portato:'portato',spiccato:'spiccato',fermata:'fermata',breath:'breath',caesura:'//',scoop:'scoop',plop:'plop',doit:'doit',falloff:'fall-off',stress:'stress',unstress:'unstress'})[articulation]);
  for(const ornament of expression.ornaments??[])labels.push(ornamentLabels[ornament]);
  for(const technique of expression.techniques ?? []) labels.push(techniqueLabels[technique]);
  if(expression.tremolo)labels.push(`trem. ${expression.tremolo.strokes}`);
  if(expression.whammy)labels.push(`whammy ${expression.whammy.semitones>0?'+':''}${expression.whammy.semitones}${expression.whammy.release?' ↩':''}`);
  if(expression.grace)labels.push(`${expression.grace.slash?'acciacc.':'appogg.'} ${['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][expression.grace.midi%12]} ${expression.grace.placement==='on'?'op tel':'voor tel'}`);
  if(expression.hairpin)labels.push(`${expression.hairpin.kind==='crescendo'?'cresc. <':'dim. >'}${expression.hairpin.toDynamic?' '+expression.hairpin.toDynamic:''}`);
  if(expression.bend) labels.push(`bend ${expression.bend.semitones}${expression.bend.release ? ' ↘ release' : ''}`);
  if(expression.fingering) labels.push(`(${expression.fingering})`);
  if(expression.text) labels.push(expression.text);
  return labels;
}
