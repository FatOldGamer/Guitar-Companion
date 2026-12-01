export const DOCK_TOOLS=Object.freeze(['chords','tempo','layout']);
export const DOCK_AREAS=Object.freeze(['ribbon']);
export const DOCK_LAYOUT_STORAGE_KEY='guitarist:tool-layout:v3';
export function defaultDockLayout(){return {version:3,tools:Object.fromEntries(DOCK_TOOLS.map(key=>[key,{detached:false,area:'ribbon',visible:false}]))};}
export function normalizeDockLayout(value){
  const result=defaultDockLayout();
  if(![1,2,3].includes(value?.version)||!value.tools||typeof value.tools!=='object')return result;
  for(const key of DOCK_TOOLS){
    const row=value.tools[key];
    if(!row||typeof row.detached!=='boolean'||![...DOCK_AREAS,'left','right','bottom'].includes(row.area))continue;
    // Older versions remembered docking but never recorded whether a window was hidden.
    result.tools[key]={detached:row.detached,area:'ribbon',visible:row.detached&&value.version===3&&row.visible===true};
  }
  return result;
}
export function updateDockLayout(layout,key,patch){
  if(!DOCK_TOOLS.includes(key)||patch.detached!==undefined&&typeof patch.detached!=='boolean'||patch.visible!==undefined&&typeof patch.visible!=='boolean'||patch.area!==undefined&&!DOCK_AREAS.includes(patch.area))throw Error('Kies een geldige plaats voor het venster.');
  const next=normalizeDockLayout(layout),row=next.tools[key];
  const detached=patch.detached??row.detached;
  next.tools[key]={detached,area:patch.area??row.area,visible:detached&&(patch.visible??row.visible)};
  return next;
}
