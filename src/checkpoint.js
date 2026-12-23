// Story checkpoints stay separate from free play, even where both modes
// share the same live WorkZone. The zone string uses WorkZone's own states:
// 0 = excluded (including RTK skips), 1 = waiting, 2 = serviced.
;(function () {
  'use strict';
  const base = MISSIONS.map(m => m.zone.grid.slice());
  let playing = false, elapsed = 0, leaving = false;
  const number = (v, fallback, min, max) => Number.isFinite(v) ? clamp(v, min, max) : fallback;

  function current() {
    const s = save.story;
    if (s?.v !== 1 || !Number.isInteger(s.done) || s.done < 0 || s.done > MISSIONS.length) return null;
    if (s.active !== null && s.active !== MISSIONS[s.done]?.id) return null;
    return s;
  }

  function snapshot(finished = false) {
    if (leaving || !playing || freeMode || nw.active) return;
    const active = mission?.id || null;
    const done = mission ? missionIdx : missionIdx + 1;
    const grids = { ...current()?.grids };
    let cuts = current()?.cuts;
    // Keep previous yards frozen at completion. Free play and the seasonal
    // regrowth simulation may have changed those same zones in the meantime.
    if (mission || finished) {
      const m = MISSIONS[missionIdx];
      grids[m.id] = m.zone.grid.join('');
      if (m.id === 'mow') cuts = m.zone.cuts.pack();
    }
    const { x, z, heading, module } = robotState;
    const record = {
      v: 1, done, active, grids, cuts, chapters: chaptersDone,
      ...(mission?.zone.surface ? {blowerPath: mission.zone.surface.pack()} : {}),
      pct: mission ? Math.round(mission.zone.pct() * 100) : done === MISSIONS.length ? 100 : 0,
      x, z, heading, module, battery: bat.v, autoUnlocked,
      day: window.TIME?.day, minutes: window.TIME?.minutes,
      season: done === MISSIONS.length ? 'sunrise' : mission?.season || seasonName,
      deadline: active === 'snow' ? { left: Math.max(0, snowDeadline.left), missed: snowDeadline.missed } : null
    };
    elapsed = 0;
    if (JSON.stringify(save.story) === JSON.stringify(record)) return;
    save.story = record;
    persist();
  }

  function flush() { snapshot(); }
  function tick(dt) {
    // Esc can dismiss the initial Free Play picker without calling startFree.
    // Keep that path from offering mission one over a later checkpoint.
    if (!playing && phase === 'roam' && !mission && missionIdx < 0 && current()?.done) pause();
    if (!playing || leaving) return;
    elapsed += dt;
    if (elapsed >= 3) flush();
  }
  function pause() {
    playing = false;
    // A free-play launch may not have loaded the story at all. Offer only
    // the next unfinished neighbor if the player walks back into the story.
    missionIdx = (current()?.done || 0) - 1;
    refreshMarkers();
  }
  function complete() {
    snapshot(true);
    if (missionIdx === MISSIONS.length - 1) playing = false;
  }

  function restoreZone(index, data) {
    const z = MISSIONS[index].zone;
    const original = base[index];
    const valid = typeof data === 'string' && data.length === original.length && /^[012]+$/.test(data);
    z.total = z.done = z.skipped = 0;
    for (let i = 0; i < original.length; i++) {
      const cell = original[i] && valid ? Number(data[i]) : original[i];
      z.grid[i] = cell;
      if (cell) z.total++;
      if (cell === 2) z.done++;
      if (!cell && original[i]) z.skipped++;
    }
    z.total0 = z.total + z.skipped;
    z.repaintBase();
  }

  function restoreYards(s, season) {
    BlowerMotion.clear();
    MISSIONS.forEach((m, i) => restoreZone(i, s?.grids?.[m.id]));
    setChapters(s?.done || 0);
    if (season !== seasonName) setSeason(season, 0.3);
    const snowy = season === 'winter' || season === 'sunrise';
    setWeather(season === 'winter' ? 'snow' : season === 'autumn' ? 'leaf' : 'none');
    if (snowy) {
      snowLawns();
      zoneSnow.surface.restore(s?.active === 'snow' ? s.blowerPath : null);
    } else {
      if (season === 'autumn') zoneLeaf.surface.restore(s?.active === 'leaf' ? s.blowerPath : null);
      zoneMow.cuts.restore(s?.cuts);
    }
  }

  function resumeDeadline(s) {
    const left = number(s.deadline?.left, 300, 0, 300);
    snowDeadline = { active: true, left, missed: !!s.deadline?.missed, warn60: left <= 60 };
    $('dlChip').classList.remove('hidden');
  }

  function start(m) {
    if (leaving) return;
    const s = current();
    if (!playing) restoreYards(s, m.season);
    playing = true;
    // acceptMission finishes configuring the module, phase and deadline
    // synchronously after calling start(). Save those final values.
    queueMicrotask(() => {
      if (!playing || mission !== m || freeMode) return;
      if (m.id === 'snow' && s?.active === m.id) resumeDeadline(s);
      flush();
    });
  }

  function restore() {
    if (leaving) return false;
    const s = current();
    playing = true;
    if (!s) return false;

    freeMode = false;
    missionIdx = s.active ? s.done : s.done - 1;
    mission = s.active ? MISSIONS[missionIdx] : null;
    window.missionActive = !!mission;
    const season = mission?.season || (SEASON_KEYS.includes(s.season) ? s.season : 'summer');
    window.setWorldTime?.(number(s.day, 1, 1, 1e7), number(s.minutes, 540, 0, 1439));
    restoreYards(s, season);
    if (typeof s.module === 'string' && ['mower','snow','blower'].includes(s.module)) setModule(s.module);
    Object.assign(robotState, arrival(s));
    robotState.speed = 0;
    camTarget.set(robotState.x, LanternPier.surface(robotState.x, robotState.z) + .85, robotState.z);
    bat.v = number(s.battery, 100, 0, 100);
    bat.low = batReturn = bat.v <= 20;

    if (s.done === MISSIONS.length) {
      playing = false;
      endGame();
      return true;
    }
    const next = MISSIONS[s.done];
    const tag = 'Neighbor Showcase · Mission ' + (s.done + 1) + '/' + MISSIONS.length;
    if (!mission) {
      phase = 'roam';
      if (s.done===0 && season==='winter')showChristmasCard();
      else setMissionCard(tag, 'Go meet ' + NPCS[next.npc].name, 'Follow the <b>!</b> marker and press <b>E</b> to talk.', false);
    } else {
      const equip = robotState.module !== next.module;
      phase = equip ? 'equip' : 'work';
      dockMarker.visible = equip;
      outlines[next.outline].visible = true;
      $('wxChip').classList.remove('hidden');
      $('wxVal').textContent = next.wx;
      if (next.id === 'snow') resumeDeadline(s);
      setMissionCard(tag, next.title, equip ? next.objEquip : next.objWork, !equip);
      lastMilestone = Math.floor(next.zone.pct() * 10);
      autoUnlocked = next.id==='mow' || !!s.autoUnlocked || next.zone.pct() >= 0.35;
      $('autoBtn').classList.toggle('hidden', !autoUnlocked);
      updateAreaHud();
    }
    refreshMarkers();
    const tracked = !mission && [...Neighbors.entries(), WinterStory.entry()].find(e => e.id === save.trackedStory && e.status !== 'complete');
    toast(tracked ? tracked.area + ' · ' + tracked.objective : 'Welcome back · ' + (mission ? next.title : NPCS[next.npc].name));
    return true;
  }

  function arrival(s = current()) {
    if (!s) return null;
    const p = {x:number(s.x, DOCK.x, -470, 470), z:number(s.z, DOCK.z, -470, 470),
      heading:number(s.heading, Math.PI, -1e9, 1e9)};
    return LanternPier.arrival(p, ['mower','snow','blower'].includes(s.module) ? s.module : robotState.module);
  }
  window.Checkpoint = { start, tick, restore, complete, flush, pause, arrival };
  addEventListener('pagehide', flush, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }, true);
  $('returnMenu').addEventListener('click', async () => {
    if (leaving) return;
    flush();
    let saved = false;
    try { saved = localStorage.getItem(LOCAL_SAVE_SLOT) === JSON.stringify(save); } catch (_) {}
    if (!saved && !(await confirmGameAction('Return to the menu?',
      'This browser could not save your progress. Leaving may lose changes.', 'Leave game'))) return;
    leaving = uiLock = true;
    autoMode = false;
    $('returnMenu').disabled = true;
    location.reload();
  });
})();
