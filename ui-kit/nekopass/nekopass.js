(()=>{
  const root=document.querySelector('.np-lab');
  if(!root)return;
  const screenButtons=[...root.querySelectorAll('[data-screen]')];
  const views=[...root.querySelectorAll('[data-view]')];
  const quickToggle=root.querySelector('[data-quick-access]');
  const quick=root.querySelector('[data-quick]');
  const unlockZone=root.querySelector('[data-unlock-zone]');
  const unlockHandle=root.querySelector('[data-unlock-handle]');
  const mockupHead=root.querySelector('[data-mockup-head]');
  const dashboardScroll=root.querySelector('[data-dashboard-scroll]');
  const grid=root.querySelector('[data-tile-grid]');
  const editButton=root.querySelector('[data-edit-tiles]');
  const editbar=root.querySelector('[data-editbar]');
  const finishEdit=root.querySelector('[data-finish-edit]');
  const visibilityButton=root.querySelector('[data-visibility]');
  const sheet=root.querySelector('[data-sheet]');
  const closeSheet=root.querySelector('[data-close-sheet]');
  const visibilityList=root.querySelector('[data-visibility-list]');
  const toastBox=root.querySelector('[data-toast-box]');
  let editing=false,toastTimer=0,dragging=null,dropTarget=null,pointerDrag=null,autoScrollRaf=0;
  const originalOrder=[...grid.children];

  const iconUse=node=>node.querySelector('use')?.getAttribute('href')||'#np-grid';
  const tileName=node=>node.querySelector('strong')?.textContent?.trim()||'Kafelek';

  function showToast(text){
    clearTimeout(toastTimer);
    toastBox.textContent=text;
    toastBox.hidden=false;
    toastTimer=setTimeout(()=>toastBox.hidden=true,1500);
  }

  function showScreen(name){
    views.forEach(v=>v.hidden=v.dataset.view!==name);
    screenButtons.forEach(b=>b.classList.toggle('is-active',b.dataset.screen===name));
    if(name!=='dashboard')setEditing(false);
  }
  screenButtons.forEach(b=>b.addEventListener('click',()=>showScreen(b.dataset.screen)));
  root.querySelectorAll('[data-shortcut]').forEach(b=>b.addEventListener('click',()=>showToast('Makieta: auth → '+b.textContent.trim())));
  quickToggle.addEventListener('change',()=>{quick.hidden=!quickToggle.checked});
  quick.hidden=!quickToggle.checked;

  root.querySelectorAll('[data-toast]').forEach(b=>b.addEventListener('click',()=>showToast(b.dataset.toast)));

  function setEditing(next){
    editing=!!next;
    grid.classList.toggle('is-editing',editing);
    editbar.hidden=!editing;
    editButton.setAttribute('aria-pressed',String(editing));
    [...grid.children].forEach(tile=>tile.setAttribute('draggable',String(editing)));
    if(!editing){sheet.hidden=true;clearDragState()}
  }
  editButton.addEventListener('click',()=>setEditing(!editing));
  finishEdit.addEventListener('click',()=>setEditing(false));

  function renderVisibility(){
    visibilityList.replaceChildren(...[...grid.children].map(tile=>{
      const row=document.createElement('div'); row.className='np-vis-row';
      const icon=document.createElement('span'); icon.className='np-tile__icon';
      icon.innerHTML='<svg><use href="'+iconUse(tile)+'"></use></svg>';
      const label=document.createElement('strong'); label.textContent=tileName(tile);
      const toggle=document.createElement('button'); toggle.type='button';
      const visible=!tile.hidden; toggle.setAttribute('aria-pressed',String(visible));
      toggle.setAttribute('aria-label',(visible?'Ukryj ':'Pokaż ')+tileName(tile));
      toggle.addEventListener('click',()=>{
        const visibleTiles=[...grid.children].filter(x=>!x.hidden);
        if(!tile.hidden && visibleTiles.length<=1){showToast('Co najmniej jeden kafel musi pozostać widoczny');return}
        tile.hidden=!tile.hidden;
        toggle.setAttribute('aria-pressed',String(!tile.hidden));
        toggle.setAttribute('aria-label',(tile.hidden?'Pokaż ':'Ukryj ')+tileName(tile));
      });
      row.append(icon,label,toggle); return row;
    }));
  }
  visibilityButton.addEventListener('click',()=>{renderVisibility();sheet.hidden=false});
  closeSheet.addEventListener('click',()=>sheet.hidden=true);
  sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.hidden=true});

  function clearDragState(){
    cancelAnimationFrame(autoScrollRaf); autoScrollRaf=0;
    [...grid.children].forEach(t=>t.classList.remove('is-dragging','is-drop-target'));
    dragging=null;dropTarget=null;pointerDrag=null;
  }
  function nearestTile(x,y,exclude){
    const tiles=[...grid.children].filter(t=>t!==exclude && !t.hidden);
    let best=null,score=Infinity;
    for(const tile of tiles){
      const r=tile.getBoundingClientRect();
      const cx=r.left+r.width/2,cy=r.top+r.height/2;
      const s=Math.hypot(x-cx,y-cy);
      if(s<score){score=s;best=tile}
    }
    return best;
  }
  function markDropTarget(target){
    dropTarget=target||null;
    [...grid.children].forEach(t=>t.classList.toggle('is-drop-target',t===dropTarget));
  }
  function commitDrop(){
    if(!dragging||!dropTarget||dragging===dropTarget)return;
    const items=[...grid.children];
    const sourceIndex=items.indexOf(dragging);
    const targetIndex=items.indexOf(dropTarget);
    if(sourceIndex<0||targetIndex<0)return;
    if(sourceIndex<targetIndex)grid.insertBefore(dragging,dropTarget.nextSibling);
    else grid.insertBefore(dragging,dropTarget);
  }
  function edgeScroll(clientY){
    cancelAnimationFrame(autoScrollRaf);
    const r=dashboardScroll.getBoundingClientRect();
    const edge=78;
    let velocity=0;
    if(clientY<r.top+edge)velocity=-Math.max(2,(r.top+edge-clientY)/5);
    else if(clientY>r.bottom-edge)velocity=Math.max(2,(clientY-(r.bottom-edge))/5);
    if(!velocity)return;
    const tick=()=>{dashboardScroll.scrollTop+=velocity;autoScrollRaf=requestAnimationFrame(tick)};
    autoScrollRaf=requestAnimationFrame(tick);
  }

  grid.addEventListener('dragstart',e=>{
    const tile=e.target.closest('.np-tile'); if(!editing||!tile)return;
    dragging=tile; tile.classList.add('is-dragging');
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',tile.dataset.tile||'tile');
  });
  grid.addEventListener('dragover',e=>{
    if(!editing||!dragging)return;e.preventDefault();
    const target=nearestTile(e.clientX,e.clientY,dragging);
    markDropTarget(target);
    edgeScroll(e.clientY);
  });
  grid.addEventListener('drop',e=>{e.preventDefault();commitDrop();clearDragState()});
  grid.addEventListener('dragend',clearDragState);

  // Pointer fallback for touch/mobile preview.
  grid.addEventListener('pointerdown',e=>{
    const tile=e.target.closest('.np-tile'); if(!editing||!tile||e.pointerType==='mouse')return;
    const timer=setTimeout(()=>{
      pointerDrag={tile,id:e.pointerId};
      dragging=tile;tile.classList.add('is-dragging');
      tile.setPointerCapture?.(e.pointerId);
    },240);
    tile._npHoldTimer=timer;
  });
  grid.addEventListener('pointermove',e=>{
    const tile=e.target.closest('.np-tile');
    if(tile?._npHoldTimer && (!pointerDrag||pointerDrag.id!==e.pointerId)){
      if(Math.abs(e.movementX||0)+Math.abs(e.movementY||0)>9){clearTimeout(tile._npHoldTimer);tile._npHoldTimer=0}
    }
    if(!pointerDrag||pointerDrag.id!==e.pointerId)return;
    e.preventDefault();
    const target=nearestTile(e.clientX,e.clientY,pointerDrag.tile);
    markDropTarget(target);
    edgeScroll(e.clientY);
  },{passive:false});
  function endPointer(e){
    const tile=e.target.closest('.np-tile');
    if(tile?._npHoldTimer){clearTimeout(tile._npHoldTimer);tile._npHoldTimer=0}
    if(pointerDrag&&pointerDrag.id===e.pointerId){commitDrop();clearDragState();}
  }
  grid.addEventListener('pointerup',endPointer);
  grid.addEventListener('pointercancel',endPointer);

  // Double click while editing gives a quick visible proof that the tile itself is the reorder surface.
  grid.addEventListener('dblclick',e=>{
    if(!editing)return;
    const tile=e.target.closest('.np-tile');if(!tile)return;
    grid.insertBefore(tile,grid.firstElementChild);
    showToast(tileName(tile)+' przeniesiono na początek');
  });


  // Mockup revision: always show the current patolusia/main HEAD instead of a stale app commit.
  fetch('https://api.github.com/repos/pathofthenyaa/patolusia/commits/main',{headers:{Accept:'application/vnd.github+json'}})
    .then(r=>r.ok?r.json():Promise.reject())
    .then(data=>{if(mockupHead&&data?.sha)mockupHead.textContent='HEAD '+data.sha.slice(0,6)})
    .catch(()=>{if(mockupHead)mockupHead.textContent='HEAD ?'});

  // Unlock gesture: drag the control upward. A tap intentionally does nothing.
  if(unlockHandle&&unlockZone){
    let unlockDrag=null;
    const MAX=132, THRESHOLD=96;
    const setUnlockOffset=(offset)=>{
      const y=Math.max(-MAX,Math.min(0,offset));
      unlockHandle.style.transform='translateY('+y+'px)';
      unlockHandle.classList.toggle('is-ready',Math.abs(y)>=THRESHOLD);
      return y;
    };
    unlockHandle.addEventListener('pointerdown',e=>{
      unlockDrag={id:e.pointerId,startY:e.clientY,y:0};
      unlockHandle.setPointerCapture?.(e.pointerId);
      unlockZone.classList.add('is-dragging');
      e.preventDefault();
    });
    unlockHandle.addEventListener('pointermove',e=>{
      if(!unlockDrag||unlockDrag.id!==e.pointerId)return;
      unlockDrag.y=setUnlockOffset(e.clientY-unlockDrag.startY);
      e.preventDefault();
    },{passive:false});
    const endUnlock=e=>{
      if(!unlockDrag||unlockDrag.id!==e.pointerId)return;
      const success=Math.abs(unlockDrag.y)>=THRESHOLD;
      unlockDrag=null;
      unlockZone.classList.remove('is-dragging');
      if(success){
        unlockHandle.style.transition='transform .12s ease';
        unlockHandle.style.transform='translateY(-148px)';
        setTimeout(()=>{
          unlockHandle.style.transition='';
          unlockHandle.style.transform='';
          unlockHandle.classList.remove('is-ready');
          showScreen('dashboard');
        },120);
      }else{
        unlockHandle.style.transition='transform .18s cubic-bezier(.2,.8,.2,1)';
        unlockHandle.style.transform='';
        unlockHandle.classList.remove('is-ready');
        setTimeout(()=>unlockHandle.style.transition='',190);
      }
    };
    unlockHandle.addEventListener('pointerup',endUnlock);
    unlockHandle.addEventListener('pointercancel',endUnlock);
    unlockHandle.addEventListener('click',e=>e.preventDefault());
  }

  showScreen('start');
})();