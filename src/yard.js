// The preview uses the real rig. Launching restores its world transform.
window.Yard = (() => {
  const scene = makeYardScene();
  const modules = ['snow','mower','blower'];
  const get = selector => document.querySelector(selector);
  $('aboutOpen').onclick=()=>$('aboutGame').showModal();
  $('aboutClose').onclick=()=>$('aboutGame').close();
  let selected=0, home=true;
  function preview(n) {
    selected=(n+modules.length)%modules.length;
    scene.changeModule(modules[selected]);
    get('#moduleLabel span').textContent=MODULE_INFO[modules[selected]].label;
    [...$('dots').children].forEach((node,i)=>node.classList.toggle('selected',selected===i));
  }
  $('prevMod').onclick=()=>{preview(selected-1);sfx('swap');};
  $('nextMod').onclick=()=>{preview(selected+1);sfx('swap');};
  $('dragRobot').onpointerdown=e=>{ e.currentTarget.setPointerCapture(e.pointerId); };
  $('dragRobot').onpointermove=e=>{ if(e.currentTarget.hasPointerCapture(e.pointerId))scene.spin(e.movementX*.012); };
  function showSound(){
    get('#soundHome use').setAttribute('href',sndOn?'#speakerIcon':'#muteIcon');
    $('soundHome').setAttribute('aria-pressed',String(sndOn));
    $('sndBtn').textContent=sndOn?'♪ Sound':'✕ Mute';
  }
  if(save.muted===true)sndOn=false;
  showSound();
  $('soundHome').onclick=()=>$('sndBtn').click();
  $('sndBtn').addEventListener('click',()=>{save.muted=!sndOn;showSound();persist();});

  if(save.delivery || save.story?.v===1){
    get('#startBtn span').textContent=save.setupStep?'Finish setup':'Resume World';
    get('#startBtn small').textContent=save.setupStep?'Continue first delivery':'Return to Maple Hollow';
  }
  robot.userData.setPlateName?.(ROBOT_NAME);
  scene.enter();
  preview(0);
  return {
    leave(){
      if(!home)return false;
      home=false;
      scene.leave();
      return true;
    },
    render(dt,t,draw){
      if(!home)return false;
      scene.render(dt,t,draw);
      return true;
    }
  };
})();
