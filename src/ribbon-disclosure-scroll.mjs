const summarySelector='#ribbon-tools :is(details[data-ribbon-task], details[data-ribbon-more]) > summary';

export function revealRibbonElement(element){
  if(!element?.isConnected)return;
  const ribbon=element.closest('#ribbon-tools');
  const scroller=ribbon?.closest('.workspace-tools');
  if(!scroller?.clientHeight)return;

  const viewport=scroller.getBoundingClientRect();
  const scale=scroller.currentCSSZoom||1;
  const inset=4*scale;
  const viewportTop=viewport.top+scroller.clientTop*scale;
  const sticky=ribbon.querySelector('.ribbon-sticky');
  const top=Math.max(viewportTop,sticky?.getBoundingClientRect().bottom??viewportTop)+inset;
  const bottom=viewportTop+scroller.clientHeight*scale-inset;
  if(bottom<=top)return;

  const group=element.getBoundingClientRect();
  const roomAbove=group.top-top;
  const hiddenBelow=group.bottom-bottom;
  const delta=roomAbove<0?roomAbove:Math.min(roomAbove,Math.max(0,hiddenBelow));
  if(delta)scroller.scrollTop+=delta/scale;
}

export function bindRibbonDisclosureScroll(root){
  root.addEventListener('click',event=>{
    const summary=event.target.closest?.(summarySelector);
    const details=summary?.parentElement;
    if(!details||details.open||event.defaultPrevented)return;

    // Let the browser open the disclosure before measuring its contents.
    // Filtering and restoring disclosures do not activate the summary.
    requestAnimationFrame(()=>{
      if(!event.defaultPrevented&&details.open)revealRibbonElement(details);
    });
  });
}
