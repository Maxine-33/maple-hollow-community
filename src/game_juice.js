// Christmas edition. The journal records encounters and fixed in-game scores locally.
(function () {
  'use strict';
  const DEX = {
    neighbor: { title: 'Neighbors', tip: 'Meet your neighbors while helping around town.', items: [
      { id: 'henderson', ic: '🧑‍🌾', name: 'Robert Henderson', sub: 'Henderson Estate', story: 'Always leaves a strip of clover for the rabbits.' },
      { id: 'dave', ic: '👨‍💻', name: 'Dave Chen', sub: 'Software engineer', story: 'Picks out the brightest maple leaf on every walk.' },
      { id: 'margaret', ic: '👵', name: 'Margaret', sub: 'Retired teacher', story: 'Keeps a kettle ready for visitors on snowy nights.' },
      { id: 'gus', ic: '🧔', name: 'Gus', sub: 'Tool collector', story: 'Can mend almost anything with a little patience.' },
      { id: 'priya', ic: '👩', name: 'Priya', sub: 'Frequent traveler', story: 'Brings home a postcard from every trip.' },
      { id: 'pat', ic: '👮', name: 'Officer Pat', sub: 'Town patrol', story: 'Knows every street and every dog by name.' }
    ]},
    animal: { title: 'Critters', tip: 'Drive close to meet each animal and collect its card', items: [
      { id: 'dog', ic: '🐕', name: 'Yard dog', sub: 'Henderson Estate', story: 'One lap of the lawn and you have a friend for life.' },
      { id: 'cat', ic: '🐈', name: 'Market cat', sub: 'Market Green', story: 'Naps by the market all day. Holds council on the garden wall at night.' },
      { id: 'rabbit', ic: '🐇', name: 'Cottontail', sub: 'Honey Garden', story: 'June leaves a patch of clover for two little regulars.' },
      { id: 'fox', ic: '🦊', name: 'Red fox', sub: 'Lantern Trail', story: 'Follow the trail to the pier and watch for a flash of rust.' },
      { id: 'deer', ic: '🦌', name: 'Deer', sub: 'Out at dawn and dusk', story: 'Even the youngest fawn stops to listen when the mower starts.' },
      { id: 'raccoon', ic: '🦝', name: 'Raccoon', sub: 'Market Green', story: 'The market closes at dusk. That’s when the apple hunt begins.' },
      { id: 'snowFox', ic: '🦊', name: 'Snow fox', sub: 'Lake Ada', rare: true, story: 'Bea once mistook its white tail for the sail of Ada’s ferry.' },
      { id: 'whiteDeer', ic: '🦌', name: 'White stag', sub: 'Windmill Ridge', rare: true, story: 'When the shadows stretch long, a pale stag walks beneath the sails.' },
      { id: 'snowOwl', ic: '🦉', name: 'Snowy owl', sub: 'Lantern Pier', rare: true, story: 'Finn left two lights on for the winter ferry. A snowy owl has made them her lookout posts.' }
    ]},
    postcard: { title: 'Postcards', tip: 'Finish seasonal jobs to remember each visit.', items: [
      { id: 'mow', ic: '🌾', name: 'Summer Stripes', sub: 'Summer mowing', story: 'A neat path across the meadow in the morning sun.' },
      { id: 'leaf', ic: '🍂', name: 'Golden Leaves', sub: 'Autumn leaves', story: 'A ribbon of red and gold around the lawn.' },
      { id: 'snow', ic: '❄️', name: 'A Winter Welcome', sub: 'Winter snow', story: 'A clear drive leads home through the snow.' },
    ]}
  };

  save.coins = save.coins || 0;
  save.coinsTotal = save.coinsTotal || 0;
  // Count only entries available in this edition, even after a content update.
  const collected = save.dex || {};
  save.dex = {};
  for (const [book, {items}] of Object.entries(DEX)) {
    const ids = Array.isArray(collected[book]) ? collected[book] : [];
    save.dex[book] = [...new Set(ids.filter(id => items.some(it => it.id === id)))];
  }

  const st = document.createElement('style');
  st.textContent = `
  #coinChip b{color:#FFD34D}
  #floatLayer{position:fixed;inset:0;pointer-events:none;z-index:45;overflow:hidden}
  .floatTxt{position:absolute;font-family:var(--mono);font-weight:700;font-size:19px;color:#FFD34D;
    text-shadow:0 2px 6px rgba(0,0,0,.7);transform:translate(-50%,-50%);animation:floatup 1.15s ease-out forwards;white-space:nowrap}
  @keyframes floatup{0%{opacity:0;transform:translate(-50%,-30%) scale(.7)}18%{opacity:1;transform:translate(-50%,-60%) scale(1.1)}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
  #juiceMask{width:670px;max-width:94vw;max-height:90dvh;padding:0;overscroll-behavior:contain}
  #juicePanel{padding:20px}
  #juicePanel header{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left}
  #juicePanel small{display:block;color:#3b795e;font:1000 12px var(--body);letter-spacing:.15em;text-transform:uppercase}
  #juicePanel nav{display:flex;gap:8px;margin:16px 0}
  #juicePanel nav button{flex:1;flex-wrap:wrap;font-size:14px;gap:.3em;padding:9px 3px}
  #juicePanel button:focus-visible{outline:3px solid #2275cb;outline-offset:2px}
  #juicePanel p{font-size:14px;color:#406356}
  #juicePanel .dexgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  #juicePanel article{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:12px 8px;border-radius:16px;
    background:#edf4dd;border:2px solid #bbd4ad;min-height:126px;font-size:15px;overflow-wrap:anywhere}
  #juicePanel article.rare{background:#fff0c6;border-color:#dfae40}
  #juicePanel article.unseen{background:transparent;border:2px dashed #c6cfb3;color:#657764}
  #juicePanel article span{width:56px;height:56px;display:grid;place-items:center;font:400 30px Lilita,sans-serif;
    background:#d2e8ba;border-radius:50%;overflow:hidden}
  #juicePanel article img{width:100%}
  #juicePanel article em{font:800 12px/1.3 var(--body);color:#426555}
  #juicePanel .viewCards{margin-bottom:16px;padding:9px 16px;font-size:14px}
  @media(max-width:535px){
    #juicePanel{padding:12px}
    #juicePanel h2{font-size:26px}
    #juicePanel .dexgrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    #juicePanel nav{gap:5px}
    #juicePanel nav button{font-size:clamp(11px,3.2vw,14px);flex-direction:column}
    #juicePanel article{min-height:108px;font-size:14px}
  }
  `;
  document.head.appendChild(st);

  const floatLayer = document.createElement('div');
  floatLayer.id = 'floatLayer';
  document.body.appendChild(floatLayer);

  const coinChip = document.createElement('div');
  coinChip.className = 'chip';
  coinChip.id = 'coinChip';
  coinChip.title = 'In-game coins earned around Maple Hollow';
  coinChip.innerHTML = '🪙 <b id="coinVal">0</b>';
  const journal = document.createElement('button');
  journal.className = 'iconbtn';
  journal.id = 'shopBtn'; // hud.js positions this control beside the counter.
  journal.title = 'Winter journal (B)';
  journal.textContent = 'Journal';
  $('topRight').append(coinChip, journal);
  function refreshCoin() {
    $('coinVal').textContent = save.coins;
    const wallet = document.querySelector('#wallet span');
    if (wallet) wallet.textContent = save.coins;
  }
  refreshCoin();

  /* ---------- World coordinates → screen ---------- */
  function worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, vis: v.z < 1 };
  }
  function floatText(txt, wx, wy, wz, color) {
    const p = worldToScreen(wx, wy, wz);
    if (!p.vis) return;
    const d = document.createElement('div');
    d.className = 'floatTxt'; d.textContent = txt;
    if (color) d.style.color = color;
    d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
    floatLayer.appendChild(d);
    d.addEventListener('animationend', () => d.remove());
  }

  /* ---------- Coin gain ---------- */
  let batch = 0, batchT = 0;
  function addCoins(n, wx, wz, opts = {}) {
    n = Math.max(0, Math.round(n));
    if (!n) return;
    save.coins += n; save.coinsTotal += n; persist();
    refreshCoin();
    if (opts.big) {
      floatText('+' + n, wx, (window.groundH ? groundH(wx, wz) : 0) + 2.6, wz, '#FFE9A6');
    } else {
      batch += n;
      if (perfNow - batchT > 340 || batch >= 12) flushBatch(wx, wz);
    }
  }
  function flushBatch(wx, wz) {
    if (batch <= 0) return;
    const rx = wx != null ? wx : robotState.x, rz = wz != null ? wz : robotState.z;
    floatText('+' + batch, rx, (window.groundH ? groundH(rx, rz) : 0) + 2.4, rz);
    batch = 0; batchT = perfNow;
  }

  function onFresh(fresh, x, z) {
    if (fresh > 0) addCoins(fresh * 2, x, z);
  }
  function reward(type, id) {
    if (type === 'mission') {
      addCoins(100, robotState.x, robotState.z, {big:true});
      dex('postcard', id);
    } else if (type === 'ach') {
      addCoins(50, robotState.x, robotState.z, {big:true});
    }
  }
  function dex(book, id, area) {
    const item = DEX[book]?.items.find(it => it.id === id);
    if (!item || save.dex[book].includes(id)) return;
    save.dex[book].push(id);
    const card = book === 'animal' && window.Wildlife?.record(id, area);
    addCoins(15, robotState.x, robotState.z, {big:true});
    if (!card) toast(`${item.ic} ${item.name} · Added to your journal`, 3000);
    sfx('blip');
  }

  // Use the same native modal as the wildlife album so driving pauses while reading.
  let selected = 'neighbor';
  function openPanel() {
    if (document.querySelector('dialog[open]')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'yard modal';
    dialog.id = 'juiceMask';
    dialog.setAttribute('aria-labelledby','journalTitle');
    dialog.innerHTML = `<div id="juicePanel">
      <header><div><small>Maple Hollow</small><h2 id="journalTitle">Winter journal</h2></div>
        <button class="round" id="juiceClose" aria-label="Close journal" autofocus>✕</button>
      </header>
      <nav aria-label="Collections">${Object.entries(DEX).map(([key,b]) =>
        `<button data-book="${key}">${b.title} <span>${save.dex[key].length}/${b.items.length}</span></button>`
      ).join('')}</nav>
      <div id="jbody" aria-live="polite"></div>
    </div>`;
    document.body.appendChild(dialog);
    $('juiceClose').onclick = () => dialog.close();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = () => {
      dialog.remove();
      window.dispatchEvent(new Event('supply-closed'));
      focusWorld();
    };
    dialog.querySelectorAll('[data-book]').forEach(button => {
      button.onclick = () => { selected = button.dataset.book; renderPanel(); };
    });
    dragging = false;
    joyEnd();
    renderPanel();
    dialog.showModal();
  }
  function renderPanel() {
    const book = DEX[selected];
    const body = $('jbody');
    $('juicePanel').querySelectorAll('[data-book]').forEach(button => {
      const active = selected === button.dataset.book;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('gold',active);
    });
    body.innerHTML = `<p>${book.tip}</p><div class="dexgrid"></div>`;
    const grid = body.querySelector('.dexgrid');
    if (selected === 'animal' && phase !== 'intro' && !uiLock && !earthMode && !photoMode &&
        !flight && !pendingFinish && nw.phase === 'off') {
      const button = document.createElement('button');
      button.className = 'viewCards gold';
      button.textContent = 'Open wildlife cards';
      button.onclick = () => { $('juiceMask').close(); Wildlife.open(); };
      grid.before(button);
    }
    for (const item of book.items) {
      const cell = document.createElement('article');
      if (!save.dex[selected].includes(item.id)) {
        cell.className = 'unseen';
        cell.innerHTML = '<span aria-hidden="true">?</span>Undiscovered';
      } else {
        if (item.rare) cell.className = 'rare';
        const portrait = selected === 'neighbor' ? People.portrait(NPCS[item.id].mesh) :
          selected === 'animal' ? Critters.portrait(item.id) : '';
        cell.innerHTML = `<span aria-hidden="true">${portrait ? `<img alt="" src="${portrait}">` : item.ic}</span>
          <b>${item.name}</b><em>${item.sub}</em><em>${item.story}</em>`;
      }
      grid.appendChild(cell);
    }
  }
  journal.onclick = openPanel;
  addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'b' || phase === 'intro') return;
    const dialog = document.querySelector('dialog[open]');
    if (dialog && dialog.id !== 'juiceMask') return;
    e.preventDefault();
    if (dialog) dialog.close();
    else openPanel();
  });

  window.tickJuice = () => { if (batch > 0 && perfNow - batchT > 340) flushBatch(); };
  window.JUICE = { onFresh, reward, addCoins, openPanel, dex, animals: DEX.animal.items };
})();
