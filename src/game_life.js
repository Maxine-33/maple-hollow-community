'use strict';
/* Resident schedules and dynamic dialogue. */
(function () {
  if (window.__lifeLoaded) return; window.__lifeLoaded = true;

  const LIFE = window.LIFE = {
    ok: false, err: null, inited: false,
    npcs: {},                                   // per-NPC runtime state (readable for testing/debugging)
    opt: { detailR: 150, farTick: 0.5, walkSpeed: 1.2, socialR: 4.2, busEnabled: true, firefliesEnabled: true },
    time: { day: 1, minutes: 8 * 60, scale: 10 }, // fallback fake clock: 1 real second = scale game minutes (only when TIME is absent)
    social: { count: 0, pairCd: {} },
    // Night patrol and the snow mission can override daylight without changing the clock.
    porchDark: () => (typeof nw !== 'undefined' && nw.phase !== 'off') ||
      (typeof sun !== 'undefined' && sun.intensity < .51),
    spawn: {},                                  // spawn-point snapshot (captured at parse time, to avoid the old ambient rewrite)
    world3: false
  };

  /* ================= Small helpers (zero per-frame allocation) ================= */
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lerpAngle = (a, b, k) => a + wrapA(b - a) * (k > 1 ? 1 : k);
  const chLen = s => { let n = 0; for (const _ of s) n++; return n; };
  const hyp = Math.hypot;
  function segHitRect(x1, z1, x2, z2, r) {
    if (Math.max(x1, x2) < r.x0 || Math.min(x1, x2) > r.x1 || Math.max(z1, z2) < r.z0 || Math.min(z1, z2) > r.z1) return false;
    const n = Math.ceil(hyp(x2 - x1, z2 - z1) / 1.5) + 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
    }
    return false;
  }
  /* When a straight path hits a house rectangle, route around the corner (1-2 waypoints) */
  function routeTo(fx, fz, tx, tz, hr) {
    const pts = [];
    if (hr && segHitRect(fx, fz, tx, tz, hr)) {
      const cs = [[hr.x0 - 0.4, hr.z0 - 0.4], [hr.x1 + 0.4, hr.z0 - 0.4], [hr.x1 + 0.4, hr.z1 + 0.4], [hr.x0 - 0.4, hr.z1 + 0.4]];
      let best = null, bl = 1e9;
      for (const c of cs) {
        if (!segHitRect(fx, fz, c[0], c[1], hr) && !segHitRect(c[0], c[1], tx, tz, hr)) {
          const L = hyp(c[0] - fx, c[1] - fz) + hyp(tx - c[0], tz - c[1]);
          if (L < bl) { bl = L; best = c; }
        }
      }
      if (best) pts.push([best[0], best[1]]);
      else {
        for (let i = 0; i < 4; i++) {
          const a = cs[i], b = cs[(i + 1) % 4];
          if (!segHitRect(fx, fz, a[0], a[1], hr) && !segHitRect(a[0], a[1], b[0], b[1], hr) && !segHitRect(b[0], b[1], tx, tz, hr)) { pts.push([a[0], a[1]], [b[0], b[1]]); break; }
        }
      }
    }
    pts.push([tx, tz]);
    return pts;
  }
  const pick = arr => arr[(Math.random() * arr.length) | 0];

  /* ================= Time (TIME contract + fallback) ================= */
  function T() {
    const t = window.TIME;
    if (t && typeof t.minutes === 'number') return t;
    return LIFE.time; // fake clock
  }
  function hourNow() { const t = T(); return (t.minutes % 1440) / 60; }
  function dayNow() { return T().day || 1; }
  function worldScale() { const t = T(); return t.worldScale || (t === LIFE.time ? LIFE.time.scale : 1); }
  function curSeason() {
    const t = window.TIME;
    if (t && t.season) return t.season === 'sunrise' ? 'winter' : t.season;
    const s = (typeof seasonName !== 'undefined') ? seasonName : 'summer';
    return s === 'sunrise' ? 'winter' : s;
  }
  function inWin(h, f, t) { return f < t ? (h >= f && h < t) : (h >= f || h < t); }
  /* Scale NPC walk speed up moderately with the world clock (so they aren't perpetually in transit at high time-scales) */
  function speedBoost(cap) { const b = worldScale(); return Math.min(cap || 4, Math.max(1, b)); }

  /* ================= Waypoints (WORLD contract + v2 fallback) ================= */
  let WP = null, HR = null; // HR[k] = house avoidance rectangle {x0,x1,z0,z1}
  function lotWp(lot, key, fb) { return (lot && lot[key]) ? [lot[key][0], lot[key][1]] : fb; }
  function buildWaypoints() {
    const W = window.WORLD;
    if (W && W.lots) {
      LIFE.world3 = true;
      const L = W.lots;
      const houseHR = h => h ? { x0: h.x - h.w / 2 - 1.6, x1: h.x + h.w / 2 + 1.6, z0: h.z - h.d / 2 - 1.6, z1: h.z + h.d / 2 + 1.6 } : null;
      HR = {
        henderson: houseHR(L.henderson && L.henderson.house), dave: houseHR(L.dave && L.dave.house),
        margaret: houseHR(L.margaret && L.margaret.house), gus: houseHR(L.gus && L.gus.house),
        priya: houseHR(L.priya && L.priya.house), pat: null
      };
      const marDrive = (W.marDrive && W.marDrive.pts) ? W.marDrive.pts.slice().reverse() : [[-124, -92], [-116, -78], [-96, -58], [-76, -38], [-70, -12]];
      WP = {
        henderson: {
          home: [52, 26], porch: lotWp(L.henderson, 'porch', [58, 37]), door: lotWp(L.henderson, 'door', [58, 38.5]),
          mailbox: lotWp(L.henderson, 'mailbox', [58, 7]), flower: [40, 38], soccer: [27, 27], garage: [78, 31],
          jog: [[8, 20], [100, 22], [112, 80], [60, 90], [10, 80]],
          yardwalk: [[30, 60], [80, 64], [90, 86], [40, 78]]
        },
        dave: {
          home: [-88, 24], porch: lotWp(L.dave, 'porch', [-94, 45.5]), door: lotWp(L.dave, 'door', [-94, 46.5]),
          mailbox: lotWp(L.dave, 'mailbox', [-84, 7]), antenna: [-103, 50], rake: [-120, 40], pumpkin: [-87, 43],
          walk: [[-150, 30], [-45, 35], [-55, 100], [-150, 95]]
        },
        margaret: {
          home: [-114, -90], porch: lotWp(L.margaret, 'porch', [-114, -92]), door: lotWp(L.margaret, 'door', [-115, -93]),
          mailbox: lotWp(L.margaret, 'mailbox', [-70, -7]), flower: [-110, -86],
          driveOut: marDrive, stroll: [[-122, -78], [-104, -72], [-98, -88], [-108, -82]]
        },
        gus: {
          home: [-296, -64], porch: lotWp(L.gus, 'porch', [-298, -54]), door: lotWp(L.gus, 'door', [-300, -54]),
          mailbox: lotWp(L.gus, 'mailbox', [-236, -52]), shed: [-255, -40], fence: [-236, -70],
          blower: [-294, -48], rakeSpot: [-280, -70], park: [-262, -100],
          rows: { z: [-70, -82, -94, -106], x0: -336, x1: -244 }
        },
        priya: {
          home: [54, -44], porch: lotWp(L.priya, 'porch', [58, -49]), door: lotWp(L.priya, 'door', [57, -49.4]),
          mailbox: lotWp(L.priya, 'mailbox', [62, -7]), pace: [[50, -46], [64, -46]],
          crew: [[20, -24], [96, -24], [96, -46], [20, -46]], stroll: [[30, -30], [80, -28], [90, -60]]
        },
        pat: {
          home: [150, -6], corner: [150, -6], roadEnd: [176, 0],
          roadWalk: [[160, 2.8], [-330, 2.8]],
          inspect: [[58, 4], [62, -4], [-70, -4], [-84, 4], [-230, -4]]
        },
        busStop: [64.5, -2.5], busX0: -338, busX1: 176, busZ: -2.5,
        fireflies: [258, -176]
      };
    } else {
      LIFE.world3 = false;
      HR = { // v2 houses (center / half-width, half-depth, incl. 1.6m margin)
        henderson: { x0: 34 - 10.1, x1: 34 + 10.1, z0: 46 - 8.1, z1: 46 + 8.1 },
        dave: { x0: -96 - 9.1, x1: -96 + 9.1, z0: 54 - 7.1, z1: 54 + 7.1 },
        margaret: { x0: -48 - 8.1, x1: -48 + 8.1, z0: -76 - 6.6, z1: -76 + 6.6 },
        gus: { x0: -108 - 8.6, x1: -108 + 8.6, z0: -40 - 6.6, z1: -40 + 6.6 },
        priya: { x0: 22 - 9.1, x1: 22 + 9.1, z0: -52 - 7.1, z1: -52 + 7.1 },
        pat: null
      };
      WP = {
        henderson: {
          home: [24, 28], porch: [30, 54.6], door: [34, 54.4], mailbox: [34, 2.2],
          flower: [18, 40], soccer: [13, 29], garage: [34, 36.5],
          jog: [[8, 20], [52, 22], [58, 84], [30, 100], [-16, 90], [-18, 44]],
          yardwalk: [[10, 64], [44, 70], [52, 92], [20, 96]]
        },
        dave: {
          home: [-88, 26], porch: [-93, 61], door: [-96, 60.6], mailbox: [-79.5, 2.2],
          antenna: [-105.5, 57], rake: [-112, 40], pumpkin: [-90, 44],
          walk: [[-120, 32], [-66, 36], [-70, 72], [-124, 70]]
        },
        margaret: {
          home: [-42.5, -68], porch: [-51, -69.4], door: [-48, -70.1], mailbox: [-48, -2.2],
          flower: [-42, -64], driveOut: [[-48, -60], [-48, -8]],
          stroll: [[-42, -62], [-38, -48], [-50, -44], [-56, -60]]
        },
        gus: {
          home: [-104, -44], porch: [-102, -33.2], door: [-108, -33.3], mailbox: [-108, -2.2],
          shed: [-125, -24.5], fence: [-88, -42], blower: [-100, -12], rakeSpot: [-116, -30], park: [-112, -46],
          rows: { z: [-30, -38, -46, -54], x0: -132, x1: -92 }
        },
        priya: {
          home: [18, -44], porch: [25, -45.2], door: [22, -45.7], mailbox: [22, -2.2],
          pace: [[15, -44], [29, -44]], crew: [[6, -38], [14, -60], [34, -60], [36, -38]],
          stroll: [[10, -30], [34, -28], [40, -56]]
        },
        pat: {
          home: [31, 0], corner: [31, 0], roadEnd: [148, 2.5],
          roadWalk: [[120, 2.8], [-120, 2.8]],
          inspect: [[34, -2.4], [22, -2.4], [-46, -2.4], [-79, 2.4], [-108, -2.4]]
        },
        busStop: [34, -2], busX0: -150, busX1: 150, busZ: -2,
        fireflies: [88, -72]
      };
    }
  }
  function wp(k, name) { // get waypoint; when missing, fall back to near the spawn point
    const t = WP[k] && WP[k][name];
    if (t) return t;
    const s = LIFE.spawn[k] || [0, 0];
    return [s[0] + 2, s[1] + 2];
  }

  /* ================= Schedule table (data-driven; optional season filter, first match wins) ================= */
  const SCHED = {
    henderson: [
      { f: 21.5, t: 6.2, type: 'indoor', label: 'Sleeping' },
      { f: 6.2, t: 7.2, type: 'route', path: 'jog', loop: true, speed: 2.6, label: 'Morning jog' },
      { f: 7.2, t: 8.6, type: 'at', place: 'porch', anim: 'coffee', label: 'Porch coffee' },
      { f: 8.6, t: 9.4, type: 'at', place: 'mailbox', anim: 'read', label: 'Mail & paper' },
      { f: 9.4, t: 10.8, type: 'at', place: 'flower', anim: 'water', label: 'Watering beds' },
      { f: 10.8, t: 11.8, type: 'route', path: 'yardwalk', loop: true, label: 'Yard stroll' },
      { f: 11.8, t: 13.2, type: 'indoor', label: 'Lunch' },
      { f: 13.2, t: 15.0, type: 'at', place: 'soccer', anim: 'kick', label: 'Soccer with kid' },
      { f: 15.0, t: 16.6, type: 'at', place: 'garage', anim: 'wrench', label: 'Tinkering in garage' },
      { f: 16.6, t: 18.0, type: 'at', place: 'porch', anim: 'drink', label: 'Porch drink' },
      { f: 18.0, t: 19.6, type: 'indoor', label: 'Dinner' },
      { f: 19.6, t: 21.5, type: 'indoor', label: 'Reading by the fire' }
    ],
    dave: [
      { f: 22.5, t: 7.4, type: 'indoor', label: 'Sleeping' },
      { f: 7.4, t: 8.8, type: 'at', place: 'porch', anim: 'laptop', label: 'Coding on the stoop' },
      { f: 8.8, t: 10.6, type: 'at', place: 'antenna', anim: 'wrench', label: 'Fiddling with antenna' },
      { f: 10.6, t: 12.0, type: 'route', path: 'walk', loop: true, carry: 'phone', label: 'Signal survey' },
      { f: 12.0, t: 13.2, type: 'indoor', label: 'Lunch' },
      { f: 13.2, t: 15.2, season: 'autumn', type: 'at', place: 'rake', anim: 'rake', label: 'Raking leaves' },
      { f: 13.2, t: 15.2, type: 'at', place: 'porch', anim: 'laptop', label: 'Editing a family video' },
      { f: 15.2, t: 16.4, season: 'autumn', type: 'at', place: 'pumpkin', anim: 'peer', label: 'Checking pumpkins' },
      { f: 15.2, t: 16.4, type: 'route', path: 'walk', loop: true, carry: 'phone', label: 'Mapping a bike trail' },
      { f: 16.4, t: 17.4, type: 'at', place: 'mailbox', anim: 'read', label: 'Getting mail' },
      { f: 17.4, t: 19.0, type: 'indoor', label: 'Dinner' },
      { f: 19.0, t: 19.5, type: 'at', place: 'antenna', anim: 'peer', label: 'Tuning the signal' },
      { f: 19.5, t: 22.5, type: 'indoor', label: 'Editing in the study' }
    ],
    margaret: [
      { f: 20.8, t: 7.6, type: 'indoor', label: 'Sleeping' },
      { f: 7.6, t: 8.6, type: 'at', place: 'porch', anim: 'rock', label: 'Rocking-chair morning' },
      { f: 8.6, t: 9.3, type: 'at', place: 'flower', anim: 'water', label: 'Watering flowers' },
      { f: 9.3, t: 12.6, type: 'at', place: 'mailbox', anim: 'read', via: 'driveOut', label: 'Slow walk for mail' },
      { f: 12.6, t: 14.6, type: 'indoor', label: 'Afternoon nap' },
      { f: 14.6, t: 16.0, type: 'at', place: 'porch', anim: 'knit', label: 'Knitting' },
      { f: 16.0, t: 17.1, type: 'route', path: 'stroll', loop: true, label: 'Slow yard walk' },
      { f: 17.1, t: 18.9, type: 'indoor', label: 'Dinner' },
      { f: 18.9, t: 20.8, type: 'indoor', label: 'Knitting by the fire' }
    ],
    gus: [
      { f: 21.2, t: 6.4, type: 'indoor', label: 'Sleeping' },
      { f: 6.4, t: 8.0, type: 'at', place: 'shed', anim: 'hammer', label: 'Puttering in the shed' },
      { f: 8.0, t: 11.0, season: 'summer', type: 'patrol', label: 'Riding the mower' },
      { f: 8.0, t: 11.0, season: 'autumn', type: 'at', place: 'rakeSpot', anim: 'rake', label: 'Raking into piles' },
      { f: 8.0, t: 11.0, season: 'winter', type: 'at', place: 'blower', anim: 'pull', label: 'Wrestling the snow blower' },
      { f: 8.0, t: 11.0, type: 'patrol', label: 'Riding the mower' },
      { f: 11.0, t: 12.1, type: 'at', place: 'fence', anim: 'peer', label: 'Peering over the fence' },
      { f: 12.1, t: 13.4, type: 'indoor', label: 'Lunch' },
      { f: 13.4, t: 15.3, season: 'summer', type: 'patrol', label: 'Afternoon rounds' },
      { f: 13.4, t: 15.3, type: 'at', place: 'shed', anim: 'hammer', label: 'Puttering in the shed' },
      { f: 15.3, t: 16.8, type: 'at', place: 'mowerSide', anim: 'wrench', label: 'Servicing his old rig' },
      { f: 16.8, t: 17.7, type: 'at', place: 'mailbox', anim: 'read', label: 'Cursing the bills' },
      { f: 17.7, t: 19.4, type: 'indoor', label: 'Dinner' },
      { f: 19.4, t: 21.2, type: 'indoor', label: 'Listening to the radio' }
    ],
    priya: [
      { f: 21.8, t: 6.8, type: 'indoor', label: 'Sleeping' },
      { f: 6.8, t: 8.3, type: 'route', path: 'pace', loop: true, carry: 'phone', label: 'Pacing on a call' },
      { f: 8.3, t: 9.0, type: 'at', place: 'mailbox', anim: 'read', label: 'Getting mail' },
      { f: 9.0, t: 12.4, type: 'indoor', label: 'Remote meeting' },
      { f: 12.4, t: 13.4, type: 'at', place: 'porch', anim: 'coffee', label: 'Coffee break' },
      { f: 13.4, t: 15.1, type: 'route', path: 'crew', loop: true, label: 'Inspecting the lawn' },
      { f: 15.1, t: 17.9, type: 'indoor', label: 'Afternoon meeting' },
      { f: 17.9, t: 19.1, type: 'route', path: 'stroll', loop: true, label: 'Evening walk' },
      { f: 19.1, t: 20.3, type: 'indoor', label: 'Evening call' },
      { f: 20.3, t: 21.8, type: 'indoor', label: 'Checking email' }
    ],
    pat: [
      { f: 19.2, t: 6.6, type: 'indoor', label: 'Heading home' }, // door=roadEnd, walks off the map's east exit
      { f: 6.6, t: 8.4, type: 'route', path: 'roadWalk', loop: true, dog: true, label: 'Morning dog walk' },
      { f: 8.4, t: 9.5, type: 'at', place: 'corner', anim: 'clipboard', label: 'On duty at the corner' },
      { f: 9.5, t: 11.4, type: 'route', path: 'inspect', loop: true, dwell: 6, label: 'Patrolling for violations' },
      { f: 11.4, t: 12.4, type: 'at', place: 'corner', anim: 'coffee', label: 'Curbside lunch' },
      { f: 12.4, t: 14.4, type: 'route', path: 'roadWalk', loop: true, label: 'Patrol' },
      { f: 14.4, t: 16.3, type: 'at', place: 'corner', anim: 'clipboard', label: 'Standing watch' },
      { f: 16.3, t: 17.5, type: 'route', path: 'inspect', loop: true, dwell: 6, label: 'Second patrol' },
      { f: 17.5, t: 19.2, type: 'route', path: 'roadWalk', loop: true, dog: true, label: 'Evening dog walk' }
    ]
  };
  const darkPorch = { type: 'indoor', label: 'At home' };
  function resolveEntry(k, h) {
    const list = SCHED[k];
    if (!list) return null;
    const s = curSeason();
    for (const e of list) {
      if (!inWin(h, e.f, e.t)) continue;
      if (e.season && e.season !== s) continue;
      if ((e.place === 'porch' || e.place === 'antenna') && LIFE.porchDark()) return darkPorch;
      return e;
    }
    return null;
  }

  /* ================= Spawn-point snapshot (captured immediately at parse time) ================= */
  try {
    if (typeof NPCS !== 'undefined') {
      for (const k of Object.keys(NPCS)) LIFE.spawn[k] = [NPCS[k].pos[0], NPCS[k].pos[2]];
    }
  } catch (e) { /* standalone */ }

  /* ================= Subtitle / speech-bubble sprite ================= */
  function makeTextSprite() {
    const c = document.createElement('canvas'); c.width = 320; c.height = 76;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(6.6, 1.57, 1); s.visible = false;
    s.userData.draw = txt => {
      ctx.clearRect(0, 0, 320, 76);
      ctx.fillStyle = 'rgba(20,24,18,0.82)';
      ctx.strokeStyle = 'rgba(255,211,77,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(4, 4, 312, 60, 14); else ctx.rect(4, 4, 312, 60);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(150, 63); ctx.lineTo(170, 63); ctx.lineTo(160, 75); ctx.closePath();
      ctx.fillStyle = 'rgba(20,24,18,0.82)'; ctx.fill();
      ctx.fillStyle = '#F4F1E4';
      ctx.font = '600 25px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt.slice(0, 16), 160, 35);
      tex.needsUpdate = true;
    };
    world.add(s);
    return s;
  }
  function makeChatIcon() {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.font = '78px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('💬', 48, 54);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(1.5, 1.5, 1); s.visible = false;
    world.add(s);
    return s;
  }

  /* ================= NPC runtime ================= */
  const FAR = 10000; // sentinel value for NPCS[k].pos while indoors (naturally disables interaction / e-stop / markers)
  function initNpc(k) {
    const n = NPCS[k];
    const mesh = n.mesh;
    const p = {
      key: k, n, mesh,
      x: n.pos[0], z: n.pos[2], heading: n.face || 0, tHeading: n.face || 0,
      legs: [], arms: [], armR: (mesh.userData.parts || {}).waveArm || null,
      wheelchair: false,
      cur: null, phase: 'idle', path: null, seg: 0, anim: null, carry: null,
      hidden: false, forced: false, talk: false, hold: null,
      walkPhase: 0, speedNow: 0, baseSpeed: (k === 'margaret') ? 0.6 : 1.2, boostCap: (k === 'margaret') ? 2 : 4,
      dwellT: 0, farT: 0, socialT: 0, socialWith: null,
      visited: [], _visSet: {}, pathLen: 0, stillMin: 0, maxStillMin: 0,
      bubble: null, chatIcon: null, bubbleT: 0,
      patrol: null, label: ''
    };
    // Authored shoulder and hip pivots are shared with story actors.
    p.legs = mesh.userData.parts.legs;
    p.arms = mesh.userData.parts.arms;
    p.wheelchair = !p.legs.length;
    // Remove the static collision circle at the spawn point (switch to dynamic collision)
    try {
      const s = LIFE.spawn[k];
      if (s && typeof colliders !== 'undefined') {
        for (let i = colliders.circles.length - 1; i >= 0; i--) {
          const c = colliders.circles[i];
          if (c.r === 0.9 && Math.abs(c.x - s[0]) < 0.01 && Math.abs(c.z - s[1]) < 0.01) { colliders.circles.splice(i, 1); break; }
        }
      }
      if (typeof dynCols !== 'undefined') {
        dynCols.push({ r: RESIDENT_RADIUS, walker:p, get: () => p.hidden ? null : [p.x, p.z] });
      }
    } catch (e) { /* ok */ }
    LIFE.npcs[k] = p;
    return p;
  }
  function markVisited(p, name) {
    if (!name || p._visSet[name]) return;
    p._visSet[name] = 1; p.visited.push(name);
  }
  function setPublicPos(p) { // sync NPCS[k].pos (interaction / e-stop / markers / call-out all read it)
    if (p.hidden) { p.n.pos[0] = FAR; p.n.pos[2] = FAR; }
    else { p.n.pos[0] = p.x; p.n.pos[2] = p.z; }
  }
  function hideNpc(p, hide) {
    p.hidden = hide;
    p.mesh.visible = !hide;
    setPublicPos(p);
  }

  /* ---------- Walking / heading / ground-snapping ---------- */
  function faceTo(p, tx, tz) { p.tHeading = Math.atan2(tx - p.x, tz - p.z); }
  // Driving is resolved before the neighborhood moves. Respect the same
  // vehicle footprint on this half of the frame, including a parked tool.
  function blockedByRig(x, z, dx, dz, radius) {
    if (typeof rigClearance !== 'function') return false;
    const span = hyp(dx, dz);
    const gap = rigClearance(x, z);
    if (gap >= radius + span + .08) return false;
    // Gus can cross several metres when moving to a new row. Check the
    // whole segment, but allow an actor already inside the gap to retreat.
    const steps = Math.ceil(span / .25);
    const limit = Math.min(radius + .08, gap);
    for (let i = 1; i <= steps; i++) {
      if (rigClearance(x + dx * i / steps, z + dz * i / steps) < limit - 1e-6) return true;
    }
    return false;
  }

  // Pick a short walk to the side, not along the mowing lane. Check the
  // whole walk so a neighbor near a fence or the goal can use the other side.
  function roomToPass(p) {
    const s=robotState, c=Math.cos(s.heading), sn=Math.sin(s.heading);
    const side=(p.x-s.x)*sn+(p.z-s.z)*c < 0 ? -1 : 1;
    const others=[];
    for(const d of dynCols) {
      if(d.walker===p)continue;
      const q=d.get();
      if(q && hyp(q[0]-p.x,q[1]-p.z)<4.2+d.r)others.push({x:q[0],z:q[1],r:d.r});
    }
    const obstacles=[...colliders.circles,...colliders.rects,...others].filter(o=>
      Math.abs(o.x-p.x)<4.2+(o.r??o.hw) && Math.abs(o.z-p.z)<4.2+(o.r??o.hz));
    function gap(o,x,z) {
      const u=Math.abs(o.x-x),v=Math.abs(o.z-z);
      return o.r!=null ? hyp(u,v)-o.r : Math.max(u-o.hw,v-o.hz);
    }
    // A scheduled walk can end against a post. Allow steps away from it.
    const limits=obstacles.map(o=>Math.min(.78,gap(o,p.x,p.z)));
    for(const length of [3,1.5])for(let k=0;k<16;k++) {
      const angle=s.heading+(k%2 ? 1 : -1)*Math.ceil(k/2)*Math.PI/8;
      const dx=side*Math.sin(angle)*length, dz=side*Math.cos(angle)*length;
      if(blockedByRig(p.x,p.z,dx,dz,.75))continue;
      if(rigClearance(p.x+dx,p.z+dz)<2.05)continue;
      let clear=true;
      for(let i=1;i<=12&&clear;i++){
        const x=p.x+dx*i/12,z=p.z+dz*i/12;
        clear=obstacles.every((o,j)=>gap(o,x,z)>=limits[j]);
      }
      if(clear)return [p.x+dx,p.z+dz];
    }
    return null;
  }
  function giveWay(p,dt) {
    const requested=p.makeRoom;
    p.makeRoom=false;
    const s=robotState;
    if(!(autoMode || batReturn || window.FirstYard?.active()) || hyp(s.x-p.x,s.z-p.z)>7) {
      if(p.aside){p.aside=null;p.cur=null;p.holdTarget=null;}
      return false;
    }
    if(requested && !p.aside)p.aside=roomToPass(p);
    if(!p.aside)return false;
    p.speedNow=0;
    const [x,z]=p.aside, dx=x-p.x, dz=z-p.z, d=hyp(dx,dz);
    if(d<.04) {
      faceTo(p,s.x,s.z);
      if(requested)p.aside=null;
    } else {
      faceTo(p,x,z);
      p.heading=lerpAngle(p.heading,p.tHeading,8*dt);
      const step=Math.min(d,p.baseSpeed*1.5*dt);
      if(Math.abs(wrapA(p.heading-p.tHeading))<.5 && step>0){
        const mx=dx*step/d,mz=dz*step/d;
        if(!blockedByRig(p.x,p.z,mx,mz,.75)){
          p.x+=mx;p.z+=mz;p.pathLen+=step;p.speedNow=step/dt;
        }else p.aside=null;
      }
    }
    setPublicPos(p);
    return true;
  }

  function stepAlong(p, dt) { // returns true = reached the end of the current path
    if (!p.path || p.seg >= p.path.length) { p.speedNow = 0; return true; }
    const tgt = p.path[p.seg];
    const dx = tgt[0] - p.x, dz = tgt[1] - p.z;
    const d = hyp(dx, dz);
    const sp = (p.cur && p.cur.speed ? p.cur.speed : p.baseSpeed) * speedBoost(p.boostCap);
    if (d < 0.25) {
      p.seg++;
      if (p.dwellNeed) { p.dwellT = p.dwellNeed; }
      if (p.seg >= p.path.length) {
        if (p.loopPath) { p.seg = 0; return false; }
        p.speedNow = 0; return true;
      }
      return false;
    }
    faceTo(p, tgt[0], tgt[1]);
    // Smooth the heading; if the facing difference is too large, turn in place first
    p.heading = lerpAngle(p.heading, p.tHeading, 8 * dt);
    const turn = Math.abs(wrapA(p.tHeading - p.heading));
    const mv = turn > 1.2 ? 0 : Math.min(d, sp * dt);
    const mx = Math.sin(p.heading) * mv, mz = Math.cos(p.heading) * mv;
    if (mv && blockedByRig(p.x, p.z, mx, mz, .75)) { p.speedNow = 0; return false; }
    p.x += mx;
    p.z += mz;
    p.speedNow = mv / (dt || 1e-6);
    p.pathLen += mv;
    return false;
  }
  function buildPathTo(p, tx, tz, via) {
    const pts = [];
    if (via) {
      // Follow a given polyline (e.g. Margaret's curved driveway): start from the polyline point nearest to self
      let si = 0, bd = 1e9;
      for (let i = 0; i < via.length; i++) { const d = hyp(via[i][0] - p.x, via[i][1] - p.z); if (d < bd) { bd = d; si = i; } }
      const de = hyp(via[via.length - 1][0] - tx, via[via.length - 1][1] - tz);
      const ds = hyp(via[0][0] - tx, via[0][1] - tz);
      if (de <= ds) { for (let i = si; i < via.length; i++) pts.push(via[i]); }
      else { for (let i = si; i >= 0; i--) pts.push(via[i]); }
      pts.push([tx, tz]);
    } else {
      const hr = HR && HR[p.key];
      const r = routeTo(p.x, p.z, tx, tz, hr);
      for (const q of r) pts.push(q);
    }
    p.path = pts; p.seg = 0; p.loopPath = false;
  }

  /* ---------- Activity switching ---------- */
  function beginEntry(p, e) {
    p.cur = e; p.anim = null; p.carry = e.carry || null; p.label = e.label || '';
    p.loopPath = false; p.dwellNeed = 0; p.dwellT = 0; p.patrol = null;
    if (p.hidden && e.type !== 'indoor') { // coming out of the house: appear at the door
      const d = p.key === 'pat' ? wp('pat', 'roadEnd') : wp(p.key, 'door');
      p.x = d[0]; p.z = d[1];
      hideNpc(p, false);
    }
    if (e.type === 'indoor') {
      if (p.hidden) { p.phase = 'inside'; return; }
      const d = p.key === 'pat' ? wp('pat', 'roadEnd') : wp(p.key, 'door');
      buildPathTo(p, d[0], d[1]);
      p.phase = 'toDoor';
    } else if (e.type === 'at') {
      let t;
      if (e.place === 'mowerSide') t = [mowerSt.x + 1.6, mowerSt.z + 1.2];
      else t = wp(p.key, e.place);
      buildPathTo(p, t[0], t[1], e.via ? wp2(p.key, e.via) : null);
      p.phase = 'walk';
      p.after = () => { p.phase = 'idle'; p.anim = e.anim || null; markVisited(p, e.place); };
    } else if (e.type === 'route') {
      const raw = wp2(p.key, e.path) || [];
      // Walk to the nearest point on the route first, then enter the loop
      let si = 0, bd = 1e9;
      for (let i = 0; i < raw.length; i++) { const d = hyp(raw[i][0] - p.x, raw[i][1] - p.z); if (d < bd) { bd = d; si = i; } }
      const pts = [];
      for (let i = 0; i < raw.length; i++) pts.push(raw[(si + i) % raw.length]);
      p.path = pts; p.seg = 0; p.loopPath = !!e.loop;
      p.dwellNeed = e.dwell || 0;
      p.phase = 'walk';
      p.after = () => { p.phase = 'idle'; p.anim = e.anim || null; };
      markVisited(p, e.path);
    } else if (e.type === 'patrol') {
      p.phase = 'patrol';
      p.patrol = { st: 'toMower' };
      buildPathTo(p, mowerSt.x + 1.4, mowerSt.z + 1.2);
      markVisited(p, 'patrol');
    }
  }
  function wp2(k, name) { const v = WP[k] && WP[k][name]; return Array.isArray(v) && Array.isArray(v[0]) ? v : null; }

  /* ---------- Riding-mower yard patrol (Gus) ---------- */
  const mowerSt = { x: -112, z: -46, heading: 0, riding: false };
  function tickPatrol(p, dt) {
    const P = p.patrol;
    const rows = WP.gus.rows;
    const sp = 4.2 * speedBoost(3);
    if (P.st === 'toMower') {
      if (stepAlong(p, dt)) { P.st = 'ride'; P.row = 0; P.dir = 1; mowerSt.riding = true; }
      return;
    }
    if (P.st === 'ride') {
      const zr = rows.z[P.row];
      const txx = P.dir > 0 ? rows.x1 : rows.x0;
      // Drive toward the row's z (ease in smoothly)
      const mz = (zr - mowerSt.z) * Math.min(1, 3 * dt);
      const dx = txx - mowerSt.x;
      const mv = Math.sign(dx) * Math.min(Math.abs(dx), sp * dt);
      if (blockedByRig(mowerSt.x, mowerSt.z, mv, mz, 1.9)) { p.speedNow = 0; return; }
      mowerSt.x += mv;
      mowerSt.z += mz;
      mowerSt.heading = lerpAngle(mowerSt.heading, P.dir > 0 ? 0 : Math.PI, 4 * dt);
      if (Math.abs(dx) < 0.4) {
        P.row++;
        P.dir *= -1;
        if (P.row >= rows.z.length) { P.row = 0; }
      }
      // Gus sits on the mower
      p.x = mowerSt.x - Math.cos(mowerSt.heading) * 0.45;
      p.z = mowerSt.z;
      p.heading = mowerSt.heading + Math.PI / 2;
      p.tHeading = p.heading;
      p.speedNow = sp;
      p.pathLen += sp * dt;
      return;
    }
  }
  function applyMowerTransform() { // force every frame (overrides game_b's old Gus seasonal animation block)
    if (typeof ridingMower === 'undefined') return;
    ridingMower.position.set(mowerSt.x, groundH(mowerSt.x, mowerSt.z), mowerSt.z);
    ridingMower.rotation.y = mowerSt.heading;
    if (typeof gasBlower !== 'undefined') {
      const winter = curSeason() === 'winter';
      gasBlower.visible = winter;
      if (winter) {
        const b = WP.gus.blower;
        gasBlower.position.set(b[0] + 1.4, groundH(b[0] + 1.4, b[1]), b[1]);
        gasBlower.rotation.z = 0;
      }
    }
  }

  /* ---------- Small idle-action animations (read parts, gentle sway) ---------- */
  function applyIdleAnim(p, t) {
    const a = p.armR;
    switch (p.anim) {
      case 'coffee': case 'drink': if (a) a.rotation.z = 0.85 + Math.sin(t * 1.1) * 0.22; break;
      case 'phone': if (a) { a.rotation.z = 1.25; a.rotation.x = 0.15; } p.mesh.rotation.y = p.heading + Math.sin(t * 0.5) * 0.35; break;
      case 'water': if (a) { a.rotation.z = 0.55; a.rotation.x = 0.3 + Math.sin(t * 1.6) * 0.2; } break;
      case 'read': case 'clipboard': if (a) { a.rotation.z = 0.95; a.rotation.x = 0.35; } break;
      case 'rock': p.mesh.rotation.x = Math.sin(t * 1.5) * 0.055; break;
      case 'knit': if (a) { a.rotation.z = 0.75 + Math.sin(t * 5) * 0.1; } break;
      case 'hammer': if (a) a.rotation.z = Math.abs(Math.sin(t * 5.4)) * 0.95; p.mesh.rotation.x = 0.1; break;
      case 'wrench': if (a) a.rotation.z = 0.4 + Math.abs(Math.sin(t * 3.2)) * 0.5; p.mesh.rotation.x = 0.14; break;
      case 'pull': if (a) a.rotation.z = (t % 4) < 1.6 ? Math.abs(Math.sin(t * 6.5)) * 1.05 : -0.08; p.mesh.rotation.x = (t % 4) < 1.6 ? 0 : -0.1; break;
      case 'rake': if (a) a.rotation.z = 0.5 + Math.sin(t * 2.2) * 0.45; p.mesh.rotation.x = 0.08; break;
      case 'peer': p.mesh.rotation.y = p.heading + Math.sin(t * 0.7) * 0.5; if (a) a.rotation.z = 1.35; break;
      case 'laptop': if (a) { a.rotation.z = 0.7; a.rotation.x = 0.3 + Math.sin(t * 7) * 0.05; } break;
      case 'kick': {
        const leg = p.legs[0];
        if (leg) leg.rotation.x = -0.15 + Math.max(0, Math.sin(t * 2.6)) * 0.85;
        if (a) a.rotation.z = Math.max(0, Math.sin(t * 2.6 - 0.5)) * 0.4;
        break;
      }
      default: break;
    }
  }
  function applyWalkPose(p, dt) {
    p.walkPhase += (p.speedNow > 0.05 ? p.speedNow : 0) * dt * 4.4;
    const s = Math.sin(p.walkPhase);
    if (p.legs.length >= 2 && p.phase !== 'patrol') {
      p.legs[0].rotation.x = s * 0.55;
      p.legs[1].rotation.x = -s * 0.55;
      for (let i = 0; i < p.arms.length; i++) p.arms[i].rotation.x = (i ? s : -s) * 0.3;
    } else if (p.wheelchair) {
      for (let i = 0; i < p.arms.length; i++) p.arms[i].rotation.x = -0.35 + s * 0.28; // pushing the wheel rims
    }
    if (p.carry === 'phone' && p.armR) { p.armR.rotation.z = 1.25; p.armR.rotation.x = 0.15; }
  }
  function clearPose(p) {
    for (const l of p.legs) l.rotation.x = 0;
    for (const a of p.arms) a.rotation.x = 0;
    p.mesh.rotation.x = 0;
  }
  function applyTransform(p, dt) {
    const m = p.mesh;
    m.position.x = p.x;
    m.position.z = p.z;
    // Follow the low point of the rolling boot sole. Wheels stay on the road.
    const angle = Math.abs(p.legs[0]?.rotation.x || 0);
    const bob = p.speedNow > 0.05 ? .25*Math.sin(angle) - .655*(1-Math.cos(angle)) : 0;
    m.position.y = groundH(p.x, p.z) + bob + (p.phase === 'patrol' && p.patrol && p.patrol.st === 'ride' ? 0.55 : 0);
    if (p.speedNow <= 0.05) p.heading = lerpAngle(p.heading, p.tHeading, 8 * dt); // smooth turning while standing too
    if (p.anim !== 'phone' && p.anim !== 'peer') m.rotation.y = p.heading;
    if (p.speedNow > 0.05 && !p.wheelchair && p.phase !== 'patrol') m.rotation.x = 0.05;
    else if (!p.anim || 'rock|hammer|wrench|pull|rake'.indexOf(p.anim) < 0) m.rotation.x = 0;
  }

  /* ---------- socialize (two NPCs meet) ---------- */
  const PAIR_TALK = {
    'gus|priya': [['Where’s the red ribbon?', 'On the last box.'], ['Is that my ladder?', 'Nell needed it for the lights.']],
    'dave|gus': [['What’s in the shed?', 'Your present. No peeking.'], ['Can I borrow a wrench?', 'Bring it back this time.']],
    'margaret|pat': [['Coffee, dear?', 'After my rounds!'], ['Did the ferry come in?', 'I heard the bells.']],
    'henderson|pat': [['Ready for Saturday?', 'My scarf is already on.'], ['Ball game Saturday.', 'I’ll watch the corner for you.']],
    'dave|henderson': [['Filming again?', 'I’m waiting for the owl.'], ['How’s the view?', 'You can see the whole pier!']],
    'henderson|margaret': [['The kids could play soccer.', 'My granddaughter’s visiting soon!'], ['How’s the tree?', 'One light left to fix.']]
  };
  const PAIR_GENERIC = [['Morning, neighbor.', 'Morning! Out for a walk?'], ['Nice-looking yard.', 'Thanks for watering the flowers.'], ['Rain tonight?', 'Clouds say no.'], ['Where’s the little yellow robot?', 'I saw it by the dock.']];
  function tryStartSocial(a, b, now) {
    const key = a.key < b.key ? a.key + '|' + b.key : b.key + '|' + a.key;
    if ((LIFE.social.pairCd[key] || 0) > now) return;
    LIFE.social.pairCd[key] = now + 95;
    const dur = 3 + Math.random() * 2;
    a.socialT = b.socialT = dur;
    a.socialWith = b.key; b.socialWith = a.key;
    faceTo(a, b.x, b.z); faceTo(b, a.x, a.z);
    const lines = PAIR_TALK[key] ? pick(PAIR_TALK[key]) : pick(PAIR_GENERIC);
    showBubble(a, lines[0], 2.6);
    setTimeout(() => { if (b.socialT > 0) showBubble(b, lines[1], 2.6); }, 1100);
    if (!a.chatIcon) a.chatIcon = makeChatIcon();
    if (!b.chatIcon) b.chatIcon = makeChatIcon();
    LIFE.social.count++;
  }
  function showBubble(p, txt, dur) {
    if (!p.bubble) p.bubble = makeTextSprite();
    p.bubble.userData.draw(txt);
    p.bubble.visible = true;
    p.bubbleT = dur;
  }
  let socialScanT = 0;
  const SOCIAL_KEYS = ['henderson', 'dave', 'margaret', 'gus', 'priya', 'pat'];
  function tickSocialScan(now) {
    for (let i = 0; i < SOCIAL_KEYS.length; i++) {
      const a = LIFE.npcs[SOCIAL_KEYS[i]];
      if (!a || a.hidden || a.talk || a.hold || a.socialT > 0 || a.phase === 'patrol') continue;
      for (let j = i + 1; j < SOCIAL_KEYS.length; j++) {
        const b = LIFE.npcs[SOCIAL_KEYS[j]];
        if (!b || b.hidden || b.talk || b.hold || b.socialT > 0 || b.phase === 'patrol') continue;
        if (hyp(a.x - b.x, a.z - b.z) < LIFE.opt.socialR) tryStartSocial(a, b, now);
      }
    }
  }

  /* ---------- School bus (passes on school days at 8:00 / 15:30, pick-up/drop-off at Henderson's door) ---------- */
  const bus = { g: null, kid: null, st: 'off', t: 0, x: 0, lastDayAM: 0, lastDayPM: 0 };
  function buildBus() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 2.2), stdMat(0xf2b21b, { roughness: 0.55 }));
    body.position.y = 1.6; body.castShadow = true; g.add(body);
    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.62, 2.26), stdMat(0x27303a, { roughness: 0.3 }));
    winStrip.position.y = 2.1; g.add(winStrip);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.24, 0.16, 2.24), stdMat(0x1c1c1c));
    stripe.position.y = 1.35; g.add(stripe);
    for (const [wx, wz] of [[-2.1, 1.05], [2.1, 1.05], [-2.1, -1.05], [2.1, -1.05]]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 10), stdMat(0x1e2126));
      wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.48, wz); g.add(wh);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.5), stdMat(0xd23b2a, { emissive: 0x992015, emissiveIntensity: 0.7 }));
    sign.position.set(-3.18, 1.9, 0); g.add(sign);
    g.visible = false;
    world.add(g);
    bus.g = g;
    bus.kid = person({ shirt: 0x3f7fd9, pants: 0x3a4048, skin: 0xe8bc90, hair: 0x4a3220, scale: 0.62 });
    bus.kid.visible = false;
    world.add(bus.kid);
    try { if (typeof dynCols !== 'undefined') dynCols.push({ r: 2.8, get: () => bus.g.visible ? [bus.g.position.x, bus.g.position.z] : null }); } catch (e) { }
  }
  function tickBus(dt) {
    if (!LIFE.opt.busEnabled) return;
    if (!bus.g) buildBus();
    const h = hourNow(), d = dayNow();
    const schoolDay = (d % 7) !== 0 && (d % 7) !== 6;
    if (bus.st === 'off') {
      if (!schoolDay) return;
      if (h >= 7.95 && h < 8.4 && bus.lastDayAM !== d) { bus.lastDayAM = d; bus.st = 'inAM'; bus.x = WP.busX0; }
      else if (h >= 15.45 && h < 15.9 && bus.lastDayPM !== d) { bus.lastDayPM = d; bus.st = 'inPM'; bus.x = WP.busX0; }
      else return;
      bus.g.visible = true;
      bus.t = 0;
      if (bus.st === 'inAM') { // the kid waits at the curb first
        bus.kid.visible = true;
        bus.kid.position.set(WP.busStop[0] + 1.5, groundH(WP.busStop[0] + 1.5, WP.busZ + 2.5), WP.busZ + 2.5);
        if (typeof appearPop === 'function') appearPop(bus.kid);
      }
    }
    const stopX = WP.busStop[0];
    if (bus.st === 'inAM' || bus.st === 'inPM') {
      bus.x += dt * 11;
      if (bus.x >= stopX) { bus.x = stopX; bus.st = bus.st === 'inAM' ? 'stopAM' : 'stopPM'; bus.t = 0; }
    } else if (bus.st === 'stopAM') {
      bus.t += dt;
      // the kid walks to the bus door
      const k = bus.kid;
      k.position.x += (stopX - k.position.x) * Math.min(1, 2.2 * dt);
      k.position.z += (WP.busZ + 1.4 - k.position.z) * Math.min(1, 2.2 * dt);
      if (bus.t > 3.4) { k.visible = false; bus.st = 'out'; }
    } else if (bus.st === 'stopPM') {
      bus.t += dt;
      if (bus.t > 1.2 && !bus.kid.visible) {
        bus.kid.visible = true;
        bus.kid.position.set(stopX, groundH(stopX, WP.busZ + 1.6), WP.busZ + 1.6);
        if (typeof appearPop === 'function') appearPop(bus.kid);   // getting off = emerging from the door, fade in so it isn't jarring
      }
      if (bus.kid.visible) {
        bus.kid.position.z += dt * 1.6;
        bus.kid.rotation.y = 0;
      }
      if (bus.t > 3.6) { bus.st = 'out'; }
    } else if (bus.st === 'out') {
      bus.x += dt * 11;
      if (bus.kid.visible) { // the kid heading home from school walks toward the door, hide once far enough
        bus.kid.position.z += dt * 1.5;
        if (bus.kid.position.z > WP.busZ + 26) bus.kid.visible = false;
      }
      if (bus.x > WP.busX1) { bus.g.visible = false; bus.st = 'off'; }
    }
    if (bus.g.visible) {
      bus.g.position.set(bus.x, groundH(bus.x, WP.busZ), WP.busZ);
      bus.g.rotation.y = 0; // the body geometry is already built along +x; the previous extra 90° rotation made it drive sideways (physical-plausibility fix)
    }
  }

  /* ---------- Summer-night fireflies (by the lake) ---------- */
  const ff = { sys: null, on: false, seeds: null };
  function tickFireflies(t) {
    if (!LIFE.opt.firefliesEnabled || typeof makePointsSystem === 'undefined') return;
    const h = hourNow();
    const want = curSeason() === 'summer' && (h >= 20.3 || h < 4.2);
    if (want && !ff.sys) {
      ff.sys = makePointsSystem(46, 0.55, { opacity: 0.9 });
      ff.seeds = new Float32Array(46 * 3);
      for (let i = 0; i < 46; i++) {
        ff.seeds[i * 3] = WP.fireflies[0] + (Math.random() - 0.5) * 34;
        ff.seeds[i * 3 + 1] = WP.fireflies[1] + (Math.random() - 0.5) * 26;
        ff.seeds[i * 3 + 2] = Math.random() * TAU;
        ff.sys.col[i * 3] = 0.72; ff.sys.col[i * 3 + 1] = 1.0; ff.sys.col[i * 3 + 2] = 0.36;
      }
      ff.sys.geo.attributes.color.needsUpdate = true;
    }
    if (!ff.sys) return;
    const pos = ff.sys.pos;
    if (want) {
      ff.on = true;
      for (let i = 0; i < 46; i++) {
        const bx = ff.seeds[i * 3], bz = ff.seeds[i * 3 + 1], ph = ff.seeds[i * 3 + 2];
        const x = bx + Math.sin(t * 0.35 + ph * 3) * 3.2;
        const z = bz + Math.cos(t * 0.3 + ph * 2) * 3.2;
        pos[i * 3] = x;
        pos[i * 3 + 1] = groundH(x, z) + 1.1 + Math.sin(t * 1.1 + ph * 5) * 0.7;
        pos[i * 3 + 2] = z;
      }
      ff.sys.geo.attributes.position.needsUpdate = true;
    } else if (ff.on) {
      ff.on = false;
      for (let i = 0; i < 46; i++) pos[i * 3 + 1] = -999;
      ff.sys.geo.attributes.position.needsUpdate = true;
    }
  }

  /* ---------- Pat's dog ---------- */
  const patDog = { g: null, x: 0, z: 0, heading: 0 };
  function buildPatDog() {
    const g = Critters.create('blackDog');
    g.visible = false;
    world.add(g);
    patDog.g = g;
    if (typeof dynCols !== 'undefined') dynCols.push({ r: Critters.radius('blackDog'), get: () => patDog.g.visible ? [patDog.x, patDog.z] : null });
  }
  function tickPatDog(dt, t) {
    const p = LIFE.npcs.pat;
    if (!p) return;
    const want = !!(p.cur && p.cur.dog) && !p.hidden;
    if (!patDog.g) { if (!want) return; buildPatDog(); }
    const entering = want && !patDog.g.visible;
    patDog.g.visible = want;
    if (!want) return;
    const tx = p.x - Math.sin(p.heading) * 1.5 + Math.sin(t * 0.9) * 0.4;
    const tz = p.z - Math.cos(p.heading) * 1.5 + Math.cos(t * 0.8) * 0.4;
    const dx = tx - patDog.x, dz = tz - patDog.z, d = hyp(dx, dz);
    const r = Critters.radius('blackDog');
    let speed = 0;
    // Rejoin Pat off camera. Near a parked mower, wait for a clear path
    // instead of teleporting across it or spawning underneath it.
    if (entering || (d > 12 && rigClearance(patDog.x, patDog.z) > 12 && rigClearance(tx, tz) > 12)) {
      if (rigClearance(tx, tz) < r) { patDog.g.visible = false; return; }
      patDog.x = tx; patDog.z = tz; patDog.heading = p.heading;
      appearPop(patDog.g);
    } else {
      const x = patDog.x, z = patDog.z;
      speed = Critters.walk(patDog, dx, dz, d > .3 ? Math.min(d, 3.4) * 2.2 : 0, dt, r);
      if (speed) patDog.heading = lerpAngle(patDog.heading, Math.atan2(patDog.x - x, patDog.z - z), dt * 9);
    }
    Critters.animate(patDog.g, t, speed);
    window.Wildlife?.spot('dog', patDog.x, patDog.z, 'Main Street');
    patDog.g.position.set(patDog.x, groundH(patDog.x, patDog.z), patDog.z);
    patDog.g.rotation.y = patDog.heading;
  }

  /* ================= Story compatibility (hold rules) ================= */
  function storyHold(k) {
    try {
      const n = NPCS[k];
      if (n.marker && n.marker.visible) return true; // the next story neighbor: stays home
      const act = (typeof window.missionActive !== 'undefined') ? !!window.missionActive : !!(typeof mission !== 'undefined' && mission);
      if (act && typeof mission !== 'undefined' && mission && mission.npc === k) return true;
    } catch (e) { }
    return false;
  }
  function dialogueOpen() {
    try { return typeof dlgQueue !== 'undefined' && dlgQueue !== null; } catch (e) { return false; }
  }
  function uiPaused() {
    try { return (typeof uiLock !== 'undefined' && uiLock) || (typeof nw !== 'undefined' && nw.phase !== 'off'); } catch (e) { return false; }
  }
  // When in dialogue with the robot: pause movement + face the robot
  try {
    if (typeof window.startDialogue === 'function' && !window.__lifeDlgPatch) {
      window.__lifeDlgPatch = true;
      const orig = window.startDialogue;
      window.startDialogue = function (npcKey, lines, onDone) {
        const p = LIFE.npcs[npcKey];
        if (p) {
          p.talk = p.mesh.userData.speaking = true;
          faceTo(p, robotState.x, robotState.z);
          p.heading = p.tHeading;
          p.mesh.rotation.y = p.heading;
        }
        return orig(npcKey, lines, onDone);
      };
    }
  } catch (e) { }
  // Restore the scheduled poses after ambient animation without advancing the clock.
  function postAmbientFix() {
    for (const k of SOCIAL_KEYS) {
      const p = LIFE.npcs[k];
      if (!p || p.hidden) continue;
      if (p.talk || k === 'gus' || k === 'margaret' || p.anim || p.carry) applyNpcVisual(p, 0, lifeT);
    }
    applyMowerTransform();
  }
  try {
    if (typeof window.tickAmbient === 'function' && !window.__lifePostAmbient) {
      window.__lifePostAmbient = true;
      const _ta = window.tickAmbient;
      window.tickAmbient = function (dt, t) {
        _ta(dt, t);
        try { if (LIFE.ok) postAmbientFix(); } catch (e) { if (!LIFE.err) { LIFE.err = e; console.warn('[life] postAmbient disabled:', e); } }
      };
    }
  } catch (e) { }

  /* ================= Main driver ================= */
  let lifeT = 0, slowT = 0;
  function initLife() {
    buildWaypoints();
    if (typeof NPCS === 'undefined') throw new Error('NPCS not ready');
    if (!Object.keys(LIFE.spawn).length) {
      for (const k of Object.keys(NPCS)) LIFE.spawn[k] = [NPCS[k].pos[0], NPCS[k].pos[2]];
    }
    for (const k of SOCIAL_KEYS) if (NPCS[k]) initNpc(k);
    // Gus's mower starts at = the parking spot
    const park = WP.gus.park;
    mowerSt.x = park[0]; mowerSt.z = park[1]; mowerSt.heading = 0.3;
    LIFE.inited = true;
    LIFE.ok = true;
  }

  function tickNpc(p, dt, t, now) {
    // hold priority: dialogue > story position > forced night patrol > uiLock > social > schedule
    if (p.talk) {
      if (!dialogueOpen()) p.talk = p.mesh.userData.speaking = false;
      else {
        try { faceTo(p, robotState.x, robotState.z); } catch (e) { }
        p.speedNow = 0;
        p.stillMin = 0;
        return;
      }
    }
    // A quest giver must not immediately walk back in front of the deck.
    if ((p.makeRoom || p.aside) && giveWay(p,dt)) return;
    const hold = storyHold(p.key);
    if (hold) {
      p.hold = 'story';
      if (p.hidden) { const d = LIFE.spawn[p.key]; p.x = d[0]; p.z = d[1]; hideNpc(p, false); }
      const home = LIFE.spawn[p.key];
      const d = hyp(home[0] - p.x, home[1] - p.z);
      if (d > 1.2) {
        if (!p.path || p.holdTarget !== home) { buildPathTo(p, home[0], home[1]); p.holdTarget = home; p.phase = 'walk'; }
        stepAlong(p, dt);
      } else {
        p.speedNow = 0;
        p.tHeading = p.n.face || p.heading;
        p.anim = null;
        p.cur = null; // after release, look up the schedule again
      }
      setPublicPos(p);
      return;
    }
    if (p.hold) { p.hold = null; p.cur = null; p.holdTarget = null; }
    if (uiPaused()) {
      const forceNight = (typeof nw !== 'undefined' && nw.phase !== 'off');
      if (forceNight && !p.hidden && !p.forced) { p.forced = true; hideNpc(p, true); }
      p.speedNow = 0;
      return;
    }
    if (p.forced) { p.forced = false; p.cur = null; } // night patrol ended, re-enter the schedule
    if (p.socialT > 0) {
      p.socialT -= dt;
      p.speedNow = 0;
      if (p.chatIcon) {
        p.chatIcon.visible = p.socialT > 0;
        p.chatIcon.position.set(p.x, groundH(p.x, p.z) + 2.55 + Math.sin(t * 3) * 0.08, p.z);
      }
      if (p.socialT <= 0 && p.chatIcon) p.chatIcon.visible = false;
      setPublicPos(p);
      return;
    }
    // Schedule resolution
    const h = hourNow();
    const e = resolveEntry(p.key, h);
    if (e && e !== p.cur) beginEntry(p, e);
    if (!e && !p.cur) { p.anim = null; }
    // Advance
    if (p.phase === 'patrol') {
      tickPatrol(p, dt);
    } else if (p.phase === 'toDoor') {
      if (p.dwellT > 0) { p.dwellT -= dt; p.speedNow = 0; }
      else if (stepAlong(p, dt)) { hideNpc(p, true); p.phase = 'inside'; markVisited(p, 'indoor'); }
    } else if (p.phase === 'walk') {
      if (p.dwellT > 0) { p.dwellT -= dt; p.speedNow = 0; }
      else if (stepAlong(p, dt)) { if (p.after) { const f = p.after; p.after = null; f(); } }
    } else {
      p.speedNow = 0;
    }
    setPublicPos(p);
    // Stationary-duration tracking (game minutes; indoor not counted)
    const gm = dt * worldScale();
    if (!p.hidden && p.speedNow < 0.05) { p.stillMin += gm; if (p.stillMin > p.maxStillMin) p.maxStillMin = p.stillMin; }
    else p.stillMin = 0;
  }

  function applyNpcVisual(p, dt, t) {
    if (p.hidden) return;
    clearPoseSoft(p);
    if (p.speedNow > 0.05) applyWalkPose(p, dt);
    else if (p.anim && !p.talk) applyIdleAnim(p, t);
    applyTransform(p, dt);
    // Dialogue temporarily takes precedence over the phone, wave, chores and
    // lookout poses. Leave the activity intact so it resumes on exit.
    if (p.talk) {
      p.mesh.rotation.set(0,p.heading,0);
      if (p.armR) {
        p.armR.rotation.z = .13;
        p.armR.rotation.x = -.29;
      }
    }
    if (p.bubbleT > 0) {
      p.bubbleT -= dt;
      p.bubble.position.set(p.x, groundH(p.x, p.z) + 3.1, p.z);
      if (p.bubbleT <= 0) p.bubble.visible = false;
    }
  }
  function clearPoseSoft(p) {
    // Zero out every frame before re-applying (avoids residue; the near-distance arm wave is handled by game_b's wave logic, don't clear z)
    for (const l of p.legs) l.rotation.x = 0;
    for (const a of p.arms) a.rotation.x = 0;
    if (p.mesh.rotation.x !== 0 && p.speedNow <= 0.05 && !p.anim) p.mesh.rotation.x = 0;
    // When close to the robot (<12m), yield the right arm to game_b's wave logic
    try {
      if (p.armR && hyp(robotState.x - p.x, robotState.z - p.z) < 12) return;
    } catch (e) { }
    if (p.armR && !p.anim && p.carry !== 'phone') p.armR.rotation.x = 0;
  }

  window.tickLife = function (dt) {
    try {
      if (!LIFE.inited) initLife();
      if (!LIFE.ok) return;
      dt = Math.min(0.1, dt || 0.016);
      lifeT += dt;
      const t = lifeT;
      // Advance the fallback fake clock (if window.TIME exists, hand it entirely to B)
      if (!window.TIME || typeof window.TIME.minutes !== 'number') {
        LIFE.time.minutes += dt * LIFE.time.scale;
        while (LIFE.time.minutes >= 1440) { LIFE.time.minutes -= 1440; LIFE.time.day++; }
      }
      // Logic advance (everyone every frame, the math is very light)
      const now = lifeT;
      for (const k of SOCIAL_KEYS) {
        const p = LIFE.npcs[k];
        if (p) tickNpc(p, dt, t, now);
      }
      // Visual application: near every frame, far every 0.5s; Gus always every frame (overrides the old ambient block)
      let camX = 0, camZ = 0;
      try { camX = camTarget.x; camZ = camTarget.z; } catch (e) { }
      for (const k of SOCIAL_KEYS) {
        const p = LIFE.npcs[k];
        if (!p) continue;
        const near = hyp(p.x - camX, p.z - camZ) < LIFE.opt.detailR;
        if (near || p.talk || k === 'gus') { applyNpcVisual(p, dt, t); p.farT = 0; }
        else {
          p.farT += dt;
          if (p.farT >= LIFE.opt.farTick) { applyNpcVisual(p, p.farT, t); p.farT = 0; }
        }
      }
      applyMowerTransform();
      // Low frequency: social scan / school bus / fireflies / Pat's dog
      socialScanT += dt;
      if (socialScanT > 0.35) { socialScanT = 0; tickSocialScan(now); tickFireflies(t); }
      tickBus(dt);
      tickPatDog(dt, t);
    } catch (e) {
      if (!LIFE.err) { LIFE.err = e; console.warn('[life] tickLife disabled:', e); }
    }
  };

  /* =========================================================
     Dynamic dialogue generator genDialogue(npcKey) → string | null
     Template grammar: opener × topic body (context-filtered) × closer; recent-fingerprint ring dedupe
     ========================================================= */
  const DLG_HIST = window.__lifeDlgHist = window.__lifeDlgHist || {};
  const HIST_N = 10;
  const OPEN = {
    gus: ['Hmph. ', 'Hey, kid! ', 'Listen. ', 'I’ll tell you a secret. '],
    priya: ['By the way… ', 'Oh! ', 'Just a second. ', 'Good to see you. '],
    margaret: ['Hello, dear. ', 'Oh my! ', 'There you are! ', 'Come closer. '],
    dave: ['Guess what? ', 'Look! ', 'Wait a second. ', 'Hi there! '],
    henderson: ['Hey! ', 'See that? ', 'Good timing! ', 'There you are. '],
    pat: ['Hello, neighbor. ', 'Just passing through. ', 'Hi! ', 'All quiet here. ']
  };
  const CLOSE = {
    gus: [' Keep that to yourself.', ' That’s that.', ' Hmph.', ' See you around.'],
    priya: [' Catch you later.', ' We’ll talk soon.', ' Enjoy your day!', ' Back to work.'],
    margaret: [' No rush.', ' Lovely.', ' Visit again soon.', ' Take care.'],
    dave: [' See you by the lake.', ' More on that later.', ' Anyway, where’s my camera?', ' Gotta run.'],
    henderson: [' Swing by later.', ' See you on the field!', ' Happy holidays!', ' Thanks for stopping by.'],
    pat: [' Safe travels.', ' Back to patrol.', ' Stay warm.', ' Off you go.']
  };
  const PART_W = h => h < 5 ? 'Late night' : h < 7 ? 'Early morning' : h < 11 ? 'Morning' : h < 14 ? 'Midday' : h < 17.5 ? 'Afternoon' : h < 20.5 ? 'Evening' : 'Night';
  const SEASON_W = { summer: 'summer', autumn: 'fall', winter: 'winter' };
  const MOD_W = { mower: 'mowing', snow: 'snow-clearing', blower: 'leaf-blowing' };
  const NEED_W = { summer: 'grass is creeping up again', autumn: 'leaves are piling up', winter: 'snow\'s covering the driveway' };

  function dlgCtx(k) {
    const c = { k, ok: true };
    try {
      c.h = hourNow();
      c.part = PART_W(c.h);
      c.season = curSeason();
      c.sw = SEASON_W[c.season] || 'summer';
      c.mod = (typeof robotState !== 'undefined') ? robotState.module : 'mower';
      c.modW = MOD_W[c.mod] || 'mowing';
      c.bat = (typeof bat !== 'undefined') ? Math.round(bat.v) : 80;
      c.charging = (typeof bat !== 'undefined') ? bat.charging : false;
      c.ev = (typeof save !== 'undefined' && save.events) ? save.events : [];
      c.lit = typeof save !== 'undefined' && save.winterLights?.step === 3;
      c.weather = (typeof weatherState !== 'undefined') ? weatherState.mode : 'none';
      let zp = 1;
      try {
        if (c.season === 'summer' && typeof zoneMow !== 'undefined') zp = zoneMow.pct();
        else if (c.season === 'autumn' && typeof zoneLeaf !== 'undefined') zp = zoneLeaf.pct();
        else if (c.season === 'winter' && typeof zoneSnow !== 'undefined') zp = zoneSnow.pct();
      } catch (e) { }
      c.zonePct = zp;
      c.needW = NEED_W[c.season] || 'the yard needs tidying';
    } catch (e) { c.ok = false; }
    return c;
  }

  // Town conversation follows the current weather, the job and the lantern quest.
  const TOPICS = [
    { id: 'time', when: c => true, lines: {
      gus: ['{part} already? I’ve been fixing that fence since breakfast.', 'A good {sw} day to sit on the porch with my wrench.'],
      priya: ['My calendar’s full. I saved a spot for a walk by the lake.', 'I’ve got a meeting this {part}. See you after?'],
      margaret: ['I saved you some hot coffee.', 'Days like this remind me of our first {sw} here.'],
      dave: ['Great light this {part}. Perfect for a picture.', 'I’m on the lookout for a white deer.'],
      henderson: ['The family loves a {sw} weekend out on the field.', 'A lap around the lake always wakes me up.'],
      pat: ['{part} patrol. Everything looks quiet.', 'I’ll wave if I see you by the corner.']
    } },
    { id: 'snowing', when: c => c.weather === 'snow', lines: {
      gus: ['I left my shovel in a snowdrift. Again.', 'I can still tell a rabbit print from a fox print.'],
      priya: ['The snow’s up to the bottom step.', 'Time to get the sled out!'],
      margaret: ['Roads are slick, dear. Watch your step.', 'Fresh snow looks like icing on the fence.'],
      dave: ['Big flakes! I want to catch one on camera.', 'That bright patch across the lake might be an owl.'],
      henderson: ['Help me find the ball under all this snow.', 'Good day to build a snow goalie.'],
      pat: ['See the orange markers? They show where the driveway ends.', 'I need warmer mittens for my rounds.']
    } },
    { id: 'leaves', when: c => c.weather === 'leaf', lines: {
      gus: ['I just raked that corner yesterday.', 'There’s an acorn under every leaf.'],
      dave: ['Keep an eye out for the first red leaf.', 'The kids saved a maple leaf for my album.'],
      margaret: ['It’s raining gold out there.', 'I used to press those leaves in my old schoolbooks.'],
      priya: ['The steps are covered in yellow.', 'The wind has been busy.'],
      henderson: ['A pile of leaves makes a fine hiding spot for a ball.', 'Last leaf to fall gets a place on the fridge.'],
      pat: ['Let’s keep the leaves off the street.', 'The trees by the corner are turning gold.']
    } },
    { id: 'module', when: c => true, lines: {
      gus: ['Out {modW} again? Mind my tools.', 'You can change tools at the dock.'],
      priya: ['A little {modW} before the party?', 'What’s next after {modW}?'],
      margaret: ['You look smart with the {modW} attachment, dear.', 'Take a break from {modW} and visit the pier.'],
      dave: ['How about a close-up of that {modW} attachment?', 'You switched tools while I was changing lenses!'],
      henderson: ['Are you here for {modW}?', 'When you’re done {modW}, come see the match.'],
      pat: ['Doing some {modW}? Look out for the flower beds.', 'Take the lane back to your dock to switch tools.']
    } },
    { id: 'batLow', when: c => c.bat < 25 && !c.charging, lines: {
      gus: ['Only {bat}%? Find that dock, kid.'],
      priya: ['{bat}% left. Time for a break.'],
      margaret: ['Only {bat}% left, dear. Head back and rest.'],
      dave: ['The lightning bolt marks your dock on the map.'],
      henderson: ['Go charge first. I’ll save the work for you.'],
      pat: ['Running low? Try Return to dock.']
    } },
    { id: 'deer', when: c => c.ev.includes('deer'), lines: {
      gus: ['The deer keep stealing my apples.'],
      margaret: ['What a sweet sight, those deer by the trees.'],
      henderson: ['Even the deer came out for the match.'],
      dave: ['I counted three sets of hoofprints.'],
      priya: ['The deer were here before breakfast.'],
      pat: ['Leave a little room for the deer to pass.']
    } },
    { id: 'gossip', when: c => true, lines: {
      gus: ['Dave wants to put a camera on my old mower.', 'Priya made me promise to take the day off.'],
      priya: ['Gus left a wreath on my fence.', 'Margaret keeps slipping me cookies.'],
      margaret: ['Old Gus talks tough, but no one looks out for neighbors more.', 'I often leave Pat some coffee.'],
      dave: ['Kit showed me a photo of the first ferry.', 'Omar still signs letters with a little boat.'],
      henderson: ['Dave filmed the whole match from my porch.', 'Gus has a soft spot for our goalkeeper.'],
      pat: ['There’s a bell on the pier that sounds like a bird.', 'I found a red scarf near Honey Garden.']
    } },
    { id: 'yardNeed', when: c => c.zonePct < 0.45, lines: {
      gus: ['That {needW}. Better get my gloves.'],
      priya: ['The {needW}. Let me move my flowerpots.'],
      margaret: ['The {needW}. A little at a time, dear.'],
      dave: ['The {needW}. A perfect time for a before picture.'],
      henderson: ['The {needW}. Could you stop by?'],
      pat: ['The {needW}. Can you see the path?']
    } },
    { id: 'yardDone', when: c => c.zonePct > 0.9, lines: {
      gus: ['Fine, I’ll admit it. I like those stripes.'],
      priya: ['One more thing off my list!'],
      margaret: ['A tidy yard brightens my whole day.'],
      dave: ['That path map could be wallpaper.'],
      henderson: ['Who’s ready for a game of soccer?'],
      pat: ['Plenty of room to walk here.']
    } },
    { id: 'lantern', when: c => !c.lit, lines: {
      gus: ['I saw Nell carrying an old glass lantern.', 'Look out for a snowy owl by the pier.'],
      priya: ['Nell’s putting up the lights at the front porch.'],
      margaret: ['Ada’s glass owl used to guide the last ferry home.'],
      dave: ['That snowy owl likes the lamps at Lantern Pier.'],
      henderson: ['Robin tied a ribbon around the soccer ball.'],
      pat: ['Nell leaves a note on the rail after dark.']
    } },
    { id: 'lights', when: c => c.lit, lines: {
      gus: ['Even my old shed looks good under those lights.'],
      priya: ['The whole street’s lit for the holidays!'],
      margaret: ['Ada would’ve loved seeing that owl shine again.'],
      dave: ['I’m waiting for a shot of the lights reflected in the lake.'],
      henderson: ['The kids are counting the lights on the porch.'],
      pat: ['I can see Nell’s lantern all the way from the corner.']
    } }
  ];

  function renderLine(tpl, c) {
    return tpl.replace('{part}', c.part.toLowerCase()).replace('{sw}', c.sw).replace('{modW}', c.modW)
      .replace('{bat}', c.bat).replace('{needW}', c.needW).replace(/^./, s => s.toUpperCase());
  }
  window.genDialogue = function (k) {
    try {
      if (!OPEN[k]) return null;
      const c = dlgCtx(k);
      if (!c.ok) return null;
      const hist = DLG_HIST[k] = DLG_HIST[k] || { ring: [], lastTopic: '' };
      const avail = [];
      for (const t of TOPICS) { if (t.lines[k] && t.when(c)) avail.push(t); }
      if (!avail.length) return null;
      for (let att = 0; att < 26; att++) {
        const topic = pick(avail);
        if (avail.length > 2 && topic.id === hist.lastTopic && att < 18) continue;
        const body = renderLine(pick(topic.lines[k]), c);
        let line = body;
        const useOpen = Math.random() < 0.6, useClose = Math.random() < 0.5;
        if (useOpen) line = pick(OPEN[k]) + line;
        if (useClose) line = line + (/[.!?…]$/.test(line) ? '' : '.') + pick(CLOSE[k]);
        else if (!/[.!?…]$/.test(line)) line += '.';
        if (chLen(line) > 110) {
          line = body + (/[.!?…]$/.test(body) ? '' : '.');
          if (chLen(line) > 110) continue;
        }
        if (hist.ring.includes(line)) continue;
        hist.ring.push(line);
        if (hist.ring.length > HIST_N) hist.ring.shift();
        hist.lastTopic = topic.id;
        return line;
      }
      return null; // hand back to the static pool as a fallback
    } catch (e) {
      return null;
    }
  };
})();
