// Browser fixture only. Never ship the test clock in the game.
let __simT = 0;
window.__step = function (ms, stepMs = 33) {
  if (!__simT) __simT = performance.now();
  const n = Math.max(1, Math.round(ms / stepMs));
  for (let i = 0; i < n; i++) { __simT += stepMs; frame(stepMs / 1000, __simT, i === n - 1); }
  lastT = performance.now();
  return { phase, dist: Math.round(cam.dist), pct: mission ? +(mission.zone.pct() * 100).toFixed(1) : null };
};
