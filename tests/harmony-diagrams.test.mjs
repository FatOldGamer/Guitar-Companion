import test from 'node:test';
import assert from 'node:assert/strict';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {voiceLeadingDiagram,pitchCircle,intervalStack,guitarNeck,fifthsWheel} from '../src/harmony-visuals.mjs';

const parse=markup=>{
  assert.equal(XMLValidator.validate(markup),true);
  return new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false}).parse(markup).svg;
};
const groups=svg=>Array.isArray(svg.g)?svg.g:svg.g?[svg.g]:[];

test('static voice illustration preserves explicit crossing voices, written names and unison multiplicity',()=>{
  const from=[{midi:60,name:'C4',voiceId:'a'},{midi:64,name:'E4',voiceId:'b'}],to=[{midi:59,name:'B3',voiceId:'b'},{midi:65,name:'F4',voiceId:'a'}];
  const picture=parse(voiceLeadingDiagram({from,to})),paths=groups(picture).filter(g=>g.class.startsWith('harmony-voice-path'));
  assert.deepEqual(paths.map(g=>g.title),['C4 naar F4','E4 naar B3']);
  assert.equal(paths.length,2,'crossing voices keep their declared identities rather than being reassigned by vertical rank');
  const doubled=parse(voiceLeadingDiagram({from:[60,60],to:[60,64,67]}));
  const labels=groups(doubled).filter(g=>g.class==='harmony-voice-label');
  assert.equal(labels.filter(g=>g['data-side']==='from').length,1);
  assert.equal(labels.find(g=>g['data-side']==='from').text['#text'],'C4 ×2');
  assert.deepEqual(labels.filter(g=>g['data-side']==='to').map(g=>g['data-midi']),['60','64','67']);
  assert.equal(groups(doubled).filter(g=>g.class.startsWith('harmony-voice-path')).length,2,'an unpaired arrival note remains visible without an invented source voice');
});

test('theory diagrams expose accessible static images rather than editing controls or connection handles',()=>{
  const pictures=[voiceLeadingDiagram({from:[60],to:[62]}),pitchCircle({tones:[{name:'C',degree:'1'},{name:'D#',degree:'#9'}],root:'C'}),intervalStack({tones:[{name:'C',degree:'1'},{name:'D#',degree:'#9'}]}),guitarNeck({tones:['C','E','G']}),fifthsWheel({root:'F'})];
  for(const markup of pictures){
    const picture=parse(markup);assert.equal(picture.role,'img');assert.equal(picture.focusable,'false');assert.equal(picture['pointer-events'],'none');
    assert.ok(picture.title);assert.ok(picture.desc);assert.doesNotMatch(markup,/role="(?:button|slider|combobox)"|tabindex=|draggable=|on(?:click|pointer|mouse)=/);
  }
  const voices=pictures[0];assert.doesNotMatch(voices,/<circle\b/,'voice labels have no port-shaped circles');
  const escaped=parse(voiceLeadingDiagram({from:[{midi:60,name:'C<&"'}],to:[62]}));assert.ok(escaped.desc.includes('C<&" naar D4'));
});

test('a capo neck region can show physical fret labels without moving sounding positions',()=>{
  const picture=parse(guitarNeck({capo:2,startFret:4,endFret:8,physicalLabels:true,tones:['A','C','E']}));
  const labels=(Array.isArray(picture.text)?picture.text:[picture.text]).filter(t=>t.class==='harmony-fret-label');
  assert.deepEqual(labels.map(t=>t['#text']),['6','7','8','9','10']);
  const a=groups(picture).find(g=>g['data-string']==='4'&&g['data-fret']==='5');
  assert.equal(a['data-midi'],'57','A on string 4 is physical fret 7, five frets above capo 2');
  assert.match(a.title,/fysieke fret 7/);
});

test('a compact neck region keeps the same six-string facts at a readable column scale',()=>{
  const options={startFret:6,endFret:10,physicalLabels:true,tones:['A','C','E'],selected:[{string:4,fret:7}]};
  const wide=parse(guitarNeck(options)),compact=parse(guitarNeck({...options,compact:true}));
  const facts=picture=>groups(picture).filter(g=>g.class.startsWith('harmony-neck-note')).map(g=>[g['data-string'],g['data-fret'],g['data-midi'],g.class]);
  assert.deepEqual(facts(compact),facts(wide));
  assert.equal(compact.viewBox.split(' ')[2],'360');
  assert.equal((Array.isArray(compact.path)?compact.path:[compact.path]).filter(p=>p.class==='harmony-string-line').length,6);
});
