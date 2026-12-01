import test from 'node:test';
import assert from 'node:assert/strict';
import {SHEET_FONTS,notationFonts} from '../src/notation.mjs';
import {parseProject,projectBytes} from '../src/project.mjs';

const score=()=>({title:'Lettertypen',tempo:90,key:'C',measures:[{start:0,length:4,numerator:4,denominator:4}],
  parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes:[{beat:0,duration:1,midi:60}],chords:[{beat:0,symbol:'C'}]}]});

test('older sheet styles retain their default fonts and supported custom fonts survive project reopening',()=>{
  for(const sheetStyle of ['standard','rock','acoustic','jazz','blues','classical'])
    assert.deepEqual(notationFonts({sheetStyle}),{});
  const source=score();
  for(const font of SHEET_FONTS){
    const settings={sheetStyle:'jazz',titleFont:font,textFont:font,chordFont:font};
    const restored=parseProject(projectBytes(source,'g',settings));
    assert.deepEqual(restored.settings,settings);
    assert.deepEqual(restored.score,source);
    const selected=notationFonts(restored.settings);
    assert.equal(selected.titleFamily,selected.textFamily);
    assert.equal(selected.chordFamily,selected.textFamily);
  }
});

test('independent title, annotation and chord fonts resolve to the installed bundled or system families',()=>{
  const fonts=notationFonts({titleFont:'Manrope',textFont:'DM Sans',chordFont:'Consolas'});
  assert.match(fonts.titleFamily,/"Manrope Variable"/);
  assert.match(fonts.textFamily,/"DM Sans Variable"/);
  assert.equal(fonts.chordFamily,'Consolas, monospace');
  assert.deepEqual(notationFonts({titleFont:'Georgia'}),{titleFamily:'Georgia, serif'});
});

test('font preferences reject arbitrary CSS, unavailable names and malformed persisted values',()=>{
  for(const field of ['titleFont','textFont','chordFont'])for(const value of [null,12,[],{},'',
    'Comic Sans MS','Arial; color:red','url(https://example.com/font.woff)']){
    assert.throws(()=>notationFonts({[field]:value}),/ondersteund lettertype/);
    assert.throws(()=>parseProject(projectBytes(score(),'g',{[field]:value})),/projectinstellingen zijn ongeldig/);
  }
});
