const path=d=>`<path d="${d}"/>`;
const circle=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`;
const dot=(x,y,r=.68)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ellipse=(x,y,rx,ry)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const rect=(x,y,width,height,rx=.5)=>`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}"/>`;
const group=(content,transform)=>`<g transform="${transform}">${content}</g>`;

const vibrato=path('M0 2.5C1 2.5 1 0 2.5 0S4 5 5.5 5 7 2.5 8 2.5');
const plectrum=path('M1 0h4.8c1 0 1.6.8 1.2 1.8L4.6 6.5a1.1 1.1 0 0 1-1.9.1L.3 1.8C-.1.8.1 0 1 0Z');
const plucking=path('M0 1v6m3-6v6m3-6v6M2 4l4-2 2 1');
const staccato=path('M5 0v5')+ellipse(3.4,5,1.7,1)+dot(3.4,8);
const bow=path('M0 0l6 20M1.9 0l6 19M0 0h1.9m4.1 20 1.9-1');
const marker=(content,x,y)=>group(content,`translate(${x} ${y})`);

const nylon=path('M13.2 13.5C10 13 7.6 14.8 7.6 17c0 2.1 1.4 2.6 1.4 4.1C9 22.7 6 23.4 6 26c0 3 4.5 4 9 4s9-1 9-4c0-2.6-3-3.3-3-4.9 0-1.5 1.4-2 1.4-4.1 0-2.2-2.4-4-5.6-3.5M13.2 8v10.3h3.6V8M11.8 7.8V3l1.2-1.2h4L18.2 3v4.8Zm2.1-4.6v2.9m2.2-2.9v2.9M11 26.1h8')+circle(15,21.7,2.15);
const steelBody=path('M13.5 13.6c-4-.1-7.2 1.4-7.2 4.3 0 1.5.9 2.3.9 3.8 0 1.4-2.6 2.3-2.6 5 0 2 2 3.5 5 3.5h10.8c3 0 5-1.5 5-3.5 0-2.7-2.6-3.6-2.6-5 0-1.5.9-2.3.9-3.8 0-2.9-3.2-4.4-7.2-4.3M13.5 8.2v10h3v-10M11.2 26.5h7.6M18.9 19.8c2.3 1.1 3.2 2.5 2.5 3.9-.7 1.1-2.5 1.1-3.2.4');
const steelHead=path('M12 8.2l-.6-5.9L13 1.7h4l1.6.6-.6 5.9ZM11.6 3.4H9.9m1.9 3H9.9m8.5-3h1.7m-1.9 3h1.9');
const guitarSteel=steelBody+steelHead+circle(15,21.5,1.9);
const electricGuitar=path('M13.5 15c-2.2 1.8-3.1-3.8-5.8-3.6-2.2.1-.6 3.8-1 6.1-.4 2.3-3.2 3.5-3.2 6.8 0 3.2 3.6 5.3 8.6 5.3h5.4c5.1 0 8.8-2.1 8.8-5.3 0-3.4-2.8-4.9-3.6-6.5-.8-1.6.1-4.1-1.5-4.7-1.6-.6-2.4 3.1-4.7 2.7M13.5 7v11h3V6.4l2.4-1.2V2.1H12v5zM10.6 2.8H12m-1.4 2H12m5.2 16.4 4.5 2m-5.4 2.4h-5.7')+rect(11.25,19.5,7.5,1.5,.4)+rect(11.25,23,7.5,1.5,.4)+dot(21.3,25.9);
const guitarBanjo=circle(15.7,23.1,7.6)+circle(15.7,23.1,6.1)+path('M14.2 16V7.5h3V16m-4.6-8.5V3h6v4.5Zm-.1-3.7H11m1.5 2.5H11m7.6-2.5h1.7m-1.7 2.5h1.7M12.7 24.9h6m-3-7.8v10m-3 1h6');
const bagpipe=path('M7.4 17.5c2.8-4.7 7.7-6.1 12.6-3 3.8 2.4 5 7.4 2.4 10.1C19.7 27.5 8.8 28 5.7 24c-1.5-2-.5-4.6 1.7-6.5Zm3-3.6L8.6 4l2.5-.5 2.2 9.5m2.8-.4V4.3h2.5l-1 8.5m2.5.8L23.7 7l2 1.2-3.8 7.4M8 16.8 4 11l-2 1.5L6 19m15 6 6.2 4.8 1.4-2-5.2-4.6');
const twelveStringGuitar=steelBody+path('M12.1 8.2 11.2 1.7h7.6l-.9 6.5Zm-.6-5.7H9.3m2.6 2.1H9.3m2.8 2.1H9.3m9.2-4.2h2.2m-2.6 2.1h2.6m-2.8 2.1h2.8')+circle(15,21.5,1.9)
  +'<text x="22.2" y="12" font-size="7" font-weight="700" fill="currentColor" stroke="none">12</text>';
const ukulele=path('M13.5 15.5c-2.7-.5-4.5 1.3-4.5 3 0 1.6.9 1.9.9 3.1 0 1.5-2.2 2.2-2.2 4.4 0 2.7 3.6 4 7.3 4s7.3-1.3 7.3-4c0-2.2-2.2-2.9-2.2-4.4 0-1.2.9-1.5.9-3.1 0-1.7-1.8-3.5-4.5-3M13.5 10.5v9.3h3v-9.3M12.1 10.5V6l1.3-1h3.2l1.3 1v4.5Zm0-4.3h-1.6m1.6 2.9h-1.6m7.4-2.9h1.6m-1.6 2.9h1.6M12.2 26h5.6')+circle(15,22.5,1.7);
const concertUkulele=path('M14.2 15.7c-2.9-.2-4.9 1.1-4.9 2.9 0 1.5.9 2 1 3.2.1 1.1-2 2.1-2 4 0 2.7 3.7 4.2 7.7 4.2s7.7-1.5 7.7-4.2c0-2.1-2.1-3-2-4.4.1-1 .9-1.7.9-3.2 0-1.5-1.3-2.5-2.6-1.6l-1.7 1.1-.5-2m-3.6-5.1v8.7h3.6v-8.7m-5.2 0V6.8l1.6-1.2h3.6l1.6 1.2v3.8Zm0-3.8h-1.4m1.4 2.2h-1.4m8.2-2.2h1.4m-1.4 2.2h1.4m-7.6 17.2h5.6')+circle(16,22,1.6);

function bassGuitar(jazz=false){
  const outline=jazz
    ?'M13.4 15C11.3 16.3 11 10 8.5 10.2c-2 .2-.3 5.4-.9 7C7 18.7 4.4 20.1 4.4 23.9 4.4 27.6 8 30 14.5 30c6.7 0 9.2-2.8 9.2-6.3 0-3-2-4.9-2.5-6.2-.5-1.5 1.1-3.5-.1-4.4-1.3-.9-2.7 3-4.9 2.3'
    :'M13.4 15.7c-1.8.8-3-4.3-5-3.8-1.5.4.2 4.8-.4 6.3-.6 1.4-3.5 2.8-3.5 6.4C4.5 28 8.7 30 14.8 30c5.9 0 9.2-2.4 9.2-5.6 0-3.6-2.7-4.9-3.2-6.3-.4-1.2.9-4.6-.7-4.8-1.6-.3-2.3 3-3.9 2.4';
  const neck=jazz?'M13.4 7v12h2.8V6.5l2.6-1.4V2H12v5Zm-1.5-3.7h-1.6m1.6 2.3h-1.6':'M13.4 7v12h2.8V7l1.3-4.5L15.9 2h-2.1l-1.6.5Zm-1.1-2.5h-1.5m5.6 0H18';
  return path(`${outline}${neck}M11 21h7.2m-7.2 5.9h7.2`)+rect(11.5,23.3,6.2,1.6,.4)+(jazz?path('M19.2 21.8c1.6.7 2.3 2.4 1.8 4.1'):'');
}

const lute=path('M12.5 14.2C8.4 15.9 5.6 20.3 5.6 24.1c0 3.6 3.6 6 8.8 6s8.8-2.4 8.8-6c0-3.8-2.8-8.2-6.9-9.9M12.5 17.7V6.5L8.4 3.3 10.9 1.8l5.4 3.4v12.5ZM10.5 8.4h2m-2-3.6L8.8 5.9M11 25.9h6.8')+circle(14.4,21.2,2.6)+path('M13.5 21.2h1.8m-.9-.9v1.8');

function bowed(size,pizzicato=false){
  const bodyOutline=size==='bass'
    ?'M12 11C10.3 13 5.5 14 5.4 17c-.1 1.7 1.9 2 1.9 3.4 0 1.7-3 1.9-3 5.1 0 2.4 4 3.8 9.4 3.8s9.4-1.4 9.4-3.8c0-3.2-3-3.4-3-5.1 0-1.4 2-1.7 1.9-3.4-.1-3-4.9-4-6.6-6'
    :'M12 12c-3.2-.8-6.7 1-6.7 3.5 0 2 2.3 2.2 2.3 3.8 0 1.5-3.8 2.7-3.8 5.6 0 3 4.9 4.5 9.9 4.5s9.9-1.5 9.9-4.5c0-2.9-3.8-4.1-3.8-5.6 0-1.6 2.3-1.8 2.3-3.8 0-2.5-3.5-4.3-6.7-3.5';
  const contours=path(`${bodyOutline}M12 3.8c-1.4.1-1.6-2.4.2-2.4h2.4c1.6 0 1.7 1.8.8 2.4v16.3H12ZM9.5 21.3c-1.1.7.5 1.9-.7 2.9m9.1-2.9c1.1.7-.5 1.9.7 2.9M11.8 23.5h3.8m-3.5 3.5 1.6-1.5 1.6 1.5`);
  const scale={
    violin:'translate(3.4 6.3) scale(.7 .75)',
    viola:'translate(2.5 3.8) scale(.78 .85)',
    cello:'translate(1.2 .2) scale(.9 1)',
    bass:'translate(.1 0) scale(1.01 1)',
  }[size];
  const planted=['cello','bass'].includes(size);
  const instrument=group(contours+(planted?path('M13.7 29.4v1.6'):''),scale);
  if(pizzicato)return instrument+marker(plucking,23.1,12);
  return instrument+marker(bow,22.5,planted?7:5);
}

const concertHarp=path('M5 28V6c0-1.7 1.2-3.1 2.7-3.1 4.3 0 9.6 5.1 13.1 6.8 2.3 1 4.6 1 6.9-.1l1 2.2c-3.6 2.8-7.4 8.2-10.6 13.8L14.5 29h-9M8.3 6.3v20m3.8-18.3v18m3.9-15.8v13.3m3.7-11.1v6.1m4-4.8v1.7M4 29.5h14m-9 1.4h4m1.8 0H17');
const leverHarp=path('M6.5 28V8c0-2 1.1-3.2 2.8-3.2 5 0 8 4.8 15.3 6.1l1.9 1.7c-3.4 2-6.8 6.9-9.3 12.2l-3.5 3.2h-7.2Zm3.2-19.8v17.7m3.4-16.4v16m3.4-14.4v10.9m3.5-9.5v4m-7.2-6.2 1-1.3m2.5 3 1.1-1.5m2.4 3 1-1.5M5 28.1v2m10.2-2v2');
const psaltery=path('M14.3 4.3 3 26.5h22.6Zm0 5.5V24M7.6 23.7l2.9-5.6V24m7.6 0v-5.9l2.9 5.6M5.3 25h18');
const zither=path('M3.4 14.1h23.8l2.3 6.5H2Zm.1 1.9h24m-24 2.6h25M6.2 20.7v2.7m19.5-2.7v2.7');
const zitherBridges=path('M8.9 16.9 11 13.2m2.2 3.7 2.1-3.7m2.2 3.7 2.1-3.7m2.2 3.7 2.1-3.7');
const strumstick=path('M13.3 17.8V4.2h5.4v13.6l4.3 9.9c.5 1.2-1.6 2.3-3.3 2.3h-7.4C10.6 30 8.5 28.9 9 27.7Zm0-9.8h5.4m-5.4 3h5.4m-5.4 3h5.4m-5.7 12h6')+circle(16,21.7,1.4);

function flute(kind='concert'){
  const piccolo=kind==='piccolo',alto=kind==='alto',bass=kind==='bass';
  const end=piccolo?25:29.5,start=piccolo?5:2.5;
  let tubing;
  if(bass){
    tubing=path('M29 17.8H8a4.9 4.9 0 0 1 0-9.8h7.2v2.6H8a2.3 2.3 0 0 0 0 4.6h21Z')+path('M13 8V6.7m14.3 8.5v2.6');
  }else{
    tubing=rect(start,13,end-start,alto?4:3.35,.65)
      +ellipse(start+3.9,13,1.6,1)
      +path(`M${start+8.1} 13v${alto?4:3.35}M${end-2.1} 13v${alto?4:3.35}M${start+8.9} 9.8H${end-3.4}`);
  }
  const keys=(bass?[13,16.4,19.8,23.2,26]:piccolo?[15.4,18.4,21.4]:[13.5,16.6,19.7,22.8,25.9])
    .map(x=>bass?dot(x,16.6,.62):circle(x,11.65,alto?.94:.82)).join('');
  return group(tubing+keys,'rotate(-22 16 16) translate(0 1)');
}

function recorder(kind='alto'){
  const profile={
    soprano:[9,27,2.25],
    alto:[5.5,28.5,2.45],
    tenor:[3.8,30,2.8],
    bass:[6.5,30,3.2],
  }[kind];
  const [start,end,half]=profile, left=16-half, right=16+half;
  const shell=path(`M14.2 ${start}Q16 ${start-1} 17.8 ${start}v3.6l${right-17.8} 1.7v${end-start-7}l1.15 2.2Q16 ${end} ${left-1.15} ${end-.3}l1.15-2.2V${start+5.3}l${14.2-left}-1.7Z M${left} ${start+7.3}h${half*2}`);
  const holes=[9.8,12.4,15,17.6,20.2,22.8].filter(value=>value<end-start-1)
    .map(y=>dot(16,start+y,.56)).join('');
  const key=kind==='tenor'||kind==='bass'?path(`M${right} ${end-5}h2v2`):'';
  const crook=kind==='bass'?path('M16 5.8V4.2a2 2 0 0 1 2-2h4.2'):'';
  return shell+holes+key+crook;
}

const clarinet=path('M14.4 6.8 15.4 2h2.2l.7 4.8m-3.9 0a.8.8 0 0 0-.6.8v3.1h4.9V7.6a.8.8 0 0 0-.4-.8ZM14.2 10.7v11.8c0 2-1.5 3.5-2.7 5.2a14 14 0 0 0 9.5 0c-1.2-1.7-2.7-3.2-2.7-5.2V10.7m-4.1 4.2h4.1m-4.1 5.9h4.1')+dot(16.2,12.7,.52)+dot(16.2,17.9,.52)+dot(16.2,23,.56);
const bassClarinet=path('M21.3 5.3h-3c-2.2 0-3.3 1.4-3.3 3.4v1.4h-2.7V8.7c0-3.6 2.2-6 5.8-6h3.2l2.4 1.1v1.5Zm-8.7 5h4v13.4c0 1.5 1 2.5 2.4 2.5s2.4-1.3 2.4-3.3l-1.6-3.4 7.3 1.5-2.2 3.4c-.6 3.1-2.4 5-5.9 5-3.9 0-6.4-2.4-6.4-5.7Zm2.2 19.1v1.4m8.3-10.6 2.1 3.1m-12.6-10.1h4')+dot(14.6,15.6,.57)+dot(14.6,18.8,.57)+dot(14.6,22,.57);
const oboe=path('M15.4 6.7 15 3.1l1-.9 1 .9-.4 3.6m-1.2 0h1.2l1.4 17c.1 1.6 1.1 2.3 2 3.6a10.8 10.8 0 0 1-8 0c.9-1.3 1.9-2 2-3.6Zm-.3 5.2h1.8m-2 2.8h2.2m-2.5 2.8h2.8m-3 2.8h3.2m-3.5 2.8h3.8');
const bassoon=path('M12.7 15.3h-3V4h4.2l-.5 3.1v16.9c0 1.4.5 2.4 1.9 2.4s2.1-1 2.1-2.4V13l.7-3.4h3.2v14.8c0 3.7-2.4 5.4-6 5.4-3.5 0-5.6-1.7-5.6-5.4v-9.1m8.1-2.6c1.2-1.9 2.9-5.6 5.5-5.6h2.8V5.8h-2.8c-3.8 0-5.9 4.7-6.8 6.2m-6.6 7.6h3.3m-3.3 3.1h3.3m4.3-6.2h3.2m-3.2 3.4h3.2M9.4 5.2h4.3');
const didgeridoo=path('M3.1 7.7 6.7 8.8l21.2 13.9-.5 4-3.4 1.8L3.5 11Zm.1.2.2 3.1 3-2.2m-1 3.8 2.7-3m3.7 7.1 3.7-3.6m2.1 7.4 4.2-3.6')+group(ellipse(0,0,1.7,3.15),'translate(26.1 25.6) rotate(39)');

function sax(kind='alto'){
  const keys=[dot(12,12.8,.67),dot(12.9,16,.67),dot(14,19.4,.67)].join('');
  if(kind==='soprano'){
    return group(path('M14.4 5.7 15.2 2.5h2.3l.1 3.2m-3.2 0h3.2l1.2 15.6c.2 2.6 1.4 4.1 3.1 6.3-2.9.8-8.6.8-11.2 0 1.7-2.2 2.7-3.7 2.9-6.3Zm-1.9 18.9h7.3')+dot(16,9.5,.67)+dot(16,12.8,.67)+dot(16,16.1,.67)+dot(16,19.4,.67),'rotate(19 16 16)');
  }
  if(kind==='saxello'){
    return path('M9 3h4c2.9 0 4.9 2.3 4.9 5.1v14.2c0 2.6 1.8 3.9 3.8 3.3 1.3-.4 1.9-1.4 2.4-3l.5-1.4-1.4-3.6 6.7 1.8-3.2 3.2-.5 1.7c-1.1 3.9-3.8 5.4-6.9 4.5-2.5-.7-4.1-3.2-4.1-6.5V8.2a2.5 2.5 0 0 0-2.6-2.6H9Zm6.2 8.9h2.7m-2.7 4.3h2.7m5.6 1.7 3.3 4.8');
  }
  if(kind==='tenor'){
    return path('M3 5.8h4.4c2.5 0 4.1-1.8 6.6-1.8 3.8 0 4.5 4.2 5.2 7.9l2 10.1c.3 1.7.8 3 2.2 3s2.4-1.2 2.6-3.1l.6-5.2-2.4-3.2 6.2.3-1.4 3.6-.7 5.4c-.6 4.9-3 7.4-6.3 7.1-3.3-.3-5.3-2.9-5.8-6.4l-1.8-12.4c-.4-2.8-.8-4.5-2.3-4.5-1.2 0-3.3 1.6-5.3 1.6H3Zm14 6.5 2.2-.4m-1.6 3.8 2.2-.4m-1.7 3.7 2.3-.4m6.2-2.2 2.4.5');
  }
  if(kind==='baritone'){
    return path('M3 4h4.9c2.9 0 4.5 1.4 4.5 3.6v1.7a2 2 0 1 0 4 0V7.2a3.7 3.7 0 0 0-1.8-3.1l1.4-2a6.2 6.2 0 0 1 3.2 5.1v2.1a4.8 4.8 0 1 1-9.6 0V7.7c0-.8-.6-1.1-1.7-1.1H3Zm11.5 9.9 1 10.6a3.1 3.1 0 0 0 6.2.2l1.2-9.2-2.6-4.5 9.1.2-2.2 4.3-1.3 9.5a7.3 7.3 0 0 1-14.5 0l-1-12.4m12.7 3 4.1.1')
      +dot(12.4,16.7,.59)+dot(12.7,20.3,.59)+dot(13.1,23.9,.59);
  }
  return path('M3 6.4h4.9c2.8 0 5 1.4 6 4.5l3.4 11.4c.6 2 1.4 3.4 3 3.4 1.9 0 2.8-1.5 3.3-3.2l1.1-4.2-2.2-3.5 7.1.7-2.1 3.2-1.2 4.8c-1 3.9-3.2 6.1-6.9 6.1-3.2 0-5.3-1.8-6.4-5L9.5 12.1c-.6-1.9-1.5-3-3.4-3H3Zm21.7 11.9 2.8.4')+keys;
}

const trumpet=path('M2.4 13v3.5m.1-2.4h5.1c3.3 0 4 2.6 7.4 2.6h3.2c5.2 0 7.7-1.5 10.9-4.4V25c-3.2-2.8-5.7-4.3-10.9-4.3H10c-3.4 0-5.5 1.3-5.5 4 0 2.4 2.4 3.4 5.5 3.4h6.2c2.6 0 3.9-1.3 3.9-3.4v-4m-9-5.7v-4.8m4.1 6.5v-6.5m4.1 6.5v-6.5m-9.5 0h2.6m1.5 0h2.6m1.5 0h2.6');
const cTrumpet=path('M4.2 13.5v3.5m.1-2.4h4.2c2.6 0 3.4 2 6.3 2h4.3c3.3 0 6.7-1.8 9-4.3V25c-2.3-2.5-5.7-4.3-9-4.3h-7.6a2.4 2.4 0 0 0 0 4.8h4.6a2.4 2.4 0 0 0 2.5-2.5v-2.3m-7.4-5.1v-5.2m3.7 6.2v-6.2m3.7 6.2v-6.2m-8.5 0h2.2m1.5 0h2.2m1.5 0h2.2');
function trombone(bass=false){
  const slide=path('M2.3 15.5v3.4m.1-2.3h25.3a2.3 2.3 0 0 1 0 4.6H8.1m16-4.6v4.6M8 16.6v4.6m-.2-4.6c-1.8 0-3.4-1.9-3.4-4.2a4.5 4.5 0 0 1 4.5-4.5h5c2.8 0 6.1-2.2 8.8-5.1v12.7c-2.7-2.9-6-5.1-8.8-5.1h-5a2.1 2.1 0 0 0 0 4.2');
  const rotor=bass?path('M10.5 17v8.2a2.4 2.4 0 0 0 4.8 0v-4m-4.8-4.2V15m3.1 6.3v4'):'';
  return group(slide+rotor,'translate(0 2.5)');
}

const horn=path('M3 9.7v3.7m0-2.6h4.1c6.2 0 9.9 1.8 9.9 5.4 0 2.7-2.1 4.2-4.3 4.2-2.9 0-4.4-2-4.4-4.5 0-3.7 3.1-6.1 7-6.1 4.8 0 7.9 3 7.9 7.3 0 5.3-4.5 9-10 9-6 0-10-4-10-8.5m20.2-.4c2.6 0 4.8 1 6.6 3.6V9.2c-1.8 2.6-4 3.6-6.6 3.6m-10-1.8V6.8m3.9 3.2V6.8m3.7 4.1V7.8');
const tuba=path('M17.4 4h12.1m-11.8 0c.9 2.5 2.6 4.6 3.4 6.6v11.2c0 2.3-1.2 3.3-3.3 3.3H8.4c-2 0-2.8-1-2.8-2.7v-4.5m23.7-13.9c-.9 2.5-2.6 4.6-3.4 6.6v12.3c0 4-3.1 6.1-7.8 6.1H8.1c-4.1 0-5.9-2.2-5.9-5.8v-4.8c0-2.4 1.4-3.5 3.6-3.5h11.8m-12.0 3h12.2a2 2 0 0 1 0 4.1H8.4m.2-7.1V11m3.5 3.9V11m3.5 3.9V11m-13.5 4V12');

function harmonica(kind='diatonic-c'){
  const chromatic=kind==='chromatic',wide=kind!=='diatonic-c';
  const width=wide?24:21;
  const channels=(wide?[6,9.4,12.8,16.2,19.6,23]:[6,9.4,12.8,16.2,19.6]).map(x=>path(`M${x} 17.4v2.5`)).join('');
  const shape=rect(3.5,11,width,11,2.1)+path(`M3.7 16h${width-.4}`)+channels;
  return shape+(chromatic?path('M27.5 16h2.2v3.5h-2.2'):kind==='diatonic-f'?path('M6.3 13.6h18.4'):'');
}

function ocarina(large){
  const body=path('M9.6 15.4c.9-4.8 5-7.5 10-7.5 6.2 0 10.1 4.5 10.1 8.5 0 4.8-4.4 7.2-10.1 7.2-3.7 0-6.5-1.1-9-2.7l-4.2.7-3-4.6 3.4-2.1Z')
    +dot(13.6,16.7,.75)+dot(16.5,13.5,.75)+dot(19.2,17.7,.75)+dot(21.4,12.8,.75)+dot(24.5,16.3,.75);
  return large?body:group(body,'translate(2.7 3.1) scale(.82)');
}

const accordion=rect(2.5,8,6.5,16,1)+rect(23,8,6.5,16,1)
  +path('M9 10h14M9 22h14m-11-12v12m3-12v12m3-12v12m3-12v12')
  +[5,7,25,27].map(x=>dot(x,11.5,.55)+dot(x,15.7,.55)+dot(x,19.9,.55)).join('');

function keyboard(x,y,width){
  const step=width/7;
  const keys=[1,2,3,4,5,6].map(i=>path(`M${(x+step*i).toFixed(2)} ${y+2.1}v2.3`)).join('');
  const black=[1,2,4,5,6].map(i=>`<rect x="${(x+step*i-.52).toFixed(2)}" y="${y}" width="1.04" height="2.33" fill="currentColor" stroke="none"/>`).join('');
  return rect(x,y,width,4.4,.35)+keys+black;
}

function piano(grandType='concert'){
  if(grandType==='standard'){
    return keyboard(3.2,17.1,18.5)+path('M3.2 17.1v-3h17.6c3.9 0 6.1 1.4 6.1 3.2 0 2-2.6 4.2-5.2 4.2m-18.5-7.4 21.4-5.4 2.1 6.5m-8.2-1.1 2.4-4.3M5.2 21.5V28m14.8-6.5V28m5.2-8.8v6.5m-15.5-4.2v4.7h3');
  }
  return keyboard(3.2,17.1,19.4)+path('M3.2 17.1v-3h18.1c4.7 0 7.9 1.2 7.9 3.6 0 2.2-3.3 4.2-6.6 3.8m-19.4-7.4L26.7 3.8l2 11.8m-9.8-1.5 3.2-8.2M5.1 21.5V29m15.8-7.5V29m6.2-9.1v6.4m-17.2-4.8v5.3h3.5');
}

const upright=keyboard(3.8,15,24.4)+path('M4.8 15V6.7h22.4V15m-24-8.3h25.6M7.8 10h16.4M5.2 19.4v8h21.6v-8m-13.1 4.5h4.6');
const tallUpright=keyboard(3.8,15,24.4)+path('M5.1 15V5.9h21.8V15M3.6 5.9h24.8m-20.8 2h7.1v4.7H7.6Zm9.8 0h7.1v4.7h-7.1Zm-11.8 11.5v2.7q0 3 2.7 5.3m17.7-8v2.7q0 3-2.7 5.3m-13-8v5.4h7.4m-4 0v1.5h3');

function electricPiano(kind='pianet'){
  if(kind==='cp80'){
    return keyboard(3.4,16,20.8)+path('M3.4 16v-4.5h17.8c4.1 0 7.4 1.2 7.4 3.9 0 1.9-1.8 3.3-4.4 3.7m-17.8 1.3-1.3 6.4m16.8-6.4 1.4 6.4m3.5-8.1 1 5.4M5.5 13.7h14.1');
  }
  const legs=kind==='wurlitzer'?'M6.3 20.4 4.1 27m21.6-6.6 2.2 6.6':'M6.7 20.4 6 27m18.6-6.6.7 6.6';
  const casework=kind==='wurlitzer'
    ?'M3.4 16v-2.8c0-2 1.7-3.3 3.4-3.3h18.4c1.7 0 3.4 1.3 3.4 3.3V16m-21.3-3.6h6.9m7.8 0h2.1'
    :'M3.4 16v-5h25.2v5m-21.8-2.6h1.9m14.9 0h2';
  return keyboard(3.4,16,25.2)+path(casework+legs);
}

function harpsichord(configuration){
  // Plan view shows the straight spine and curved bentside of each case.
  const casework={
    english:'H9.9c4.3 5.3 9.3 9 13.9 13.5v6.7',
    french:'h4.7c3.9 5.3 9.6 10.6 14.5 15.1v5.1',
    italian:'h7.3c.6 6.3 4.8 9.9 10.8 13.5v6.7',
    flemish:'h3.8c4.2 4.5 10 7.6 14.7 13.2v7',
  };
  const double=['french','flemish'].includes(configuration);
  const stringsTop=configuration==='italian'?8:7;
  const stringsBottom=double?15:20;
  return path(`M5.8 23.7V3.5${casework[configuration]}H5.8Zm3.5 ${stringsTop-23.7}V${stringsBottom}m3.2 ${stringsTop+3-stringsBottom}V${stringsBottom}m3.2 ${stringsTop+6-stringsBottom}V${stringsBottom}`)
    +keyboard(5.8,23.7,18)+(double?keyboard(7.7,17.6,14.2):'');
}

function organ(concert){
  const pipes=concert
    ?[[5,10,3.6],[9.6,6.7,3.7],[14.2,3.6,3.6],[18.8,6.7,3.7],[23.4,10,3.6]]
    :[[6,11,4],[11.3,7.7,4],[16.6,9.9,4],[21.9,12.4,4]];
  const pipework=pipes.map(([x,y,width])=>rect(x,y,width,17-y,.5)+path(`M${x+.8} 14.3h${width-1.6}`)).join('');
  const cabinet=path(concert?'M3.3 17v9.2h25.4V17m-22.4 6.5h19.4m-13.9 2.7h8.4':'M4.1 17v10h23.8V17m-21.3 6.5h18.8');
  return pipework+keyboard(3.3,17,25.4)+cabinet;
}

function fmSynth(patch){
  const rack=rect(3,8.5,26,13.8,1.4)+rect(5.8,12,9.4,6.8,.65);
  const buttons=[18.2,21.7,25.2].map(x=>dot(x,12.3,.65)+dot(x,17.4,.65)).join('');
  const display={
    default:path('M7.2 15.1c1 0 .9-1.6 2-1.6 1 0 1.2 2.6 2.2 2.6 .8 0 1.2-.8 1.9-.8'),
    electric:path('M7.6 13.2v3.4h1.7m2-3.4v3.4H13'),
    pulse:path('M7.2 16.5h2v-3h2.8v3h1.8'),
    clavi:path('M7.2 16.6h6m-4-.2 1.6-2.9 1.8 1'),
    piano:path('M8 13.5h2.1v2.1m0 0 2.1 1.2H8.8'),
  }[patch];
  return rack+buttons+display;
}

const violin=bowed('violin'),viola=bowed('viola'),cello=bowed('cello'),contrabass=bowed('bass');
const clarinetEs=group(clarinet,'translate(2.1 3.5) scale(.87 .83)');
const bass=bassGuitar();
const altoSax=sax();
const sopranoSax=sax('soprano');
const concertFlute=flute();
const piccoloFlute=flute('piccolo');
const tenorTrombone=trombone();
const electricKeys=electricPiano();
const englishHarpsichord=harpsichord('english');

const typeSymbols=new Map(Object.entries({
  'strings:altviool':viola,
  'strings:basgitaar':bass,
  'strings:cello':cello,
  'strings:contrabas':contrabass,
  'strings:dan-tranh':zither+zitherBridges,
  'strings:gitaar':nylon,
  'strings:elektrische-gitaar':electricGuitar,
  'strings:gitaarbanjo':guitarBanjo,
  'strings:harp':concertHarp,
  'strings:luit':lute,
  'strings:lute':lute,
  'strings:renaissanceluit':lute,
  'strings:barokluit':lute,
  'strings:psalterium':psaltery,
  'strings:strumstick':strumstick,
  'strings:ukulele':ukulele,
  'strings:viool':violin,
  'wind:accordeon':accordion,
  'wind:blokfluit':recorder(),
  'wind:didgeridoo':didgeridoo,
  'wind:doedelzak':bagpipe,
  'wind:dwarsfluit':concertFlute,
  'wind:fagot':bassoon,
  'wind:hobo':oboe,
  'wind:hoorn':horn,
  'wind:klarinet':clarinet,
  'wind:mondharmonica':harmonica(),
  'wind:ocarina':ocarina(true),
  'wind:piccolo':piccoloFlute,
  'wind:saxofoon':altoSax,
  'wind:trombone':tenorTrombone,
  'wind:trompet':trumpet,
  'wind:tuba':tuba,
  'keys:elektrische-piano':electricKeys,
  'keys:klavecimbel':englishHarpsichord,
  'keys:orgel':organ(true),
  'keys:piano':piano(),
  'electronic:fm-synthesizer':fmSynth('default'),
  'electronic:synthesizer':rect(2,7,28,18,2)+path('M6 17h20v5H6Zm4 0v5m4-5v5m4-5v5m4-5v5M6 13h3v-3h4v3h4')+circle(21,11.5,1.3)+circle(26,11.5,1.3),
}));

const recordingSymbols=new Map(Object.entries({
  'violin-pizzicato':bowed('violin',true),
  'viola-pizzicato':bowed('viola',true),
  'cello-pizzicato':bowed('cello',true),
  'double-bass-pizzicato':bowed('bass',true),
  'electric-bass-jazz':bassGuitar(true),
  'electric-bass-rbx-pick':bass+marker(plectrum,23,4),
  'acoustic-steel-string-guitar':guitarSteel,
  'acoustic-12-string-guitar':twelveStringGuitar,
  'steel-12-string-guitar':twelveStringGuitar,
  'twelve-string-guitar':twelveStringGuitar,
  'classical-nylon-guitar-pick':nylon+marker(plectrum,23,4),
  'electric-guitar-fsbs-clean':electricGuitar,
  'electric-guitar-fsbs-jazz':electricGuitar+path('M22.7 7.5h6m-6 2.5h6m-6 2.5h6'),
  'electric-guitar-fsbs-distortion-1':electricGuitar+path('m22 11 2.8-4.5v2.8h3.6L25.4 14v-2.9z'),
  'electric-guitar-fsbs-distortion-2':electricGuitar+path('m22 10 2.8-4.5v2.8h2.8l-2.2 3.5m1.3.2 2-1.8v1.7h1.8l-1.8 2.8'),
  'lever-harp':leverHarp,
  'psaltery-bowed':psaltery+group(bow,'translate(23 4) scale(.62 .84)'),
  'psaltery-plucked':psaltery+marker(plectrum,23,5),
  'recorder-soprano':recorder('soprano'),
  'recorder-alto':recorder(),
  'recorder-tenor':recorder('tenor'),
  'recorder-bass':recorder('bass'),
  'alto-flute-g':flute('alto'),
  'bass-flute-c':flute('bass'),
  'flute-c-vibrato':concertFlute+marker(vibrato,8.8,4.3),
  'bass-clarinet-bb':bassClarinet,
  'clarinet-eb':clarinetEs,
  'harmonica-chromatic':harmonica('chromatic'),
  'harmonica-diatonic-f':harmonica('diatonic-f'),
  'ocarina-small':ocarina(false),
  'piccolo-c-staccato':piccoloFlute+marker(staccato,23.8,17.5),
  'alto-sax-eb-vibrato':altoSax+marker(vibrato,22,5),
  'saxello-bb':sax('saxello'),
  'soprano-sax-bb':sopranoSax,
  'soprano-sax-bb-vibrato':sopranoSax+marker(vibrato,22,11),
  'tenor-sax-bb':sax('tenor'),
  'baritone-sax-eb':sax('baritone'),
  'trumpet-c':cTrumpet,
  'ukulele-concert-kala':concertUkulele,
  'bass-trombone':trombone(true),
  'hohner-pianet-t':electricKeys,
  'wurlitzer-ep200':electricPiano('wurlitzer'),
  'yamaha-cp80':electricPiano('cp80'),
  'harpsichord-english':englishHarpsichord,
  'harpsichord-french':harpsichord('french'),
  'harpsichord-italian':harpsichord('italian'),
  'harpsichord-flemish':harpsichord('flemish'),
  'chamber-organ':organ(false),
  'upright-piano-knight':tallUpright,
  'upright-piano-yamaha':upright,
  'grand-piano-kawai':piano('standard'),
  'grand-piano-steinway-b':piano(),
  'fm-electric-piano':fmSynth('electric'),
  'fm-clavisynth':fmSynth('clavi'),
  'fm-piano-1':fmSynth('piano'),
  'square-lead-synth':fmSynth('pulse'),
}));

export function melodicInstrumentSymbol(category,type,bank){
  const id=typeof bank==='string'?bank:bank?.id;
  const instrument=typeSymbols.get(`${category}:${type}`);
  return instrument?(recordingSymbols.get(id)??instrument):'';
}
