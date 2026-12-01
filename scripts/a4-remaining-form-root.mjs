import fs from 'node:fs/promises';
import path from 'node:path';
const batch=path.resolve(import.meta.dirname,'../test-results/a4-batch');
const inventory=JSON.parse(await fs.readFile(path.join(batch,'inventory/manifest.json'),'utf8')).files;
const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>from+i);
// Independently read complete original page images, not generated score pages.
const reviewed={
  '6271d354ee5c':{count:38,summary:'Intro 1–5; gedrukte herhaling 6–37; Several times bij37 en Last time bij38.',
    marks:{37:{text:'Several times'},38:{text:'Last time'}},
    choices:['Twee oefenrondes van de geschreven chorus; Several times geeft geen vast concertaantal.']},
  '725ae317d6f9':{count:36,summary:'Gedrukte beginherhalingen17 en25, zonder gedrukte eindherhaling; alle36maten blijven in bronvolgorde leesbaar.',
    order:range(1,36),choices:['De ongepaarde beginherhalingen worden als brontekens bewaard. Bij ontbreken van een eindherhaling loopt deze oefenversie eenmaal door de36geschrevenmaten.']},
  'b94110ec9119':{count:48,summary:'Eerste16maten gevolgd door volledige gedrukte chorus-herhaling17–48; geen coda of alternate endings.'},
  'cb9eaadf2486':{count:32,summary:'32maten in geschreven volgorde; geen gedrukte herhalingen, sprongen of genummerde eindes.'},
  '450433c8558e':{count:44,summary:'44maten in geschreven volgorde; de trioolcijfers zijn ritmetekens, geen eindingsnummers.'},
  '3a4e11d4c508':{count:32,summary:'32maten in geschreven volgorde; geen herhaling of coda; het slot blijft aan de voorafgaande noot gebonden.'},
  '193c4f9b325c':{count:34,summary:'Header Chorus–Verse–Chorus(several times); Chorus1–18, Verse19–34 een keer, daarna terug naar Chorus.',
    marks:{1:{sectionName:'Chorus'},19:{sectionName:'Verse',text:'1 x'}},
    order:[...range(1,18),...range(19,34),...range(1,18),...range(1,18)],
    choices:['De gedrukte header vraagt een terugkeer naar de chorus. Het onbepaalde several times is voor oefenen op twee laatste chorus-rondes gezet. Er zijn geen extra gedrukte herhalingstekens verzonnen.']},
  'e7160c703cf1':{count:25,summary:'Opmaat1; herhalingen2–9 en10–25; collectief- en tromboneaanwijzingen aan de bovenste bronregel gekoppeld.',
    marks:{2:{sectionName:'Trombone'},3:{sectionName:'Collectief'},4:{sectionName:'Trombone'},5:{sectionName:'Collectief'}}},
};
const records={};
for(const[id,review]of Object.entries(reviewed)){
  const source=inventory.find(row=>row.sha256.startsWith(id));
  const score=JSON.parse(await fs.readFile(path.join(batch,'ready',id,'score.json'),'utf8'));
  if(score.measures.length!==review.count)throw Error(`${id}: source count`);
  records[id]={name:source.name,sourceSha256:source.sha256,sourceMeasureCount:review.count,
    pagesReviewed:source.pages.map(page=>page.page),pageImages:source.pages.map(page=>page.render),
    reviewMethod:'Independently viewed complete original120dpi pages; source labels, repeat dots, brackets and final barlines compared with native source measure grid.',
    summary:review.summary,measures:Object.entries(review.marks??{}).map(([number,marks])=>({number:Number(number),marks,
      evidence:{page:1,note:review.summary}})),unresolved:[],practiceChoices:review.choices??[],
    ...(review.order?{performanceOrder:review.order}:{}),
  };
}
await fs.writeFile(path.join(batch,'remaining-form-review-root.json'),JSON.stringify(records,null,2));
console.log(JSON.stringify({sources:Object.keys(records).length}));
