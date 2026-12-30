'use strict';

(function (root) {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof AudioContext !== 'undefined') {
      try { ctx = new AudioContext(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gainVal = 0.08, endFreq = null, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  const api = {
    setMuted(val) { muted = Boolean(val); },
    launch(power = 0.7) { tone(180 + power * 100, 0.12, 'sawtooth', 0.08, 420 + power * 180); },
    peg() { tone(520 + Math.random() * 180, 0.04, 'triangle', 0.055); },
    slot(pts = 100) { tone(pts >= 500 ? 784 : 440, 0.12, 'square', 0.075, pts >= 500 ? 1046 : 587); },
    bingo() {
      tone(523, 0.08, 'square', 0.08, null, 0);
      tone(659, 0.08, 'square', 0.08, null, 0.08);
      tone(784, 0.08, 'square', 0.08, null, 0.16);
      tone(1046, 0.18, 'square', 0.09, null, 0.24);
    },
    release() {
      if (!ctx) return;
      try {
        if (typeof ctx.close === 'function') ctx.close().catch(() => {});
        else if (typeof ctx.suspend === 'function') ctx.suspend().catch(() => {});
      } catch {}
      ctx = null;
    }
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pagehide', () => api.release());
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PinballLineAudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
