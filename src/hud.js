// Native confirmation buttons follow the OS language. Keep both actions in English.
function confirmGameAction(title, message, action) {
  const dialog=$('gameConfirm');
  if(dialog.open)return Promise.resolve(false);
  $('confirmTitle').textContent=title;
  $('confirmBody').textContent=message;
  $('confirmAction').textContent=action;
  dialog.returnValue='';
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='continue'),{once:true});
    dialog.showModal();
  });
}

// Reuse the original controls and event handlers. Keep the windshield clear.
(function organizeHud(){
  const controls=document.createElement('div');
  controls.id='driveControls';
  const details=document.createElement('div');
  details.id='driveDetails';
  const toggle=document.createElement('button');
  toggle.id='driveTools';toggle.className='iconbtn';toggle.textContent='Tools ▾';
  toggle.setAttribute('aria-controls',details.id);
  const show=open=>{
    details.classList.toggle('hidden',!open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'Tools ▴':'Tools ▾';
  };
  toggle.onclick=()=>show(details.classList.contains('hidden'));
  controls.append($('returnMenu'),$('modeBtn'),$('sndBtn'),toggle);
  const status=document.createElement('div');
  status.id='driveStatus';
  status.append($('batChip'),$('coinChip'),$('shopBtn'));
  details.append(...['mapYardBtn','wildlifeBtn','deliveryBtn','followBtn','timeChip','modChip','ftChip','wxChip','tsBtn','photoBtn','earthBtn'].map($));
  const route=document.createElement('div');
  route.id='driveRoute';
  route.append($('autoBtn'),$('mapShortcut'));
  $('topRight').replaceChildren(controls,status,route,details);
  show(false);
  document.addEventListener('pointerdown',e=>{
    if(!details.classList.contains('hidden') && !details.contains(e.target) && e.target!==toggle)show(false);
  });
  details.addEventListener('click',e=>{ if(e.target.closest('#mapYardBtn,#deliveryBtn,#wildlifeBtn,#earthBtn,#photoBtn'))show(false); });
})();

function storyShortcut(){
  if(phase==='intro'||window.FirstYard?.active()||uiLock||freeMode||earthMode||flight||nw.phase!=='off'||batReturn||bat.charging)return '';
  if(phase==='roam' && seasonName==='winter' && !mission && WinterStory.stage()<3 && missionIdx<0)return 'Winter Lights';
  if(phase==='roam' && currentAvailNpc())return 'Visit neighbor';
  if(phase==='equip' && mission)return 'Dock & fit '+MODULE_INFO[mission.module].label;
  if(phase==='work' && mission && !mission.zone.contains(robotState.x,robotState.z) && !autoMode)return 'Go to work area';
  return '';
}
function updateShortcut(){
  const text=storyShortcut();
  if($('shortcut').textContent===text)return;
  $('shortcut').textContent=text;$('shortcut').classList.toggle('hidden',!text);
}
$('shortcut').onclick=()=>{
  const action=storyShortcut();
  if(!action)return;
  if(action==='Winter Lights'){Town.openWinter();return;}
  if(phase==='roam'){
    const m=MISSIONS[missionIdx+1], n=NPCS[m.npc];
    const [x,z]=Math.abs(n.pos[0])<470?[n.pos[0],n.pos[2]]:LIFE.spawn[m.npc];
    let spot=null;
    for(let i=0;i<16;i++){
      const h=i*2.4;
      const pose=[x-4*Math.cos(h),z+4*Math.sin(h),h];
      if(Drive.fits(...pose)){spot=pose;break;}
    }
    if(!spot){toast('Path blocked · Drive closer to the neighbor');return;}
    teleportTo(spot);
    startDialogue(m.npc,m.intro,()=>acceptMission(m));
  }else if(phase==='equip'){
    teleportTo([DOCK.x,DOCK.z,Math.PI]);
    trySwap(mission.module);
  }else teleportTo(FREE_START[mission.id]);
  Checkpoint.flush();
};
