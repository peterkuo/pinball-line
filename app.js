'use strict';

(() => {
  const Engine = globalThis.PinballLineEngine;
  const AudioFx = globalThis.PinballLineAudio;
  const el = id => document.getElementById(id);

  const STORAGE = {
    lang: 'pinball-line.language',
    theme: 'pinball-line.theme',
    muted: 'pinball-line.muted',
    best: 'pinball-line.best'
  };

  const language = el('language');
  const dialog = document.querySelector('dialog');
  const toast = el('toast');
  let toastTimer = 0;

  function showToast(message, durationMs = 1800) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = String(message ?? '');
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(STORAGE.lang)); } catch {}
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  function currentT() {
    const code = choice || detectLanguage(navigator.languages, navigator.language);
    return { code, t: messages[code] || messages.en };
  }
  function readStore(key, fallback = '') {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
  }
  function writeStore(key, val) { try { localStorage.setItem(key, String(val)); } catch {} }

  let theme = readStore(STORAGE.theme, 'geo') === 'lcd' ? 'lcd' : 'geo';
  let muted = readStore(STORAGE.muted, '0') === '1';
  AudioFx.setMuted(muted);

  function getBest() { return parseInt(readStore(STORAGE.best, '0'), 10) || 0; }
  function saveBest(score) {
    if (score > getBest()) { writeStore(STORAGE.best, score); return true; }
    return false;
  }

  let state = Engine.createInitialState();
  let isNewBest = false;
  let charging = false;
  let chargeTime = 0;

  globalThis.webAppCanReload = () => state.status === 'ended' || (state.ballsLeft === Engine.BALLS_PER_ROUND && !state.ball);

  function applyTheme() {
    document.body.dataset.theme = theme;
    el('themeToggle').textContent = theme === 'lcd' ? 'LCD' : 'GEO';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'lcd' ? '#d9dfc9' : '#f5f3ec');
  }
  function applyMuteUI() {
    el('muteBtn').setAttribute('aria-pressed', String(muted));
    el('iconSoundOn').hidden = muted;
    el('iconSoundOff').hidden = !muted;
  }

  function syncUI() {
    const best = Math.max(state.score, getBest());
    el('scoreVal').textContent = String(state.score);
    el('bestVal').textContent = String(best);
    el('ballsVal').textContent = String(state.ballsLeft);
    el('bingoVal').textContent = String(state.bingoCount);

    el('mScoreVal').textContent = String(state.score);
    el('mBallsVal').textContent = String(state.ballsLeft);
    el('mBestVal').textContent = String(best);

    el('launchBtn').disabled = state.status !== 'playing' || Boolean(state.ball) || state.ballsLeft <= 0;

    el('stageOverlay').hidden = state.status !== 'ended';
    if (state.status === 'ended') {
      el('newBestBadge').hidden = !isNewBest;
      el('finalScoreVal').textContent = String(state.score);
      el('finalBingoVal').textContent = String(state.bingoCount);
    }
  }

  function translate() {
    const { code, t } = currentT();
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle || 'Pinball Line';
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      if (el(id) && t[id]) el(id).setAttribute('aria-label', t[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key] !== undefined) node.textContent = t[key];
    }
    const moreApps = el('moreApps');
    if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'pinball-line', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    syncUI();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(STORAGE.lang, choice);
      else localStorage.removeItem(STORAGE.lang);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  function resetRound() {
    charging = false;
    chargeTime = 0;
    el('powerFill').style.width = '0%';
    isNewBest = false;
    state = Engine.createInitialState();
    syncUI();
  }

  function currentPower() {
    // Smooth triangle wave oscillation 0.25..1.0 so players can time the exact gauge mark
    const cycle = (chargeTime % 1.4) / 1.4;
    const tri = cycle < 0.5 ? cycle * 2 : (1 - cycle) * 2;
    return 0.25 + tri * 0.75;
  }

  function startCharge() {
    if (state.status !== 'playing' || state.ball || state.ballsLeft <= 0) return;
    charging = true;
    chargeTime = 0;
  }

  function releaseCharge() {
    if (!charging) return;
    const pwr = currentPower();
    charging = false;
    chargeTime = 0;
    el('powerFill').style.width = '0%';
    if (Engine.launch(state, pwr)) {
      AudioFx.launch(pwr);
      syncUI();
    }
  }

  async function handleShare() {
    const { t } = currentT();
    let url = '';
    if (/^https?:$/.test(location.protocol)) {
      url = new URL(location.origin + location.pathname).toString();
    }
    const title = t.appTitle || 'Pinball Line';
    const text = `${title} — ${state.score} (${t.bingos}: ${state.bingoCount})`;
    const summary = url ? `${text}\n${url}` : text;
    if (typeof navigator.share === 'function') {
      try { await navigator.share(url ? { title, text, url } : { title, text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(summary); showToast(t.shareCopied); return; } catch {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = summary;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch { showToast(t.shareFailed); }
  }

  const launchBtn = el('launchBtn');
  launchBtn.addEventListener('pointerdown', e => { e.preventDefault(); startCharge(); });
  launchBtn.addEventListener('pointerup', () => releaseCharge());
  launchBtn.addEventListener('pointercancel', () => { charging = false; el('powerFill').style.width = '0%'; });
  launchBtn.addEventListener('pointerleave', () => { if (charging) releaseCharge(); });

  el('help').onclick = () => dialog.showModal();
  el('themeToggle').onclick = () => { theme = theme === 'geo' ? 'lcd' : 'geo'; writeStore(STORAGE.theme, theme); applyTheme(); };
  el('muteBtn').onclick = () => { muted = !muted; AudioFx.setMuted(muted); writeStore(STORAGE.muted, muted ? '1' : '0'); applyMuteUI(); };
  el('restartBtn').onclick = () => resetRound();
  el('retryBtn').onclick = () => resetRound();
  el('share').onclick = () => handleShare();
  el('overlayShareBtn').onclick = () => handleShare();

  window.addEventListener('keydown', e => {
    if (dialog.open || e.repeat) return;
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); startCharge(); }
    else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); resetRound(); }
    else if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) { el('muteBtn').click(); }
  });
  window.addEventListener('keyup', e => {
    if (e.key === ' ' || e.key === 'ArrowDown') releaseCharge();
  });
  window.addEventListener('blur', () => { charging = false; el('powerFill').style.width = '0%'; });

  const canvas = el('board');
  const ctx = canvas.getContext('2d');

  function getPalette() {
    if (theme === 'lcd') {
      return { bg: '#b4c096', lane: '#a4b186', wall: '#43503d', peg: '#43503d', pegLit: '#1e271b', ball: '#1e271b', slotLit: '#1e271b', text: '#1e271b', textInv: '#b4c096' };
    }
    return { bg: '#1c2023', lane: '#242a2e', wall: '#505a55', peg: '#85918a', pegLit: '#f5f3ec', ball: '#d99b26', slotLit: '#49a078', text: '#f5f3ec', textInv: '#1c2023' };
  }

  function render() {
    const pal = getPalette();
    const playRight = Engine.W - 40;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, Engine.W, Engine.H);

    // Launcher chute on right
    ctx.fillStyle = pal.lane;
    ctx.fillRect(playRight, 60, 40, Engine.H - 60);
    ctx.fillStyle = pal.wall;
    ctx.fillRect(playRight, 76, 3, Engine.H - 76);

    // Spring plunger visual inside chute
    const pwr = charging ? currentPower() : 0;
    const plungerY = Engine.H - 28 + pwr * 20;
    ctx.fillStyle = pal.peg;
    ctx.fillRect(playRight + 10, plungerY, 20, 8);
    ctx.fillRect(playRight + 18, plungerY + 8, 4, Engine.H - plungerY);

    // Waiting marble in chute if ready
    if (!state.ball && state.ballsLeft > 0) {
      ctx.fillStyle = pal.ball;
      ctx.beginPath();
      ctx.arc(playRight + 20, plungerY - Engine.BALL_R - 1, Engine.BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pegs
    for (const p of state.pegs) {
      ctx.fillStyle = p.lit > 0.1 ? pal.pegLit : pal.peg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Engine.PEG_R + (p.lit > 0.1 ? 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom 7 score slots + Bingo lights
    const slotW = playRight / Engine.SLOTS;
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < Engine.SLOTS; i++) {
      const sx = i * slotW;
      const lit = state.litSlots[i];
      ctx.fillStyle = lit ? pal.slotLit : pal.lane;
      ctx.fillRect(sx + 2, Engine.H - 36, slotW - 4, 34);
      ctx.fillStyle = pal.wall;
      ctx.fillRect(sx, Engine.H - 42, 2, 42);
      ctx.fillStyle = lit ? pal.textInv : pal.text;
      ctx.fillText(String(Engine.SLOT_POINTS[i]), sx + slotW / 2, Engine.H - 14);
    }

    // Active ball
    if (state.ball) {
      ctx.fillStyle = pal.ball;
      ctx.beginPath();
      ctx.arc(state.ball.x, state.ball.y, Engine.BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += rawDt;

    if (charging) {
      chargeTime += rawDt;
      el('powerFill').style.width = `${Math.round(currentPower() * 100)}%`;
    }

    let changed = false;
    while (accumulator >= Engine.FIXED_DT) {
      Engine.stepFixed(state, Engine.FIXED_DT);
      accumulator -= Engine.FIXED_DT;
      for (const ev of state.events) {
        if (ev.type === 'peg') AudioFx.peg();
        else if (ev.type === 'bingo') { AudioFx.bingo(); changed = true; }
        else if (ev.type === 'slot') { AudioFx.slot(ev.pts); changed = true; }
        else if (ev.type === 'ended') { isNewBest = saveBest(state.score); changed = true; }
      }
    }

    render();
    if (changed) syncUI();
    requestAnimationFrame(frame);
  }

  applyTheme();
  applyMuteUI();
  translate();
  requestAnimationFrame(frame);
})();

;(function () {
  const fsBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const fsTarget = document.querySelector('.play-col, .stage-col, main');
  if (!fsBtn || !fsTarget) return;
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
    return;
  }
  function toggleFs() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      fsTarget.requestFullscreen().catch(function () {});
    }
  }
  function syncFs() {
    const isFs = !!document.fullscreenElement;
    if (fsExitBtn) fsExitBtn.hidden = !isFs;
  }
  fsBtn.addEventListener('click', toggleFs);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFs();
    }
  });
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { const ta = document.createElement('textarea'); ta.value = u; ta.setAttribute('readonly',''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} document.body.removeChild(ta); }
  });
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
