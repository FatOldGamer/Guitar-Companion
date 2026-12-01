import test from 'node:test';
import assert from 'node:assert/strict';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {scoreToXml} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';
import {parseHarmonyChord} from '../src/harmony-theory.mjs';
import {projectBytes,parseProject} from '../src/project.mjs';

const decode=new TextDecoder();
const scoreFor=symbols=>{
  const measures=Array.from({length:Math.max(1,Math.ceil(symbols.length/4))},(_,i)=>({start:i*4,length:4,numerator:4,denominator:4,label:String(i+1)}));
  return {title:'Harmoniecontrole',key:'C',tempo:90,tempoMap:[{beat:0,bpm:90}],measures,warnings:[],parts:[{id:'guitar',name:'Gitaar',instrument:'guitar',tuning:[40,45,50,55,59,64],notes:[],chords:symbols.map((symbol,beat)=>({symbol,beat}))}]};
};
const xmlFor=harmony=>`<score-partwise version="4.0"><part-list><score-part id="P"><part-name>Gitaar</part-name></score-part></part-list><part id="P"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${harmony}<note><rest/><duration>4</duration></note></measure></part></score-partwise>`;
const root='<root><root-step>C</root-step></root>';
const degree=(value,alter,type)=>`<degree><degree-value>${value}</degree-value><degree-alter>${alter}</degree-alter><degree-type>${type}</degree-type></degree>`;
const formula=symbol=>parseHarmonyChord(symbol).formula;
const first=async xml=>(await parseMusicXml(xml)).parts[0].chords[0].symbol;

test('generated harmony spellings survive MusicXML and project reopening',async()=>{
  const symbols=['C6/9/E','Cdim7','C7#9','Cm(maj7)','C7omit5add#11','C7alt','N.C.','C[1,4,7]','Cfoobar','mystery voicing'];
  const score=scoreFor(symbols),before=structuredClone(score),xml=decode.decode(scoreToXml(score));
  assert.equal(XMLValidator.validate(xml),true);
  assert.deepEqual((await parseMusicXml(xml)).parts[0].chords,score.parts[0].chords);
  assert.deepEqual(parseProject(projectBytes(score,'guitar',{})).score.parts[0].chords,score.parts[0].chords);
  assert.deepEqual(score,before);
  assert.equal(parseHarmonyChord('Cdim7').degrees.at(-1).name,'Bbb');
  assert.equal(parseHarmonyChord('C7#9').degrees.find(d=>d.label==='#9').name,'D#');
});

test('6/9 exports a real sixth chord plus ninth and an independent bass',async()=>{
  const xml=decode.decode(scoreToXml(scoreFor(['C6/9/E'])));
  const parsed=new XMLParser().parse(xml)['score-partwise'].part.measure.harmony;
  assert.equal(parsed.kind,'major-sixth');
  assert.equal(parsed.bass['bass-step'],'E');
  assert.equal(parsed.degree['degree-value'],9);
  assert.equal(parsed.degree['degree-alter'],0);
  assert.equal(parsed.degree['degree-type'],'add');
  assert.equal(await first(xml),'C6/9/E');
});

test('degree alterations and omissions carry semantic MusicXML values',async()=>{
  const xml=decode.decode(scoreToXml(scoreFor(['C7omit5add#11'])));
  assert.match(xml,/<degree-value>5<\/degree-value><degree-alter>0<\/degree-alter><degree-type>subtract<\/degree-type>/);
  assert.match(xml,/<degree-value>11<\/degree-value><degree-alter>1<\/degree-alter><degree-type>add<\/degree-type>/);
  assert.doesNotMatch(xml,/<degree-type>alter<\/degree-type>/);
  const symbol=await first(xml);
  assert.equal(symbol,'C7omit5add#11');
  assert.deepEqual(parseHarmonyChord(symbol).degrees.map(t=>t.name),['C','E','Bb','F#']);
});

test('MusicXML add-seventh follows the dominant reference, not a major scale',async()=>{
  const minorSeventh=await first(xmlFor(`<harmony>${root}<kind>major</kind>${degree(7,0,'add')}</harmony>`));
  const majorSeventh=await first(xmlFor(`<harmony>${root}<kind>major</kind>${degree(7,1,'add')}</harmony>`));
  assert.deepEqual(formula(minorSeventh),['1','3','5','b7']);
  assert.deepEqual(formula(majorSeventh),['1','3','5','7']);
  const xml=decode.decode(scoreToXml(scoreFor(['C[1,4,7]'])));
  assert.match(xml,/<degree-value>7<\/degree-value><degree-alter>1<\/degree-alter><degree-type>add<\/degree-type>/);
});

test('MusicXML alter is relative to the existing chord member',async()=>{
  const raisedMinorThird=await first(xmlFor(`<harmony>${root}<kind>minor</kind>${degree(3,1,'alter')}</harmony>`));
  assert.deepEqual(formula(raisedMinorThird),['1','3','5']);
  const loweredDimFifth=await first(xmlFor(`<harmony>${root}<kind>diminished</kind>${degree(5,-1,'alter')}</harmony>`));
  assert.deepEqual(formula(loweredDimFifth),['1','b3','bb5']);
});

test('printed suffix and degree data do not duplicate extensions',async()=>{
  const xml=xmlFor(`<harmony>${root}<kind text="7#9">dominant</kind>${degree(9,1,'add')}</harmony>`);
  assert.equal(await first(xml),'C7#9');
  const mismatch=xmlFor(`<harmony>${root}<kind text="m7">dominant</kind></harmony>`);
  assert.equal(await first(mismatch),'C7');
});

test('altered dominant retains uncertainty without generating a fifth or ninth',async()=>{
  const xml=decode.decode(scoreToXml(scoreFor(['C7alt'])));
  assert.match(xml,/<kind text="7alt">other<\/kind>/);
  assert.doesNotMatch(xml,/<degree-value>(?:5|9|11|13)<\/degree-value>/);
  const result=parseHarmonyChord(await first(xml));
  assert.equal(result.status,'ambiguous');
  assert.deepEqual(result.formula,['1','3','b7']);
  const genericKind=await first(xmlFor(`<harmony>${root}<kind text="7alt">dominant</kind></harmony>`));
  assert.equal(parseHarmonyChord(genericKind).status,'ambiguous');
});

test('unknown text remains unknown with its positioned written wording intact',async()=>{
  const symbols=['Q? & <mystery>','Cmy-private-chord','my unknown chord','To Coda','B########'];
  const xml=decode.decode(scoreToXml(scoreFor(symbols)));
  assert.match(xml,/<words>Q\? &amp; &lt;mystery&gt;<\/words>/);
  const reopened=await parseMusicXml(xml);
  assert.deepEqual(reopened.parts[0].chords.map(c=>c.symbol),symbols);
  assert(!reopened.measures.some(m=>m.toCoda||m.coda));
  assert(symbols.every(s=>parseHarmonyChord(s).status==='unknown'));
});

test('unknown MusicXML qualities are preserved instead of silently becoming major',async()=>{
  const symbol=await first(xmlFor(`<harmony>${root}<kind text="mystery">other</kind></harmony>`));
  assert.equal(symbol,'Cmystery');
  assert.equal(parseHarmonyChord(symbol).status,'unknown');
});

test('stacked MusicXML roots are not collapsed into one chord or a slash bass',async()=>{
  const source=xmlFor(`<harmony>${root}<kind>major</kind><root><root-step>E</root-step><root-alter>-1</root-alter></root><kind>minor</kind></harmony>`);
  const symbol=await first(source);
  assert.equal(symbol,'C | Ebm');
  assert.equal(parseHarmonyChord(symbol).status,'unknown');
  assert.equal(await first(decode.decode(scoreToXml(scoreFor([symbol])))),symbol);
});

test('microtonal MusicXML roots do not silently become an ordinary natural root',async()=>{
  const symbol=await first(xmlFor('<harmony><root><root-step>C</root-step><root-alter>0.5</root-alter></root><kind>dominant</kind></harmony>'));
  assert.match(symbol,/alter=0.5/);
  assert.equal(parseHarmonyChord(symbol).status,'unknown');
});

test('functional MusicXML numerals do not become rootless chord-quality shorthand',async()=>{
  const symbol=await first(xmlFor('<harmony><numeral><numeral-root>5</numeral-root></numeral><kind>dominant</kind></harmony>'));
  assert.equal(symbol,'[MusicXML:graad 5]');
  assert.equal(parseHarmonyChord(symbol).status,'unknown');
});

test('the no-harmony alias never exports a fabricated G root',async()=>{
  const xml=decode.decode(scoreToXml(scoreFor(['geen akkoord'])));
  assert.match(xml,/<kind>none<\/kind>/);
  assert.equal(await first(xml),'N.C.');
});
