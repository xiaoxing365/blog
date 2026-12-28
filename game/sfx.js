/* 四个小游戏共用的背景音乐 + 音效：全部用 Web Audio 实时合成，不加载任何音频文件。
   接口：GSfx.init(游戏名)  GSfx.play(音效名)  GSfx.bgm(曲名 | null)  GSfx.laser(bool 滋滋声开关)
   右上角（小游戏在 header 里）自动放一个喇叭开关，静音状态记在 localStorage，四页共用。 */
(() => {
  'use strict';
  if (window.GSfx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('gameSfxMuted') === '1'; } catch (e) {}
  let unlocked = false, btn = null;

  function ensure() {
    if (ctx || !AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    musBus = ctx.createGain(); musBus.gain.value = 0.45; musBus.connect(master);
    const len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function freq(x) {
    if (typeof x === 'number') return 440 * Math.pow(2, (x - 69) / 12);
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(x);
    if (!m) return 440;
    const semi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, (12 * (parseInt(m[3], 10) + 1) + semi - 69) / 12);
  }

  function env(g, t, a, dur, v) {
    a = Math.max(0.003, a || 0.005);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, v), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0.02, dur));
  }
  function tone(t, type, f0, f1, dur, vol, dest, a) {
    a = Math.max(0.003, a || 0.005);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + a + dur);
    env(g, t, a, dur, vol);
    o.connect(g).connect(dest || sfxBus);
    o.start(t); o.stop(t + a + dur + 0.08);
  }
  function nz(t, type, f0, f1, dur, vol, Q, dest, a) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (Q != null) f.Q.value = Q;
    const g = ctx.createGain(); env(g, t, a || 0.004, dur, vol);
    s.connect(f).connect(g).connect(dest || sfxBus);
    s.start(t, Math.random() * 1.2);
    s.stop(t + dur + 0.2);
  }

  // ---------------- 音效 ----------------
  const SND = {
    // 通用
    ui(t) { tone(t, 'triangle', 660, 880, 0.055, 0.12); },
    win(t) {
      [['C5', 0], ['E5', 0.09], ['G5', 0.18], ['C6', 0.27]].forEach(([n, d]) => tone(t + d, 'square', freq(n), 0, 0.16, 0.08));
      tone(t + 0.27, 'triangle', freq('C4'), 0, 0.55, 0.14, sfxBus, 0.02);
      tone(t + 0.38, 'sine', freq('E6'), 0, 0.34, 0.07);
      tone(t + 0.46, 'sine', freq('G6'), 0, 0.4, 0.06);
    },
    lose(t) {
      [['G4', 0], ['E4', 0.16], ['C4', 0.32]].forEach(([n, d]) => tone(t + d, 'triangle', freq(n), 0, 0.32, 0.14, sfxBus, 0.012));
      tone(t + 0.5, 'sine', freq('C3'), 0, 0.6, 0.16, sfxBus, 0.03);
    },
    draw(t) {
      tone(t, 'triangle', freq('A4'), 0, 0.18, 0.12);
      tone(t + 0.14, 'triangle', freq('D4'), 0, 0.3, 0.12);
    },
    surrender(t) {
      tone(t, 'triangle', freq('E4'), 0, 0.2, 0.12);
      tone(t + 0.15, 'triangle', freq('C4'), 0, 0.35, 0.12);
    },
    hurt(t) {
      tone(t, 'sawtooth', 330, 100, 0.28, 0.16);
      nz(t, 'lowpass', 800, 180, 0.22, 0.2, 0.8);
    },

    // 贪吃蛇
    eat(t) {
      tone(t, 'square', 988, 0, 0.05, 0.08);
      tone(t + 0.045, 'square', 1319, 0, 0.13, 0.08);
    },
    die(t) {
      tone(t, 'square', 392, 70, 0.5, 0.12);
      tone(t, 'triangle', 196, 45, 0.6, 0.12, sfxBus, 0.01);
    },
    pause(t) {
      tone(t, 'triangle', 784, 0, 0.07, 0.1);
      tone(t + 0.07, 'triangle', 587, 0, 0.11, 0.1);
    },
    resume(t) {
      tone(t, 'triangle', 587, 0, 0.07, 0.1);
      tone(t + 0.07, 'triangle', 784, 0, 0.11, 0.1);
    },

    // 五子棋
    placeP(t) {
      tone(t, 'triangle', 640, 300, 0.06, 0.22);
      nz(t, 'bandpass', 2000, 1400, 0.03, 0.07, 2);
    },
    placeA(t) {
      tone(t, 'triangle', 500, 240, 0.06, 0.18);
      nz(t, 'bandpass', 1600, 1100, 0.03, 0.06, 2);
    },

    // 飞机大战
    shoot(t) { tone(t, 'square', 900, 260, 0.065, 0.032); },
    ehit(t) {
      nz(t, 'bandpass', 2800, 1700, 0.035, 0.09, 2);
      tone(t, 'square', 300, 190, 0.04, 0.04);
    },
    eboom(t) {
      nz(t, 'lowpass', 1100, 140, 0.3, 0.3, 0.8);
      tone(t, 'sine', 150, 45, 0.3, 0.26);
    },
    bigboom(t) {
      nz(t, 'lowpass', 900, 90, 0.55, 0.42, 0.8);
      tone(t, 'sine', 120, 32, 0.55, 0.38);
    },
    eshoot(t) { tone(t, 'triangle', 260, 150, 0.08, 0.045); },
    over(t) {
      nz(t, 'lowpass', 1100, 70, 0.8, 0.45, 0.8);
      tone(t, 'sawtooth', 260, 40, 0.85, 0.16);
      tone(t + 0.3, 'triangle', freq('E4'), 0, 0.3, 0.1);
      tone(t + 0.48, 'triangle', freq('C4'), 0, 0.45, 0.1);
    },

    // 抓住我
    slash(t) {
      nz(t, 'bandpass', 2500, 700, 0.13, 0.24, 1.2);
      nz(t, 'highpass', 3200, 3200, 0.05, 0.08, 0.6);
    },
    hit(t) {
      tone(t, 'sine', 900, 160, 0.12, 0.22);
      nz(t, 'bandpass', 3200, 1200, 0.1, 0.18, 1.4);
    },
    kill(t) {
      tone(t, 'square', 520, 1040, 0.09, 0.07);
      tone(t + 0.07, 'square', 780, 1560, 0.13, 0.06);
    },
    grab1(t) { tone(t, 'sine', 520, 700, 0.08, 0.14); },
    grab2(t) { tone(t, 'sine', 620, 900, 0.09, 0.15); },
    arrow(t) {
      tone(t, 'triangle', 180, 70, 0.14, 0.18, sfxBus, 0.004);
      nz(t, 'bandpass', 1000, 380, 0.22, 0.15, 1);
    },
    arrowWall(t) {
      // 金属叮 + 火花四溅的细碎高频噪声
      tone(t, 'triangle', 2600, 1900, 0.09, 0.13, sfxBus, 0.003);
      nz(t, 'bandpass', 4200, 3000, 0.14, 0.1, 2.5);
      nz(t + 0.03, 'highpass', 5200, 5200, 0.09, 0.07, 0.7);
      nz(t + 0.07, 'highpass', 6000, 6000, 0.07, 0.05, 0.7);
    },
    arrowHit(t) {
      tone(t, 'sine', 1480, 0, 0.08, 0.13);
      tone(t + 0.05, 'sine', 1976, 0, 0.18, 0.11);
      nz(t, 'bandpass', 2800, 3600, 0.08, 0.07, 2);
    },
    laserWarn(t) {
      tone(t, 'sawtooth', 180, 760, 0.42, 0.085, sfxBus, 0.02);
      nz(t, 'bandpass', 1400, 3200, 0.42, 0.07, 5);
    },
    laserFire(t) {
      tone(t, 'sawtooth', 1500, 220, 0.26, 0.14, sfxBus, 0.004);
      nz(t, 'bandpass', 3200, 800, 0.24, 0.18, 2);
    },
    laserPick(t) {
      tone(t, 'square', 440, 880, 0.09, 0.08);
      tone(t + 0.07, 'square', 660, 1320, 0.1, 0.07);
    },
    laserDrop(t) { tone(t, 'triangle', 700, 280, 0.25, 0.12); },
    laserExpire(t) { tone(t, 'triangle', 440, 130, 0.3, 0.12); },
    thunder(t) {
      nz(t, 'highpass', 2600, 2600, 0.08, 0.26, 0.7);
      nz(t + 0.02, 'lowpass', 1200, 80, 0.85, 0.34, 0.8);
      tone(t, 'sine', 100, 34, 0.8, 0.28);
      nz(t + 0.11, 'highpass', 3600, 3600, 0.06, 0.14, 0.7);
    },
    meteorFall(t) { nz(t, 'bandpass', 2600, 420, 0.8, 0.12, 1.2); },
    meteorBoom(t) {
      nz(t, 'lowpass', 900, 90, 0.5, 0.34, 0.8);
      tone(t, 'sine', 110, 36, 0.5, 0.28);
    },
    knock(t) {
      tone(t, 'sine', 220, 70, 0.12, 0.2, sfxBus, 0.003);
      nz(t, 'lowpass', 600, 220, 0.09, 0.12);
    },
    netThrow(t) { nz(t, 'bandpass', 700, 1700, 0.3, 0.16, 1.2); },
    netCatch(t) {
      tone(t, 'triangle', 320, 180, 0.16, 0.16);
      nz(t, 'bandpass', 2400, 900, 0.2, 0.16, 1.5);
    },
    fling(t) {
      nz(t, 'bandpass', 420, 2300, 0.5, 0.18, 1.1);
      tone(t, 'triangle', 300, 600, 0.3, 0.08);
    },
    decoy(t) { tone(t, 'triangle', 520, 300, 0.1, 0.13); },
    blink(t) { tone(t, 'square', 880, 1700, 0.07, 0.055); }
  };
  const COOL = {
    slash: 0.1, hit: 0.06, kill: 0.05, grab1: 0.04, grab2: 0.04,
    arrow: 0.08, arrowWall: 0.04, arrowHit: 0.06,
    laserWarn: 0.25, laserFire: 0.08, laserPick: 0.1, laserDrop: 0.3,
    thunder: 0.2, meteorFall: 0.4, meteorBoom: 0.06,
    knock: 0.08, netThrow: 0.15, netCatch: 0.15, fling: 0.15,
    decoy: 0.08, blink: 0.12,
    shoot: 0.09, ehit: 0.035, eboom: 0.045, bigboom: 0.08, eshoot: 0.1, hurt: 0.15, over: 0.5,
    eat: 0.04, die: 0.3, pause: 0.05, resume: 0.05,
    placeP: 0.04, placeA: 0.04, ui: 0.04, win: 0.3, lose: 0.3, draw: 0.3, surrender: 0.3
  };
  const lastAt = {};
  function play(name) {
    if (muted || !ctx || !unlocked) return;
    const fn = SND[name]; if (!fn) return;
    const now = ctx.currentTime;
    if (now - (lastAt[name] == null ? -1 : lastAt[name]) < (COOL[name] || 0.02)) return;
    lastAt[name] = now;
    try { fn(now + 0.001); } catch (e) { if (window.console) console.warn('GSfx error:', name, e); }
  }

  // ---------------- 镭射炮的循环“滋滋”电流声 ----------------
  let laserWant = false, lGain = null, lSrc = null, lOsc = null, lMod = null;
  function startLaser() {
    if (!ctx || lGain) return;
    const t = ctx.currentTime;
    lGain = ctx.createGain();
    lGain.gain.setValueAtTime(0.0001, t);
    lGain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    lGain.connect(sfxBus);
    lSrc = ctx.createBufferSource(); lSrc.buffer = noiseBuf; lSrc.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 2.2;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1100;
    lSrc.connect(bp).connect(hp).connect(lGain);
    // 46Hz 方波斩波，让电流声“滋滋”地抖
    lOsc = ctx.createOscillator(); lOsc.type = 'square'; lOsc.frequency.value = 46;
    lMod = ctx.createGain(); lMod.gain.value = 0.09;
    lOsc.connect(lMod).connect(lGain.gain);
    lSrc.start(t, Math.random());
    lOsc.start(t);
  }
  function stopLaser() {
    if (!lGain) return;
    const t = ctx.currentTime, g = lGain, s = lSrc, o = lOsc, m = lMod;
    lGain = lSrc = lOsc = lMod = null;
    try { m.disconnect(); } catch (e) {}
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.06);
    } catch (e) {}
    setTimeout(() => { try { s.stop(); o.stop(); g.disconnect(); } catch (e) {} }, 240);
  }
  function laser(on) {
    laserWant = !!on;
    if (on && ctx && unlocked) startLaser();
    else if (!on) stopLaser();
  }

  // ---------------- 背景音乐（四首循环小曲） ----------------
  const _ = 0;
  const TRACKS = {
    // 贪吃蛇：C 大调轻快 8-bit
    snake: {
      bpm: 132, div: 0.25, len: 64,
      mel: [
        'C5', _, 'E5', _, 'G5', _, 'E5', _, 'A5', _, 'G5', _, 'E5', _, 'D5', _,
        'E5', _, 'C5', _, 'D5', _, 'E5', _, 'G5', _, 'A5', _, 'G5', _, _, _,
        'F5', _, 'A5', _, 'C6', _, 'A5', _, 'G5', _, 'E5', _, 'D5', _, 'C5', _,
        'D5', _, 'E5', _, 'G5', _, 'B5', _, 'A5', _, 'G5', _, 'D5', _, _, _
      ],
      melType: 'square', melVol: 0.06, melDur: 0.16,
      bass: [
        'C3', _, _, _, _, _, _, _, 'G2', _, _, _, _, _, _, _,
        'A2', _, _, _, _, _, _, _, 'E3', _, _, _, _, _, _, _,
        'F2', _, _, _, _, _, _, _, 'C3', _, _, _, _, _, _, _,
        'G2', _, _, _, _, _, _, _, 'D3', _, _, _, _, _, _, _
      ],
      bassVol: 0.17, bassDur: 0.34,
      hat: 2, hatVol: 0.02
    },
    // 五子棋：D 五声音阶，安静
    gomoku: {
      bpm: 72, div: 0.5, len: 32,
      mel: [
        'A4', _, 'F#4', 'A4', _, 'B4', 'A4', _,
        'D5', _, 'B4', _, 'A4', _, 'F#4', _,
        'E4', _, 'F#4', 'A4', _, 'B4', _, 'A4',
        'D5', _, 'E5', 'D5', _, 'B4', _, _
      ],
      melType: 'triangle', melVol: 0.11, melDur: 0.7,
      bass: [
        'D3', _, _, _, _, _, _, _,
        'B2', _, _, _, _, _, _, _,
        'A2', _, _, _, _, _, _, _,
        'D3', _, _, _, _, _, _, _
      ],
      bassType: 'sine', bassVol: 0.13, bassDur: 2.2, bassAttack: 0.25
    },
    // 飞机大战：A 小调太空电子
    shooter: {
      bpm: 150, div: 0.25, len: 64,
      mel: [
        'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'C5', 'D5', 'F5', 'A5', 'F5', 'D5', 'F5', 'A5', 'F5',
        'F4', 'A4', 'C5', 'A4', 'F4', 'A4', 'C5', 'A4', 'G4', 'B4', 'D5', 'B4', 'G4', 'B4', 'D5', 'B4',
        'A4', 'C5', 'E5', 'A5', 'G5', 'E5', 'C5', 'E5', 'D5', 'F5', 'A5', 'D6', 'C6', 'A5', 'F5', 'A5',
        'G4', 'B4', 'D5', 'G5', 'F5', 'D5', 'B4', 'D5', 'C5', 'E5', 'G5', 'C6', 'B5', 'G5', 'E5', 'G5'
      ],
      melType: 'square', melVol: 0.045, melDur: 0.07,
      bass: [
        'A2', _, 'A2', _, 'A3', _, 'A2', _, 'A2', _, 'A2', _, 'E3', _, 'A2', _,
        'F2', _, 'F2', _, 'F3', _, 'F2', _, 'F2', _, 'F2', _, 'C3', _, 'F2', _,
        'A2', _, 'A2', _, 'A3', _, 'A2', _, 'A2', _, 'A2', _, 'E3', _, 'A2', _,
        'G2', _, 'G2', _, 'G3', _, 'G2', _, 'G2', _, 'G2', _, 'D3', _, 'G2', _
      ],
      bassVol: 0.15, bassDur: 0.16,
      hat: 2, hatVol: 0.018
    },
    // 抓住我：A 小调俏皮小曲
    catchme: {
      bpm: 128, div: 0.25, len: 64,
      mel: [
        'A4', _, 'C5', _, 'E5', 'D5', 'C5', _, 'B4', _, 'C5', _, 'A4', _, _, _,
        'F4', _, 'A4', _, 'C5', 'B4', 'A4', _, 'G4', _, 'A4', _, 'F4', _, _, _,
        'A4', _, 'C5', _, 'E5', 'D5', 'C5', _, 'B4', _, 'C5', _, 'E5', 'G5', 'E5', _,
        'D5', _, 'C5', _, 'B4', 'A4', 'G4', _, 'A4', _, 'B4', _, 'A4', _, _, _
      ],
      melType: 'square', melVol: 0.06, melDur: 0.14,
      bass: [
        'A2', _, _, _, 'E3', _, _, _, 'A2', _, _, _, 'E3', _, 'A2', _,
        'F2', _, _, _, 'C3', _, _, _, 'G2', _, _, _, 'D3', _, 'G2', _,
        'A2', _, _, _, 'E3', _, _, _, 'A2', _, _, _, 'E3', _, 'A2', _,
        'D3', _, _, _, 'A2', _, _, _, 'E3', _, _, _, 'A2', _, _, _
      ],
      bassVol: 0.16, bassDur: 0.28,
      hat: 4, hatOff: 2, hatVol: 0.022
    }
  };
  let curBgm = null, wantBgm = null, musicTimer = null, musicStep = 0, musicNext = 0;
  function playStep(tr, step, t) {
    const m = tr.mel[step];
    if (m) tone(t, tr.melType || 'triangle', freq(m), 0, tr.melDur || 0.2, tr.melVol || 0.08, musBus, 0.006);
    const b = tr.bass[step];
    if (b) tone(t, tr.bassType || 'triangle', freq(b), 0, tr.bassDur || 0.3, tr.bassVol || 0.15, musBus, tr.bassAttack || 0.015);
    if (tr.hat && step % tr.hat === (tr.hatOff || 0))
      nz(t, 'highpass', 7000, 7000, 0.02, tr.hatVol || 0.02, 0, musBus);
  }
  function schedule() {
    if (!ctx || !curBgm) return;
    const tr = TRACKS[curBgm];
    const sd = 60 / tr.bpm * tr.div;
    let n = 0;
    while (musicNext < ctx.currentTime + 0.2 && n++ < 6) {
      playStep(tr, musicStep, musicNext);
      musicStep = (musicStep + 1) % tr.len;
      musicNext += sd;
    }
    if (musicNext < ctx.currentTime - 0.5) musicNext = ctx.currentTime + 0.05; // 标签页挂起恢复后别追进度
  }
  function stopBgm() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    curBgm = null;
  }
  function startBgm(name) {
    const tr = TRACKS[name];
    if (!tr || !ctx) return;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    curBgm = name; musicStep = 0; musicNext = ctx.currentTime + 0.08;
    musicTimer = setInterval(schedule, 30);
  }
  function bgm(name) {
    wantBgm = name || null;
    if (!ctx || !unlocked) return;
    if (name) { if (name !== curBgm) startBgm(name); }
    else stopBgm();
  }

  // ---------------- 右上角静音按钮 ----------------
  const CSS =
    '#sfx-toggle{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;flex:none;' +
    'padding:0;border:0;border-radius:8px;background:transparent;color:#7d8796;cursor:pointer;' +
    '-webkit-tap-highlight-color:transparent;transition:color .15s,background .15s}' +
    '#sfx-toggle:hover{color:#e8ecf2;background:rgba(255,255,255,.08)}' +
    '#sfx-toggle svg{width:18px;height:18px;display:block}' +
    '#sfx-toggle .off{display:none}' +
    '#sfx-toggle.muted .off{display:block}' +
    '#sfx-toggle.muted .on{display:none}' +
    '#sfx-toggle.muted{color:#5c6675}' +
    'body>#sfx-toggle{position:fixed;right:12px;top:12px;z-index:15;background:rgba(255,255,255,.9);' +
    'border:1px solid #d5dce5;color:#5b6472;box-shadow:0 2px 8px rgba(23,28,36,.08)}' +
    'body>#sfx-toggle:hover{background:#fff;color:#2b303a}' +
    'body>#sfx-toggle.muted{color:#9aa3b2}' +
    'body.playing>#sfx-toggle{right:156px;top:14px}' +
    // 窄屏时认输框左边的空间不够（会压住左上角的状态小字），挪到认输框下面
    '@media (max-width:560px){body.playing>#sfx-toggle{right:12px;top:50px}}';

  function drawBtn() {
    if (!btn) return;
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', muted ? '开启声音' : '静音');
    btn.title = muted ? '开启声音' : '静音';
  }
  function toggle() {
    muted = !muted;
    try { localStorage.setItem('gameSfxMuted', muted ? '1' : '0'); } catch (e) {}
    drawBtn();
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    }
    if (!muted) play('ui');
  }
  function inject() {
    if (btn) return;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    btn = document.createElement('button');
    btn.id = 'sfx-toggle';
    btn.type = 'button';
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M11 5 6 9H3v6h3l5 4z"/>' +
      '<path class="on" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>' +
      '<path class="off" d="M16 9l5 6M21 9l-5 6"/>' +
      '</svg>';
    drawBtn();
    const h = document.querySelector('header');
    if (h) h.appendChild(btn); else document.body.appendChild(btn);
    btn.addEventListener('pointerdown', e => e.stopPropagation());
    btn.addEventListener('pointerup', e => e.stopPropagation());
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggle(); });
  }

  // ---------------- 解锁与入口 ----------------
  function unlock() {
    ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); }
    if (!unlocked) {
      unlocked = true;
      if (wantBgm) startBgm(wantBgm);
      if (laserWant) startLaser();
    }
  }
  // 浏览器要求先有用户手势才能出声：第一次点击/按键时解锁
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true });

  function init(game) {
    inject();
    wantBgm = game || null;
    if (unlocked && ctx && wantBgm && wantBgm !== curBgm) startBgm(wantBgm);
  }

  window.GSfx = { init, play, bgm, laser, isMuted: () => muted };
})();
