// A trip to Lantern Pier and back. The last choice and its reward share a save.
window.WinterStory=(()=>{
  'use strict';
  const porch=[173.39,-30.13,2.071],pier=[290,-141.55,Math.PI/2];
  const story=$('porchStory'), actions=$('winterActions');
  const titles=['One light missing','Wings on the glass','The last lantern','First light'];
  const objectives=['Talk to Nell by the tree','Find the snowy owl’s lanterns','Return to Nell with the tracing','See the lights at Nell’s'];
  const stage=()=>Number.isInteger(save.winterLights?.step)?clamp(save.winterLights.step,0,3):0;
  const color=()=>save.winterLights?.blue?0x69dcff:0xffc446;
  const dist=(x,z)=>Math.hypot(robotState.x-x,robotState.z-z);
  const note=()=>HolidayLife.afterHours();
  const objective=n=>note() && (n===0||n===2)?'Read Nell’s note on the rail':objectives[n];
  HolidayLife.init();
  function decorate(){HolidayLife.setStage(stage(),color());}
  decorate();
  function entry(){
    const step=stage(),boat=step===1;
    const [x,z]=boat?[290,-146]:[171.06,-34.41];
    return {id:'winter',title:'Winter Lights',name:boat?'Snowy owl':'Nell',
      area:boat?'Pier lamps':'Front porch',
      characterId:boat?'owl':'nell',step,total:3,reward:100,
      team:'Nell & the snowy owl',status:step===3?'complete':step?'active':'available',
      summary:step===0?'Nell wants to light a way home for the last ferry of the year. Her Christmas lantern is missing a wing.':
        step===1?'Look between the twin lanterns at Lantern Pier. The owl knows where Ada hid the pattern.':
        step===2?'Bring the tracing to Nell’s porch to mend the lantern and choose its color.':
        (save.winterLights.blue?'Ice blue':'Golden')+' wings shine on Ada’s route. The whole street is ready for New Year’s Eve.',
      objective:objective(step),x,z,arrival:boat?pier:porch};
  }
  function portrait(id){
    if(id==='owl')return Critters.portrait('snowOwl');
    if(id==='nell')return People.portrait(HolidayLife.focus(id));
  }
  function progress(n,blue=false){
    if(stage()!==n-1)return;
    save.winterLights={step:n,blue};
    if(n===3)JUICE.addCoins(100,robotState.x,robotState.z,{big:true});
    else persist();
    decorate();sfx('chime');Checkpoint.flush();
    if(seasonName==='winter' && missionIdx<0)showChristmasCard();
    window.dispatchEvent(new CustomEvent('neighbor-progress',{detail:entry()}));
    story.close();
    toast(n===3?'Winter Lights · +100 coins · Happy holidays!':objective(n)+' · Open Stories to travel',3700);
  }
  function target(){
    if((phase!=='roam'&&phase!=='done-all')||mission||flight||batReturn||bat.charging||
       uiLock||earthMode||photoMode||pendingFinish||nw.phase!=='off'||window.FirstYard?.active())return '';
    const n=stage();
    if((n===0||n===2)&&dist(171.06,-34.41)<7)return 'nell';
    if(n===1&&dist(290,-146)<6.75&&save.dex.animal.includes('snowOwl'))return 'owl';
    return '';
  }
  function prompt(){
    const text={nell:note()?'Read Nell’s note':'Talk to Nell',owl:'Trace the wing pattern'}[target()];
    return text?'<span class="kbd">E</span> '+text:'';
  }
  function button(text,action,main=false){
    const b=document.createElement('button');b.textContent=text;b.onclick=action;
    if(main)b.className='gold';
    actions.append(b);
  }
  // A single sweep over the glass works as well as three taps or key presses.
  const tracing=$('tracing'),panes=[...tracing.querySelectorAll('.feather')];
  function trace(pane){
    if(!panes.includes(pane)||pane.getAttribute('aria-pressed')==='true')return;
    pane.setAttribute('aria-pressed','true');
    const count=panes.filter(p=>p.getAttribute('aria-pressed')==='true').length;
    $('traceHint').textContent=count===3?'“For Nell, till you can find your own way home.”':count+' / 3 feathers · Trace the rest';
    actions.firstElementChild.disabled=count<3;
    sfx(count===3?'chime':'blip');
  }
  for(const feather of panes){
    feather.onclick=()=>trace(feather);
    feather.onkeydown=e=>{
      if(['Enter',' '].includes(e.key)){e.preventDefault();trace(feather);}
    };
  }
  tracing.onpointerdown=e=>{tracing.setPointerCapture(e.pointerId);trace(e.target);};
  tracing.onpointermove=e=>{
    if(tracing.hasPointerCapture(e.pointerId))trace(document.elementFromPoint(e.clientX,e.clientY));
  };
  function interact(){
    const who=target();
    if(!who||document.querySelector('dialog[open]'))return false;
    const n=stage();
    dragging=false;
    joyEnd();
    clearWorldKeys();
    setPrompt(null);
    robotState.speed=0;
    $('porchSpeaker').querySelector('img').src=portrait(who);
    $('porchSpeaker').querySelector('b').textContent=who==='owl'?'Ada’s lantern':entry().name;
    const letter=who==='nell' && note();
    $('winterTitle').textContent=letter?'A note from Nell':titles[n];
    $('winterText').textContent=[
      'Grandma Ada hung a glass owl every Christmas so the last ferry could find us. I dropped it unpacking the lights. One wing is gone. Will you look for its twin by the pier?',
      'An owl lands on Ada’s brass lamp. Three feathers are etched into the glass. Lay your paper against them to reveal a message.',
      'That crooked feather! I drew it when I was six. Grandma kept it just the way it was. Hold your tracing against this spare wing… Perfect! Which color shall we light up the street with?'
    ][n];
    if(letter)$('winterText').textContent=n===0
      ? 'I’ve gone in for cocoa. Grandma Ada used to hang this glass owl to guide the last ferry home. I broke a wing unpacking it. Could you trace its twin on the lamps at Lantern Pier? I’ve left paper for you. — Nell'
      : 'I’ve left a spare wing by the tree. Slip your tracing inside it and choose a color. See that crooked feather? I drew it when I was six. I’ll be watching from the kitchen. — Nell';
    actions.replaceChildren();
    if(n===2){
      button('Warm gold · like Ada’s cabin',()=>progress(3),true);
      button('Ice blue · like the lake',()=>progress(3,true));
    }else button(['I’ll search Lantern Pier','Bring the tracing to Nell'][n],()=>progress(n+1),true);
    tracing.hidden=n!==1;
    if(n===1){
      for(const p of panes)p.setAttribute('aria-pressed','false');
      $('traceHint').textContent='Tap each feather or slide across all three';
      actions.firstElementChild.disabled=true;
    }
    story.showModal();story.scrollTop=0;return true;
  }
  $('winterClose').onclick=()=>story.close();
  story.onkeydown=e=>{if(story.open)e.stopPropagation();};
  story.onwheel=e=>e.stopPropagation();
  return {entry,portrait,prompt,interact,stage};
})();
