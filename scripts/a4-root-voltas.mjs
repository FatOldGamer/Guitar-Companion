import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const batch=path.join(root,'test-results/a4-batch');
const proposals=JSON.parse(await fs.readFile(path.join(batch,'volta-review/proposals.json'),'utf8'));
const specs={
  f4b93bb66a05:{ends:[[[33],[1]],[[34],[2]]],repeat:[33]},
  '1002b7d2b5a1':{ends:[[[35,36],[1]]],repeat:[36],literal:{37:'Laatste maal'},unresolved:['The last-time bracket covers 37; 38 continues without a bracket. No number 2 is printed, so its literal wording is retained.']},
  d7b391fe453b:{ends:[[[22],[1]],[[23],[2]]],repeat:[22]},
  '315231fde870':{ends:[[[17],[1]],[[18],[2]]],repeat:[17]},
  '5438c23c47eb':{ends:[[[40],[1]],[[41],[2]]],repeat:[40]},
  f07e22370513:{ends:[[[7,8],[1]],[[9],[2]],[[17,18],[1]],[[19],[2]]],repeat:[8,18,36],literal:{36:'Several times',37:'Last time'},unresolved:['The final brackets say Several times (36) and Last time (37), without numeric endings or a fixed live repetition count. Two passes in practice are an adjustable default.']},
  '8ee8aea1e3e6':{ends:[[[33],[1]],[[34],[2]]],repeat:[33]},
  '9d569390391a':{ends:[[[33],[1]],[[34],[2]]],repeat:[33]},
  '4be232fef9b4':{ends:[[[44],[1]],[[45],[2]]],repeat:[44]},
  '31a6ef34482b':{ends:[[[12],[1]],[[13],[2]],[[21],[1]],[[22],[2]]],repeat:[12,21,38],literal:{37:'',38:'Several times',39:'Last time'},unresolved:['The final brackets say Several times (38) and Last time (39), without numeric endings or a fixed live repetition count. Two passes in practice are an adjustable default.']},
  '688a60543b64':{ends:[[[9],[1]],[[10],[2]]],repeat:[9]},
  e1ebb8bde9d7:{ends:[[[33],[1]],[[34],[2]]],repeat:[33]},
  '4c5ac5391dbb':{ends:[[[33],[1]],[[34],[2]]],repeat:[33]},
  '70f31e6b1f6f':{ends:[[[34],[1]],[[35],[2]]],repeat:[34]},
};
const records={};
for(const[id,spec]of Object.entries(specs)){
  const proposal=proposals[id];
  const audit=JSON.parse(await fs.readFile(path.join(batch,'ready',id,'audit.json'),'utf8'));
  const changes=new Map();
  const mark=(number,marks)=>{
    const bar=audit.measures[number-1];if(!bar)throw Error(`${id}: missing bar ${number}`);
    const row=proposal.systems.find(row=>row.page===bar.page&&row.system===bar.system);
    if(!row?.bars.includes(number))throw Error(`${id}: bar outside reviewed source crop ${number}`);
    const prior=changes.get(number)??{number,marks:{},evidence:{page:bar.page,system:bar.system,
      barInSystem:row.bars.indexOf(number)+1,note:'Original source bracket, numeral, repeat dots and span independently read from the original system image; no OMR inference.'}};
    Object.assign(prior.marks,marks);changes.set(number,prior);
  };
  for(const[bars,volta]of spec.ends)for(const number of bars)mark(number,{volta});
  for(const number of spec.repeat)mark(number,{repeatEnd:2});
  for(const[number,text]of Object.entries(spec.literal??{}))mark(Number(number),{text});
  records[id]={name:proposal.name,sourceSha256:proposal.sourceSha256,
    sourceMeasureCount:audit.measures.length,
    reviewMethod:'Independent visual reading of original PDF system crops, including bracket start/end, numeral and adjacent music. Source glyph geometry and bar boundaries cross-checked in proposals.json.',
    pageImages:[proposal.reviewImage],pagesReviewed:[...new Set(proposal.systems.map(row=>row.page))],
    measures:[...changes.values()].sort((a,b)=>a.number-b.number),unresolved:spec.unresolved??[]};
}
await fs.writeFile(path.join(batch,'root-additional-volta-reviews.json'),JSON.stringify(records,null,2));
console.log(JSON.stringify({sources:Object.keys(records).length,changes:Object.values(records).reduce((sum,row)=>sum+row.measures.length,0)}));
