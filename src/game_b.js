/* =========================================================
   PART B — characters, particles, missions, camera, loop
   ========================================================= */

/* ---------- Local Christmas progress, independent of the full game ---------- */
const LOCAL_SAVE_SLOT = 'hollow_christmas_save_v1';
let _mem = {};
const store = {
  get() {
    let raw;
    try { raw = localStorage.getItem(LOCAL_SAVE_SLOT); }
    catch (_) { return _mem; }
    if (raw === null) return {};
    try {
      // Remove prototype and coercion keys at every level, including inside arrays.
      return JSON.parse(raw, (key, value) =>
        key === 'prototype' || Object.hasOwn(Object.prototype, key) ? undefined : value);
    } catch (_) {
      // An unreadable save cannot prove that no mowing boundary existed.
      return {lawnMap: null};
    }
  },
  set(s) {
    _mem = s;
    try { localStorage.setItem(LOCAL_SAVE_SLOT, JSON.stringify(s)); } catch (e) { /* sandbox fallback */ }
  }
};
const save = (() => {
  const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const count = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  const ids = v => Array.isArray(v) ? v.filter(id => typeof id === 'string') : [];
  const data = store.get();
  const s = record(data) ? data : {lawnMap: null};
  const progress = {
    ver: 1, ach: ids(s.ach), events: ids(s.events),
    stats: {missions: count(s.stats?.missions)},
    coins: count(s.coins), coinsTotal: count(s.coinsTotal)
  };
  if (typeof s.muted === 'boolean') progress.muted = s.muted;
  if (typeof s.trackedStory === 'string') progress.trackedStory = s.trackedStory;
  if (s.delivery === 'ready' || s.delivery === 'opened') progress.delivery = s.delivery;
  if (s.delivery === 'opened' && [1,2,3].includes(s.setupStep)) progress.setupStep = s.setupStep;
  for (const key of ['time','dex','neighbors','neighborLines','winterLights','wildSightings']) {
    if (record(s[key])) progress[key] = s[key];
  }
  // FirstYard validates the geometry. A present but damaged map must still
  // open the editor instead of enabling whole-estate mowing.
  for (const key of ['lawnMap','snowMap']) {
    if (Object.hasOwn(s,key)) progress[key] = record(s[key]) ? s[key] : null;
  }
  const story = s.story;
  if (record(story) && story.v === 1 && Number.isSafeInteger(story.done) && story.done >= 0 &&
      (story.active === null || typeof story.active === 'string')) {
    // Checkpoint validates mission order, grid contents and packed surfaces.
    // Never spread a string or array into the grid dictionary on the next save.
    if (!record(story.grids)) story.grids = {};
    progress.story = story;
  }
  return progress;
})();
function persist() { store.set(save); }
const ROBOT_NAME = 'Pip';

/* ---------- v2.0: achievements ---------- */
const ACH_DEFS = [
  ['firstJob', 'First Job Done', 'Complete your first neighbor mission'],
  ['allJobs', 'All-Season Caretaker', 'Complete all three neighbor missions'],
  ['deer', 'An Audience Arrives', 'Meet the deer at Henderson Estate'],
  ['safety', 'A Friendly Pause', 'Stop for a neighbor during a job'],
  ['flagged', 'Famous Last Words', 'The moment right after you remove the snow module…'],
  ['goodNbr', 'Good Neighbor', 'Clear a neighbor\'s sidewalk while you\'re at it'],
  ['shutter', 'Yard Photographer', 'Take a shot in photo mode'],
  ['hilltop', 'Hilltop View', 'Climb the back hill'],
  ['firstLight', 'First Light', 'Clear the driveway before sunrise'],
  ['delivery', 'Special Delivery', 'Spot the courier on Maple Hollow Lane'],
  ['gusStep', 'A Favor for Gus', 'Tidy the patch in the yellow box'],
  ['rescue', 'Day-Saver', 'Help Priya get ready for the holidays'],
  ['chatty', 'Master Listener', 'Hear out 8 of old Gus\'s life lessons']
];
function unlock(id) {
  if (save.ach.includes(id)) return;
  const d = ACH_DEFS.find(a => a[0] === id);
  if (!d) return;
  save.ach.push(id); persist();
  toast(`🏆 Achievement unlocked: ${d[1]} — ${d[2]}`, 4200);
  sfx('chime');
  window.JUICE && JUICE.reward('ach', id); // P0 game-feel: coin reward for achievements
}

/* ---------- v2.0: robot voice (synthesized chirp + subtitle, zero assets) ---------- */
function speak(line) {
  if (AC && sndOn) {
    const t0 = AC.currentTime;
    [660, 880, 990].forEach((f, i) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + i * 0.07);
      g.gain.linearRampToValueAtTime(0.05, t0 + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.07 + 0.07);
      o.connect(g); g.connect(AC.destination);
      o.start(t0 + i * 0.07); o.stop(t0 + i * 0.07 + 0.1);
    });
  }
  toast(`🤖 ${ROBOT_NAME}: "${line}"`, 3000);
}

/* ---------- v2.0: time scale (realism factor) ---------- */
let TIME_SCALE = 8; // 8× snappy (default) / 1× idle-watch mode


/* ---------- NPC builder ---------- */
function person(cfg) {
  return People.create(cfg);
}
/* exclamation marker */
function marker() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb800).convertSRGBToLinear() });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), m);
  bar.position.y = 0.5;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), m);
  dot.position.y = -0.05;
  g.add(bar, dot);
  return g;
}

const NPCS = {
  gus: {
    name: 'GUS KOWALSKI', role: 'Keeper of the tool shed', color: '#C97B3C', pos: [-296, 0, -64], face: 0.8,
    build: () => person({ shirt: 0x7a4a2c, pants: 0x3f4a56, skin: 0xd9a678, hair: 0xb8b4ac })
  },
  priya: {
    name: 'PRIYA SHARMA', role: 'Frequent traveler', color: '#5FAE76', pos: [54, 0, -44], face: 1.8,
    build: () => person({ shirt: 0x3a6b8c, pants: 0x2c3036, skin: 0xc98a5e, hair: 0x1f1a14 })
  },
  pat: {
    name: 'OFFICER PAT', role: 'Maple Hollow patrol', color: '#F2C14E', pos: [150, 0, -6], face: 1.6,
    build: () => person({ shirt: 0xe07820, pants: 0x3a4048, skin: 0xd9a678, hair: 0x3a3430 })
  },
  henderson: {
    name: 'ROBERT HENDERSON', role: 'Soccer dad', color: '#8CC26B', pos: [52, 0, 26], face: -0.4,
    build: () => person({ shirt: 0x3f6d4e, pants: 0x8a7a5c, skin: 0xdca77e, hair: 0x5a4632 })
  },
  dave: {
    name: 'DAVE CHEN', role: 'Software engineer · tech geek', color: '#E8913A', pos: [-88, 0, 24], face: 0.9,
    build: () => person({ shirt: 0x37424e, pants: 0x2c3036, skin: 0xe8bc90, hair: 0x1f1a14 })
  },
  margaret: {
    name: 'MARGARET WHITFIELD', role: 'Retired teacher · age 72', color: '#9FC9FF', pos: [-114, 0, -90], face: 2.2,
    build: () => person({ shirt: 0x8c5a74, pants: 0x4a4640, skin: 0xe4b294, hair: 0xd8d4cc, wheelchair: true })
  }
};
for (const key of Object.keys(NPCS)) {
  const n = NPCS[key];
  n.mesh = n.build();
  n.mesh.position.set(n.pos[0], groundH(n.pos[0], n.pos[2]), n.pos[2]);
  n.mesh.rotation.y = n.face;
  world.add(n.mesh);
  n.marker = marker();
  n.marker.position.set(n.pos[0], groundH(n.pos[0], n.pos[2]) + 2.9, n.pos[2]);
  n.marker.visible = false;
  world.add(n.marker);
  addCircleCol(n.pos[0], n.pos[2], 0.9);
}
/* kid appears after Henderson mission */
const kid = person({ shirt: 0xd9503f, pants: 0x39506b, skin: 0xe8bc90, hair: 0x6b4a2c, scale: 0.62 });
kid.position.set(34, 0, 24); kid.visible = false; world.add(kid);

/* ---------- Henderson's dog ---------- */
const dog = Critters.create('dog');
const dogHome = [44, 64]; // Stay on the back lawn, beyond the mapped mowing rows.
const dogState = { x: dogHome[0], z: dogHome[1], heading: 0, watch: 0 };
dog.position.set(dogState.x, 0, dogState.z);
world.add(dog);

/* ---------- particles ---------- */
function makePointsSystem(count, size, opts = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 3) { pos[i + 1] = -999; col[i] = col[i + 1] = col[i + 2] = 1; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size, map: softDiscTex(), transparent: true, depthWrite: false,
    vertexColors: true, opacity: opts.opacity ?? 0.95, sizeAttenuation: true
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  world.add(pts);
  return { geo, mat, pts, pos, col, count };
}
/* weather: snow / leaves */
const weather = makePointsSystem(1400, 1.1);
const weatherState = { mode: 'none', vel: [] };
for (let i = 0; i < 1400; i++) weatherState.vel.push([rand(-1, 1), rand(-1, -0.4), rand(-1, 1)]);
function setWeather(mode) {
  weatherState.mode = mode;
  const { pos, col, count, mat } = weather;
  if (mode === 'none') { for (let i = 0; i < count; i++) pos[i * 3 + 1] = -999; weather.geo.attributes.position.needsUpdate = true; return; }
  mat.size = mode === 'snow' ? .18 : .32;
  const leafCols = [[0.82, 0.45, 0.16], [0.75, 0.3, 0.13], [0.86, 0.62, 0.19]];
  for (let i = 0; i < count; i++) {
    const near = mode==='snow' && i<640, span = near ? 22 : 160;
    pos[i * 3] = camTarget.x + rand(-span,span);
    pos[i * 3 + 1] = rand(.2,near ? 21 : 70);
    pos[i * 3 + 2] = camTarget.z + rand(-span,span);
    if (mode === 'snow') { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1; weatherState.vel[i] = [rand(-.45,.8), rand(-3.9,-1.9), rand(-.7,.5)]; }
    else {
      const c = leafCols[(Math.random() * 3) | 0];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      weatherState.vel[i] = [rand(-2, 2), rand(-2.2, -1.1), rand(-2, 2)];
    }
  }
  weather.geo.attributes.position.needsUpdate = true;
  weather.geo.attributes.color.needsUpdate = true;
}
function tickWeather(dt) {
  if (weatherState.mode === 'none') return;
  const { pos, count } = weather;
  const t = perfNow * 0.001;
  for (let i = 0; i < count; i++) {
    const v = weatherState.vel[i];
    pos[i * 3] += (v[0] + Math.sin(t * 1.4 + i) * 1.2) * dt;
    pos[i * 3 + 1] += v[1] * dt;
    pos[i * 3 + 2] += (v[2] + Math.cos(t * 1.2 + i * 0.7) * 1.2) * dt;
    // Wrap local flakes around the camera target, including after fast travel.
    if (weatherState.mode==='snow' && i<640) {
      for (let axis=0;axis<=2;axis+=2) {
        const k=i*3+axis, center=axis ? camTarget.z : camTarget.x;
        if (Math.abs(pos[k]-center)>22) pos[k]=pos[k]-44*Math.round((pos[k]-center)/44);
      }
      if (pos[i*3+1]<0) pos[i*3+1]+=21;
    } else if (pos[i * 3 + 1] < 0) {
      const range = weatherState.mode === 'snow' ? 105 : 160;
      pos[i * 3] = camTarget.x + rand(-range, range);
      pos[i * 3 + 1] = rand(40, 65);
      pos[i * 3 + 2] = camTarget.z + rand(-range, range);
    }
  }
  weather.geo.attributes.position.needsUpdate = true;
}
/* Short bursts for clippings and rewards. Continuous work effects live in blower_motion.js. */
const burst = makePointsSystem(520, 0.85);
const burstData = []; // {i, vel:[x,y,z], life}
let burstHead = 0;
function spawnBurst(x, y, z, color, n, spread, vy, vdir) {
  for (let k = 0; k < n; k++) {
    const i = burstHead = (burstHead + 1) % burst.count;
    burst.pos[i * 3] = x + rand(-0.4, 0.4);
    burst.pos[i * 3 + 1] = y;
    burst.pos[i * 3 + 2] = z + rand(-0.4, 0.4);
    burst.col[i * 3] = color[0]; burst.col[i * 3 + 1] = color[1]; burst.col[i * 3 + 2] = color[2];
    burstData[i] = {
      vel: [vdir[0] + rand(-spread, spread), vy + rand(0, spread * 1.4), vdir[2] + rand(-spread, spread)],
      life: rand(0.5, 1.1)
    };
  }
  burst.geo.attributes.color.needsUpdate = true;
}
function tickBurst(dt) {
  let any = false;
  for (let i = 0; i < burst.count; i++) {
    const d = burstData[i];
    if (!d || d.life <= 0) continue;
    any = true;
    d.life -= dt;
    d.vel[1] -= 14 * dt;
    burst.pos[i * 3] += d.vel[0] * dt;
    burst.pos[i * 3 + 1] += d.vel[1] * dt;
    burst.pos[i * 3 + 2] += d.vel[2] * dt;
    if (d.life <= 0 || burst.pos[i * 3 + 1] < 0.02) { burst.pos[i * 3 + 1] = -999; d.life = 0; }
  }
  if (any) burst.geo.attributes.position.needsUpdate = true;
}

/* ---------- property labels (earth view) ---------- */
const propLabels = [];
function propLabel(text, sub, x, z, y) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(13,17,10,0.78)';
  const rw = 500, rh = 116;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(6, 6, rw, rh, 18) : ctx.rect(6, 6, rw, rh);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,0,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#FFD34D';
  ctx.font = '700 44px "Avenir Next Condensed","PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 56);
  ctx.fillStyle = '#D8D4C4';
  ctx.font = '500 30px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText(sub, 256, 100);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(30, 7.5, 1);
  s.position.set(x, y, z);
  s.visible = false;
  world.add(s);
  propLabels.push(s);
}
propLabel('HENDERSON ESTATE', 'Soccer field · back hill', 58, 44, 26);
propLabel('DAVE\'S YARD', 'Maple grove · bike trail', -94, 52, 24);
propLabel('MARGARET\'S HOME', 'Curved driveway', -120, -98, 22);
propLabel('YOUR BASE', 'Charging Dock · Home base', 182, -32, 18);
propLabel('GUS\'S EQUIPMENT MUSEUM', 'Old-school tools · ride-on mower + gas snow blower', -300, -60, 22);
propLabel('PRIYA\'S HOME', 'The garden by the road', 58, -56, 22);
propLabel('Maple Hollow Lake', 'Follow the path to Lantern Pier', 320, -220, 20);

/* ---------- zone outline ---------- */
function zoneOutline(zone) {
  const pts = [];
  const N = 26;
  const { minX, maxX, minZ, maxZ } = zone;
  const edge = (x1, z1, x2, z2) => { for (let i = 0; i < N; i++) { const t = i / N; pts.push(new THREE.Vector3(lerp(x1, x2, t), 0, lerp(z1, z2, t))); } };
  edge(minX, minZ, maxX, minZ); edge(maxX, minZ, maxX, maxZ);
  edge(maxX, maxZ, minX, maxZ); edge(minX, maxZ, minX, minZ);
  pts.forEach(p => p.y = groundH(p.x, p.z) + 0.5);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(0xffb800).convertSRGBToLinear(), transparent: true, opacity: 0.9 }));
  line.visible = false;
  world.add(line);
  return line;
}
const outlines = { mow: zoneOutline(zoneMow), leaf: zoneOutline(zoneLeaf), snow: zoneOutline(zoneSnow) };

/* ---------- audio ---------- */
let AC = null, engineOsc = null, engineGain = null, workGain = null, workFilter = null, sndOn = true;
let lastFreshT = -1e9;
function initAudio() {
  if (AC || !sndOn) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator();
    engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 44;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    engineGain = AC.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(AC.destination);
    engineOsc.start();
    // work noise: mower hiss / blower whoosh / snow rumble via one filtered noise loop
    const len = AC.sampleRate * 2;
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = AC.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    workFilter = AC.createBiquadFilter(); workFilter.type = 'bandpass'; workFilter.frequency.value = 850; workFilter.Q.value = 0.9;
    workGain = AC.createGain(); workGain.gain.value = 0;
    noise.connect(workFilter); workFilter.connect(workGain); workGain.connect(AC.destination);
    noise.start();
    startMusic();
  } catch (e) { AC = null; }
}
const WORK_FREQ = { mower: 900, blower: 420, snow: 170 };

/* ---------- generative background music (pastoral lo-fi, season-aware, very quiet) ---------- */
const MUSIC = { started: false, master: null, echo: null, next: 0, beat: 0, chordIdx: 0 };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// moods: chord roots as midi, pentatonic pool for plucks, note density, beat length
const MOODS = {
  summer:  { chords: [[48,55,64],[43,50,59],[45,52,60],[41,48,57]], pool: [72,74,76,79,81,84], density: 0.42, beat: 0.82, lp: 2400 },
  autumn:  { chords: [[45,52,60],[41,48,57],[48,55,64],[43,50,59]], pool: [69,72,74,76,79,81], density: 0.34, beat: 0.88, lp: 1700 },
  winter:  { chords: [[45,52,60],[40,47,55],[41,48,57],[48,55,64]], pool: [76,79,81,84,88],    density: 0.20, beat: 1.05, lp: 2800 },
  sunrise: { chords: [[41,48,57],[48,55,64],[43,50,59],[45,52,60]], pool: [72,76,79,81,84],    density: 0.38, beat: 0.86, lp: 2600 }
};
function startMusic() {
  if (MUSIC.started || !AC) return;
  MUSIC.started = true;
  MUSIC.master = AC.createGain();
  MUSIC.master.gain.value = 0.055; // deliberately very low — ambience, not foreground
  MUSIC.master.connect(AC.destination);
  // gentle echo bus for plucks
  MUSIC.echo = AC.createDelay(1.2);
  MUSIC.echo.delayTime.value = 0.52;
  const fb = AC.createGain(); fb.gain.value = 0.34;
  const wet = AC.createGain(); wet.gain.value = 0.5;
  MUSIC.echo.connect(fb); fb.connect(MUSIC.echo);
  MUSIC.echo.connect(wet); wet.connect(MUSIC.master);
  MUSIC.next = AC.currentTime + 0.3;
  setInterval(musicTick, 300);
}
function musicNote(freq, t, dur, vol, type, dest) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.35, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
  o.connect(g); g.connect(dest || MUSIC.master);
  o.start(t); o.stop(t + dur + 0.1);
}
function musicTick() {
  if (!AC || !MUSIC.started) return;
  MUSIC.master.gain.value = sndOn ? 0.055 : 0;
  if (!sndOn) { // keep the clock moving while muted so it resumes in sync
    while (MUSIC.next < AC.currentTime + 1.2) { MUSIC.next += 0.85; MUSIC.beat++; }
    return;
  }
  const mood = MOODS[seasonName] || MOODS.summer;
  while (MUSIC.next < AC.currentTime + 1.4) {
    const t = MUSIC.next, beatInBar = MUSIC.beat % 8;
    const chord = mood.chords[MUSIC.chordIdx % mood.chords.length];
    if (beatInBar === 0) {
      // pad: soft detuned chord, two bars long
      for (const m of chord) {
        musicNote(mtof(m), t, mood.beat * 8.4, 0.16, 'sine');
        musicNote(mtof(m) * 1.003, t, mood.beat * 8.4, 0.10, 'triangle');
      }
      musicNote(mtof(chord[0] - 12), t, mood.beat * 7.6, 0.2, 'sine'); // bass
      if (MUSIC.beat > 0) MUSIC.chordIdx++;
    }
    // sparse pentatonic pluck with echo
    if (Math.random() < mood.density && beatInBar !== 7) {
      const m = mood.pool[(Math.random() * mood.pool.length) | 0];
      musicNote(mtof(m), t + rand(0, mood.beat * 0.2), rand(0.8, 1.5), 0.22, 'triangle', MUSIC.echo);
      musicNote(mtof(m), t, rand(0.5, 0.9), 0.15, 'triangle');
    }
    // winter sparkle: rare, high, airy
    if (seasonName === 'winter' && Math.random() < 0.08) {
      musicNote(mtof(mood.pool[(Math.random() * mood.pool.length) | 0]) * 2, t, 2.2, 0.05, 'sine', MUSIC.echo);
    }
    MUSIC.next += mood.beat;
    MUSIC.beat++;
  }
}
function sfx(kind) {
  if (!AC || !sndOn) return;
  const t0 = AC.currentTime;
  const play = (freq, dur, type = 'triangle', vol = 0.12, delay = 0) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0 + delay);
    g.gain.linearRampToValueAtTime(vol, t0 + delay + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t0 + delay); o.stop(t0 + delay + dur + 0.05);
  };
  if (kind === 'swallow' || kind === 'gull' || kind === 'owl') {
    const night=kind==='owl', base=night?430:kind==='gull'?980:1660;
    for(let j=0;j<(night?2:3);j++){
      const start=t0+j*(night?.47:.13),len=night?.32:.11;
      const o=AC.createOscillator(),g=AC.createGain();
      o.frequency.setValueAtTime(base*(j===1?1.16:1),start);
      o.frequency.exponentialRampToValueAtTime(base*(night?.84:1.42),start+len*.63);
      o.frequency.exponentialRampToValueAtTime(base*.91,start+len);
      g.gain.setValueAtTime(.001,start);
      g.gain.linearRampToValueAtTime(night?.04:.021,start+.026);
      g.gain.exponentialRampToValueAtTime(.001,start+len);
      o.connect(g);g.connect(AC.destination);o.start(start);o.stop(start+len);
    }
  }
  else if (kind === 'chime') { play(659, 0.5); play(831, 0.5, 'triangle', 0.12, 0.13); play(988, 0.9, 'triangle', 0.14, 0.26); }
  else if (kind === 'swap') { play(140, 0.12, 'square', 0.1); play(96, 0.16, 'square', 0.1, 0.09); }
  else if (kind === 'blip') { play(520, 0.07, 'sine', 0.06); }
  else if (kind === 'toast') { play(740, 0.1, 'sine', 0.05); }
  else if (kind === 'accept') { play(494, 0.16, 'triangle', 0.1); play(740, 0.3, 'triangle', 0.11, 0.12); }
  else if (kind === 'rev') { play(880, 0.09, 'square', 0.04); } // reversing "beep" alert tone
}

/* ---------- input ---------- */
const keys = {};
let interactQueued = false;
const shortPresses = new Map();
function motionAxis(k) {
  if (k === 'w' || k === 's' || k === 'arrowup' || k === 'arrowdown') return 'throttle';
  if (k === 'a' || k === 'd' || k === 'arrowleft' || k === 'arrowright') return 'steering';
}
function worldKey(e) {
  // An IME can report "Process" on keydown and the letter on keyup.
  if (/^Key[WASDE]$/.test(e.code)) return e.code[3].toLowerCase();
  if (e.code?.startsWith('Arrow')) return e.code.toLowerCase();
  return (e.key || '').toLowerCase();
}
function clearWorldKeys() {
  shortPresses.clear();
  for (const k in keys) keys[k] = false;
  interactQueued = false;
}
function startMotion(k, axis) {
  // A quick tap can land entirely between two animation frames. Give it a
  // short, time-based nudge, cancelled immediately by a change of direction.
  for (const [other, press] of shortPresses) {
    if (!press.down && axis === press.axis) {
      keys[other] = false;
      shortPresses.delete(other);
    }
  }
  shortPresses.set(k, {axis, down:true, left:.09});
  if (joyState.active) joyEnd();
}
function sampleMotion(dt) {
  for (const [k, press] of shortPresses) {
    press.left -= dt;
    if (!keys[k] || press.left <= 0) {
      if (!press.down) keys[k] = false;
      shortPresses.delete(k);
    }
  }
}
function isTextControl(el) {
  return el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName);
}
canvas.tabIndex = -1;
function focusWorld() {
  if (phase !== 'intro' && !uiLock && !$('juiceMask') && !document.querySelector('dialog[open]') &&
      !isTextControl(document.activeElement)) canvas.focus({preventScroll:true});
}
for (const id of ['storyAtlas','porchStory','neighborDialog']) {
  $(id).addEventListener('close', focusWorld);
}
// Clear on entry, not in the delayed close event. A fresh key can already
// be down by the time the browser dispatches that close event.
document.addEventListener('focusin', e => {
  if (e.target.closest?.('dialog[open]') || isTextControl(e.target)) clearWorldKeys();
});
addEventListener('keydown', e => {
  if (phase === 'intro' || e.metaKey || e.ctrlKey || e.altKey || isTextControl(e.target) ||
      document.querySelector('dialog[open]') || $('juiceMask')) return;
  if (e.key === ' ' && e.target.tagName === 'BUTTON') return;
  const k = worldKey(e), axis = motionAxis(k);
  if (axis && uiLock) return;
  if (axis || k === 'e') e.preventDefault();
  if (e.repeat) return;
  if (axis) startMotion(k, axis);
  keys[k] = true;
  if (k === 'e' || k === ' ') { interactQueued = true; if (k === ' ') e.preventDefault(); }
  if (k === 'm') toggleEarth();
  if (k === 'c' && !earthMode && !uiLock && !flight) setFollow(true);
  if (k === 'f') toggleAuto();
  if (k === 'p') togglePhoto();
  if (k === 'escape' && !$('modeSel').classList.contains('hidden')) closeModeSel();
  if (k === '1') trySwap('mower');
  if (k === '2') trySwap('snow');
  if (k === '3') trySwap('blower');
}, true);
addEventListener('keyup', e => {
  const k = worldKey(e), press = shortPresses.get(k);
  if (press) press.down = false;
  else keys[k] = false;
}, true);
addEventListener('blur', clearWorldKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearWorldKeys(); });

/* orbit control */
const cam = { yaw: 2.4, pitch: 0.30, dist: 14.5, tYaw: 2.4, tPitch: 0.30, tDist: 14.5 };
const camTarget = new THREE.Vector3(robotState.x, .85, robotState.z);
// Only the pointer that started a drag may move the camera. The other
// thumb can keep driving or release the stick without ending this gesture.
let dragging = false; // Active pointer data or false when a modal cancels orbit.
let following = !REDUCED, recentering = false;
function setFollow(on, recenter = on) {
  following = on;
  recentering = recenter;
  $('followBtn').textContent = 'Follow camera · ' + (on ? 'On' : 'Off');
  $('followBtn').setAttribute('aria-pressed', String(on));
}
setFollow(following, false);
$('followBtn').onclick = () => { if (!earthMode && !flight && !uiLock) setFollow(!following); };
canvas.addEventListener('pointerdown', e => {
  if (phase === 'intro' || flight || (uiLock && !photoMode) || dragging) return;
  dragging = {id:e.pointerId, x:e.clientX, y:e.clientY, moved:false};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!dragging || dragging.id !== e.pointerId) return;
  const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
  if (!dragging.moved && dx*dx + dy*dy < 9) return;
  if (!dragging.moved && !earthMode) setFollow(false);
  dragging.moved = true;
  dragging.x = e.clientX; dragging.y = e.clientY;
  cam.tYaw -= dx * 0.005;
  if (dy) {
    cam.tPitch = clamp(cam.tPitch + dy * 0.004, earthMode ? .12 : -.17, 1.35);
    if (earthMode) markSurveyView(false);
  }
});
function endOrbit(e) {
  if (e.pointerId === dragging.id) dragging = false;
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endOrbit);
addEventListener('blur', () => { dragging = false; });
canvas.addEventListener('wheel', e => {
  if (phase === 'intro' || flight || (uiLock && !photoMode)) return;
  cam.tDist = clamp(cam.tDist * (1 + Math.sign(e.deltaY) * 0.11), 6.5, 500);
}, { passive: true });

/* touch joystick */
const joy = $('joy'), joyKnob = $('joyKnob');
const joyState = { active: false, dx: 0, dy: 0 };
joy.addEventListener('pointerdown', e => { joyState.active = true; joy.setPointerCapture(e.pointerId); e.stopPropagation(); });
joy.addEventListener('pointermove', e => {
  if (!joyState.active) return;
  const r = joy.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  joyState.dx = dx; joyState.dy = dy;
  joyKnob.style.transform = `translate(calc(-50% + ${dx * 33}px), calc(-50% + ${dy * 33}px))`;
  e.stopPropagation();
});
const joyEnd = () => { joyState.active = false; joyState.dx = joyState.dy = 0; joyKnob.style.transform = 'translate(-50%,-50%)'; };
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);
joy.addEventListener('lostpointercapture', joyEnd);
addEventListener('blur', joyEnd);
$('actBtn').addEventListener('click', () => { interactQueued = true; });

/* ---------- camera fly-to ---------- */
let flight = null, surveyReturn = null;
function driveView() {
  if (flight?.returnView) return {...flight.returnView}; // Changing modes during a job overview.
  if (flight?.tracking) return { yaw:flight.to.yaw, pitch:flight.to.pitch, dist:flight.to.dist };
  if (cam.tDist > 500) return { yaw:.59, pitch:.27, dist:11.2 }; // Still at the opening shot.
  return { yaw:cam.tYaw, pitch:cam.tPitch, dist:cam.tDist };
}
function flyTo(to, dur, then, hold = 0) {
  if (REDUCED) dur = Math.min(dur, 0.4);
  dragging = false;
  recentering = false;
  const tracking = !to.target; // Follow the moving rig until we actually arrive.
  if (tracking) to.target = new THREE.Vector3();
  flight = {
    t: 0, dur, tracking, hold: REDUCED ? 0 : hold,
    from: { target: camTarget.clone(), yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist },
    to, then
  };
}
function showJobArea(m, starting) {
  const view = driveView(), z = m.zone;
  const target = new THREE.Vector3((z.minX+z.maxX)/2, 0, (z.minZ+z.maxZ)/2);
  // Hold the overview on the game clock. An idle timeout let the camera
  // chase the robot between flights, then jump back to the overview.
  flyTo({target, yaw:view.yaw, pitch:1, dist:Math.max(z.w,z.d)*1.15}, starting ? 2.2 : 1.7, () => {
    flyTo(view, starting ? 1.8 : 1.5, () => { if (starting) uiLock = false; });
  }, starting ? .9 : 1.3);
  flight.returnView = view;
}
const surveyPins=[...propLabels,...mapIcons,...noGoZones];
for(const pin of surveyPins)pin.userData.mapOpacity=pin.material.opacity;
let earthMode = false;
// Overhead is a map view even when the user zooms into the cloud band.
function overheadBlend() {
  return sm01(clamp((cam.pitch-1.17)/.30,0,1));
}
function markSurveyView(flat) {
  $('map2d').setAttribute('aria-pressed',String(flat));
  $('map3d').setAttribute('aria-pressed',String(!flat));
}
function chooseSurveyView(flat) {
  if (!earthMode) return;
  markSurveyView(flat);
  const pitch = flat ? 1.5 : .9, dist = flat ? 380 : 320;
  // An early tap during takeoff must survive the flight interpolation.
  if (flight?.survey) {
    flyTo({...flight.to, pitch, dist}, Math.max(.45, flight.dur * (1-flight.t)));
    flight.survey = true;
  }
  else { cam.tPitch = pitch; cam.tDist = dist; }
}
function canStartSurveyAuto() {
  const practice = window.FirstYard?.canPractice() && FirstYard.hasMap();
  return (practice || (mission && phase==='work' && autoUnlocked)) && !autoMode &&
    !window.FirstYard?.active() && !batReturn && !bat.charging;
}
function toggleEarth() {
  if (uiLock || phase==='intro') return;
  earthMode = !earthMode;
  document.body.classList.toggle('survey',earthMode);
  $('mapPanel').classList.toggle('hidden', !earthMode);
  $('missionCard').style.visibility = earthMode ? 'hidden' : 'visible';
  $('earthBtn').textContent = earthMode ? 'Back to Pip' : '🛰 Survey';
  $('followBtn').classList.toggle('hidden', earthMode);
  if (earthMode) {
    surveyReturn = driveView();
    flyTo({ target: new THREE.Vector3(-30, 0, -30), yaw: cam.yaw, pitch: 1.15, dist: 380 }, 2.5);
    markSurveyView(false);
    $('mapStart').textContent = canStartSurveyAuto() ? 'Start auto route' : 'Back to Pip';
  } else {
    flyTo(surveyReturn, 2.25);
    surveyReturn = null;
  }
  flight.survey = true;
  document.body.classList.add('flying');
}

/* ---------- HUD helpers ---------- */
let toastTimer = null;
function toast(msg, dur = 3400) {
  const t = $('toast');
  t.textContent = msg;
  t.style.opacity = 1;
  sfx('toast');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.style.opacity = 0, dur);
}
function setMissionCard(phase, title, obj, showBar) {
  $('mcPhase').textContent = phase;
  $('mcTitle').textContent = title;
  $('mcObj').innerHTML = obj;
  $('mcBarWrap').classList.toggle('hidden', !showBar);
  $('mcNums').classList.toggle('hidden', !showBar);
}
function setPrompt(html) {
  const p = $('prompt');
  if (!html) {
    if (p.firstChild) p.replaceChildren();
    p.classList.add('hidden'); $('actBtn').classList.add('hidden');
  } else {
    if (p.innerHTML !== html) p.innerHTML = html;
    p.classList.remove('hidden'); $('actBtn').classList.remove('hidden');
  }
}

/* ---------- dialogue ---------- */
// A greeting belongs to a visit. Keep a gap between the talk radius
// (7–7.4 m) and the exit so a walking neighbor cannot flicker the prompt.
const greeted = new Map();
function canGreet(id, distance, topic) {
  if (distance >= 10) greeted.delete(id);
  return greeted.get(id) !== topic;
}
function neighborTopic(id) {
  if (phase === 'roam' && currentAvailNpc() === id) return 'offer';
  if (mission?.npc === id) return mission.id;
  if (id === 'priya' && quest.priya === 'idle' && perfNow < crew.noShowUntil) return 'no-show';
  return quest[id] || 'chat';
}
let dlgQueue = null, dlgIdx = 0, dlgTyping = false, dlgOnDone = null, dlgCharT = 0, dlgShown = 0;
let uiLock = false;
function startDialogue(npcKey, lines, onDone) {
  const n = NPCS[npcKey];
  setPrompt(null);
  window.JUICE && JUICE.dex && JUICE.dex('neighbor', npcKey); // v3.2 dex: talking records the neighbor
  uiLock = true;
  dlgQueue = lines; dlgIdx = 0; dlgOnDone = onDone || null;
  $('dlg').dataset.speaker = npcKey;
  $('dlg').classList.remove('hidden');
  $('dlgAva').textContent = n.name[0];
  $('dlgAva').style.background = n.color;
  const portrait = window.People?.portrait?.(n.mesh);
  if (portrait) {
    const img = new Image();
    img.src = portrait; img.alt = '';
    $('dlgAva').replaceChildren(img);
  }
  $('dlgName').innerHTML = `${n.name}<span>${n.role}</span>`;
  showDlgLine();
}
function showDlgLine() {
  dlgTyping = true; dlgShown = 0; dlgCharT = 0;
  $('dlgText').textContent = '';
  sfx('blip');
}
function advanceDialogue() {
  if (!dlgQueue) return;
  if (dlgTyping) { dlgShown = dlgQueue[dlgIdx].length; return; } // skip typing
  dlgIdx++;
  if (dlgIdx >= dlgQueue.length) {
    const speaker = $('dlg').dataset.speaker;
    $('dlg').classList.add('hidden');
    dlgQueue = null; uiLock = false;
    const cb = dlgOnDone; dlgOnDone = null;
    if (cb) cb();
    // Accepting a job can replace its intro with a reminder on this frame.
    greeted.set(speaker, neighborTopic(speaker));
  } else showDlgLine();
}
$('dlg').addEventListener('click', advanceDialogue);
function tickDialogue(dt) {
  if (!dlgQueue || !dlgTyping) return;
  dlgCharT += dt;
  const speed = 42; // chars/s
  const target = Math.floor(dlgCharT * speed);
  if (target > dlgShown) dlgShown = target;
  const line = dlgQueue[dlgIdx];
  if (dlgShown >= line.length) { dlgShown = line.length; dlgTyping = false; }
  $('dlgText').textContent = line.slice(0, dlgShown) + (dlgTyping ? '▌' : '');
}

/* ---------- persona overlay ---------- */
function showPersona(html, onClose) {
  uiLock = true;
  $('personaInner').innerHTML = html;
  $('persona').classList.remove('hidden');
  const btn = $('personaInner').querySelector('button');
  btn.addEventListener('click', () => {
    $('persona').classList.add('hidden');
    uiLock = false;
    if (onClose) onClose();
  });
  btn.focus();
}

/* dock guidance marker */
const dockMarker = marker();
dockMarker.position.set(DOCK.x, 3.4, DOCK.z);
dockMarker.visible = false;
world.add(dockMarker);
/* ---------- Auto route ---------- */
function toggleAuto() {
  if (window.FirstYard?.active()) { FirstYard.stop("Manual control · Route stopped"); return; }
  if (uiLock || pendingFinish || photoMode || batReturn || nw.phase !== 'off') return;
  // All entry points share the map selected in First Delivery. Only an
  // unmapped mowing job may fall through to whole-lawn navigation.
  if (!autoMode && (window.FirstYard?.canPractice() || (phase==='work' && mission?.id==='mow'))) {
    if (window.FirstYard?.startSaved()) return;
  }
  if (!autoUnlocked || !mission || phase !== 'work') return;
  autoMode = !autoMode;
  if (autoMode) {
    autoNav.target = null; autoNav.row = -1; autoNav.detour = 0; autoNav.blkN = 0; autoNav.blkAt = null; autoNav.stillT = autoNav.recoverT = 0; // reset nav to avoid carryover between missions
    toast('Auto route on · Press F or steer to take control');
    $('autoBtn').textContent = '🕹 Take control';
  } else {
    toast('Manual control resumed');
    $('autoBtn').textContent = '🤖 Auto route';
  }
}
/* ---------- missions ---------- */
let chaptersDone = 0;
function setChapters(done) {
  chaptersDone = done;
  $('ftVal').textContent = `${done} / ${MISSIONS.length}`;
}
const MILESTONE_CHEERS = {
  mow: ['Henderson: Halfway! I can see the goal posts again.', 'Henderson: Almost there! I\'ll go fire up the grill.'],
  leaf: ['Dave: Enough footage for a B-roll already — keep going!', 'Dave: Last patch — the drone\'s in position!'],
  snow: ['Margaret watches the little yellow light from the window, a hot coffee in her hands.', 'Margaret: Almost dawn, dear. Just the last stretch now.']
};
const MISSIONS = [
  {
    id: 'mow', npc: 'henderson', season: 'summer', module: 'mower', zone: zoneMow, outline: 'mow',
    title: 'Henderson Estate · Summer Mowing', radius: 2.8,
    wx: '☀ June · A sunny Saturday morning',
    objEquip: '', // mower is default
    objWork: "Plan your own mowing route or choose Auto route to follow the marked lawn.",
    intro: [
      "I'm Robert. My son just called from the field. He's starting in goal today, for the first time.",
      "I told him I'd be there. Then I looked at the long stretch of grass between me and the car keys.",
      "He left his practice ball by the net. Could you take care of the grass around it while I go?"
    ],
    outro: [
      "He saved a penalty! And for once, I was there to see it.",
      "He wants the team over here next Saturday. Think we can fit two nets?"
    ],
    persona: {
      tag: "Maple Hollow · A chapter complete",
      title: "A seat in the stands",
      quote: "Robert brought the team home for a second game.",
      source: "Saturday kickoff",
      stats: [
        ['Time back', 'Robert caught the kickoff and the penalty save'],
        ['Game day', 'The field is ready for the neighborhood team'],
        ['Back hill', 'Fresh stripes run up the slope']
      ],
      reward: 'Next stop · Meet Dave in the maple grove'
    }
  },
  {
    id: 'leaf', npc: 'dave', season: 'autumn', module: 'blower', zone: zoneLeaf, outline: 'leaf',
    title: 'Dave\'s Yard · Autumn Leaf-Blowing', radius: 3.0,
    wx: '🍂 October · Falling leaves',
    objEquip: 'Head to the <b>Charging Dock</b> (charging pad, by the base station), get close and press <b>E</b> to fit the <b>leaf blower</b>.',
    objWork: "Blow the leaves off Dave’s yard so the family can take their bikes out.",
    intro: [
      "I promised the kids a bike ride to the lake. Then every maple on the street dropped its leaves overnight.",
      "I thought your mower was heading into storage. You can swap the front end for a blower?",
      "Let's get the blower from the dock. I'll film the first stretch and then get the bikes."
    ],
    outro: [
      "I sent Robert the clip. He wants to know if the same machine can do the driveway in winter.",
      "Anyway, we made it to the pier. The kids brought me back a leaf. One leaf. I framed it."
    ],
    persona: {
      tag: "Maple Hollow · A chapter complete",
      title: "The last maple leaf",
      quote: "Dave led the kids on a ride to Lantern Pier.",
      source: "A ride to the lake",
      stats: [
        ['First clip', 'Dave sent the video to Robert'],
        ['Bike ride', 'The family made it to Lantern Pier'],
        ['Keepsake', 'One maple leaf earned a frame']
      ],
      reward: 'Next stop · Help Margaret before sunrise'
    }
  },
  {
    id: 'snow', npc: 'margaret', season: 'winter', module: 'snow', zone: zoneSnow, outline: 'snow',
    title: 'Margaret\'s Home · Winter Night Snow-Clearing', radius: 2.1,
    wx: '❄ January · A snowy night in Maple Hollow',
    objEquip: 'Head to the <b>Charging Dock</b> (charging pad, by the base station), get close and press <b>E</b> to fit the <b>snow blower</b>.',
    objWork: "Clear the curved driveway all the way to Margaret’s ramp before sunrise.",
    intro: [
      "Margaret here. I taught half this street to read. Now they all want to shovel my driveway.",
      "I have an early appointment tomorrow. I'd like to leave on my own schedule, before anyone else gets up.",
      "Could you bring the snow blower over? Start at the street and follow the curve up to my ramp."
    ],
    outro: [
      "I saw the little yellow lights from the kitchen while the kettle was boiling.",
      "By breakfast the whole path was clear. I had time to stop for the paper before my appointment."
    ],
    persona: {
      tag: "Maple Hollow · A chapter complete",
      title: "The early edition",
      quote: "Margaret made the first trip of the morning on her own schedule.",
      source: "Before dawn",
      stats: [
        ['Daybreak', 'The driveway was clear by morning'],
        ['First trip', 'Margaret picked her own departure time'],
        ['Home again', 'A hot cup of coffee was waiting']
      ],
      reward: 'All three neighborhood chapters complete'
    }
  }
];
let autoMode = false, autoUnlocked = false, lastMilestone = 0, pendingFinish = null;
const autoNav = { target: null, lastX: 0, lastZ: 0, stillT: 0, waitT: 0, recoverT: 0, recoverDir: 1, detour: 0, row: -1, dir: 1, blkAt: null, blkN: 0 };
/* Parallel passes alternate direction at each turn. */
function rowTarget(zone, s) {
  const band = 3.25; // Aim at tighter rows on the original 2 m story grid.
  const rows = Math.ceil(zone.d / band);
  if (autoNav.row < 0) autoNav.row = clamp(Math.floor((s.z - zone.minZ) / band), 0, rows - 1);
  for (let attempt = 0; attempt < rows + 1; attempt++) {
    const rz0 = zone.minZ + autoNav.row * band, rz1 = rz0 + band;
    // within the row, find the farthest unworked tile (advancing along the current direction)
    let best = null, bd = -Infinity;
    for (let gz = 0; gz < zone.gd; gz++) for (let gx = 0; gx < zone.gw; gx++) {
      if (zone.grid[gz * zone.gw + gx] !== 1) continue;
      const wx = zone.minX + (gx + 0.5) * zone.cell, wz = zone.minZ + (gz + 0.5) * zone.cell;
      if (wz < rz0 || wz >= rz1) continue;
      const score = autoNav.dir * wx;
      if (score > bd) { bd = score; best = [wx, wz]; }
    }
    if (best) {
      // pick the row's "Nearest next tile": travel along the row, heading to the nearest end first
      let nearest = null, nd = Infinity;
      for (let gz = 0; gz < zone.gd; gz++) for (let gx = 0; gx < zone.gw; gx++) {
        if (zone.grid[gz * zone.gw + gx] !== 1) continue;
        const wx = zone.minX + (gx + 0.5) * zone.cell, wz = zone.minZ + (gz + 0.5) * zone.cell;
        if (wz < rz0 || wz >= rz1) continue;
        const d = Math.abs(wx - s.x) + Math.abs(wz - s.z) * 3;
        if (d < nd) { nd = d; nearest = [wx, wz]; }
      }
      return nearest || best;
    }
    autoNav.row++; autoNav.dir *= -1;
    if (autoNav.row >= rows) { autoNav.row = 0; }
    if (attempt === rows) break;
  }
  return zone.nearestRemaining(s.x, s.z, 1); // fallback
}
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
let snowDeadline = { active: false, left: 0, missed: false };
let missionIdx = -1; // -1 before start
let mission = null;  // active mission object
window.missionActive = false; // integration contract: true while a story mission is running (free play doesn't count)
let phase = 'intro'; // intro | roam | brief | equip | work | done-all
let sunriseQueued = false;

function currentAvailNpc() {
  const next = MISSIONS[missionIdx + 1];
  return next ? next.npc : null;
}
function refreshMarkers() {
  for (const k of Object.keys(NPCS)) NPCS[k].marker.visible = false;
  const avail = currentAvailNpc();
  if (avail && (phase === 'roam')) NPCS[avail].marker.visible = true;
}
function showChristmasCard() {
  const stage=WinterStory.stage();
  if(stage===3)return setMissionCard('Christmas in Maple Hollow','The lanterns are lit',
    'Follow the lights to Lantern Pier, or choose a seasonal job in <b>Modes</b>.',false);
  if(homeSnow.completed || stage>0)return setMissionCard('Christmas in Maple Hollow',stage?'Winter Lights':'A clear path for Nell',
    WinterStory.entry().summary,false);
  setMissionCard('Christmas in Maple Hollow', 'The first snow',
    'Clear the courtyard with <b>Pip</b>, then help Nell light the way to Lantern Pier.', false);
}
function beginGame() {
  phase = 'roam';
  refreshMarkers();
  if (seasonName === 'winter') showChristmasCard();
  else setMissionCard('Neighbor Showcase · Mission 1/3', 'Saturday kickoff', 'Meet Robert next door or open <b>Stories</b> to visit the town.', false);
  if (seasonName!=='winter')toast('Welcome to Maple Hollow  ·  Open Stories to meet the locals');
}
function acceptMission(m) {
  window.FirstYard?.stop();
  mission = m;
  missionIdx = MISSIONS.indexOf(m);
  Checkpoint.start(m);
  window.missionActive = true; // story mission begins
  autoMode = false; autoUnlocked = false; lastMilestone = 0;
  refreshMarkers();
  $('wxChip').classList.remove('hidden');
  $('wxVal').textContent = m.wx;
  // season shift
  if (m.season !== seasonName) {
    if (SNOWY[seasonName] && !SNOWY[m.season]) springLawns();
    setSeason(m.season, 3.0);
    if (m.season === 'autumn') { setWeather('leaf'); scatterLeaves(); }
    if (m.season === 'winter') { setWeather('snow'); snowOverZone(); snowLawns(); }
    if (m.season === 'summer') setWeather('none');
  }
  sfx('accept');
  if (m.id === 'snow') {
    snowDeadline = { active: true, left: 300, missed: false };
    $('dlChip').classList.remove('hidden');
    toast('⏰ Optional challenge · Clear the driveway before sunrise. You can keep playing after the timer ends.', 5600);
  }
  const needSwap = robotState.module !== m.module;
  phase = needSwap ? 'equip' : 'work';
  dockMarker.visible = needSwap;
  const ol = outlines[m.outline];
  ol.visible = true;
  setMissionCard(
    `Neighbor Showcase · Mission ${missionIdx + 1}/3`,
    m.title,
    needSwap ? m.objEquip : m.objWork,
    !needSwap
  );
  updateAreaHud();
  // cinematic flyover of the zone
  uiLock = true; // don't let the player blind-drive during the reveal flight
  showJobArea(m, true);
}
function trySwap(name) {
  if (phase === 'intro' || uiLock || window.FirstYard?.active() || !['mower','blower','snow'].includes(name)) return;
  const nearDock = Math.hypot(robotState.x - DOCK.x, robotState.z - DOCK.z) < 9;
  if (!nearDock) { toast('You must return to the Charging Dock to change modules (east side of the map, charging pad)'); return; }
  if (!Drive.fits(robotState.x, robotState.z, robotState.heading, name)) {
    toast('Module needs more room · Move clear of obstacles first');
    return;
  }
  const wasSnow = robotState.module === 'snow';
  setModule(name);
  toast(`${ROBOT_NAME} switched to ${MODULE_INFO[name].label}`);
  if (wasSnow && name !== 'snow' && save.stats.missions >= 3 && !evSeen('e11')) {
    evMark('e11');
    setTimeout(() => {
      setWeather('snow');
      toast('🌨 You just removed the snow module and here comes the snow!', 5200);
      unlock('flagged');
      setTimeout(() => { if (seasonName !== 'winter') setWeather('none'); }, 9000);
    }, 2500);
  }
  if (mission && phase === 'equip' && robotState.module === mission.module) {
    phase = 'work';
    dockMarker.visible = false;
    setMissionCard(`Neighbor Showcase · Mission ${missionIdx + 1}/3`, mission.title, mission.objWork, true);
    updateAreaHud();
  } else if (mission && phase === 'work' && robotState.module !== mission.module) {
    phase = 'equip';
    autoMode = false;
    dockMarker.visible = true;
    setMissionCard(`Neighbor Showcase · Mission ${missionIdx + 1}/3`, mission.title, mission.objEquip, false);
    toast('Wrong module — this mission needs ' + MODULE_INFO[mission.module].label);
  }
}
function updateAreaHud() {
  if (!mission) return;
  const p = mission.zone.pct();
  if (!autoUnlocked && phase === 'work' && (mission.id === 'mow' || p >= 0.35)) {
    autoUnlocked = true;
    $('autoBtn').classList.remove('hidden');
    if (mission.id !== 'mow') {
      toast('Press F or tap Auto route to follow the marked path', 5200);
      sfx('accept');
    }
  }
  const ms = Math.floor(p * 10);
  if (ms > lastMilestone && ms < 10) {
    lastMilestone = ms;
    if (AC && sndOn) sfx('blip');
    if (ms === 5) toast(MILESTONE_CHEERS[mission.id][0]);
    if (ms === 9) toast(MILESTONE_CHEERS[mission.id][1]);
  }
  $('mcBar').style.width = (p * 100).toFixed(1) + '%';
  $('mcPct').textContent = Math.round(p * 100) + '% complete';
  $('mcArea').textContent = `${mission.zone.done} / ${mission.zone.total} tiles`;
}
function completeMission() {
  const automated = autoMode || window.FirstYard?.active();
  window.FirstYard?.stop();
  const m = mission;
  if (freeMode) { // free mode: light settle, doesn't touch the story
    freeMode = false;
    outlines[m.outline].visible = false;
    mission = null; phase = 'roam';
    autoMode = false; $('autoBtn').classList.add('hidden');
    sfx('chime');
    window.JUICE && JUICE.reward('mission', m.id); // P0 game-feel: completion reward
    if (automated) Dock.afterWork();
    else toast(`🏁 Free mode complete: ${m.title} — use ☰ (top-right) to switch modes, or press P for a photo`, 6000);
    setMissionCard('Seasonal job', 'Done!', 'Hit <b>☰ Modes</b> (top-right) to start the next one anytime.', false);
    return;
  }
  outlines[m.outline].visible = false;
  phase = 'roam';
  mission = null;
  window.missionActive = false; // story mission complete
  autoMode = false; autoUnlocked = false; lastMilestone = 0;
  $('autoBtn').classList.add('hidden');
  $('autoBtn').textContent = '🤖 Auto route';
  sfx('chime');
  setChapters(missionIdx + 1);
  save.stats.missions++; Checkpoint.complete(); persist();
  window.JUICE && JUICE.reward('mission', m.id); // P0 game-feel: completion reward
  if (m.id === 'snow' && snowDeadline.active) {
    snowDeadline.active = false;
    $('dlChip').classList.add('hidden');
    if (!snowDeadline.missed) {
      unlock('firstLight');
      setTimeout(() => toast('🌅 The driveway is clear in time for the first light.'), 2000);
    }
  }
  if (save.stats.missions === 1) unlock('firstJob');
  if (save.stats.missions >= 3) unlock('allJobs');
  // celebratory burst above robot
  const gh = groundH(robotState.x, robotState.z);
  spawnBurst(robotState.x, gh + 2.5, robotState.z, [1, 0.72, 0], 60, 5, 9, [0, 0, 0]);
  // victory flyover: admire the finished yard
  showJobArea(m, false);
  const finish = () => {
    startDialogue(m.npc, m.outro, () => {
      const p = m.persona;
      showPersona(`
        <div class="eyebrow">${p.tag}</div>
        <h2>${p.title}</h2>
        <div class="pq">${p.quote}<i>${p.source}</i></div>
        <div class="pgrid">${p.stats.map(s => `<div class="pstat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join('')}</div>
        <div class="preward">${p.reward}</div>
        <button>Continue</button>`, () => {
        if (missionIdx >= MISSIONS.length - 1) return endGame();
        refreshMarkers();
        const nxt = MISSIONS[missionIdx + 1];
        const nn = NPCS[nxt.npc];
        setMissionCard(`Neighbor Showcase · Mission ${missionIdx + 2}/3`, 'Go meet the next neighbor', `<b>${nn.name}</b> is waiting for you — find the <b style="color:var(--acc)">!</b> marker over their head and press <b>E</b> to talk.`, false);
        toast(`New neighbor unlocked: ${nn.name} · ${nn.role}`);
      });
    });
  };
  if (m.id === 'snow') {
    // sunrise moment before the outro
    setSeason('sunrise', 5);
    setWeather('none');
    toast('6:58 a.m. · First light on Maple Hollow Lane', 4600);
    $('wxVal').textContent = '🌅 Clear skies after the snow · 6:58 a.m.';
    setMissionCard('Neighbor Showcase', 'Sunrise · Maple Hollow Lane', 'The driveway is spotless. Margaret opens the door…', false);
  }
  // Do not lock the steering controller with an outro halfway home.
  if (automated && Dock.afterWork() && batReturn) {
    pendingFinish = { f: finish, afterReturn: true };
  } else if (m.id === 'snow') {
    pendingFinish = { f: finish, t: setTimeout(() => { pendingFinish = null; finish(); }, REDUCED ? 400 : 5400) };
  } else {
    setTimeout(finish, 2600);
  }
}
function endGame() {
  phase = 'done-all';
  $('achGrid').innerHTML = ACH_DEFS.map(([id, name, desc]) =>
    `<span class="achv${save.ach.includes(id) ? '' : ' locked'}" title="${desc}">🏆 ${name}</span>`).join('');
  $('end').classList.remove('hidden');
  kid.visible = true;
}
$('roamBtn').addEventListener('click', () => {
  $('end').classList.add('hidden');
  setSeason('summer', 4);
  setWeather('none');
  springLawns();
  $('wxVal').textContent = '☀ Spring turns to summer · a new season';
  setMissionCard('Neighbor Showcase · Complete', 'Free Roam · Summer in Maple Hollow', 'Open <b>Stories</b> to visit more neighbors, or wander down to the pier.', false);
});
$('againBtn').addEventListener('click', () => { delete save.story; persist(); location.reload(); });

/* ---------- NPC interaction ---------- */
function nearestNpc(forTalk = false) {
  let best = null, bd = 7;
  for (const k of Object.keys(NPCS)) {
    const n = NPCS[k];
    const d = Math.hypot(robotState.x - n.pos[0], robotState.z - n.pos[2]);
    if (forTalk && !canGreet(k, d, neighborTopic(k))) continue;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
function handleInteract() {
  // Don't begin a neighbor's mission in the middle of a mapped practice run.
  if (window.FirstYard?.active() || batReturn || pendingFinish?.afterReturn) return;
  // The vehicle is already at the destination during a travel shot. Keep an
  // E press at touchdown until the resident is available next frame.
  if (flight?.visit) {
    if ((1-flight.t)*flight.dur <= .25) interactQueued = true;
    return;
  }
  if (pendingFinish) { clearTimeout(pendingFinish.t); const f = pendingFinish.f; pendingFinish = null; f(); return; }
  if (!uiLock && window.WinterStory?.interact()) return;
  if (!uiLock && window.Neighbors?.interact()) return;
  if (uiLock) { advanceDialogue(); return; }
  if (mission && phase === 'equip' && Math.hypot(robotState.x - DOCK.x, robotState.z - DOCK.z) < 9) {
    trySwap(mission.module);
    return;
  }
  const k = nearestNpc(true);
  if (!k) return;
  const avail = currentAvailNpc();
  if (phase === 'roam' && k === avail) {
    const m = MISSIONS[missionIdx + 1];
    startDialogue(k, m.intro, () => acceptMission(m));
  } else if (mission && k === mission.npc) {
    const cheers = {
      henderson: ['Mind the hill behind the goal. We always lose a ball down there.'],
      dave: ['A few more passes and we can get the bikes out!'],
      margaret: ['I put the kettle on. How is the far end of the driveway looking?']
    };
    startDialogue(k, cheers[k]);
  } else {
    if (!window.__talkIdx) window.__talkIdx = {};
    // v2.4 side-quest trigger: after two chats, they offer a challenge
    if (k === 'gus' && quest.gus === 'idle' && (window.__talkIdx.gus || 0) >= 2) {
      quest.gus = 'active'; gusDemoOutline.visible = true;
      startDialogue('gus', ['See the yellow box in my yard? I promised the choir a spot to rehearse. Would you clear it for us?']);
      toast('A Favor for Gus · Clear 90% of the yellow box in his yard');
      return;
    }
    if (k === 'priya' && quest.priya === 'idle' && ((window.__talkIdx.priya || 0) >= 2 || perfNow < crew.noShowUntil)) {
      quest.priya = 'active'; priyaDemoOutline.visible = true;
      startDialogue('priya', ['I’m hosting the neighbors this evening! Could you tidy the patch in the yellow box by my door?']);
      toast('Side quest "Day-saver": work the yellow box at PRIYA\'s place to 90%');
      return;
    }
    const idle = {
      henderson: ['Thought I lost a mitten by the goal. Found it inside my other mitten.', 'My son wants a game after supper. Can you play in the snow?'],
      dave: ['I’m trying to film the owl by the pier. All I’ve caught so far is my own hat.'],
      margaret: ['My granddaughter visits next week. We’re baking enough cookies for the whole street.'],
      gus: GUS_TALK,
      priya: PRIYA_TALK,
      pat: [
        'Listen for the bells by the lake tonight.',
        'I promised to help untangle the lights. I may be a while.',
        'The baker is saving me a gingerbread star. I hope it still has all five points.'
      ]
    };
    const dyn = window.genDialogue && genDialogue(k); // integration hook (C): dynamic lines take priority, falling back to the static pool on failure
    const pool = idle[k] || ['Hello!'];
    const ti = (window.__talkIdx[k] || 0) % pool.length;
    window.__talkIdx[k] = ti + 1;
    if (k === 'gus' && window.__talkIdx[k] >= 8) unlock('chatty');
    startDialogue(k, [dyn || pool[ti]]);
  }
}

/* ---------- robot physics + painting ---------- */
/* v2.4.1 dynamic colliders (creatures/vehicles): P4 run-over fix */
const dynCols = [
  { r: 2.2, passing: true, get: () => deerGroup.visible ? [deerGroup.position.x, deerGroup.position.z] : null },
  { r: Critters.radius('dog'), get: () => [dogState.x, dogState.z] },
  { r: 0.6, get: () => kid.visible ? [kid.position.x, kid.position.z] : null },
  { r: ballRadius, ball: true, get: () => [ball.position.x, ball.position.z] },
  { r: 1.9, get: () => [ridingMower.position.x, ridingMower.position.z] },
  { r: 1.0, get: () => gasBlower.visible ? [gasBlower.position.x, gasBlower.position.z] : null },
  { r: 2.8, get: () => crewTruck.visible ? [crewTruck.position.x, crewTruck.position.z] : null },
  { r: 0.6, get: () => crewWorkers[0].visible ? [crewWorkers[0].position.x, crewWorkers[0].position.z] : null },
  { r: 0.6, get: () => crewWorkers[1].visible ? [crewWorkers[1].position.x, crewWorkers[1].position.z] : null },
  { r: 0.6, get: () => courier.visible ? [courier.position.x, courier.position.z] : null },
  { r: 2.6, get: () => van.visible ? [van.position.x, van.position.z] : null },
];
// Point placement for map shortcuts and visitors only. Never slide the driven rig.
function collide(nx, nz) {
  for (const d of dynCols) {
    const p = d.get();
    if (!p) continue;
    const dist = Math.hypot(nx - p[0], nz - p[1]);
    const min = d.r + 1.3 * WORLD_RIG_SCALE;
    if (dist < min && dist > 0.001) {
      nx = p[0] + (nx - p[0]) / dist * min;
      nz = p[1] + (nz - p[1]) / dist * min;
    }
  }
  for (const c of colliders.circles) {
    const d = Math.hypot(nx - c.x, nz - c.z);
    const min = c.r + 1.3 * WORLD_RIG_SCALE;
    if (d < min && d > 0.001) {
      nx = c.x + (nx - c.x) / d * min;
      nz = c.z + (nz - c.z) / d * min;
    }
  }
  for (const r of colliders.rects) {
    const dx = nx - r.x, dz = nz - r.z;
    if (Math.abs(dx) < r.hw + 1.2 * WORLD_RIG_SCALE && Math.abs(dz) < r.hz + 1.2 * WORLD_RIG_SCALE) {
      const px = r.hw + 1.2 * WORLD_RIG_SCALE - Math.abs(dx), pz = r.hz + 1.2 * WORLD_RIG_SCALE - Math.abs(dz);
      if (px < pz) nx = r.x + Math.sign(dx) * (r.hw + 1.2 * WORLD_RIG_SCALE);
      else nz = r.z + Math.sign(dz) * (r.hz + 1.2 * WORLD_RIG_SCALE);
    }
  }
  nx = clamp(nx, -470, 470); nz = clamp(nz, -470, 470);
  return [nx, nz];
}
let workTickT = 0;
/* v2.0 battery */
const bat = { v: 100, charging: false, low: false };
let batReturn = false;
function startCharge() { return Dock.latch(); }
const BAT_DRAIN = { mower: 0.10, snow: 0.15, blower: 0.18 }; // %/game-second while working
/* v2.5 reverse feedback: rear red light + beep timer */
let revBeepT = 0;
const revLight = (function () {
  const m = new THREE.MeshStandardMaterial({ emissiveIntensity: 2 });
  m.color = ccol(0xff4030); m.emissive = m.color.clone();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.07, .061, .55), m);
  mesh.position.set(-1.13, .805, 0);
  mesh.visible = false;
  robot.add(mesh);
  return mesh;
})();
let waitingFor = null;
function tickRobot(dt) {
  const s = robotState;
  let thr = 0, str = 0;
  if (!uiLock && phase !== 'intro') {
    if (keys['w'] || keys['arrowup']) thr += 1;
    if (keys['s'] || keys['arrowdown']) thr -= 1;
    if (keys['a'] || keys['arrowleft']) str += 1;
    if (keys['d'] || keys['arrowright']) str -= 1;
    if (joyState.active) { thr = -joyState.dy; str = -joyState.dx; }
  }
  sampleMotion(dt);
  let checkCoverage = false;
  if (autoMode) {
    if (thr !== 0 || str !== 0) { toggleAuto(); }
    else if (mission && phase === 'work') {
      // If the end of a row is blocked, tend nearby patches first instead
      // of repeatedly steering back into the same fence or house.
      autoNav.detour = Math.max(0, autoNav.detour-dt);
      if (autoNav.recoverT > 0) {
        autoNav.recoverT -= dt;
        // First clear the nose, then turn. A simultaneous pivot can catch the deck on the same post.
        thr = -1; str = autoNav.recoverT > .56 ? 0 : autoNav.recoverDir;
        if (autoNav.recoverT <= 0) autoNav.target = null;
      } else {
        if (!autoNav.target || Math.hypot(autoNav.target[0] - s.x, autoNav.target[1] - s.z) < 3.4) {
          autoNav.target = mission.id === 'mow' && !autoNav.detour ? rowTarget(mission.zone, s) : mission.zone.nearestRemaining(s.x, s.z, 1);
        }
        const cell = autoNav.target;
        if (cell) {
          const want = Math.atan2(-(cell[1] - s.z), cell[0] - s.x);
          const dh = wrapA(want - s.heading);
          str = clamp(dh * 2.2, -1, 1);
          thr = Math.abs(dh) < 1.1 ? 1 : 0.15;
        }
        const moved = Math.hypot(s.x - autoNav.lastX, s.z - autoNav.lastZ);
        // A blocked turn also needs recovery. Scale the threshold with time
        // so normal driving at high frame rates is never mistaken for a stall.
        if (thr > 0 && moved < .25 * dt) {
          autoNav.stillT += dt;
          if (autoNav.stillT > .48) {
            autoNav.stillT = 0;
            autoNav.recoverT = 1.0;
            autoNav.detour = 9;
            autoNav.recoverDir = Math.random() < 0.5 ? -1 : 1;
            // A fixed obstruction can reduce the reachable area while the
            // tool is outside the work zone. Recheck completion this tick.
            const t = autoNav.target;
            if (t && mission.zone.skipUnreachable) {
              if (autoNav.blkAt && Math.hypot(autoNav.blkAt[0] - t[0], autoNav.blkAt[1] - t[1]) < 5) autoNav.blkN++;
              else { autoNav.blkAt = [t[0], t[1]]; autoNav.blkN = 1; }
              if (autoNav.blkN >= 3) {
                checkCoverage = mission.zone.skipUnreachable(t[0], t[1], 4.5) > 0;
                autoNav.blkN = 0; autoNav.target = null;
                if (mission.id === 'mow') { autoNav.row++; autoNav.dir *= -1; }
              }
            }
          }
        } else autoNav.stillT = 0;
        autoNav.lastX = s.x; autoNav.lastZ = s.z;
      }
    }
  }
  const maxV = (keys['shift'] ? 13 : 9) * (TIME_SCALE === 1 ? 0.13 : 1);
  // Drive.move tests actual travel against the deck and tracks. The larger
  // conversation radius must never lock steering, forward travel or reverse.
  const manualDrive = Math.abs(thr) + Math.abs(str) > .02 && !autoMode;
  const previousHeading = s.heading;
  const returnSpeed = Dock.command(s, dt, manualDrive);
  if (returnSpeed !== null) str = 0;
  const autoRev = autoMode && autoNav.recoverT > 0;
  const mapped = window.FirstYard?.drive(s, dt, manualDrive);
  const target = returnSpeed ?? (thr * (thr < 0 && !autoRev ? maxV * .55 : maxV));
  s.speed += clamp(target - s.speed, -22 * dt, 22 * dt);
  if (!target) s.speed *= Math.pow(0.02, dt);
  s.heading += str * 2.5 * dt * (s.speed >= -0.15 ? 1 : -1) * clamp(Math.abs(s.speed) / 3 + 0.85, 0, 1.15); // tracked drive: pivot turns; when reversing, steering flips with the speed sign (rear swings, matching real reversing)
  if (mapped != null && returnSpeed === null) s.speed = mapped;
  // A resident can walk onto an already mapped row. Keep the waypoint
  // and let the resident pass instead of treating them as a fixed wall.
  const crossing = (autoMode || mapped != null || batReturn) ?
    Drive.crossing(s, previousHeading, dt, autoRev && waitingFor?.walker ? null : waitingFor) : null;
  // A walker boxed in by a porch may have no safe side step. Let the
  // area pilot back out and pick another target. The normal sweep and
  // approach checks still guard every step, including the reverse.
  autoNav.waitT = autoMode && !batReturn && crossing?.walker && crossing === waitingFor
    ? autoNav.waitT + dt : 0;
  if (autoNav.waitT >= 5) {
    autoNav.waitT = autoNav.blkN = 0;
    autoNav.blkAt = autoNav.target = null;
    autoNav.recoverT = 1;
    autoNav.recoverDir = Math.random() < .5 ? -1 : 1;
    autoNav.detour = 9;
  }
  if (crossing) {
    s.heading = previousHeading;
    s.speed = 0;
    autoNav.stillT = 0;
    if (batReturn) Dock.yieldToTraffic();
    if (crossing.walker) crossing.walker.makeRoom = true;
    if (!batReturn && crossing !== waitingFor && crossing.walker) unlock('safety');
  }
  if (autoMode && crossing !== waitingFor)
    $('autoBtn').textContent = crossing ? 'Waiting · Take control' : '🕹 Take control';
  waitingFor = crossing;
  const blocked = Drive.move(s, previousHeading, dt, manualDrive ? thr : 0);
  if (blocked && (mapped != null || batReturn)) {
    // A blocked pivot must also time out, even if the waypoint controller
    // is waiting for the new heading before starting its distance timer.
    tickRobot.blockedTime = (tickRobot.blockedTime || 0) + dt;
    if (tickRobot.blockedTime > 1.8) {
      if (mapped != null) FirstYard.stop('Path blocked · Edit the map or drive around the obstacle');
      if (batReturn) { Dock.cancel(); toast('Path blocked · steer clear, then return to the dock.'); }
    }
  } else tickRobot.blockedTime = 0;
  // reverse feedback: rear red light breathes + periodic "beep" sound
  const reversing = s.speed < -0.5;
  revLight.visible = reversing;
  if (reversing) {
    revLight.material.emissiveIntensity = 1.6 + Math.sin(perfNow * 0.02) * 1.2;
    revBeepT -= dt;
    if (revBeepT <= 0) { revBeepT = 0.75; sfx('rev'); }
  } else revBeepT = 0;
  if (blocked && !autoMode && mapped == null && returnSpeed === null) {
    if (!tickRobot._colHold) {
      if (Drive.residentContact && mission && phase === 'work') unlock('safety');
      tickRobot._colHold = true;
      const led = robot.userData.led;                            // LED red flash: flashes on every rising edge (doesn't use a subtitle)
      if (led && !tickRobot._colLed) {
        tickRobot._colLed = true;
        const c0 = led.material.color.clone();
        led.material.color.set(0xff4030).convertSRGBToLinear(); led.material.emissive.copy(led.material.color);
        setTimeout(() => { led.material.color.copy(c0); led.material.emissive.copy(c0); tickRobot._colLed = false; }, 1100);
      }
      if (!tickRobot._colT || perfNow - tickRobot._colT > 60000) {
        tickRobot._colT = perfNow;
        toast(Drive.residentContact ? 'Neighbor in the way · Steer clear' : 'Path blocked · Back up or turn away', 2600);
      }
    }
  } else tickRobot._colHold = false;
  const h = Drive.ground(s);
  // Lift the quick release instead of scaling the tool through the platform.
  if (swapPop > 0) {
    swapPop = Math.max(0, swapPop - dt * 2.2);
    const m = moduleMeshes[s.module];
    m.position.y = Math.sin(swapPop * Math.PI) * .075;
  }
  // A mapped run can finish while the larger estate mission stays open.
  // Transit must never paint, grant coverage, or power the work attachment.
  const inTransit = batReturn || returnSpeed !== null;
  const working = !inTransit && mission && phase === 'work' && Math.abs(s.speed) > .4 && s.module === mission.module;
  if (phase !== 'intro' && !Dock.tick(s, dt, manualDrive)) {
    let drain = working ? (BAT_DRAIN[s.module] || 0.1) : (Math.abs(s.speed) > 0.5 ? 0.02 : 0.004);
    if (seasonName === 'winter') drain *= 1.3; // Seasonal battery modifier
    bat.v = Math.max(0, bat.v - drain * dt);
    if (bat.v <= 20 && !bat.low) {
      bat.low = true;
      speak('Low battery');
      toast(`🔋 Battery 20% · ${ROBOT_NAME} is heading back to the dock to recharge.`, 4200);
      if (!autoMode && mission && phase === 'work') { autoUnlocked = true; }
      autoMode = false; autoNav.target = null;
      batReturn = true;
    }
  }
  if (pendingFinish?.afterReturn && !batReturn) {
    const finish = pendingFinish.f;
    pendingFinish = null;
    finish();
  }
  const grade = Math.abs(s.pitch) / Math.PI * 180;
  if (!inTransit && grade > 30) unlock('hilltop');
  // slope chip
  const chip = $('slopeChip');
  if (grade > 11 && phase !== 'intro') {
    chip.classList.remove('hidden');
    $('slopeVal').textContent = Math.round(grade) + '°';
  } else chip.classList.add('hidden');
  // engine + work audio
  if (engineGain) {
    const v = Math.abs(s.speed) / maxV;
    engineGain.gain.value = sndOn ? v * 0.05 : 0;
    engineOsc.frequency.value = 40 + v * 55;
    if (workGain) {
      const audible = !inTransit && sndOn && perfNow - lastFreshT < 300;
      workGain.gain.value += ((audible ? (s.module === 'snow' ? 0.09 : 0.055) : 0) - workGain.gain.value) * Math.min(1, 8 * dt);
      workFilter.frequency.value = WORK_FREQ[s.module] || 800;
    }
  }
  window.FirstYard?.cut(s, waitingFor, dt, inTransit);
  // work painting
  for (const zone of [zoneSnow, homeSnow]) {
    if (!zone.surface.cover) continue;
    const aim = zone.surface.lights.value;
    if (s.module === 'snow') aim.set(s.x-zone.minX,s.z-zone.minZ,Math.cos(s.heading),-Math.sin(s.heading));
    else aim.set(0,0,0,0);
  }
  if (inTransit && mission) {
    const z = mission.zone;
    if (z.cuts) z.cuts.last = null;
    if (z.surface) { z.surface.last = null; z.load = 0; }
  }
  if (working) {
    const z = mission.zone;
    const hx = s.x + Math.cos(s.heading) * TOOL_REACH, hz = s.z - Math.sin(s.heading) * TOOL_REACH;
    if (z.contains(hx, hz)) {
      const painter = mission.id === 'mow' ? mowStamp : mission.id === 'snow' ? snowStamp : leafStamp;
      const fresh = z.stamp(hx, hz, s.heading, mission.radius, painter, window.FirstYard?.creditFilter());
      if (z.surface) {
        BlowerMotion.feed(mission.id,dt,z.load);
        if (z.load>.08) lastFreshT=perfNow;
      } else {
        workTickT += dt;
        if (fresh > 0 && workTickT > .09) {
          workTickT = 0;
          spawnBurst(s.x - Math.cos(s.heading) * 1.5 * WORLD_RIG_SCALE, h + .5, s.z + Math.sin(s.heading) * 1.5 * WORLD_RIG_SCALE, [0.45, 0.62, 0.25], 4, 2.2, 2.5, [0, 0, 0]);
        }
      }
      if (fresh > 0) {
        lastFreshT = perfNow; updateAreaHud();
        window.JUICE && JUICE.onFresh(fresh, hx, hz, mission.id); // P0 game-feel: coins / floating text
      }
      checkCoverage = true;
    } else if (z.surface) {
      z.surface.last = null;
      z.load = 0;
    }
  }
  if (checkCoverage && mission.zone.pct() >= .93 && !window.FirstYard?.active()) completeMission();
  // v2.4 demo side-quest painting (any work module, yellow-box area)
  if (!inTransit && (quest.gus === 'active' || quest.priya === 'active') && Math.abs(s.speed) > 0.4) {
    const hx2 = s.x + Math.cos(s.heading) * TOOL_REACH, hz2 = s.z - Math.sin(s.heading) * TOOL_REACH;
    const defs = [[gusDemoZone, 'gus', gusDemoOutline], [priyaDemoZone, 'priya', priyaDemoOutline]];
    for (const [qz, key, ol] of defs) {
      if (quest[key] !== 'active' || !qz.contains(hx2, hz2)) continue;
      const fr = qz.stamp(hx2, hz2, s.heading, 2.6, mowStamp);
      if (fr > 0) lastFreshT = perfNow;
      if (qz.pct() >= 0.9) {
        quest[key] = 'done'; ol.visible = false;
        if (key === 'gus') {
          unlock('gusStep');
          toast('🧓 Gus: Now the whole choir can fit. Come back tonight for the carols!', 5200);
        } else {
          unlock('rescue');
          toast('💼 Priya: Just in time! The first guests are almost here.', 5200);
        }
      }
    }
  }
  // prompts
  if (!uiLock && phase !== 'intro' && !earthMode && !batReturn && !window.FirstYard?.active()) {
    const nk = nearestNpc(true);
    const nearDock = Math.hypot(s.x - DOCK.x, s.z - DOCK.z) < 9;
    const storyPrompt = window.WinterStory?.prompt() || window.Neighbors?.prompt();
    if (storyPrompt) setPrompt(storyPrompt);
    else if (nk) {
      const n = NPCS[nk];
      setPrompt(`Press <span class="kbd">E</span> to talk with ${n.name.split(' ')[0]}`);
    } else if (nearDock) {
      setPrompt(`Charging Dock · <span class="kbd">1</span>Mow <span class="kbd">2</span>Snow <span class="kbd">3</span>Leaves`);
    } else setPrompt(null);
  } else setPrompt(null);
}

/* ---------- ambient animation ---------- */
let perfNow = 0;
function tickAmbient(dt, t) {
  window.People?.tick(dt, t);
  // markers bob
  for (const k of Object.keys(NPCS)) {
    const n = NPCS[k];
    if (n.marker.visible) {
      n.marker.position.y = groundH(n.pos[0], n.pos[2]) + 3.0 + Math.sin(t * 2.6) * 0.25;
      n.marker.rotation.y = t * 1.4;
    }
    // wave when near
    const d = Math.hypot(robotState.x - n.pos[0], robotState.z - n.pos[2]);
    const arm = n.mesh.userData.parts.waveArm;
    if (arm) {
      const targetR = d < 12 && canGreet(k, d, neighborTopic(k)) ? Math.PI * 0.82 + Math.sin(t * 7) * 0.25 : 0.08;
      arm.rotation.z = lerp(arm.rotation.z, targetR, 6 * dt);
    }
  }
  /* v3: game_life.js fully takes over Gus's four-season schedule (ride-on patrol/leaf-raking/snow blower); this old block is disabled to save CPU; game_life's self-healing layer already covers it. Kept for reference.
  // v2.4 Gus's seasonal labor (always working — that's the persona itself)
  {
    const gm = NPCS.gus.mesh;
    const arm = gm.userData.parts.waveArm;
    if (seasonName === 'summer' || seasonName === 'sunrise') {
      gasBlower.visible = false;
      const rows = [-70, -82, -94, -106], L = 92, sp = 4.5;
      const seg = L / sp, total = seg * rows.length;
      const tp = t % total, ri = Math.floor(tp / seg), u = (tp % seg) / seg;
      const dir = ri % 2 ? -1 : 1;
      const x = dir > 0 ? -336 + u * L : -244 - u * L, z = rows[ri];
      ridingMower.position.set(x, groundH(x, z), z);
      ridingMower.rotation.y = dir > 0 ? 0 : Math.PI;
      gm.position.set(x - dir * 0.45, groundH(x, z) + 0.55, z);
      gm.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (arm) arm.rotation.z = 0.15 + Math.sin(t * 3) * 0.05; // holding the steering wheel
    } else if (seasonName === 'winter') {
      ridingMower.position.set(-262, groundH(-262, -100), -100); ridingMower.rotation.y = 0.3;
      gasBlower.visible = true;
      gasBlower.position.set(-296, groundH(-296, -50), -50);
      const cyc = t % 5;
      gm.position.set(-297.6, groundH(-297.6, -50), -50);
      gm.rotation.y = -Math.PI / 2 + 0.2;
      if (arm) arm.rotation.z = cyc < 2.2 ? Math.abs(Math.sin(t * 7)) * 1.1 : -0.1; // three pull-cord tugs → hand on the lower back
      gm.rotation.x = cyc < 2.2 ? 0 : -0.12;
      if (cyc >= 2.2 && cyc < 2.3) gasBlower.rotation.z = 0.04; else gasBlower.rotation.z = 0;
    } else { // autumn: raking leaves
      gasBlower.visible = false;
      ridingMower.position.set(-262, groundH(-262, -100), -100);
      gm.position.set(-280, groundH(-280, -70), -70);
      gm.rotation.y = 1.1; gm.rotation.x = 0.08;
      if (arm) arm.rotation.z = 0.5 + Math.sin(t * 2.2) * 0.45; // raking rhythm
    }
    NPCS.gus.pos[0] = gm.position.x; NPCS.gus.pos[2] = gm.position.z;
  }
  */
  // tree canopy sways in the wind (visual polish #3)
  for (const tr of TREES) tr.rotation.z = Math.sin(t * 0.7 + tr.userData.swayPhase) * 0.012;
  // boat drift
  boat.position.y = 0.1 + Math.sin(t * 0.9) * 0.12;
  boat.rotation.y = Math.sin(t * 0.22) * 0.4;
  boat.rotation.z = Math.sin(t * 1.1) * 0.03;
  // celestial follow
  {
    const dir = sunOffset.v.clone().normalize();
    sunGlow.position.copy(camTarget).addScaledVector(dir, 480);
    moon.position.set(camTarget.x - 260, camTarget.y + 210, camTarget.z - 300);
    stars.position.set(camTarget.x, 0, camTarget.z);
  }
  CloudSky.tick(dt);
  // rtk + robot led pulse
  const led = world.userData.rtk.userData.led;
  led.material.emissiveIntensity = 1.6 + Math.sin(t * 4) * 1.2;
  // outline pulse
  for (const k of Object.keys(outlines)) {
    if (outlines[k].visible) outlines[k].material.opacity = 0.55 + Math.sin(t * 3.2) * 0.35;
  }
  // Watch from a fixed spot while the driver passes or backs away. Resume
  // the yard patrol only after there has been a clear gap for a moment.
  const dogX = dogState.x, dogZ = dogState.z;
  const dd = Math.hypot(robotState.x - dogX, robotState.z - dogZ);
  dogState.watch = dd < 8 ? 1.6 : Math.max(0, dogState.watch - dt);
  const dx = dogHome[0] + Math.sin(t * .4) * 4 - dogX;
  const dz = dogHome[1] + Math.cos(t * .3) * 1.5 - dogZ;
  const dl = Math.hypot(dx, dz);
  const pace = !dogState.watch && dl > .25 ? Math.min(1.8, dl) : 0;
  const speed = Critters.walk(dogState, dx, dz, pace, dt, Critters.radius('dog'));
  if (speed || dogState.watch) {
    const target = speed ? Math.atan2(dogState.x - dogX, dogState.z - dogZ)
      : Math.atan2(robotState.x - dogX, robotState.z - dogZ);
    dogState.heading += clamp(wrapA(target - dogState.heading), -4 * dt, 4 * dt);
  }
  dog.position.set(dogState.x, groundH(dogState.x, dogState.z), dogState.z);
  dog.rotation.y = dogState.heading;
  if (dd < 55) Critters.animate(dog, t, speed);
  // kid + ball after mission 1
  if (kid.visible) {
    // Start at the resting spot and pause the dribble if the rig enters its path.
    // A local clock prevents the ball from jumping through a parked mower.
    const a = (ballPlayTime + dt) * 1.2;
    const bx = 30.4 + 1.6 * Math.cos(a), bz = 25 + .9 * Math.sin(a);
    const gap = rigClearance(bx, bz) - ballRadius;
    if (gap > .01) {
      ballPlayTime += dt;
      ball.rotation.z -= (bx - ball.position.x) / ballRadius;
      ball.rotation.x += (bz - ball.position.z) / ballRadius;
      ball.position.x = bx;
      ball.position.z = bz;
    }
    ball.position.y = ballFloor + .7 * Math.abs(Math.sin(ballPlayTime * 3)) * sm01(gap / .7);
    kid.rotation.y = Math.atan2(-(ball.position.z - kid.position.z), ball.position.x - kid.position.x);
  }
  // wheelchair user gentle idle
  NPCS.margaret.mesh.position.y = groundH(NPCS.margaret.pos[0], NPCS.margaret.pos[2]) + Math.sin(t * 1.8) * 0.02;
}

/* ---------- camera ---------- */
const driveFocus = new THREE.Vector3();
function tickCamera(dt) {
  driveFocus.set(robotState.x, LanternPier.surface(robotState.x,robotState.z) + .85, robotState.z);
  const shot = flight; // A final-frame callback may start the next flight.
  if (flight) {
    flight.t += dt / flight.dur;
    const t = sm01(flight.t);
    if (flight.tracking) flight.to.target.copy(driveFocus);
    camTarget.lerpVectors(flight.from.target, flight.to.target, t);
    cam.yaw = flight.from.yaw + wrapA(flight.to.yaw - flight.from.yaw) * t;
    cam.pitch = lerp(flight.from.pitch, flight.to.pitch, t);
    cam.dist = lerp(flight.from.dist, flight.to.dist, t);
    // Travel over roofs in one arc instead of reacting to each building
    // along the way. Leave local moves and the survey transition alone.
    if (flight.tracking && !flight.survey && flight.from.dist < 36) {
      const span = flight.from.target.distanceTo(flight.to.target);
      const rise = 4*t*(1-t)*sm01((span-5)/38);
      cam.dist += 22*rise;
      cam.pitch = lerp(cam.pitch, Math.max(.72,cam.pitch), rise);
    }
    cam.tYaw = cam.yaw; cam.tPitch = cam.pitch; cam.tDist = cam.dist;
    if (flight.t >= 1 + flight.hold / flight.dur) {
      const f = flight;
      flight = null;
      document.body.classList.remove('flying');
      if (f.then) f.then();
    }
  } else {
    // Ease into forward turns. Keep a chosen bearing through reversals,
    // planned rows, pivots, dock returns and any length of manual orbit.
    const forward = !autoMode && !batReturn && !window.FirstYard?.active() && cam.tDist < 36
      ? sm01((robotState.speed - .25) / 2.5) : 0;
    if (following && !dragging && !earthMode && !uiLock && phase !== 'intro' && (forward || recentering)) {
      const angle = wrapA(Math.PI - robotState.heading - cam.tYaw);
      cam.tYaw += clamp(angle * (1 - Math.exp(-3.5 * dt)), -1.65*dt, 1.65*dt) * (recentering ? 1 : forward);
      if (Math.abs(angle) < .005) recentering = false;
    }
    cam.yaw = lerp(cam.yaw, cam.tYaw, 1 - Math.pow(0.0001, dt));
    cam.pitch = lerp(cam.pitch, cam.tPitch, 1 - Math.pow(0.0001, dt));
    cam.dist = lerp(cam.dist, cam.tDist, 1 - Math.pow(0.001, dt));
    if (phase === 'intro') {
      cam.tYaw += dt * 0.05;
      camTarget.lerp(driveFocus.set(-80, 0, 10), 1 - Math.pow(0.001, dt));
    } else if (!earthMode) camTarget.lerp(driveFocus, 1 - Math.exp(-14 * dt));
  }
  const cx = camTarget.x + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  const cz = camTarget.z + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  let cy = camTarget.y + Math.sin(cam.pitch) * cam.dist;
  const minY = groundH(cx, cz) + 1.6;
  if (cy < minY) cy = minY;
  // line-of-sight occlusion: terrain behind a slope blocks the robot → raise the camera to see over it (only active when occluded; on flat ground lift=0; recomputed from baseline each frame, no accumulation)
  if (phase !== 'intro' && !earthMode) {
    let lift = 0;
    for (let s = 0.15; s <= 0.85; s += 0.1) {
      const px = cx + (camTarget.x - cx) * s, pz = cz + (camTarget.z - cz) * s;
      const py = cy + (camTarget.y - cy) * s;
      const over = groundH(px, pz) + 0.4 - py;   // 0.4m line-of-sight ground clearance
      if (over > 0) lift = Math.max(lift, over / (1 - s));
    }
    if (lift > 0) cy += Math.min(lift, 8);        // lift capped at 8m to guard against extreme terrain
  }
  camera.position.set(cx, cy, cz);
  window.Village?.clearSight(camera.position, camTarget, dt, shot);
  // Roads, paint and grass are only centimetres apart. At map height a
  // driving near plane rounds them to the same depth. Use actual height
  // after obstruction correction, not orbit distance (which can be flat).
  const eye = camera.position;
  const near = Math.max(.16, (eye.y - groundH(eye.x, eye.z) - 32) * .35);
  if (near !== camera.near) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  if (cam.pitch<0 && !earthMode) {
    // Lift the sightline instead of driving the orbit camera underground.
    camera.lookAt(camTarget.x,camTarget.y-Math.sin(cam.pitch)*cam.dist,camTarget.z);
  } else camera.lookAt(camTarget);
  const opacity=earthMode ? Math.max(overheadBlend(),sm01(clamp((camera.position.y-155)/75,0,1))) : 0;
  for(const pin of surveyPins) {
    pin.visible = opacity > 0;
    pin.material.opacity = pin.userData.mapOpacity*opacity;
  }
  // keep sun + shadow frustum centered on the action
  sun.target.position.copy(camTarget);
  sun.position.copy(camTarget).add(sunOffset.v);
}

/* ---------- Neighbor conversations ---------- */
const GUS_TALK = [
  'My granddaughter put paper antlers on my old mower. I can’t bring myself to take them off.',
  'The trick to a steady hand is a warm mitten. Two mittens for a steady afternoon.',
  'I made that little wooden star by the door. Count the points. One too many!',
  'Try the path behind the pines. It’s my favorite spot to watch the lights.',
  'My shed smells of cedar and orange peel. Mostly cedar.',
  'I hid the good ribbon from the cat and now I can’t find it.',
  'The choir wants me to sing bass. I thought they wanted me to build a stage.',
  'See that worn spot on the handle? My dad used to rest his thumb there.'
];
const GUS_QUIPS = [
  ' Who borrowed my good mittens?',
  ' All tucked away till spring!',
  ' There goes the last of the daylight.'
];
function gusAnchor() { return [NPCS.gus.pos[0], NPCS.gus.pos[2]]; }
const PRIYA_TALK = [
  'I collect a postcard on every trip. I still need one of Maple Hollow.',
  'My family arrives tonight. Have you seen the lights at the pier?',
  'Every suitcase has room for one more present.',
  'I know I packed my red scarf. I’m just not sure which city I packed it in.'
];
/* ---------- v2.3 free scenario select · Free Play ---------- */
let freeMode = false;
const FREE_DEFS = [
  { id: 'christmas', icon: '🎄', name: 'Christmas at Home', desc: 'Snow blower · map the courtyard and visit Nell' },
  { id: 'mow',   icon: '☀️', name: 'Summer Mowing', desc: "Henderson’s soccer field · mow the hillside" },
  { id: 'leaf',  icon: '🍂', name: 'Fall Leaf-Blowing', desc: "Dave’s maple grove · uncover the bike trail" },
  { id: 'snow',  icon: '❄️', name: 'Winter Snow', desc: "Margaret’s driveway · clear a path under the stars" },
  { id: 'roam',  icon: '🛰', name: 'Free Roam', desc: 'Wander the summer neighborhood · survey · photos' }
];
const FREE_START = { mow: [20, 30, 0], leaf: [-136, 30, 0], snow: [-72, -8, Math.PI / 2], roam: [180, -10, 2.4] };
function openModeSel() {
  if (phase === 'intro' || dlgQueue || photoMode || pendingFinish) return;
  $('modeGrid').innerHTML = FREE_DEFS.map(d =>
    `<button class="modeCard" data-mode="${d.id}"><span class="mi">${d.icon}</span><b>${d.name}</b><span>${d.desc}</span></button>`).join('');
  $('modeSel').classList.remove('hidden');
  uiLock = true;
}
function closeModeSel() { $('modeSel').classList.add('hidden'); uiLock = false; }
function abandonStoryMission() {
  if (!mission || freeMode) return;
  Checkpoint.flush();
  window.missionActive = false; // story mission paused/abandoned
  outlines[mission.outline].visible = false;
  snowDeadline.active = false; $('dlChip').classList.add('hidden');
  autoMode = false; $('autoBtn').classList.add('hidden');
  missionIdx--; // step back so the neighbor's ! marker reappears; talking again resumes it (zone progress is preserved)
  mission = null; phase = 'roam';
  refreshMarkers();
  toast('Choose Resume World from the main menu to continue a saved story.');
}
function startFree(id) {
  if (!FREE_DEFS.some(d => d.id === id)) return;
  window.FirstYard?.stop();
  closeModeSel();
  abandonStoryMission();
  Checkpoint.pause();
  // Flush the story path before clearing the shared work zones. Never
  // schedule a repaint that could cover a player's first few metres.
  BlowerMotion.clear();
  if (id === 'roam' || id === 'christmas' || seasonName === 'winter' || seasonName === 'sunrise') springLawns();
  else zoneLeaf.surface.reset();
  if (freeMode && mission) { outlines[mission.outline].visible = false; mission = null; }
  freeMode = autoMode = autoUnlocked = false;
  phase = 'roam';
  dockMarker.visible = false;
  $('autoBtn').textContent = 'Auto route';
  $('autoBtn').classList.add('hidden');
  $('wxChip').classList.add('hidden');
  snowDeadline.active = false; $('dlChip').classList.add('hidden');
  if (id === 'christmas') {
    startChristmas();
    teleportTo([DOCK.x,DOCK.z,Math.PI]);
    Object.assign(flight.to,{yaw:.59,pitch:.27,dist:11.2});
    showChristmasCard();
    return;
  }
  if (id === 'roam') {
    setModule('mower');
    phase = 'roam'; // fix: when switching from free work (freeMode) to roam, abandonStoryMission returns early without resetting phase, causing environment events to be suppressed by phase!==roam
    setSeason('summer', 2); setWeather('none');
    teleportTo(FREE_START.roam);
    setMissionCard('Maple Hollow', 'Free Roam', 'Press <b>M</b> to survey · <b>P</b> for photos · ☰ Modes (top-right) to switch anytime', false);
    toast('🛰 Free Roam · do whatever you like');
    return;
  }
  // The three work missions start without dialogue.
  const m = MISSIONS.find(x => x.id === id);
  freeMode = true;
  mission = m; phase = 'work';
  m.zone.reset();
  if (m.season !== seasonName) setSeason(m.season, 2.2);
  if (m.season === 'autumn') { setWeather('leaf'); scatterLeaves(); }
  else if (m.season === 'winter') { setWeather('snow'); snowOverZone(); snowLawns(); }
  else setWeather('none');
  setModule(m.module);
  autoUnlocked = true; autoMode = false; lastMilestone = 0; $('autoBtn').classList.remove('hidden');
  outlines[m.outline].visible = true;
  teleportTo(FREE_START[id]);
  $('wxChip').classList.remove('hidden'); $('wxVal').textContent = m.wx;
  setMissionCard('Seasonal job', m.title, 'Drive through the marked area or select <b>Auto route</b>.', true);
  updateAreaHud();
  toast(`${FREE_DEFS.find(d => d.id === id).icon} Free mode started · auto-swapped to ${MODULE_INFO[m.module].label}`);
}
function teleportTo([x, z, h], faceDestination=false) {
  clearWorldKeys();
  joyEnd();
  focusWorld();
  window.FirstYard?.stop();
  Dock.cancel();
  if (earthMode) toggleEarth();
  robotState.x = x; robotState.z = z; robotState.heading = h; robotState.speed = 0;
  const view = driveView();
  if (following || faceDestination) view.yaw = Math.PI - h;
  if (faceDestination) {
    view.dist = clamp(8.4 / Math.min(1,camera.aspect*1.38),8.4,12.3);
    view.pitch = .24;
  }
  flyTo(view, 1.6);
  if (phase === 'roam' || phase === 'done-all') flight.visit = true;
}
$('modeBtn').addEventListener('click', openModeSel);
$('modeClose').addEventListener('click', closeModeSel);
$('modeGrid').addEventListener('click', e => {
  const card = e.target.closest('.modeCard');
  if (card) startFree(card.dataset.mode);
});

/* ---------- v2.4 demo side-quest zones + garden crew ---------- */
const gusDemoZone = new WorkZone({
  mowable: true,
  minX: -290, maxX: -274, minZ: -100, maxZ: -84, res: 128,
  maskFn: () => true,
  drawBase: paintGrass
});
const priyaDemoZone = new WorkZone({
  mowable: true,
  minX: 16, maxX: 32, minZ: -52, maxZ: -36, res: 128,
  maskFn: () => true,
  drawBase: paintGrass
});
const gusDemoOutline = zoneOutline(gusDemoZone);
const priyaDemoOutline = zoneOutline(priyaDemoZone);
const quest = { gus: 'idle', priya: 'idle' };
/* Garden crew */
const crewWorkers = [person({ shirt: 0x2f9e4f, pants: 0x3a3f46, skin: 0xd9a678, hair: 0x2a2420 }),
                     person({ shirt: 0x2f9e4f, pants: 0x3a3f46, skin: 0x8a5a3c, hair: 0x1a1512 })];
crewWorkers.forEach(w => { w.visible = false; world.add(w); });
const crew = { st: 'idle', t: 0, noShowUntil: 0, cd: 0, day: 0, workStart: 0 };
function tickCrew(dt) {
  const TM = window.TIME;
  if (crew.st === 'idle') {
    if (mission || phase !== 'roam' || seasonName === 'winter') return;
    if (!TM) {                                    // no time system attached: keep the old random trigger to avoid regression
      crew.cd -= dt;
      if (crew.cd > 0) return;
      crew.cd = 90;
      if (Math.random() < 0.7) return;
    } else {
      if (crew.day === TM.day) return;            // at most one shift per day
      const m = TM.minutes;
      if (m < 570 || m > 640) return;             // 9:30 arrival window (past 10:40, no-show for the day)
      crew.day = TM.day;
      if (Math.random() < 0.25) {                 // no-show story variant
        toast('📋 The garden crew is helping out across town today.', 4500);
        return;
      }
    }
    crew.st = 'arrive'; crew.t = 0;
    crewTruck.visible = true;
    crewTruck.position.set(176, 0, -4);
    crewTruck.rotation.y = Math.PI;
    toast('🚛 The garden crew arrives at Priya’s house.');
    return;
  }
  crew.t += dt;
  const nowM = TM ? TM.minutes : 585 + crew.t * 6;      // approximate minute advance when TIME is absent
  if (crew.st === 'arrive') {
    crewTruck.position.x -= dt * 15;
    if (crewTruck.position.x <= 64) {
      crew.st = 'unload'; crew.t = 0; crew.workStart = nowM;
      crewWorkers.forEach((w, i) => { w.visible = true; w.position.set(62 + i * 3, 0, -12 - i * 2); });
      sfx('swap');
      toast('🧰 The crew is getting ready to work in the garden.');
    }
  } else if (crew.st === 'unload') {                     // unload gear ~15 game minutes
    crewWorkers.forEach((w, i) => {
      w.position.set(62 + i * 3 + Math.sin(crew.t * 1.5 + i) * 1.2, 0, -12 - i * 2 + Math.cos(crew.t * 1.2 + i) * 1.2);
      w.rotation.y = Math.sin(crew.t + i) * 0.8;
    });
    if (nowM >= crew.workStart + 15 || nowM < crew.workStart) crew.st = 'work';
  } else if (crew.st === 'work') {                        // 9:45–10:45 advance steadily across 4 lanes
    const p = clamp((nowM - 585) / 60, 0, 1);
    crewWorkers.forEach((w, i) => {
      const lane = Math.min(3, Math.floor(p * 4));
      const u = (p * 4) % 1;
      const dir = lane % 2 ? -1 : 1;
      const x = dir > 0 ? 24 + u * 56 : 80 - u * 56;
      w.position.set(x + (i ? -3 : 3), 0, -22 - lane * 7 - i * 2);
      w.rotation.y = dir > 0 ? 0.6 : 2.5;
    });
    if (nowM >= 645 || nowM < 570) {                      // 10:45 pack up (fallback across day boundary)
      crew.st = 'leave'; crew.t = 0;
      crewWorkers.forEach(w => w.visible = false);
      toast('📋 The crew packs up at Priya’s garden.', 4200);
    }
  } else if (crew.st === 'leave') {
    crewTruck.position.x += dt * 16;
    if (crewTruck.position.x > 176) { crewTruck.visible = false; crew.st = 'idle'; crew.cd = 240; }
  }
}
// Time, story and wildlife modules share this state. No patrols in this edition.
const nw = window.nw = Object.freeze({ phase: 'off', active: false });

/* Porch bin */
const trashcan = new THREE.Group();
(function buildTrash() {
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 1.1, 10), stdMat(0x3f6d4e, { roughness: 0.7 }));
  body.position.y = 0.55; body.castShadow = true; trashcan.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 10), stdMat(0x355942));
  lid.position.y = 1.12; trashcan.add(lid);
  trashcan.position.set(84, groundH(84, 30), 30);
  world.add(trashcan);
})();
/* delivery van + courier + parcel */
const van = new THREE.Group();
(function buildVan() {
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 1.9), stdMat(0x8a5f3c, { roughness: 0.6 }));
  body.position.y = 1.35; body.castShadow = true; van.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 1.85), stdMat(0x7a5233, { roughness: 0.5 }));
  cab.position.set(2.5, 1.05, 0); van.add(cab);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 1.5), stdMat(0x9fc4d8, { roughness: 0.2 }));
  ws.position.set(3.1, 1.35, 0); van.add(ws);
  for (const [wx, wz] of [[-1.4, 1], [1.4, 1], [-1.4, -1], [1.4, -1], [2.6, 1], [2.6, -1]]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), stdMat(0x23262a));
    wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.42, wz); van.add(wh);
  }
  van.visible = false;
  world.add(van);
})();
const courier = person({ shirt: 0x6a4a8c, pants: 0x3a3f46, skin: 0xc98a5e, hair: 0x2a2420 });
courier.visible = false; world.add(courier);
const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), stdMat(0xb08956, { roughness: 0.8 }));
parcel.castShadow = true; parcel.visible = false; world.add(parcel);

/* ---------- Neighborhood events ---------- */
const evState = { cd: {}, idleT: 0 };
function evSeen(id) { return save.events.includes(id); }
function evMark(id) { if (!evSeen(id)) { save.events.push(id); persist(); } }

/* The village herd also appears during the Henderson mowing job. */
const deerGroup = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const d = Critters.create('deer');
  d.position.set((i - 1) * 2.2, 0, (i - 1) * 1.4);
  if (i === 2) d.scale.setScalar(.7);
  deerGroup.add(d);
}
deerGroup.visible = false;
world.add(deerGroup);
let deerT = -1, deerDir = 1;
/* delivery event timeline */
const dlv = { st: 'idle', t: 0 };
function tickDelivery(dt) {
  if (dlv.st === 'idle') {
    if (!evSeen('delivery1') && save.stats.missions >= 1 && !mission && phase === 'roam' && seasonName !== 'winter' && (!window.TIME || (TIME.hour >= 10 && TIME.hour < 17)) && Math.random() < 0.002) {
      dlv.st = 'arrive'; dlv.t = 0;
      van.visible = true;
      van.position.set(-330, 0, -4);
      van.rotation.y = 0;
      toast('🚚 A delivery truck pulls into Maple Hollow Lane…');
    }
    return;
  }
  dlv.t += dt;
  if (dlv.st === 'arrive') {
    van.position.x += dt * 14;
    if (van.position.x >= 66) {
      dlv.st = 'walk'; dlv.t = 0;
      courier.visible = true;
      courier.position.set(58, 0, 2);
      parcel.visible = true;
      if (typeof appearPop === 'function') { appearPop(courier); appearPop(parcel); } // gets out of the van; appears via pop-in, not out of thin air
    }
  } else if (dlv.st === 'walk') {
    const p = Math.min(1, dlv.t / 4);
    courier.position.set(lerp(58, 58, p), 0, lerp(2, 37, p));
    courier.rotation.y = -Math.PI / 2;
    parcel.position.set(courier.position.x + 0.3, 1.1, courier.position.z + 0.3);
    if (p >= 1) {
      dlv.st = 'drop'; dlv.t = 0;
      parcel.position.set(59, 0.2, 38);
      toast('📦 The courier leaves a holiday parcel on the porch.', 4200);
      unlock('delivery');
      evMark('delivery1');
    }
  } else if (dlv.st === 'drop') {
    // the courier notices the robot watching and waves
    const d = Math.hypot(robotState.x - courier.position.x, robotState.z - courier.position.z);
    const arm = courier.userData.parts.waveArm;
    if (arm) arm.rotation.z = d < 14 ? Math.PI * 0.8 + Math.sin(perfNow * 0.007) * 0.3 : 0.08;
    if (dlv.t > 3.5) { dlv.st = 'leave'; dlv.t = 0; courier.rotation.y = Math.PI / 2; }
  } else if (dlv.st === 'leave') {
    const p = Math.min(1, dlv.t / 3.5);
    courier.position.z = lerp(36, 2, p);
    if (p >= 1) {
      courier.visible = false;
      van.position.x += dt * 16;
      if (van.position.x > 176) { van.visible = false; dlv.st = 'done'; }
    }
  }
}
let gusQuipCd = 0;
function tickEvents(dt, t) {
  tickDelivery(dt);
  tickCrew(dt);
  // Gus shouts across the yard (chatterbox passive skill)
  gusQuipCd -= dt;
  if (gusQuipCd <= 0 && !uiLock) {
    const gp = gusAnchor();
    if (Math.hypot(robotState.x - gp[0], robotState.z - gp[1]) < 15) {
      gusQuipCd = 35;
      toast('🧓 GUS:' + GUS_QUIPS[(Math.random() * GUS_QUIPS.length) | 0]);
    }
  }
  // E1 deer herd watches (summer mowing 25%-75%)
  if (!evSeen('deer') && mission && mission.id === 'mow' && phase === 'work') {
    const p = mission.zone.pct();
    const hr = window.TIME ? TIME.hour : 7;
    const wild = (hr >= 5 && hr < 9) || (hr >= 17 && hr < 21);   // wildlife is active at dawn and dusk
    if (p > 0.25 && p < 0.8 && deerT < 0 && (wild || p > 0.6 || Math.random() < 0.004)) {
      deerT = 0;
      deerGroup.rotation.y = 0;
      deerGroup.position.set(robotState.x + 16, 0, clamp(robotState.z + 10, 40, 105));
      deerGroup.position.y = groundH(deerGroup.position.x, deerGroup.position.z);
      deerGroup.visible = true;
      window.JUICE && JUICE.dex && JUICE.dex('animal', 'deer'); // v3.2 dex
      toast('🦌 A herd of deer stops to watch ' + ROBOT_NAME + ' at work…');
    }
  }
  if (deerT >= 0) {
    if (deerT <= 8) deerDir = deerGroup.position.x < robotState.x ? -1 : 1;
    deerT += dt;
    deerGroup.children.forEach((d, i) => {
      const x = deerGroup.position.x + d.position.x, z = deerGroup.position.z + d.position.z;
      d.position.y = groundH(x, z) - deerGroup.position.y;
      d.rotation.y = deerT > 8 ? deerDir * Math.PI / 2 : Math.atan2(robotState.x - x, robotState.z - z);
      Critters.animate(d, t + i, deerT > 8 ? 3.5 : 0);
    });
    if (deerT > 8 && deerT < 14) deerGroup.position.x += deerDir * dt * 3.5;
    if (deerT >= 14) {
      deerGroup.visible = false; deerT = -999;
      evMark('deer'); unlock('deer');
    }
  }
  // E18 anti-freeze routine (winter idle)
  if ((seasonName === 'winter') && Math.abs(robotState.speed) < 0.3 && !uiLock && phase !== 'intro' && Math.hypot(robotState.x - DOCK.x, robotState.z - DOCK.z) > 8) {
    evState.idleT += dt;
    if (evState.idleT > 18 && (evState.cd.e18 || 0) < t) {
      evState.cd.e18 = t + 90;
      const m = moduleMeshes[robotState.module];
      const s0 = m.scale.x;
      let wig = 0;
      const iv = setInterval(() => {
        wig += 0.14;
        m.rotation.z = Math.sin(wig * 9) * 0.12;
        if (wig > 1.4) { clearInterval(iv); m.rotation.z = 0; }
      }, 33);
      toast(`🧊 ${ROBOT_NAME} shakes off the frost.`);
      if (!evSeen('e18')) { evMark('e18'); }
    }
  } else evState.idleT = 0;
  // snow mission deadline countdown
  if (snowDeadline.active && mission && mission.id === 'snow') {
    snowDeadline.left -= dt;
    const mm = Math.max(0, Math.floor(snowDeadline.left / 60)), ss = Math.max(0, Math.floor(snowDeadline.left % 60));
    $('dlVal').textContent = mm + ':' + String(ss).padStart(2, '0');
    if (snowDeadline.left <= 60 && !snowDeadline.warn60) { snowDeadline.warn60 = true; toast('⏰ One minute until sunrise!'); }
    if (snowDeadline.left <= 0 && !snowDeadline.missed) {
      snowDeadline.missed = true;
      toast('🌅 Sunrise! You can still finish the driveway at your own pace.', 5200);
    }
  }
  // E15 good neighbor (after the winter mission, near the neighbor's doorway across the street)
  if (!evSeen('e15') && save.stats.missions >= 3 && robotState.module === 'snow' && Math.hypot(robotState.x + 60, robotState.z + 8) < 5) {
    evMark('e15'); unlock('goodNbr');
    toast('🏠 The path across the street is clear too.', 4600);
  }
}
/* ---------- v2.0 photo mode ---------- */
let photoMode = false;
function togglePhoto() {
  if (phase === 'intro' || dlgQueue) return;
  photoMode = !photoMode;
  uiLock = photoMode;
  $('hud').style.visibility = photoMode ? 'hidden' : 'visible';
  $('photoOv').classList.toggle('hidden', !photoMode);
  if (photoMode) toast('');
}
function takeSnap() {
  CloudSky.draw(camera);
  const src = renderer.domElement;
  const c = document.createElement('canvas');
  c.width = 1600; c.height = 900;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 1600, 900);
  // watermark bar
  ctx.fillStyle = 'rgba(13,17,10,0.72)';
  ctx.fillRect(0, 900 - 64, 1600, 64);
  ctx.fillStyle = '#FFD34D';
  ctx.font = '700 26px "Avenir Next Condensed","Arial Narrow",sans-serif';
  ctx.fillText('MAPLE HOLLOW', 28, 900 - 25);
  ctx.fillStyle = '#F4F1E4';
  ctx.font = '600 20px "Avenir Next Condensed","Arial Narrow",sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('PIP  /  CHRISTMAS EDITION', 1568, 875);
  ctx.textAlign = 'left';
  const url = c.toDataURL('image/png');
  $('snapImg').src = url;
  $('snapSave').href = url;
  $('snapResult').classList.remove('hidden');
  unlock('shutter');
}
$('photoBtn').addEventListener('click', togglePhoto);
$('photoExit').addEventListener('click', togglePhoto);
$('snapBtn').addEventListener('click', takeSnap);
$('snapClose').addEventListener('click', () => $('snapResult').classList.add('hidden'));

/* ---------- UI wiring ---------- */
$('tsBtn').addEventListener('click', () => {
  TIME_SCALE = TIME_SCALE === 8 ? 1 : 8;
  $('tsBtn').textContent = TIME_SCALE === 8 ? '⏱ 8×' : '🐢 1×';
  toast(TIME_SCALE === 8 ? 'Game speed · 8×' : 'Game speed · 1×');
});
function startChristmas(){
  if(!SNOWY[seasonName])Neighbors.visitChristmas();
  setModule('snow');
  // Land in the finished winter scene, even on a reduced-motion flight.
  setSeason('winter',.01);
  tickSeason(.02);
  snowLawns();
  snowOverZone();
  homeSnow.reset();
  homeSnow.completed=false;
  homeSnow.surface.reset(true);
  setWeather('snow');
}
function launchGame() {
  if (!Yard.leave()) return;
  $('verTag').textContent = ROBOT_NAME + ' · ' + GAME_VERSION;
  if (robot.userData.setPlateName) robot.userData.setPlateName(ROBOT_NAME);
  initAudio();
  $('intro').style.transition = 'opacity .8s';
  $('intro').style.opacity = 0;
  $('intro').style.pointerEvents = 'none';
  setTimeout(() => $('intro').classList.add('hidden'), 850);
  document.body.classList.add('flying');
  // The first checkpoint belongs to the playable world. Waiting at the
  // parcel (including closing this tab) must not create a Resume World save.
  const firstDelivery = FirstYard.prepare();
  const saved = Checkpoint.arrival();
  if (!saved || save.story?.season==='winter') startChristmas();
  const {x,z,heading} = saved || robotState;
  const target = new THREE.Vector3(x, LanternPier.surface(x,z)+.85, z);
  function enterWorld() {
    $('hud').classList.remove('hidden');
    if (Checkpoint.restore()) return;
    beginGame();
    if (!firstDelivery) speak('Ready to work');
  }
  flyTo({ target, yaw:saved ? Math.PI-heading : camera.aspect<.8 ? .92 : .59, pitch:firstDelivery ? .32 : .27,
    dist:firstDelivery ? FirstYard.parcelDistance() : 11.2 }, 3.2, () => {
    if (firstDelivery) FirstYard.invite(enterWorld);
    else if(!FirstYard.resume(enterWorld))enterWorld();
  });
}
$('startBtn').addEventListener('click', launchGame);
$('earthBtn').addEventListener('click', toggleEarth);
$('map2d').addEventListener('click', () => chooseSurveyView(true));
$('map3d').addEventListener('click', () => chooseSurveyView(false));
$('mapStart').addEventListener('click', () => {
  const start = canStartSurveyAuto();
  toggleEarth();
  if (start && !earthMode) toggleAuto();
});
setInterval(() => {
  if (!earthMode) return;
  const z = mission ? mission.zone : FirstYard.zone();
  $('mapWorkLabel').textContent = z===zoneMow ? 'Mowed' : 'Cleared';
  const total = Math.round(z.total * 4), done = Math.round(z.done * 4);
  $('mapArea').textContent = total.toLocaleString('en-US') + ' m²';
  $('mapMowed').textContent = done.toLocaleString('en-US') + ' m²';
  $('mapPct').textContent = Math.round(z.pct() * 100) + '%';
}, 600);
$('autoBtn').addEventListener('click', toggleAuto);
$('sndBtn').addEventListener('click', () => {
  sndOn = !sndOn;
  if (sndOn) initAudio();
  $('sndBtn').textContent = sndOn ? '♪ Sound' : '✕ Mute';
});
addEventListener('pointerdown', () => initAudio(), { once: true });

const GAME_VERSION = "Community · 1.0";
window.__ver = GAME_VERSION;
document.getElementById('verTag').textContent = ROBOT_NAME + ' · ' + GAME_VERSION;
/* ---------- main loop ---------- */
let lastT = performance.now();
let pausedShot = '';
$('neighborDialog').addEventListener('close', () => { pausedShot = ''; });
function frame(dt, now, render = true, realDt = dt) {
  perfNow = now;
  const t = now * 0.001;
  if (window.FirstYard?.frame(realDt,t,render)) return;
  if (phase === 'intro' && window.Yard && Yard.render(dt, t, render)) return;
  if (document.querySelector('dialog[open]')) {
    const dialog = $('neighborDialog');
    const shot = [dialog.dataset.speaker,innerWidth,innerHeight,dialog.offsetHeight].join('/');
    if (render && dialog.open && dialog.dataset.speaker && (!REDUCED || pausedShot !== shot)) {
      People.tick(dt,t);
      Town.conversation();
      pausedShot = shot;
    }
    return;
  }
  if (interactQueued) { interactQueued = false; if (phase !== 'intro') handleInteract(); }
  tickSeason(dt);
  tickRobot(dt);
  /* integration hooks (global contract): time/life modules are called behind guards, dt=real seconds; frame is the only tick channel, no duplicate calls */
  window.tickTime && tickTime(dt);
  window.tickLife && tickLife(dt);
  window.Neighbors?.tick(dt, t);
  HolidayLife.tick(dt,t);
  window.tickJuice && tickJuice(dt);
  tickAmbient(dt, t);
  tickEvents(dt, t);
  Village.wildlife(dt,t);
  { const bv = Math.round(bat.v);
    const el = $('batVal');
    if (el.textContent !== bv + '%') { el.textContent = bv + '%'; el.style.color = bv <= 20 ? 'var(--bad)' : bv <= 45 ? 'var(--acc-hi)' : ''; } }
  tickWeather(dt);
  tickBurst(dt);
  BlowerMotion.tick(dt);
  if (zoneLeaf.surface.leaves) {
    zoneLeaf.surface.leaves.visible = !!zoneLeaf.surface.cover && seasonName==='autumn' &&
      Math.abs(robotState.x+102)<93 && Math.abs(robotState.z-39)<80 && cam.dist<105;
  }
  tickDialogue(dt);
  tickCamera(dt);
  Checkpoint.tick(dt);
  if (render) {
    updateShortcut();
    window.FirstYard?.tick();
    window.Village?.frame(camera, t);
    window.Town?.frame(t);
  }
  if (render && !Town.conversation()) CloudSky.draw(camera);
}
function loop(now) {
  requestAnimationFrame(loop);
  // Cap long physics steps after a pause.
  const elapsed = Math.max(0, (now - lastT) / 1000);
  lastT = now;
  frame(Math.min(elapsed, .05), now, true, elapsed);
}
requestAnimationFrame(loop);
/* intro camera boot position */
camTarget.set(-245, 0, -80);
cam.yaw = cam.tYaw = .6;
cam.pitch = cam.tPitch = .36;
cam.dist = cam.tDist = 550;
