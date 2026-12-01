const pad=8;

function nextSystems(bars,systemFor,nextCycle){
  const rows=new Array(bars.length);
  for(let index=bars.length-1;index>=0;index--){
    const row={system:systemFor(bars[index].measure-1),next:null,until:0};
    const following=rows[index+1]??nextCycle;
    if(following){
      row.next=following.system===row.system?following.next:following.system;
      row.until=following.system===row.system?following.until+1:0;
    }
    rows[index]=row;
  }
  return rows;
}

function previewMusic(system){
  const row=system.cloneNode(true);
  row.removeAttribute('data-playback-next');
  row.querySelectorAll('[id]').forEach(element=>element.removeAttribute('id'));
  row.querySelectorAll('[data-selected],[data-playing],.score-playhead,.ensemble-playback-grid').forEach(element=>{
    if(element.matches('.score-playhead,.ensemble-playback-grid'))element.remove();
    else{element.removeAttribute('data-selected');element.removeAttribute('data-playing');}
  });
  const paper=system.closest('.paper');
  if(!paper)return row;
  const page=paper.cloneNode(false),lines=system.parentElement.cloneNode(false);
  page.classList.add('practice-next-page');
  page.removeAttribute('id');
  lines.append(row);
  page.append(lines);
  return page;
}

export function createPracticeLookahead(){
  let plan,layout,rows,wrappedRows,highlight,shown,preview,previousVisit=-1,previousLoop=0;

  function hidePreview(){
    if(preview&&!preview.hidden){
      preview.hidden=true;
      preview.lastElementChild.replaceChildren();
    }
    shown=null;
  }

  function clear(){
    hidePreview();
    highlight?.removeAttribute('data-playback-next');
    plan=layout=rows=wrappedRows=highlight=preview=null;
    previousVisit=-1;
    previousLoop=0;
  }

  function follow({playback,visit,loop,revision,view,panel,systemFor,materialize,keepCurrent,label,force=false}){
    if(plan!==playback||layout!==revision||panel!==preview){
      clear();
      plan=playback;
      layout=revision;
      preview=panel;
      rows=nextSystems(playback.bars,systemFor);
      if(playback.cycleDuration)wrappedRows=nextSystems(playback.bars,systemFor,rows[0]);
    }
    const hasNextRound=wrappedRows&&(playback.loops===null||loop<playback.loops);
    const row=(hasNextRound?wrappedRows:rows)[visit];
    if(!row?.system)return;
    if(!force&&visit===previousVisit&&loop===previousLoop)return;
    previousVisit=visit;
    previousLoop=loop;

    const next=row.until<=1?row.next:null;
    if(next!==highlight){
      highlight?.removeAttribute('data-playback-next');
      highlight=next;
      highlight?.setAttribute('data-playback-next','');
    }
    if(!next){hidePreview();keepCurrent();return;}
    materialize(next);

    const currentBounds=row.system.getBoundingClientRect(),nextBounds=next.getBoundingClientRect();
    const capacity=view.clientHeight+(preview.hidden?0:preview.offsetHeight);
    if(nextBounds.top>=currentBounds.top&&nextBounds.bottom-currentBounds.top<=capacity-2*pad){
      hidePreview();
      const full=view.getBoundingClientRect();
      keepCurrent();
      const first=row.system.getBoundingClientRect(),last=next.getBoundingClientRect();
      if(first.top<full.top+pad)view.scrollTop+=first.top-full.top-pad;
      else if(last.bottom>full.top+view.clientHeight-pad)view.scrollTop+=last.bottom-full.top-view.clientHeight+pad;
      return;
    }

    if(shown!==next||force){
      const content=preview.lastElementChild,copy=previewMusic(next);
      preview.firstElementChild.textContent=`Volgende regel · ${label(next)}`;
      content.replaceChildren(copy);
      preview.hidden=false;
      content.style.height='auto';
      copy.style.setProperty('--preview-scale','1');
      const box=copy.getBoundingClientRect();
      const maxHeight=Math.max(capacity*.27,Math.min(capacity*.34,capacity-currentBounds.height-2*pad));
      const scale=Math.min(1,content.clientWidth/(box.width||1),maxHeight/(box.height||1));
      copy.style.setProperty('--preview-scale',String(scale));
      copy.style.marginInlineStart=`${Math.max(0,(content.clientWidth-box.width*scale)/2)}px`;
      content.style.height=`${Math.ceil(box.height*scale)}px`;
      shown=next;
    }
    keepCurrent();
  }

  return {follow,clear};
}
