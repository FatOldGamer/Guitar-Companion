const attribute=(name,value)=>`[${name}="${CSS.escape(String(value))}"]`;
const actionSurfaces=['.workspace-header','.workspace-part-tabs','.transport-bar','#tool-panel'];
/** Remember a semantic control, not its position in a rebuilt toolbar. */
export function captureWorkspaceFocus(root){
  const node=document.activeElement;
  if(!root?.contains(node)||node===root)return null;
  let selector,within;
  for(const name of ['data-workspace-mode','data-action','data-neck-input','data-finger-string','data-tempo-cursor','data-note-id','data-rest-id','data-select-measure','data-chord-beat']){
    if(!node.hasAttribute(name))continue;
    selector=attribute(name,node.getAttribute(name));
    if(node.dataset.neckScope)selector+=attribute('data-neck-scope',node.dataset.neckScope);
    if(name==='data-note-id')for(const field of ['data-entry-kind','data-entry-staff','data-entry-beat','data-entry-string']){
      if(node.hasAttribute(field))selector+=attribute(field,node.getAttribute(field));
    }
    if(name==='data-action'){
      const group=node.closest('[data-ribbon-group]');
      within=node.matches('[role="tab"][data-tool-tab]')?'.workspace-rail':group?attribute('data-ribbon-group',group.dataset.ribbonGroup):actionSurfaces.find(surface=>node.closest(surface));
    }
    break;
  }
  if(!selector&&node.name){
    const form=node.closest('form'),kind=form?.dataset.form;
    selector=(kind?attribute('data-form',kind)+(form.dataset.target?attribute('data-target',form.dataset.target):'')+' ':'')+attribute('name',node.name);
  }
  if(!selector&&node.id)selector=attribute('id',node.id);
  if(!selector)return null;
  return {node,selector,within,start:node.selectionStart,end:node.selectionEnd};
}
export function restoreWorkspaceFocus(root,anchor,{force=false}={}){
  if(!anchor||document.querySelector('dialog[open]'))return;
  if(anchor.node.isConnected&&!force&&!anchor.node.disabled&&document.activeElement===anchor.node)return;
  let replacement=anchor.node.isConnected?anchor.node:(anchor.within?root?.querySelector(`${anchor.within} ${anchor.selector}`):null)??root?.querySelector(anchor.selector);
  if(replacement?.disabled&&replacement.dataset.action==='undo')replacement=root?.querySelector('[data-action="redo"]:not(:disabled)');
  if(replacement?.disabled&&replacement.dataset.action==='redo')replacement=root?.querySelector('[data-action="undo"]:not(:disabled)');
  if(!replacement||replacement.disabled||!replacement.getBoundingClientRect().width)return;
  replacement.focus({preventScroll:true});
  if(anchor.start!==null&&anchor.start!==undefined&&typeof replacement.setSelectionRange==='function')try{replacement.setSelectionRange(anchor.start,anchor.end);}catch{/* Number and select controls have no text caret. */}
}
