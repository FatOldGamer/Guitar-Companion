import {renderSheet} from '../src/notation.mjs';
import '../src/studio.css';
import '../src/workspace.css';
import '../src/feedback024.css';
const notes=[
  {beat:0,duration:1,midi:64,string:1,fret:0,expression:{tremolo:{strokes:2},grace:{midi:66,placement:'before',slash:true},articulations:['marcato','fermata'],ornaments:['turn']}},
  {beat:1,duration:1,midi:67,string:1,fret:3,stem:'down',expression:{grace:{midi:65,placement:'on',slash:false},articulations:['staccatissimo'],ornaments:['mordent']}},
  {beat:2,duration:.5,midi:67,string:1,fret:3,stem:'none',expression:{articulations:['accent'],techniques:['wide-vibrato'],whammy:{semitones:-2,release:true}}},
  {beat:2.5,duration:1.5,midi:69,string:1,fret:5,expression:{ornaments:['inverted-turn']}},
  {beat:4,duration:1.75,midi:64,string:1,fret:0,stem:'up',expression:{articulations:['portato'],ornaments:['trill'],techniques:['brush-down'],hairpin:{kind:'crescendo',beats:4,toDynamic:'ff'}}},
  {beat:6,duration:2,midi:67,string:1,fret:3,expression:{ornaments:['delayed-turn']}},
  {beat:8,duration:4,midi:64,string:1,fret:0,stem:'none',expression:{tremolo:{strokes:5}}},
  {beat:12,duration:1.875,midi:69,string:1,fret:5,expression:{articulations:['spiccato'],ornaments:['inverted-mordent']}},
];
window.expressionScore={title:'Compositie 0.2.5 · expressiecontrole',key:'C',tempo:90,measures:[0,4,8,12].map(start=>({start,length:4,numerator:4,denominator:4})),parts:[{id:'g',name:'Gitaar',instrument:'guitar',notes,chords:[]}]};
window.expressionRenders=[];
window.renderExpressionVariant=notation=>{try{const score=window.expressionScore;const result=renderSheet(document.querySelector('#sheet'),score,{notation,showChords:false,measuresPerLine:2,margin:36});window.expressionRenders.push({notation,result,svg:document.querySelectorAll('#sheet svg').length});return true;}catch(error){window.expressionFailure=error.stack;return false;}};
window.expressionReady=window.renderExpressionVariant('both');
