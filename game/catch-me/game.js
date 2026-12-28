(() => {
  'use strict';
  const g = window['__ck'+'Guard'+'19'];
  if(!g || g.k !== 0x5A17C3) throw new Error('ERR_TOKEN_00');
  const sfx = window.GSfx || { play(){}, bgm(){}, laser(){} };
  sfx.init('catchme');

  // CC0 精灵：run 10 帧、idle 2 帧，均为 16x16
  const RUN_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAQCAYAAACRBXRYAAABH0lEQVRoge1Zyw7DIAyDaf//y+wwbWIVZRCncQL1pQ/JJDEupWlO66JU55mWRVyY6Pe8MAE2PxUpUSd+dL6Jfo/REdAMDPnlQ82/96ziR+eb6tc1ILruCvkaAuSKLi6DVD/KD6Vfy4DfAg73RoHyU1ISQAh2/Vvpd7YCogUwBWhhNgd2/dvo130FO8KMAB4mzBvc6jdqQMvtjEcDRdoOhtKvZUC22Gyw699Kv14fcBW0NsDRJ3kZWBgQ7GeKG6po3BtvUB/g1if1LL8+Svln16M8JDZavwe+ZBytPjg0jkYSGgaezUXTgMh40R5gqVn/xYb+pLDFt+LVfLQRfOR40FDDVCPxVPTTSpzFvQLICiw18PL69f6E3JBDQ78t5uAFPF178r1RAAMAAAAASUVORK5CYII=';
  const IDLE_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAQCAYAAAB3AH1ZAAAAZUlEQVRIid1UQQ4AIAiy/v9nu7ZmjiRzi4uHBBm6RIrRnDcF+yh+RxUiQPgZCezmmhpWAmqInIbRpoGu+d0KYAEW7g1cROwIEQGy1zSQGjli4CnKDXjQpabwv02A/choAZhfvoIBWO8VEOabqwkAAAAASUVORK5CYII=';
  const runImg = new Image(), idleImg = new Image();
  runImg.src = RUN_SRC; idleImg.src = IDLE_SRC;

  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const holdEl = document.getElementById('hold'), menuEl = document.getElementById('menu');
  const giveupEl = document.getElementById('giveup');
  const endAdEl = document.getElementById('end-ad'), adWrapEl = document.querySelector('.ad-wrap');
  const endRestartEl = document.getElementById('end-restart');
  const subEl = document.getElementById('sub');
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  const rnd = (a,b) => a + Math.random()*(b-a);
  const pick = arr => arr[Math.floor(Math.random()*arr.length)];

  let W = 0, H = 0, SC = 6, DPR = 1;
  // 活动边界：给精灵留出半个身位，贴边时身体不被窗口裁掉
  const edgeX = () => Math.min(8*SC + 6, W/2 - 12);
  const edgeY = () => Math.min(8*SC + 6, H/2 - 12);
  let t = 0, last = 0, tries = 0, hits = 0, netTimes = 0;
  let mx = -999, my = -999, cx = -999, cy = -999, inside = false;
  let grab = 0, shake = 0, stun = 0, hitFlash = 0, throwCd = 0, nearCd = 0, spawnCd = 0;
  let won = false, gaveUp = false, defeated = false, winT = 0, playTime = 0, winReason = '', level = 1, menCount = 1, started = false;
  let playerHits = 0;
  let invT = 0;             // 被流星砸中后的闪烁无敌剩余秒数
  let kbX = 0, kbY = 0;     // 被小人扔来的东西砸中时的光标击退偏移（指数衰减）
  let men = [], aliveCache = [], activeSet = new Set();
  let props = [], decoys = [], puffs = [], slashes = [], floats = [];
  let arrows = [], sparks = [], blades = [], craters = [], beams = [];
  let toolBan = 0, rightDown = false, lastClickT = -1e9, lastDownX = -999, lastDownY = -999;
  let frameId = 0;
  // 镭射炮：全局唯一，60s 限频掉落，拾取后有效 20s
  const laser = {
    state:'none', spawnCd:60, x:0, y:0, vx:0, vy:0, rot:0,
    holder:null, t:20, fireCd:0, aim:-Math.PI/2, lockAngle:-Math.PI/2,
    locked:false, swing:0, warnT:0, pickCd:0, glow:0, on:false
  };
  // rawx/rawy：按下时的真实指针（雪天 cx/cy 有低通延迟）；touch：触屏长按出刀/弓；kx/ky/krx/kry：长按满 1s 进刀模式时的起点
  const press = {active:false, sx:0, sy:0, rawx:0, rawy:0, touch:false, kx:0, ky:0, krx:0, kry:0, t:0, mode:'none', lx:0, ly:0, travel:0, knifeCd:0, pendingGrab:-1};
  // ox/oy：拉弓的真实指针起点，雪天不受 cx/cy 延迟影响
  const bow = {drawing:false, sx:0, sy:0, ox:0, oy:0, mx:0, my:0, power:0};
  const net = {state:'idle', x:0, y:0, vx:0, vy:0, r:36, rot:0,
               t:0, cd:8, cx:0, cy:0, angle:0, angVel:0, radius:0,
               life:0, trail:[], flung:false, owner:null};
  // 天气与自然事件
  let weather = 'clear', weatherT = 18, weatherCd = 18;
  let puddles = [], drops = [], wind = {t:0, dir:1, power:0};
  let fog = 0, eventCd = 12, meteorQ = [], bolts = [];

  // 难度按连续曲线映射到反击强度，任意等级都有封顶，不会数值爆炸
  function diffCfg(){
    const k = 1 - Math.exp(-(clamp(level,1,10000)-1)/3.6);
    return {
      throwMul: 1.55 - k*1.20,
      netProb: 0.16 + k*0.64,
      eventMin: 15 - k*13.5,
      eventMax: 25 - k*22,
      weatherMin: 24 - k*19,
      weatherMax: 36 - k*28,
      netCdMul: Math.max(0.25, 1.25 - k)
    };
  }
  const G = 940;
  const KINDS = [
    {k:'paper',  r:10, fill:'#f1f3f6', stroke:'#c7cfd9'},
    {k:'note',   r:11, fill:'#fff9e6', stroke:'#e4d7a8'},
    {k:'ball',   r:9,  fill:'#edf4fa', stroke:'#b9cde0'},
    {k:'eraser', r:11, fill:'#f5eef0', stroke:'#dcc4cb'},
    {k:'clip',   r:9,  fill:'#f4f6f8', stroke:'#bcc6d2'},
    {k:'pin',    r:8,  fill:'#fdeef0', stroke:'#e4b7c0'}
  ];
  const TALK = ['差一点～','你点的是空气','抓我呀','手速不行','略略略','就差一丢丢',
                '别追了，歇会儿','哈哈，扑空','我就站这儿你也没辙','再试一次？'];
  const FREEZE_TALK = ['卡、卡住了…','哎？动不了了…'];
  const ESCAPE_TALK = ['骗你的～','咻～','想得美'];
  const THROW_TALK = ['接着！','吃我一记～','拿这个砸你','别伸手','接招','纸团伺候','这叫惯性'];
  const SLIP_TALK = ['哎哟～','滑了一下！','地面太滑啦'];

  function showHold(txt, ready){
    if(!holdEl || !holdEl.style) return;
    holdEl.style.display = txt ? 'block' : 'none';
    if(txt){ holdEl.textContent = txt; holdEl.style.color = ready ? '#3aa6e8' : '#9aa3b2'; }
  }
  function updateHud(){
    const lines = [];
    if(press.active && (press.mode==='pending' || press.mode==='bow'))
      lines.push(press.t.toFixed(1)+'s'+(press.mode==='bow'?' · 松手射出':''));
    if(laser.state==='mouse'){
      lines.push('镭射炮 '+laser.t.toFixed(1)+'s · '+(laser.locked?'锁定灼烧':'甩动灼烧'));
      if(rightDown) lines.push('右键：暂停开火');
    } else if(laser.state==='man'){
      lines.push('镭射炮 · 小人持有中');
    } else if(laser.state==='ground' || laser.state==='fall'){
      lines.push('镭射炮 · 可拾取');
    }
    if(toolBan>0) lines.push('工具禁用 '+Math.ceil(toolBan)+'s');
    showHold(lines.join('\n'), press.mode==='bow');
  }
  function say(m, txt, dur){ if(m){ m.bubble = txt; m.bubbleT = dur || 1.3; } }
  function floatTxt(x,y,txt,color){ floats.push({x,y,txt,color:color||'#e06375',life:1.1}); }
  function puff(x,y,color,n){
    for(let i=0;i<(n||10);i++){
      const a=rnd(0,6.283), s=rnd(30,120);
      puffs.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,r:rnd(2,4),life:rnd(.25,.55),color:color||'#8b95a5'});
    }
  }
  function hitRadius(){ return 16*SC*0.45 + 14; }
  function refreshAlive(){ aliveCache = men.filter(m=>!m.dead); }
  function aliveMen(){ return aliveCache; }
  function cfg(){ return diffCfg(); }
  const HUD_COUNT = () => '人数 '+men.length+' · Lv.'+level;
  // 大人数时只有靠近鼠标的一批 + 轮转批次跑完整 AI，其余跑轻量运动，避免卡死
  function pickActive(){
    activeSet.clear();
    const pool = aliveCache;
    if(pool.length <= 60){ for(const m of pool) activeSet.add(m); return; }
    const top = [], NEAR = 30, ROT = 20;
    for(const m of pool){
      const d = (m.x-cx)*(m.x-cx) + (m.y-cy)*(m.y-cy);
      if(top.length >= NEAR && d >= top[NEAR-1].d) continue;
      const full = top.length >= NEAR;
      let i = full ? NEAR-1 : top.length;
      while(i > 0 && top[i-1].d > d){ top[i] = top[i-1]; i--; }
      top[i] = {m, d};
      if(full) top.pop();
    }
    for(const e of top) activeSet.add(e.m);
    const start = (frameId * ROT) % pool.length;
    for(let i=0;i<ROT;i++) activeSet.add(pool[(start+i)%pool.length]);
  }

  function makeMan(id, nearX, nearY){
    let x, y, k=0;
    do{
      x = rnd(edgeX(), W-edgeX()); y = rnd(edgeY(), H-edgeY()); k++;
    } while(Math.hypot(x-cx, y-cy) < 150 && k < 24);
    return {id, x:nearX!==undefined?clamp(nearX,edgeX(),W-edgeX()):x,
            y:nearY!==undefined?clamp(nearY,edgeY(),H-edgeY()):y,
            vx:0, vy:0, face:1, anim:0,
            trick:'normal', trickT:0, guard:0, bubble:'', bubbleT:0,
            ghost:[], wallCd:0, freezeT:0, clickGuard:0,
            slipT:0, slipVx:0, slipVy:0,
            throwCd:rnd(1.0,2.2)*cfg().throwMul,
            nearCd:0, clickStreak:0, dead:false, deadT:0,
            laserBurn:0, laserHitFrame:-1};
  }
  function makeProp(x, y, flying){
    const d = pick(KINDS);
    const o = {x, y, vx:0, vy:0, r:d.r, rot:rnd(0,6.28), angVel:0,
               kind:d.k, fill:d.fill, stroke:d.stroke,
               appear:0, thrown:!!flying, hit:false, rest:false};
    props.push(o);
    return o;
  }
  function seedProps(){
    props.length = 0;
    const n = clamp(Math.round(W*H/48000), 7, 16);
    for(let i=0;i<n;i++){
      let x, y, k=0;
      do{ x = rnd(40, W-40); y = rnd(60, H-40); k++; }
      while(Math.hypot(x-cx, y-cy) < 120 && k < 20);
      const o = makeProp(x, y, false);
      o.appear = 1; o.rest = true;
    }
  }
  function seedWeather(){
    puddles.length = 0; drops.length = 0;
    if(weather === 'rain'){
      for(let i=0;i<clamp(Math.round(W*H/42000), 4, 10);i++)
        puddles.push({x:rnd(50,W-50), y:rnd(60,H-40), r:rnd(26,46), life:rnd(14,26)});
      for(let i=0;i<70;i++) drops.push({x:rnd(0,W), y:rnd(0,H), v:rnd(380,620), l:rnd(9,18)});
    } else if(weather === 'snow'){
      for(let i=0;i<75;i++) drops.push({x:rnd(0,W), y:rnd(0,H), v:rnd(35,85), r:rnd(1,2.6), sw:rnd(0,6.28)});
    }
  }
  function resize(){
    W = window.innerWidth; H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
    cv.style.width = W+'px'; cv.style.height = H+'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = false;
    SC = clamp(Math.min(W,H)/88, 4.6, 7.2);
    if(cx < 0){ cx = W/2; cy = H/2; mx = cx; my = cy; }
    for(const m of men){ m.x = clamp(m.x, edgeX(), W-edgeX()); m.y = clamp(m.y, edgeY(), H-edgeY()); }
    for(const o of props){ o.x = clamp(o.x,20,W-20); o.y = clamp(o.y,20,H-20); }
  }
  window.addEventListener('resize', resize);

  function reset(count, lv){
    menCount = clamp(Math.floor(Number(count)) || 1, 1, 10000);
    level = clamp(Math.floor(Number(lv)) || 1, 1, 10000);
    t = 0; tries = 0; hits = 0; netTimes = 0;
    won = false; gaveUp = false; defeated = false; winT = 0; playTime = 0; winReason = '';
    playerHits = 0; invT = 0; kbX = 0; kbY = 0;
    if(giveupEl){ giveupEl.value = ''; giveupEl.style.display = ''; }
    grab = 0; shake = 0; stun = 0; hitFlash = 0;
    throwCd = 0; nearCd = 0; spawnCd = 0;
    press.active = false; press.mode = 'none'; press.t = 0; press.travel = 0;
    press.knifeCd = 0; press.pendingGrab = -1; bow.drawing = false; showHold('');
    net.state = 'idle'; net.cd = rnd(8,14); net.trail.length = 0; net.flung = false; net.owner = null;
    toolBan = 0; rightDown = false; lastClickT = -1e9; lastDownX = -999; lastDownY = -999;
    laser.state = 'none'; laser.spawnCd = 0; laser.x = 0; laser.y = 0;
    laser.vx = 0; laser.vy = 0; laser.rot = 0; laser.holder = null;
    laser.t = 20; laser.fireCd = 0; laser.aim = -Math.PI/2;
    laser.lockAngle = -Math.PI/2; laser.locked = false; laser.swing = 0;
    laser.warnT = 0; laser.pickCd = 0; laser.glow = 0; laser.on = false;
    props = []; decoys = []; puffs = []; slashes = []; floats = [];
    arrows = []; sparks = []; blades = []; craters = []; meteorQ = []; bolts = []; beams = [];
    men = [];
    for(let i=0;i<menCount;i++){
      if(menCount <= 30){
        const a = (i/menCount)*6.283;
        men.push(makeMan(i, W/2 + Math.cos(a)*Math.min(W,H)*0.22, H/2 + Math.sin(a)*Math.min(W,H)*0.22));
      } else {
        men.push(makeMan(i));
      }
    }
    refreshAlive();
    pickActive();
    weather = 'clear'; weatherT = 12; weatherCd = cfg().weatherMin;
    wind.t = 0; fog = 0; eventCd = rnd(cfg().eventMin, cfg().eventMax);
    seedProps(); seedWeather();
    spawnLaser();
    subEl.textContent = HUD_COUNT()+' · 已击败 0/'+men.length+' · 可按 ESC 退出全屏';
  }
  function startGame(count, lv){
    started = true;
    menuEl.style.display = 'none';
    hideEndAd();
    document.body.classList.add('playing');
    reset(count, lv);
    sfx.bgm('catchme');
    tryFullscreen();
  }
  function showEndAd(){
    if(!endAdEl || !adWrapEl) return;
    endAdEl.appendChild(adWrapEl);
    endAdEl.style.display = 'block';
    if(endRestartEl) endRestartEl.style.display = 'block';
  }
  function hideEndAd(){
    if(!endAdEl || !adWrapEl) return;
    if(adWrapEl.parentElement !== menuEl) menuEl.appendChild(adWrapEl);
    endAdEl.style.display = 'none';
    if(endRestartEl) endRestartEl.style.display = 'none';
  }
  function backToMenu(){
    started = false; won = false;
    sfx.bgm(null); sfx.laser(false);
    document.body.classList.remove('playing');
    menuEl.style.display = 'flex';
    hideEndAd();
    showHold('');
    if(giveupEl){ giveupEl.value = ''; giveupEl.style.display = ''; if(giveupEl.blur) giveupEl.blur(); }
    const cn = document.getElementById('countNum'), dn = document.getElementById('diffNum');
    const cr = document.getElementById('countRange'), dr = document.getElementById('diffRange');
    if(cn) cn.value = String(menCount);
    if(dn) dn.value = String(level);
    if(cr) cr.value = String(clamp(menCount, Number(cr.min), Number(cr.max)));
    if(dr) dr.value = String(clamp(level, Number(dr.min), Number(dr.max)));
    if(document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{});
  }
  function killMan(m, why){
    if(m.dead || won) return;
    m.dead = true; m.deadT = 0; m.bubble = ''; m.bubbleT = 0;
    refreshAlive();
    puff(m.x, m.y, '#e06375', 24); puff(m.x, m.y, '#ffd166', 10);
    sfx.play('kill');
    floatTxt(m.x, m.y-16*SC/2-12, why==='被刀砍中'?'一刀致命':'3/3', '#e06375');
    if(net.owner === m.id && net.state !== 'idle'){
      net.state = 'idle'; net.trail.length = 0; net.flung = false; net.owner = null;
    }
    if(laser.holder === m.id) dropLaser(m.x, m.y);
    shake = 0.8;
    const left = aliveMen().length;
    subEl.textContent = HUD_COUNT()+' · 已击败 '+(men.length-left)+'/'+men.length+' · 可按 ESC 退出全屏';
    if(left === 0) win(why);
  }
  function win(reason){
    if(won) return;
    won = true; winT = 0; winReason = reason;
    showEndAd();
    if(giveupEl) giveupEl.style.display = 'none';
    press.active = false; press.mode = 'none'; press.pendingGrab = -1;
    bow.drawing = false; rightDown = false; showHold('');
    net.state = 'idle'; net.trail.length = 0; net.flung = false; net.owner = null;
    stun = 0; hitFlash = 0;
    sfx.play('win'); sfx.bgm(null); sfx.laser(false);
  }
  function surrender(){
    if(!started || won) return;
    gaveUp = true;
    won = true; winT = 0; winReason = '认输';
    showEndAd();
    press.active = false; press.mode = 'none'; press.pendingGrab = -1;
    bow.drawing = false; rightDown = false; showHold('');
    net.state = 'idle'; net.trail.length = 0; net.flung = false; net.owner = null;
    stun = 0; hitFlash = 0;
    sfx.play('surrender'); sfx.bgm(null); sfx.laser(false);
    if(giveupEl){ giveupEl.value = ''; giveupEl.style.display = 'none'; if(giveupEl.blur) giveupEl.blur(); }
  }
  function lose(reason){
    if(won) return;
    defeated = true;
    won = true; winT = 0; winReason = reason || '被击倒';
    showEndAd();
    press.active = false; press.mode = 'none'; press.pendingGrab = -1;
    bow.drawing = false; rightDown = false; showHold('');
    net.state = 'idle'; net.trail.length = 0; net.flung = false; net.owner = null;
    stun = 0; hitFlash = 0;
    sfx.play('lose'); sfx.bgm(null); sfx.laser(false);
    if(giveupEl) giveupEl.style.display = 'none';
  }
  function hitCursor(x,y,msg,inv){
    if(won || invT > 0) return;   // 闪烁无敌期间不再受伤
    playerHits++;
    stun = Math.max(stun, 0.78); hitFlash = 0.3; shake = Math.max(shake, 0.45);
    puff(x, y, '#e06375', 12);
    sfx.play('hurt');
    floatTxt(x, y-28, msg || pick(['啪！','挨砸了吧','别乱伸手','疼不疼']), '#e06375');
    if(playerHits >= 3) lose('被击中三次');
    else {
      floatTxt(x, y-48, (playerHits===2 ? '再中一次就输 · ' : '再中两次就输 · ') + playerHits + '/3', '#e06375');
      if(inv) invT = inv;
    }
  }

  function tryFullscreen(){
    if(document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    const r = document.documentElement.requestFullscreen();
    if(r && r.catch) r.catch(()=>{});
  }
  function nearSeg(px,py,x1,y1,x2,y2,rad){
    const dx=x2-x1, dy=y2-y1, l2=dx*dx+dy*dy || 1;
    const k=clamp(((px-x1)*dx+(py-y1)*dy)/l2,0,1);
    return Math.hypot(x1+dx*k-px, y1+dy*k-py) < rad;
  }
  function netHoldsMouse(){ return net.state==='catch' || net.state==='spin' || net.state==='fling'; }
  function cursorPos(){ return netHoldsMouse() ? {x:net.x, y:net.y} : {x:cx, y:cy}; }

  // 抛物线投掷：解出初速度，使物体在 T 秒后经过有效鼠标位置
  function throwProp(m){
    const pool = props.filter(o => o.rest && !o.thrown);
    if(!pool.length) return false;
    const src = pool.sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y))
                    [Math.floor(Math.random()*Math.min(3,pool.length))];
    const tx = cx, ty = cy;
    const T = clamp(Math.hypot(tx-src.x, ty-src.y)/560, 0.38, 0.95);
    src.vx = (tx-src.x)/T;
    src.vy = (ty-src.y - 0.5*G*T*T)/T;
    src.angVel = rnd(-14,14);
    src.thrown = true; src.hit = false; src.rest = false; src.appear = 1;
    hits++;
    slashes.push({x1:src.x, y1:src.y, x2:tx, y2:ty, life:0.16});
    say(m, pick(THROW_TALK), 1.0);
    puff(src.x, src.y, '#b8c0cc', 4);
    return true;
  }

  // 渔网：全局互斥，同一时刻最多一个网
  function castNet(m){
    net.state = 'throw'; net.owner = m.id;
    net.x = m.x; net.y = m.y; net.rot = 0;
    net.t = 0.42; net.trail.length = 0; net.flung = false;
    netTimes++;
    say(m, pick(['别动，网住你了～','来张网吧','这回跑不掉了']), 1.2);
    puff(m.x, m.y, '#aeb7c4', 6);
    sfx.play('netThrow');
  }
  function updateNet(dt){
    if(net.state === 'idle'){
      net.cd -= dt;
      const pool = [];
      for(const m of activeSet) if(m.freezeT<=0 && m.slipT<=0) pool.push(m);
      if(net.cd <= 0 && inside && pool.length){
        const m = pick(pool);
        if(Math.random() < cfg().netProb) castNet(m);
        net.cd = rnd(7, 15) * cfg().netCdMul;
      }
      return;
    }
    const owner = men.find(m=>m.id===net.owner);
    if(owner && owner.dead){ net.state='idle'; net.trail.length=0; net.owner=null; return; }
    if(net.state === 'throw'){
      net.t -= dt;
      const dx = cx-net.x, dy = cy-net.y;
      net.x += dx*dt*3.4; net.y += dy*dt*3.4;
      net.rot += dt*5;
      if(net.t <= 0 || Math.hypot(dx,dy) < 28){
        net.x = cx; net.y = cy;
        net.state = 'catch'; net.t = 0.42;
        const c0 = owner || {x:W/2,y:H/2};
        net.cx = c0.x; net.cy = c0.y;
        net.angle = Math.atan2(cy-net.cy, cx-net.cx);
        net.radius = Math.max(75, Math.hypot(cx-net.cx, cy-net.cy));
        stun = Math.max(stun, 0.35);
        toolBan = 30;
        sfx.play('netCatch');
        floatTxt(cx, cy-42, '工具禁用 30s', '#e06375');
        if(owner) say(owner, pick(['网到了！','工具先没收 30s','乖乖转圈吧']), 1.0);
        shake = 0.35;
      }
      return;
    }
    if(net.state === 'catch'){
      net.t -= dt;
      const c0 = owner || {x:W/2,y:H/2};
      net.cx = c0.x; net.cy = c0.y;
      net.radius += (86 - net.radius)*Math.min(1, dt*5);
      net.angle += dt*2.2;
      net.x = net.cx + Math.cos(net.angle)*net.radius;
      net.y = net.cy + Math.sin(net.angle)*net.radius;
      net.rot += dt*4;
      net.trail.push({x:net.x,y:net.y,life:0.5});
      if(net.t <= 0){ net.state = 'spin'; net.t = 1.35; net.angVel = 4.2; }
      return;
    }
    if(net.state === 'spin'){
      net.t -= dt;
      const c0 = owner || {x:W/2,y:H/2};
      net.cx = c0.x; net.cy = c0.y;
      net.angVel += 9.5*dt;
      net.angle += net.angVel*dt;
      net.radius = 78 + Math.sin(t*8)*12;
      net.x = net.cx + Math.cos(net.angle)*net.radius;
      net.y = net.cy + Math.sin(net.angle)*net.radius;
      net.rot += dt*14;
      net.trail.push({x:net.x,y:net.y,life:0.55});
      if(Math.random()<dt*3 && owner) say(owner, pick(['转晕了吧～','抓稳咯！','再快一点','别松手']), 0.7);
      if(net.t <= 0){
        const v = net.angVel*net.radius*1.65;
        net.vx = -Math.sin(net.angle)*v;
        net.vy = Math.cos(net.angle)*v;
        net.state = 'fling'; net.life = 1.5; net.flung = true;
        shake = 0.9; stun = 1.05; hitFlash = 0.4;
        sfx.play('fling');
        floatTxt(net.x, net.y-34, '飞出去咯～！', '#e06375');
        if(owner) say(owner, '拜拜～', 1.0);
        puff(net.x, net.y, '#e06375', 14);
      }
      return;
    }
    if(net.state === 'fling'){
      net.life -= dt;
      net.x += net.vx*dt; net.y += net.vy*dt;
      net.vx *= Math.pow(0.45, dt); net.vy *= Math.pow(0.45, dt);
      net.rot += dt*18;
      net.trail.push({x:net.x,y:net.y,life:0.65});
      if(net.x < 26 || net.x > W-26){ net.vx *= -0.62; net.x = clamp(net.x,26,W-26); shake=0.4; }
      if(net.y < 26 || net.y > H-26){ net.vy *= -0.62; net.y = clamp(net.y,26,H-26); shake=0.4; }
      if(net.life <= 0){
        puff(net.x, net.y, '#aeb7c4', 10);
        net.state = 'idle'; net.cd = rnd(12, 22); net.trail.length = 0; net.owner = null; net.flung = false;
      }
    }
  }

  function startTrick(m, kind){
    m.trick = kind;
    if(kind==='freeze'){ m.trickT = 0.85; say(m, pick(FREEZE_TALK), 1.0); }
    else if(kind==='blink'){ blink(m); m.trickT = 0.4; }
    else if(kind==='decoy'){ spawnDecoys(m); m.trickT = 2.4; }
    else if(kind==='tease'){ m.trickT = 0.7; }
    else m.trickT = 0;
  }
  function blink(m){
    m.ghost.push({x:m.x,y:m.y,face:m.face,life:0.35});
    let nx, ny, k=0;
    do{
      const a = rnd(0,6.283), r = rnd(Math.min(W,H)*0.28, Math.min(W,H)*0.44);
      nx = clamp(W/2 + Math.cos(a)*r, edgeX(), W-edgeX());
      ny = clamp(H/2 + Math.sin(a)*r, edgeY(), H-edgeY());
      k++;
    } while(Math.hypot(nx-cx,ny-cy) < 130 && k < 20);
    m.x = nx; m.y = ny; m.vx = 0; m.vy = 0;
    sfx.play('blink');
    say(m, pick(ESCAPE_TALK), 1.1);
  }
  function spawnDecoys(m){
    decoys.length = 0;
    for(let i=0;i<3;i++){
      const a = rnd(0,6.283);
      decoys.push({x:clamp(m.x+Math.cos(a)*rnd(45,100),edgeX(),W-edgeX()),
                   y:clamp(m.y+Math.sin(a)*rnd(45,100),edgeY(),H-edgeY()),
                   vx:Math.cos(a)*rnd(90,160), vy:Math.sin(a)*rnd(90,160),
                   face:1, anim:rnd(0,1), life:2.4});
    }
  }
  function escapeBurst(m){
    shake = 0.5;
    blink(m);
    m.guard = 0.55;
    say(m, pick(['差一点～','就差这么一丢丢','你点的是空气','略略略','哈哈，扑空']), 1.2);
  }

  function updateProps(dt){
    const floor = H - 14;
    for(const o of props){
      o.appear = Math.min(1, o.appear + dt*3);
      if(o.rest) continue;
      o.vy += G*dt;
      if(wind.t > 0) o.vx += wind.dir*wind.power*dt*2.2;
      o.x += o.vx*dt; o.y += o.vy*dt;
      o.rot += o.angVel*dt;
      // 被扔来的东西砸中只把光标击退，不算被击中
      if(!o.hit && inside && !netHoldsMouse() && stun<=0 &&
         Math.hypot(o.x-cx, o.y-cy) < o.r+20){
        o.hit = true;
        const kdx = cx-o.x, kdy = cy-o.y, kd = Math.hypot(kdx,kdy) || 1;
        kbX = clamp(kbX + kdx/kd*90, -180, 180);
        kbY = clamp(kbY + kdy/kd*90, -180, 180);
        shake = Math.max(shake, 0.25);
        puff(o.x, o.y, '#c7cfd9', 8);
        sfx.play('knock');
        floatTxt(cx, cy-30, pick(['被砸退了','击退！','咚！']), '#5b6472');
      }
      if(o.y + o.r >= floor){
        o.y = floor - o.r;
        o.vy = -o.vy*0.52;
        o.vx *= 0.82; o.angVel *= 0.75;
        if(Math.abs(o.vy) < 45){ o.vy = 0; o.vx *= 0.86; o.angVel *= 0.8; }
      }
      if(o.x < o.r+8){ o.x = o.r+8; o.vx = -o.vx*0.65; }
      if(o.x > W-o.r-8){ o.x = W-o.r-8; o.vx = -o.vx*0.65; }
      if(o.vy === 0 && Math.abs(o.vx) < 8 && Math.abs(o.angVel) < 0.4){
        o.vx = 0; o.vy = 0; o.angVel = 0; o.rest = true; o.thrown = false;
      }
    }
    spawnCd -= dt;
    if(spawnCd <= 0){
      spawnCd = rnd(1.6, 3.2);
      if(props.length < 16){
        const o = makeProp(rnd(40, W-40), rnd(60, H*0.55), false);
        o.rest = true;
      }
    }
  }

  function updateArrows(dt){
    for(const a of arrows){
      a.vy += 90*dt;
      a.x += a.vx*dt; a.y += a.vy*dt;
      a.angle = Math.atan2(a.vy, a.vx);
      a.life -= dt;
      if(!a.dead){
        for(const m of aliveMen()){
          if(m.freezeT>0) continue;
          if(Math.hypot(a.x-m.x, a.y-m.y) < 16*SC*0.42 + 10){
            a.dead = true;
            m.freezeT = 3.0;
            m.trick = 'normal'; m.trickT = 0; m.slipT = 0;
            m.vx = 0; m.vy = 0;
            if(net.owner === m.id){ net.state='idle'; net.trail.length=0; net.owner=null; }
            shake = 0.5;
            say(m, pick(['动不了了…','中箭了！3 秒','别动，冻住啦']), 1.4);
            floatTxt(m.x, m.y-16*SC/2-12, '定身 3s', '#3aa6e8');
            puff(m.x, m.y, '#6fd3ff', 14);
            sfx.play('arrowHit');
            break;
          }
        }
      }
      if(!a.dead && (a.x < 9 || a.x > W-9 || a.y < 9 || a.y > H-9)){
        a.dead = true;
        const hx = clamp(a.x, 9, W-9), hy = clamp(a.y, 9, H-9);
        sparks.push({x:hx, y:hy, angle:a.angle, life:0.95, rot:rnd(0,6.28)});
        puff(hx, hy, '#ff9b3d', 7);
        sfx.play('arrowWall');
        shake = 0.25;
      }
    }
    arrows = arrows.filter(a=>!a.dead && a.life>0);
    sparks = sparks.filter(s=>(s.life-=dt)>0);
  }

  // 镭射炮：全局唯一，60s 内最多掉落 1 把，拾取后有效 20s
  function rayEnd(x, y, angle){
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let d = 1e9;
    if(dx > 0.0001) d = Math.min(d, (W-x)/dx);
    else if(dx < -0.0001) d = Math.min(d, (0-x)/dx);
    if(dy > 0.0001) d = Math.min(d, (H-y)/dy);
    else if(dy < -0.0001) d = Math.min(d, (0-y)/dy);
    return {x:clamp(x+dx*d, 0, W), y:clamp(y+dy*d, 0, H)};
  }
  function spawnLaser(){
    if(laser.state !== 'none') return false;
    laser.state = 'fall';
    laser.x = rnd(60, W-60); laser.y = -28;
    laser.vx = rnd(-45, 45); laser.vy = 80;
    laser.rot = 0; laser.holder = null; laser.t = 20;
    laser.locked = false; laser.fireCd = 0; laser.warnT = 0;
    laser.swing = 0; laser.pickCd = 0;
    laser.spawnCd = 60;
    sfx.play('laserDrop');
    floatTxt(laser.x, 86, '镭射炮掉落！', '#e06375');
    return true;
  }
  function dropLaser(x, y){
    if(laser.holder == null) return;
    laser.state = 'fall'; laser.holder = null; laser.locked = false;
    laser.x = clamp(x, 30, W-30); laser.y = clamp(y, 30, H-30);
    laser.vx = rnd(-90, 90); laser.vy = -140; laser.rot = 0;
    laser.t = 20; laser.fireCd = 0.4; laser.warnT = 0;
    laser.pickCd = 0.8;
    sfx.play('laserExpire');
  }
  function expireLaser(){
    puff(laser.x, laser.y, '#e06375', 10);
    floatTxt(laser.x, laser.y-24, '镭射炮耗尽', '#9aa3b2');
    laser.state = 'none'; laser.holder = null; laser.locked = false;
    laser.warnT = 0; laser.swing = 0;
  }
  function mouseTakeLaser(m){
    laser.state = 'mouse'; laser.holder = 'mouse'; laser.t = 20;
    laser.locked = false; laser.fireCd = 0.05; laser.swing = 0; laser.warnT = 0;
    laser.pickCd = 1.2;
    if(m) say(m, '炮被抢走了！', 1.0);
    sfx.play('laserPick');
    floatTxt(cx, cy-34, '镭射炮 · 20s', '#e06375');
    puff(laser.x, laser.y, '#e06375', 8);
  }
  function manTakeLaser(m){
    laser.state = 'man'; laser.holder = m.id; laser.t = 20;
    laser.x = m.x; laser.y = m.y; laser.locked = false;
    laser.fireCd = rnd(0.9, 1.6)*cfg().throwMul; laser.warnT = 0;
    laser.pickCd = 1.2;
    say(m, pick(['这炮归我啦～','尝尝激光','别抢我的炮']), 1.1);
    sfx.play('laserPick');
    puff(m.x, m.y, '#e06375', 8);
  }
  function fireLaser(angle, m){
    const ox = m ? m.x : cx, oy = m ? m.y : cy;
    const end = rayEnd(ox, oy, angle);
    beams.push({x1:ox, y1:oy, x2:end.x, y2:end.y, life:0.22, max:0.22});
    sparks.push({x:end.x, y:end.y, angle, life:0.7, rot:rnd(0,6.28), red:true});
    puff(ox, oy, '#e06375', 4);
    sfx.play('laserFire');
    shake = Math.max(shake, 0.16);
    if(!m){
      let hit = false;
      for(const man of aliveMen()){
        if(!hit && nearSeg(man.x, man.y, ox, oy, end.x, end.y, 16*SC*0.5+6)){
          hit = true;
          man.freezeT = Math.max(man.freezeT, 3.0);
          man.trick = 'normal'; man.trickT = 0; man.slipT = 0;
          man.vx = 0; man.vy = 0;
          if(net.owner === man.id){ net.state='idle'; net.trail.length=0; net.owner=null; }
          say(man, pick(['被激光定住了…','这光太烫','3 秒动不了']), 1.3);
          floatTxt(man.x, man.y-16*SC/2-12, '定身 3s', '#e06375');
          puff(man.x, man.y, '#e06375', 12);
        }
      }
    } else if(inside && !netHoldsMouse() && stun<=0 &&
              nearSeg(cx, cy, ox, oy, end.x, end.y, 22)){
      hitCursor(cx, cy, '被激光扫到！');
    }
  }
  // 鼠标持续灼烧：命中每帧累计，连续 3 秒即击败，中断快速回落
  function mouseLaserTick(dt){
    const ang = laser.locked ? laser.lockAngle : laser.aim;
    const end = rayEnd(cx, cy, ang);
    if(laser.fireCd <= 0){
      beams.push({x1:cx, y1:cy, x2:end.x, y2:end.y, life:0.14, max:0.14});
      laser.fireCd = 0.11;
    }
    for(const man of aliveMen()){
      if(!nearSeg(man.x, man.y, cx, cy, end.x, end.y, 16*SC*0.5+6)) continue;
      man.laserHitFrame = frameId;
      man.laserBurn += dt;
      man.freezeT = Math.max(man.freezeT, 3.0);
      man.trick = 'normal'; man.trickT = 0; man.slipT = 0;
      man.vx = 0; man.vy = 0;
      if(net.owner === man.id){ net.state='idle'; net.trail.length=0; net.owner=null; }
      if(Math.random() < dt*3) puff(man.x, man.y, '#e06375', 4);
      if(man.laserBurn >= 3){
        killMan(man, '被镭射炮连烧 3 秒');
      } else if(Math.random() < dt*1.2){
        say(man, pick(['激光好烫！','别照了…','快撑不住了']), 0.8);
      }
    }
  }
  function updateLaser(dt){
    laser.spawnCd = Math.max(0, laser.spawnCd-dt);
    laser.pickCd = Math.max(0, laser.pickCd-dt);
    laser.fireCd = Math.max(0, laser.fireCd-dt);
    laser.glow += dt*5;
    for(const man of men){
      if(!man.dead && man.laserBurn>0 && man.laserHitFrame < frameId-1)
        man.laserBurn = Math.max(0, man.laserBurn - dt*3);
    }
    laser.on = false;
    if(laser.state === 'none'){
      if(laser.spawnCd <= 0) spawnLaser();
    } else if(laser.state === 'fall'){
      laser.vy += G*0.55*dt;
      laser.x += laser.vx*dt; laser.y += laser.vy*dt;
      laser.rot += dt*1.5;
      if(laser.x < 26 || laser.x > W-26){ laser.vx *= -0.6; laser.x = clamp(laser.x,26,W-26); }
      if(laser.y + 14 >= H-14){
        laser.y = H-28; laser.vy = -laser.vy*0.42; laser.vx *= 0.7;
        if(Math.abs(laser.vy) < 45){ laser.vy = 0; laser.vx = 0; laser.state = 'ground'; laser.rot = 0; }
      }
    } else if(laser.state === 'mouse'){
      laser.x = cx; laser.y = cy;
      laser.t -= dt;
      laser.swing = Math.max(0, laser.swing-dt);
      if(laser.t <= 0){ expireLaser(); return; }
      laser.on = (laser.locked || laser.swing>0) && !rightDown && toolBan<=0 &&
                 !netHoldsMouse() && stun<=0;
      if(laser.on) mouseLaserTick(dt);
    } else if(laser.state === 'man'){
      const m = men.find(o=>o.id===laser.holder);
      if(!m || m.dead){ dropLaser(laser.x, laser.y); return; }
      laser.x = m.x; laser.y = m.y;
      laser.t -= dt;
      if(laser.t <= 0){ expireLaser(); return; }
      if(m.freezeT>0 || m.slipT>0){ laser.warnT = 0; return; }
      if(laser.warnT > 0){
        laser.warnT -= dt;
        if(laser.warnT <= 0){
          fireLaser(laser.aim, m);
          laser.fireCd = rnd(1.3, 2.4)*cfg().throwMul;
        }
      } else if(laser.fireCd <= 0){
        laser.warnT = 0.45;
        laser.aim = Math.atan2(cy-m.y, cx-m.x);
        sfx.play('laserWarn');
        say(m, '镭射炮瞄准了～', 0.7);
      }
    }
    for(const b of beams) b.life -= dt;
    beams = beams.filter(b=>b.life>0);
  }

  // 天气与自然事件
  function updateWeather(dt){
    weatherT -= dt;
    if(weatherT <= 0){
      weatherCd = rnd(cfg().weatherMin, cfg().weatherMax);
      weatherT = weatherCd;
      weather = pick(['clear','rain','snow']);
      seedWeather();
      floatTxt(W/2, 70, weather==='rain'?'下雨了 · 小心水洼':(weather==='snow'?'下雪了 · 动作都慢了':'天晴了'), '#5b6472');
    }
    for(const p of puddles) p.life -= dt;
    puddles = puddles.filter(p=>p.life>0);
    if(weather==='rain'){
      for(let i=0;i<3;i++){
        const d = pick(drops);
        d.y += d.v*dt; d.x -= 60*dt;
        if(d.y > H){ d.y = -20; d.x = rnd(0,W); }
      }
      if(Math.random()<dt*0.6 && puddles.length < 11)
        puddles.push({x:rnd(50,W-50), y:rnd(60,H-40), r:rnd(26,46), life:rnd(12,22)});
    } else if(weather==='snow'){
      for(const d of drops){
        d.sw += dt*1.4; d.y += d.v*dt; d.x += Math.sin(d.sw)*22*dt;
        if(d.y > H+8){ d.y = -8; d.x = rnd(0,W); }
        if(d.x < 0) d.x = W; if(d.x > W) d.x = 0;
      }
    }
    if(wind.t > 0){
      wind.t -= dt;
      wind.power = Math.sin(clamp(wind.t/1.6,0,1)*Math.PI)*260;
    }
    fog = Math.max(0, fog-dt);
  }
  function triggerEvent(){
    const k = Math.random();
    if(k < 0.4){
      // 流星雨：预警后砸向鼠标附近
      const n = clamp(2 + Math.floor(level/2), 2, 4);
      for(let i=0;i<n;i++){
        const tx = clamp(cx + rnd(-160,160), 40, W-40);
        const ty = clamp(cy + rnd(-120,120), 40, H-40);
        meteorQ.push({x:tx, y:ty, sx:tx-rnd(200,340), sy:ty-rnd(160,280),
                      t:0.9 + i*0.28, warn:0.9 + i*0.28, hit:false});
      }
      sfx.play('meteorFall');
      floatTxt(W/2, 96, '☄ 流星雨！', '#e06375');
    } else if(k < 0.65){
      // 阵风：物件被吹飞，鼠标轻微偏移
      wind.t = 1.6; wind.dir = Math.random()<0.5?-1:1;
      for(const o of props){
        if(o.rest && Math.random()<0.55){ o.rest=false; o.thrown=true; o.vx=wind.dir*rnd(160,340); o.vy=-rnd(60,180); }
      }
      cx = clamp(cx + wind.dir*55, 0, W);
      floatTxt(W/2, 96, '〰 一阵风', '#7fa8d8');
    } else if(k < 0.85){
      fog = 3.2;
      floatTxt(W/2, 96, '≋ 起雾了', '#9aa3b2');
    } else {
      // 雷击
      bolts.push({x:clamp(cx+rnd(-60,60),30,W-30), y:0, t:0.75, hit:false});
      floatTxt(W/2, 96, '⚡ 雷击预警', '#e06375');
    }
  }
  function updateEvents(dt){
    eventCd -= dt;
    if(eventCd <= 0){ triggerEvent(); eventCd = rnd(cfg().eventMin, cfg().eventMax); }
    for(const m of meteorQ){
      m.t -= dt;
      if(!m.hit && m.t <= 0){
        m.hit = true;
        craters.push({x:m.x, y:m.y, life:5});
        puff(m.x, m.y, '#ff9b3d', 12);
        sfx.play('meteorBoom');
        shake = Math.max(shake, 0.4);
        if(inside && !netHoldsMouse() && Math.hypot(cx-m.x, cy-m.y) < 55)
          hitCursor(m.x, m.y, '流星砸中！', 2.0);
      }
    }
    meteorQ = meteorQ.filter(m=>m.t > -0.35);
    for(const b of bolts){
      b.t -= dt;
      if(!b.hit && b.t <= 0){
        b.hit = true;
        puff(b.x, H*0.4, '#ffd166', 14);
        sfx.play('thunder');
        shake = Math.max(shake, 0.6);
        if(inside && !netHoldsMouse() && Math.abs(cx-b.x) < 70)
          hitCursor(b.x, cy, '被雷劈了！');
        for(const m of aliveMen()) if(Math.abs(m.x-b.x)<110){ m.vx += (m.x<b.x?-1:1)*220; m.guard=0.4; }
      }
    }
    bolts = bolts.filter(b=>b.t > -0.4);
    for(const c of craters) c.life -= dt;
    craters = craters.filter(c=>c.life>0);
  }

  function buildGrid(){
    const cell = 95, map = new Map();
    for(const m of aliveCache){
      const key = ((m.x/cell)|0)+','+((m.y/cell)|0);
      let b = map.get(key);
      if(!b){ b = []; map.set(key, b); }
      b.push(m);
    }
    return {cell, map};
  }

  function update(dt){
    t += dt; frameId++;
    if(!started){ return; }
    if(won){
      winT += dt;
      shake = Math.max(0, shake-dt*2);
      puffs = puffs.filter(q=>{ q.life-=dt; q.x+=q.vx*dt; q.y+=q.vy*dt; q.vx*=.94; q.vy*=.94; return q.life>0; });
      floats = floats.filter(q=>{ q.life-=dt; q.y-=26*dt; return q.life>0; });
      return;
    }
    playTime += dt;
    refreshAlive(); pickActive();
    // 雪天鼠标同样迟缓：有效坐标低通跟随真实指针
    const lag = weather==='snow' ? 1-Math.exp(-dt*4.2) : 1;
    cx += (mx-cx)*lag; cy += (my-cy)*lag;
    invT = Math.max(0, invT-dt);
    if(kbX || kbY){
      cx = clamp(cx + kbX, 0, W); cy = clamp(cy + kbY, 0, H);
      const k = Math.exp(-dt*6);
      kbX *= k; kbY *= k;
      if(Math.abs(kbX) < 0.5) kbX = 0;
      if(Math.abs(kbY) < 0.5) kbY = 0;
    }

    if(press.active){
      press.t += dt;
      press.knifeCd = Math.max(0, press.knifeCd-dt);
      const canTool = !netHoldsMouse() && stun<=0 && toolBan<=0;
      if(press.touch){
        // 触屏：长按 1s 进刀模式（直线，长度=手指滑出距离，封顶约 3cm），继续按到 1.5s 转弓
        if(press.mode==='pending' && press.t >= 1.0 && canTool){
          press.mode = 'knife';
          press.kx = cx; press.ky = cy; press.krx = mx; press.kry = my;
        } else if(press.mode==='knife' && press.t >= 1.5 && canTool){
          press.mode = 'bow';
          bow.drawing = true; bow.sx = cx; bow.sy = cy;
          bow.ox = mx; bow.oy = my; bow.mx = mx; bow.my = my;
          const m0 = aliveMen()[0];
          if(m0) say(m0, '弓拉好了，拖一下再松手～', 1.3);
          puff(cx, cy, '#7fa8d8', 5);
        }
      } else if(press.mode==='pending' && press.t >= 1.5 && canTool){
        press.mode = 'bow';
        bow.drawing = true; bow.sx = press.sx; bow.sy = press.sy;
        bow.ox = press.rawx; bow.oy = press.rawy;
        bow.mx = mx; bow.my = my;
        const m0 = aliveMen()[0];
        if(m0) say(m0, '弓拉好了，拖一下再松手～', 1.3);
        puff(press.sx, press.sy, '#7fa8d8', 5);
      }
    }
    for(const b of blades) b.life -= dt;
    blades = blades.filter(b => b.life > 0);
    if(press.pendingGrab > 0){
      press.pendingGrab -= dt;
      if(press.pendingGrab <= 0){ press.pendingGrab = -1; doGrab(); }
    }
    grab = Math.max(0, grab-dt);
    toolBan = Math.max(0, toolBan-dt);
    shake = Math.max(0, shake-dt*2);
    stun = Math.max(0, stun-dt);
    hitFlash = Math.max(0, hitFlash-dt);
    throwCd = Math.max(0, throwCd-dt);
    nearCd = Math.max(0, nearCd-dt);
    puffs = puffs.filter(q=>{ q.life-=dt; q.x+=q.vx*dt; q.y+=q.vy*dt; q.vx*=.94; q.vy*=.94; return q.life>0; });
    slashes = slashes.filter(q=>{ q.life-=dt; return q.life>0; });
    floats = floats.filter(q=>{ q.life-=dt; q.y-=26*dt; return q.life>0; });
    for(const q of net.trail) q.life -= dt;
    net.trail = net.trail.filter(q => q.life > 0);

    updateWeather(dt);
    updateEvents(dt);
    updateProps(dt);
    updateNet(dt);
    updateArrows(dt);
    updateLaser(dt);
    sfx.laser(laser.on);
    updateHud();

    const cur = cursorPos();
    const snowMul = weather==='snow' ? 0.62 : 1;
    const grid = men.length > 60 ? buildGrid() : null;
    for(const m of men){
      if(m.dead){ m.deadT += dt; continue; }
      const full = activeSet.has(m);
      m.guard = Math.max(0, m.guard-dt);
      m.wallCd = Math.max(0, m.wallCd-dt);
      m.bubbleT = Math.max(0, m.bubbleT-dt);
      m.clickGuard = Math.max(0, m.clickGuard-dt);
      m.throwCd = Math.max(0, m.throwCd-dt);
      m.nearCd = Math.max(0, m.nearCd-dt);
      if(m.ghost.length){
        for(let gi=m.ghost.length-1;gi>=0;gi--){
          m.ghost[gi].life -= dt;
          if(m.ghost[gi].life<=0) m.ghost.splice(gi,1);
        }
      }

      const frozen = m.freezeT > 0;
      if(frozen){
        m.freezeT = Math.max(0, m.freezeT-dt);
        m.vx = 0; m.vy = 0;
        if(m.freezeT === 0 && full){ say(m, '解冻～', 1.0); puff(m.x,m.y,'#6fd3ff',10); }
      }
      if(!frozen && full){
        if(m.trickT>0){
          m.trickT -= dt;
          if(m.trickT<=0){
            if(m.trick==='freeze') say(m, '骗你的～', 1.0);
            m.trick = 'normal';
          }
        } else if(Math.random()<dt*0.2){
          startTrick(m, pick(['freeze','blink','decoy','tease','normal']));
        }
        if(m.trick==='freeze' && inside && Math.hypot(m.x-cx,m.y-cy)<78){
          startTrick(m, 'blink'); m.guard = 0.5;
        }
      }
      // 雨天踩水洼滑倒
      if(m.slipT > 0){
        m.slipT -= dt;
        m.x += m.slipVx*dt; m.y += m.slipVy*dt;
        m.slipVx *= Math.pow(0.25, dt); m.slipVy *= Math.pow(0.25, dt);
      } else if(weather==='rain' && !frozen && full){
        for(const pu of puddles){
          if(Math.hypot(m.x-pu.x, m.y-pu.y) < pu.r*0.7 && Math.random()<dt*2.4){
            m.slipT = rnd(0.7, 1.1);
            m.slipVx = m.vx*2.3 + rnd(-90,90); m.slipVy = m.vy*2.3 + rnd(-90,90);
            m.vx = 0; m.vy = 0;
            say(m, pick(SLIP_TALK), 1.0);
            puff(m.x, m.y, '#9fd0f0', 8);
            break;
          }
        }
      }

      const dx = m.x-cur.x, dy = m.y-cur.y, d = Math.hypot(dx,dy) || 1;
      let ax = 0, ay = 0, wallBoost = 1;
      if(m.trick==='freeze' || m.slipT>0){
        m.vx *= 0.82; m.vy *= 0.82;
      } else if(m.trick==='tease' && d>110){
        ax = -dx/d; ay = -dy/d;
      } else {
        const near = inside ? d < 260 : false;
        const sense = near ? Math.min(1, (260-d)/150) : 0.28;
        ax = (dx/d)*sense; ay = (dy/d)*sense;
        const tang = Math.sin(t*1.1 + m.id*1.7)>-0.2 ? 1 : -1;
        ax += (-dy/d)*0.46*sense*tang;
        ay += (dx/d)*0.46*sense*tang;
        ax += Math.cos(t*0.7 + m.id)*0.18; ay += Math.sin(t*0.9 + m.id)*0.18;
        if(full) for(const o of props){
          const odx = m.x-o.x, ody = m.y-o.y, od = Math.hypot(odx,ody) || 1;
          if(od < 62 && o.rest){
            const f = (62-od)/62;
            ax += (odx/od)*f*1.3 + (-ody/od)*f*0.7*tang;
            ay += (ody/od)*f*1.3 + (odx/od)*f*0.7*tang;
            if(od < 24 && m.wallCd<=0 && inside){
              m.wallCd = 1.6; wallBoost = 1.8;
              o.vx += (odx/od)*-180; o.vy += (ody/od)*-180;
              o.rest = false; o.thrown = true;
              puff(o.x, o.y, '#aeb7c4', 5);
            }
          }
        }
        // 小人之间互相避让（大人数走空间网格，避免 O(N²)）
        const avoid = o => {
          if(o === m) return;
          const sx = m.x-o.x, sy = m.y-o.y, sd = Math.hypot(sx,sy) || 1;
          if(sd < 95){ ax += (sx/sd)*(95-sd)/95*1.6; ay += (sy/sd)*(95-sd)/95*1.6; }
        };
        if(grid){
          const gx = (m.x/grid.cell)|0, gy = (m.y/grid.cell)|0;
          let checked = 0;
          for(let ix=gx-1; ix<=gx+1 && checked<12; ix++)
            for(let iy=gy-1; iy<=gy+1 && checked<12; iy++){
              const bucket = grid.map.get(ix+','+iy);
              if(!bucket) continue;
              for(const o of bucket){
                if(o === m) continue;
                avoid(o);
                if(++checked >= 12) break;
              }
            }
        } else {
          for(const o of aliveMen()) avoid(o);
        }
        const mg = 100;
        if(m.x<mg) ax += (mg-m.x)/mg*2.4;
        if(m.x>W-mg) ax -= (m.x-(W-mg))/mg*2.4;
        if(m.y<mg) ay += (mg-m.y)/mg*2.4;
        if(m.y>H-mg) ay -= (m.y-(H-mg))/mg*2.4;
      }
      if(m.slipT<=0){
        const al = Math.hypot(ax,ay);
        if(al>0.01){ ax/=al; ay/=al; }
        const speed = (m.trick==='tease' ? 130 : (d<220 ? 225 + (220-d)*1.5 : 108)) * wallBoost * snowMul;
        m.vx += (ax*speed - m.vx)*Math.min(1, dt*7.5);
        m.vy += (ay*speed - m.vy)*Math.min(1, dt*7.5);
        m.x += m.vx*dt; m.y += m.vy*dt;
      }
      if(Math.abs(m.vx)>22) m.face = m.vx>0 ? 1 : -1;
      m.anim += dt*(Math.hypot(m.vx,m.vy)/95);
      m.x = clamp(m.x, edgeX(), W-edgeX()); m.y = clamp(m.y, edgeY(), H-edgeY());

      // 小人拾取 / 抢夺镭射炮
      if(full && !frozen && m.slipT<=0 && laser.pickCd<=0){
        if((laser.state==='ground' || laser.state==='fall') &&
           Math.hypot(m.x-laser.x, m.y-laser.y) < 34){
          manTakeLaser(m);
        } else if(laser.state==='mouse' &&
                  Math.hypot(m.x-cx, m.y-cy) < 54 && Math.random()<dt*2.2){
          manTakeLaser(m);
        }
      }

      // 绝对抓不到的保底（定身/滑倒/刚点中时暂不弹开）
      if(inside && d < 46 && m.guard<=0 && m.trick!=='freeze' && m.freezeT<=0 &&
         m.slipT<=0 && m.clickGuard<=0 && !netHoldsMouse()){
        const a = Math.atan2(dy,dx);
        m.x = clamp(m.x+Math.cos(a)*26, edgeX(), W-edgeX());
        m.y = clamp(m.y+Math.sin(a)*26, edgeY(), H-edgeY());
        m.vx = Math.cos(a)*260*snowMul; m.vy = Math.sin(a)*260*snowMul;
        m.guard = 0.45;
        if(full) escapeBurst(m);
      }
      // 追太近就顺手抄起东西砸（各小人独立冷却，可同时攻击）
      if(full && inside && d < 130 && m.nearCd<=0 && m.throwCd<=0 && !netHoldsMouse() && m.freezeT<=0 && m.slipT<=0){
        m.nearCd = rnd(1.1, 1.9)*cfg().throwMul;
        throwProp(m);
      }
    }

    for(const q of decoys){
      q.x += q.vx*dt; q.y += q.vy*dt; q.life -= dt;
      if(q.x<28||q.x>W-28) q.vx*=-1;
      if(q.y<28||q.y>H-28) q.vy*=-1;
      q.x=clamp(q.x,28,W-28); q.y=clamp(q.y,28,H-28);
      q.face = q.vx>0?1:-1; q.anim += dt*1.6;
    }
    decoys = decoys.filter(q=>q.life>0);
  }

  function spriteReady(img){ return img.complete && img.naturalWidth > 0; }
  function drawFallbackMan(x,y,face,anim,alpha){
    const s = SC, swing = Math.sin(anim*6.28)*0.55;
    ctx.save();
    ctx.globalAlpha = alpha===undefined?1:alpha;
    ctx.translate(x,y); ctx.scale(face,1);
    ctx.strokeStyle='#1d222b'; ctx.fillStyle='#1d222b';
    ctx.lineWidth=Math.max(2,s*0.19); ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(0,-s*0.36,s*0.16,0,6.283); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0,-s*0.2); ctx.lineTo(0,s*0.16);
    ctx.moveTo(0,-s*0.1); ctx.lineTo(-s*0.25*Math.cos(swing), s*0.06);
    ctx.moveTo(0,-s*0.1); ctx.lineTo(s*0.25*Math.cos(swing), s*0.06);
    ctx.moveTo(0,s*0.16); ctx.lineTo(-s*0.24*Math.sin(swing), s*0.48);
    ctx.moveTo(0,s*0.16); ctx.lineTo(s*0.24*Math.sin(swing), s*0.48);
    ctx.stroke(); ctx.restore();
  }
  function drawSprite(img, frames, x, y, face, anim, alpha){
    const frame = Math.floor(anim)%frames;
    const size = 16*SC;
    if(!spriteReady(img)){ drawFallbackMan(x,y,face,anim,alpha); return; }
    ctx.save();
    ctx.globalAlpha = alpha===undefined?1:alpha;
    ctx.translate(x, y); ctx.scale(face, 1);
    ctx.drawImage(img, frame*16, 0, 16, 16, -size/2, -size/2, size, size);
    ctx.restore();
  }
  function roundRectPath(x,y,w,h,r){
    r = Math.min(r, w/2, h/2);
    ctx.beginPath();
    ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
  function drawBubble(x,y,txt){
    ctx.font='13px "PingFang SC","Microsoft YaHei",sans-serif';
    const w = ctx.measureText(txt).width + 20, h = 28;
    const bx = clamp(x-w/2, 10, W-w-10), by = clamp(y-16*SC/2-38, 10, H-h-10);
    ctx.fillStyle='rgba(255,255,255,.97)';
    ctx.strokeStyle='#dfe3e9'; ctx.lineWidth=1;
    roundRectPath(bx,by,w,h,8); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#2b303a'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(txt, bx+w/2, by+h/2+0.5);
    ctx.textAlign='left'; ctx.textBaseline='alphabetic';
  }
  function drawProp(o){
    ctx.save();
    ctx.globalAlpha = o.appear;
    ctx.translate(o.x, o.y); ctx.rotate(o.rot);
    ctx.fillStyle = o.fill; ctx.strokeStyle = o.stroke; ctx.lineWidth = 1.4;
    const r = o.r;
    if(o.kind==='paper'){
      ctx.beginPath();
      ctx.moveTo(-r,-r*.5); ctx.lineTo(r*.4,-r); ctx.lineTo(r,r*.3);
      ctx.lineTo(r*.2,r); ctx.lineTo(-r,r*.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='rgba(43,48,58,.12)';
      ctx.beginPath(); ctx.moveTo(-r*.4,-r*.1); ctx.lineTo(r*.3,r*.2); ctx.stroke();
    } else if(o.kind==='note'){
      roundRectPath(-r,-r,r*2,r*2,2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='rgba(43,48,58,.12)';
      ctx.beginPath(); ctx.moveTo(-r*.5,-r*.3); ctx.lineTo(r*.5,-r*.3);
      ctx.moveTo(-r*.5,r*.1); ctx.lineTo(r*.2,r*.1); ctx.stroke();
    } else if(o.kind==='ball'){
      ctx.beginPath(); ctx.arc(0,0,r,0,6.283); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='rgba(43,48,58,.1)';
      ctx.beginPath(); ctx.arc(-r*.25,-r*.25,r*.3,0,6.283); ctx.stroke();
    } else if(o.kind==='eraser'){
      roundRectPath(-r*1.3,-r*.7,r*2.6,r*1.4,3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r*.3,-r*.7); ctx.lineTo(-r*.3,r*.7); ctx.stroke();
    } else if(o.kind==='clip'){
      ctx.strokeStyle=o.stroke; ctx.lineWidth=2.2; ctx.lineCap='round';
      ctx.beginPath();
      ctx.moveTo(-r*.5,-r); ctx.lineTo(-r*.5,r*.6);
      ctx.arc(0,r*.6,r*.5,Math.PI,0,true); ctx.lineTo(r*.5,-r*.7);
      ctx.arc(r*.15,-r*.7,r*.35,0,Math.PI,true); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0,0,r*.55,0,6.283); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0,-r*1.3); ctx.lineTo(0,-r*.45); ctx.stroke();
    }
    ctx.restore();
  }
  function drawNet(){
    if(net.state === 'idle') return;
    for(const q of net.trail){
      ctx.globalAlpha = clamp(q.life*1.3,0,.45);
      ctx.fillStyle='#8b95a5';
      ctx.beginPath(); ctx.arc(q.x,q.y,3,0,6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const owner = men.find(m=>m.id===net.owner) || {x:W/2,y:H/2};
    ctx.strokeStyle='#9aa4b3'; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.moveTo(owner.x,owner.y);
    ctx.quadraticCurveTo((owner.x+net.x)/2,(owner.y+net.y)/2+26,net.x,net.y); ctx.stroke();
    ctx.save();
    ctx.translate(net.x, net.y); ctx.rotate(net.rot);
    ctx.beginPath(); ctx.arc(0,0,net.r,0,6.283);
    ctx.fillStyle='rgba(240,243,247,.52)'; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle='#8b95a5'; ctx.lineWidth=1;
    for(let i=-net.r*2;i<=net.r*2;i+=12){
      ctx.beginPath(); ctx.moveTo(i,-net.r*2); ctx.lineTo(i+net.r*2,net.r*2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i,net.r*2); ctx.lineTo(i+net.r*2,-net.r*2); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle='#6f7a8a'; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.arc(0,0,net.r,0,6.283); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle='#e06375'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(net.x,net.y,8,0,6.283); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(net.x-4,net.y); ctx.lineTo(net.x+4,net.y);
    ctx.moveTo(net.x,net.y-4); ctx.lineTo(net.x,net.y+4); ctx.stroke();
  }
  function drawArrow(a){
    ctx.save(); ctx.translate(a.x,a.y); ctx.rotate(a.angle);
    ctx.strokeStyle='rgba(43,48,58,.16)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(-24,0); ctx.lineTo(-50,0); ctx.stroke();
    ctx.strokeStyle='#2b303a'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-22,0); ctx.lineTo(8,0); ctx.stroke();
    ctx.fillStyle='#2b303a';
    ctx.beginPath(); ctx.moveTo(16,0); ctx.lineTo(6,-4); ctx.lineTo(6,4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#e06375'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(-18,0); ctx.lineTo(-26,-4);
    ctx.moveTo(-18,0); ctx.lineTo(-26,4); ctx.stroke();
    ctx.restore();
  }
  function drawSpark(s){
    const a = clamp(s.life/0.95,0,1);
    ctx.save(); ctx.globalAlpha=a*0.75; ctx.translate(s.x,s.y); ctx.rotate(s.angle);
    ctx.strokeStyle='#2b303a'; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-22,0); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.globalAlpha=a; ctx.translate(s.x,s.y); ctx.rotate(s.rot);
    const R = 18 + (1-a)*9;
    ctx.strokeStyle = s.red ? '#ff3b4e' : '#ff9b3d'; ctx.lineWidth=2.4; ctx.lineCap='round';
    for(let i=0;i<8;i++){
      const ang = i*Math.PI/4, r2 = i%2===0 ? R : R*0.62;
      ctx.beginPath(); ctx.moveTo(Math.cos(ang)*5, Math.sin(ang)*5);
      ctx.lineTo(Math.cos(ang)*r2, Math.sin(ang)*r2); ctx.stroke();
    }
    ctx.fillStyle = s.red ? '#ffd6da' : '#ffd166';
    ctx.beginPath(); ctx.arc(0,0,5,0,6.283); ctx.fill();
    ctx.fillStyle='#fff7e0';
    ctx.beginPath(); ctx.arc(0,0,2.2,0,6.283); ctx.fill();
    ctx.restore();
  }
  function drawBow(){
    if(!bow.drawing) return;
    const pull = Math.min(115, Math.hypot(bow.mx-bow.ox, bow.my-bow.oy));
    const shoot = Math.atan2(bow.my-bow.oy, bow.mx-bow.ox) + Math.PI;
    const power = clamp(pull/115,0,1);
    const L = 44 + power*14;
    ctx.save();
    ctx.translate(bow.sx, bow.sy); ctx.rotate(shoot);
    ctx.strokeStyle='#5b6472'; ctx.lineWidth=3.2; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(6,-L);
    ctx.quadraticCurveTo(-16-power*8, 0, 6, L); ctx.stroke();
    ctx.strokeStyle='#9aa4b3'; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.moveTo(6,-L); ctx.lineTo(-pull,0); ctx.lineTo(6,L); ctx.stroke();
    const jitter = Math.sin(t*35)*power*1.2;
    ctx.strokeStyle='#2b303a'; ctx.lineWidth=2.2;
    ctx.beginPath(); ctx.moveTo(-pull,jitter); ctx.lineTo(22,jitter); ctx.stroke();
    ctx.fillStyle='#2b303a';
    ctx.beginPath(); ctx.moveTo(30,jitter); ctx.lineTo(20,jitter-5); ctx.lineTo(20,jitter+5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#e06375'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(-pull+4,jitter); ctx.lineTo(-pull-4,jitter-5);
    ctx.moveTo(-pull+4,jitter); ctx.lineTo(-pull-4,jitter+5); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = power>0.85 ? '#e06375' : '#7fa8d8'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(bow.sx,bow.sy,34,-Math.PI/2,-Math.PI/2+power*6.283); ctx.stroke();
    if(pull>18){
      ctx.fillStyle='#9aa3b2'; ctx.font='11px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign='center'; ctx.fillText('松手射出 · 反方向', bow.sx, bow.sy-44); ctx.textAlign='left';
    }
  }
  function drawBlades(){
    for(const b of blades){
      const a = clamp(b.life/b.max,0,1);
      ctx.save(); ctx.globalAlpha=a; ctx.lineCap='round';
      ctx.strokeStyle='rgba(111,211,255,.35)'; ctx.lineWidth=9*a;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.strokeStyle='#2b303a'; ctx.lineWidth=2.6*a;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.strokeStyle='#fff'; ctx.lineWidth=1*a;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.restore();
    }
  }
  function drawPressCharge(){
    if(!press.active) return;
    if(!(press.mode==='pending' || (press.touch && press.mode==='knife'))) return;
    const k = clamp(press.t/1.5,0,1);
    ctx.save();
    ctx.strokeStyle='rgba(43,48,58,.12)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(press.sx,press.sy,22,0,6.283); ctx.stroke();
    ctx.strokeStyle= k>0.85 ? '#3aa6e8' : '#9aa4b3'; ctx.lineWidth=2.4;
    ctx.beginPath(); ctx.arc(press.sx,press.sy,22,-Math.PI/2,-Math.PI/2+k*6.283); ctx.stroke();
    const txt = press.touch
      ? (press.mode==='knife' ? '刀已就绪 · 1.5s 换弓' : '长按 1s 直线出刀 · 1.5s 出弓')
      : '滑动出刀 · 长按1.5s出弓';
    ctx.fillStyle='#9aa3b2'; ctx.font='11px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign='center'; ctx.fillText(txt, press.sx, press.sy-32);
    ctx.textAlign='left'; ctx.restore();
  }
  function drawLaserCannon(x, y, angle, alpha){
    ctx.save();
    ctx.globalAlpha = alpha===undefined?1:alpha;
    ctx.translate(x,y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(224,99,117,.16)';
    ctx.beginPath(); ctx.arc(0,0,20,0,6.283); ctx.fill();
    ctx.fillStyle = '#e06375';
    roundRectPath(-13,-6,20,12,3); ctx.fill();
    ctx.strokeStyle = '#b84052'; ctx.lineWidth = 1.2;
    roundRectPath(-13,-6,20,12,3); ctx.stroke();
    ctx.fillStyle = '#ff3b4e';
    roundRectPath(4,-4,14,8,2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-4,0,3,0,6.283); ctx.fill();
    ctx.restore();
  }
  function drawLaser(){
    for(const b of beams){
      const a = clamp(b.life/b.max,0,1);
      ctx.save(); ctx.lineCap='round';
      ctx.globalAlpha = a*0.22; ctx.strokeStyle='#ff3b4e'; ctx.lineWidth=12;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.globalAlpha = a*0.88; ctx.strokeStyle='#ff3b4e'; ctx.lineWidth=4;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle='#fff3f4'; ctx.lineWidth=1.3;
      ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke();
      ctx.restore();
    }
    for(const m of men){
      if(m.dead || m.laserBurn <= 0) continue;
      const w = 38, bh = 4, bx = m.x-w/2, by = m.y-16*SC/2-26;
      ctx.fillStyle = 'rgba(224,99,117,.18)';
      roundRectPath(bx, by, w, bh, 2); ctx.fill();
      ctx.fillStyle = '#ff3b4e';
      roundRectPath(bx, by, w*clamp(m.laserBurn/3,0,1), bh, 2); ctx.fill();
      ctx.fillStyle = '#e06375'; ctx.font='700 10px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign='center'; ctx.fillText('灼烧 '+m.laserBurn.toFixed(1)+'s', m.x, by-4);
      ctx.textAlign='left';
    }
    if(laser.state === 'none') return;
    if(laser.state === 'ground' || laser.state === 'fall'){
      const pulse = 0.5+0.5*Math.sin(laser.glow);
      ctx.save();
      ctx.globalAlpha = 0.18+pulse*0.16;
      ctx.strokeStyle='#e06375'; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.arc(laser.x, laser.y, 22+pulse*4, 0, 6.283); ctx.stroke();
      ctx.restore();
      drawLaserCannon(laser.x, laser.y, laser.rot, 1);
      if(laser.state === 'ground'){
        ctx.fillStyle='#e06375'; ctx.font='11px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign='center'; ctx.fillText('镭射炮', laser.x, laser.y+32);
        ctx.textAlign='left';
      }
    } else if(laser.state === 'mouse'){
      const ang = laser.locked ? laser.lockAngle : laser.aim;
      const end = rayEnd(cx, cy, ang);
      if(laser.on){
        ctx.save(); ctx.lineCap='round';
        ctx.globalAlpha = 0.24; ctx.strokeStyle='#ff3b4e'; ctx.lineWidth=12;
        ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(end.x,end.y); ctx.stroke();
        ctx.globalAlpha = 0.95; ctx.strokeStyle='#ff3b4e'; ctx.lineWidth=4;
        ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(end.x,end.y); ctx.stroke();
        ctx.globalAlpha = 1; ctx.strokeStyle='#fff3f4'; ctx.lineWidth=1.4;
        ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(end.x,end.y); ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = laser.locked ? 'rgba(224,99,117,.45)' : 'rgba(224,99,117,.18)';
        ctx.lineWidth = laser.locked ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(end.x,end.y); ctx.stroke();
        ctx.restore();
      }
      drawLaserCannon(cx+18, cy+16, ang, toolBan>0 ? 0.35 : 1);
      if(laser.locked){
        ctx.fillStyle='#e06375'; ctx.font='11px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign='center'; ctx.fillText('锁定 · 持续灼烧', cx, cy-34); ctx.textAlign='left';
      }
    } else if(laser.state === 'man'){
      const m = men.find(o=>o.id===laser.holder);
      if(m){
        if(laser.warnT > 0){
          const end = rayEnd(m.x, m.y, laser.aim);
          ctx.save();
          ctx.strokeStyle='rgba(255,59,78,.65)'; ctx.lineWidth=1.6; ctx.setLineDash([7,5]);
          ctx.beginPath(); ctx.moveTo(m.x,m.y); ctx.lineTo(end.x,end.y); ctx.stroke();
          ctx.setLineDash([]); ctx.restore();
        }
        drawLaserCannon(m.x, m.y-16*SC*0.35, laser.aim, 1);
        ctx.fillStyle='#e06375'; ctx.font='700 11px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign='center'; ctx.fillText(laser.t.toFixed(1)+'s', m.x, m.y-16*SC/2-14);
        ctx.textAlign='left';
      }
    }
  }
  function drawFreeze(){
    for(const m of men){
      if(m.dead || m.freezeT<=0) continue;
      const r = 16*SC*0.62;
      ctx.save();
      ctx.strokeStyle='rgba(111,211,255,.45)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(m.x,m.y,r,0,6.283); ctx.stroke();
      ctx.strokeStyle='#3aa6e8'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.arc(m.x,m.y,r,-Math.PI/2,-Math.PI/2+(m.freezeT/3)*6.283); ctx.stroke();
      ctx.fillStyle='#3aa6e8'; ctx.font='700 13px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign='center'; ctx.fillText(m.freezeT.toFixed(1)+'s', m.x, m.y-r-8); ctx.textAlign='left';
      ctx.restore();
    }
  }
  function drawWeather(){
    if(weather==='rain'){
      ctx.fillStyle='rgba(120,170,215,.13)'; ctx.strokeStyle='rgba(120,170,215,.3)'; ctx.lineWidth=1;
      for(const pu of puddles){
        ctx.globalAlpha = clamp(pu.life/3,0,1);
        ctx.beginPath(); ctx.ellipse(pu.x,pu.y,pu.r,pu.r*0.42,0,0,6.283); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha=1;
      ctx.strokeStyle='rgba(110,160,210,.32)'; ctx.lineWidth=1;
      for(const d of drops){
        ctx.beginPath(); ctx.moveTo(d.x,d.y); ctx.lineTo(d.x-2,d.y+d.l); ctx.stroke();
      }
    } else if(weather==='snow'){
      ctx.fillStyle='rgba(140,180,220,.45)';
      for(const d of drops){
        ctx.beginPath(); ctx.arc(d.x,d.y,d.r,0,6.283); ctx.fill();
      }
    }
    if(fog>0){
      ctx.fillStyle='rgba(240,244,248,'+(clamp(fog/3.2,0,1)*0.78)+')';
      ctx.fillRect(0,0,W,H);
    }
    for(const c of craters){
      ctx.globalAlpha = clamp(c.life/5,0,1)*0.35;
      ctx.fillStyle='#8b95a5';
      ctx.beginPath(); ctx.ellipse(c.x,c.y,24,9,0,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1;
    for(const m of meteorQ){
      if(m.hit) continue;
      const k = 1 - clamp(m.t/m.warn,0,1);
      ctx.strokeStyle='rgba(224,99,117,'+(0.3+k*0.6)+')'; ctx.lineWidth=1.6;
      ctx.setLineDash([4,4]);
      ctx.beginPath(); ctx.arc(m.x,m.y,26-k*10,0,6.283); ctx.stroke();
      ctx.setLineDash([]);
      const hx = m.x - (1-k)*220, hy = m.y - (1-k)*180;
      ctx.strokeStyle='#ff9b3d'; ctx.lineWidth=2.4;
      ctx.beginPath(); ctx.moveTo(hx,hy); ctx.lineTo(hx+26,hy+20); ctx.stroke();
      ctx.fillStyle='#ffd166';
      ctx.beginPath(); ctx.arc(hx+26,hy+20,4,0,6.283); ctx.fill();
    }
    for(const b of bolts){
      if(b.hit) continue;
      ctx.strokeStyle='rgba(224,99,117,.5)'; ctx.lineWidth=2; ctx.setLineDash([5,5]);
      ctx.beginPath(); ctx.moveTo(b.x,0); ctx.lineTo(b.x,H*0.7); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  function drawWin(){
    ctx.fillStyle='rgba(255,255,255,.92)'; ctx.fillRect(-10,-10,W+20,H+20);
    for(const q of puffs){
      ctx.globalAlpha=clamp(q.life*2.5,0,1); ctx.fillStyle=q.color;
      ctx.beginPath(); ctx.arc(q.x,q.y,q.r,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1;
    for(const f of floats){
      ctx.globalAlpha = clamp(f.life*1.6,0,1);
      ctx.fillStyle = f.color; ctx.font='700 15px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign='center'; ctx.fillText(f.txt, f.x, f.y);
      ctx.textAlign='left'; ctx.globalAlpha=1;
    }
    if(gaveUp || defeated){
      ctx.save(); ctx.translate(W/2, H/2-86);
      ctx.strokeStyle='#e06375'; ctx.lineWidth=5; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(-18,-18); ctx.lineTo(18,18);
      ctx.moveTo(18,-18); ctx.lineTo(-18,18); ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(W/2, H/2-86);
      ctx.rotate(Math.min(1, winT/0.35)*Math.PI/2);
      drawSprite(idleImg, 2, 0, 0, 1, 0, 1);
      ctx.restore();
    }
    ctx.fillStyle= (gaveUp && !defeated) ? '#5b6472' : '#e06375';
    ctx.font='700 42px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign='center'; ctx.fillText(defeated ? '被击倒了' : (gaveUp ? '认输了' : '你赢了！'), W/2, H/2+10);
    ctx.fillStyle='#5b6472'; ctx.font='14px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(defeated
      ? HUD_COUNT()+' · 已击败 '+(men.length-aliveMen().length)+'/'+men.length+' · 用时 '+playTime.toFixed(1)+'s · 被击中 3 次'
      : (gaveUp
        ? HUD_COUNT()+' · 已击败 '+(men.length-aliveMen().length)+'/'+men.length+' · 用时 '+playTime.toFixed(1)+'s'
        : HUD_COUNT()+' · 最后一击：'+winReason+' · 用时 '+playTime.toFixed(1)+'s · 尝试 '+tries+' 次'), W/2, H/2+42);
    ctx.fillStyle='#9aa3b2'; ctx.font='12px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('点击返回选难度 / 按 R 再来一局', W/2, H/2+72);
    ctx.textAlign='left';
    if(inside){
      ctx.strokeStyle='#2b303a'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(mx,my,16,0,6.283); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx-5,my); ctx.lineTo(mx+5,my);
      ctx.moveTo(mx,my-5); ctx.lineTo(mx,my+5); ctx.stroke();
    }
  }
  function drawManFull(m){
    const moving = true;
    if(m.dead){
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(Math.min(1, m.deadT/0.35)*Math.PI/2);
      drawSprite(idleImg, 2, 0, 0, 1, 0, Math.max(0.35, 1-m.deadT*0.8));
      ctx.restore();
      return;
    }
    ctx.fillStyle='rgba(43,48,58,.1)';
    ctx.beginPath(); ctx.ellipse(m.x,m.y+16*SC/2,SC*1.8,SC*0.4,0,0,6.283); ctx.fill();
    if(m.bubbleT>0 && m.bubble) drawBubble(m.x,m.y,m.bubble);
    drawSprite(moving?runImg:idleImg, moving?10:2, m.x, m.y, m.face, m.anim, 1);
    if(m.slipT>0){
      ctx.strokeStyle='#7fa8d8'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(m.x,m.y-16*SC/2-10,5,0,6.283); ctx.stroke();
    }
  }
  function draw(){
    ctx.save();
    if(shake>0) ctx.translate(rnd(-3,3)*shake, rnd(-3,3)*shake);
    ctx.fillStyle='#fff'; ctx.fillRect(-10,-10,W+20,H+20);
    if(!started){ ctx.restore(); return; }
    if(won){ drawWin(); ctx.restore(); return; }

    for(const o of props) drawProp(o);
    drawWeather();

    const crowd = men.length > 60;
    for(const m of men){
      if(crowd && !activeSet.has(m)) continue;
      for(const g of m.ghost) drawSprite(runImg,10,g.x,g.y,g.face,0,g.life*1.4);
    }
    for(const q of decoys){
      ctx.fillStyle='rgba(43,48,58,.07)';
      ctx.beginPath(); ctx.ellipse(q.x,q.y+16*SC/2,SC*1.6,SC*0.35,0,0,6.283); ctx.fill();
      drawSprite(runImg,10,q.x,q.y,q.face,q.anim,Math.min(0.55,q.life)*0.9);
    }
    if(crowd){
      // 大人数批量画点，近处/活跃小人仍画完整精灵
      ctx.fillStyle='rgba(43,48,58,.22)';
      ctx.beginPath();
      for(const m of men){
        if(activeSet.has(m)) continue;
        const r = m.dead ? 1.6 : 3;
        ctx.moveTo(m.x+r, m.y); ctx.arc(m.x, m.y, r, 0, 6.283);
      }
      ctx.fill();
      for(const m of men) if(activeSet.has(m)) drawManFull(m);
    } else {
      for(const m of men) drawManFull(m);
    }
    drawFreeze();

    for(const q of puffs){
      ctx.globalAlpha=clamp(q.life*2.5,0,1); ctx.fillStyle=q.color;
      ctx.beginPath(); ctx.arc(q.x,q.y,q.r,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1;
    for(const q of slashes){
      ctx.globalAlpha = clamp(q.life*6,0,1);
      ctx.strokeStyle='#e06375'; ctx.lineWidth=2; ctx.setLineDash([6,5]);
      ctx.beginPath(); ctx.moveTo(q.x1,q.y1); ctx.lineTo(q.x2,q.y2); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha=1;
    }
    for(const f of floats){
      ctx.globalAlpha = clamp(f.life*1.6,0,1);
      ctx.fillStyle = f.color; ctx.font='700 15px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign='center'; ctx.fillText(f.txt, f.x, f.y);
      ctx.textAlign='left'; ctx.globalAlpha=1;
    }
    drawNet();
    for(const a of arrows) drawArrow(a);
    for(const s of sparks) drawSpark(s);
    drawBow();
    drawBlades();
    drawPressCharge();
    drawLaser();

    // 被流星砸中后闪烁无敌 2 秒
    if(inside && !netHoldsMouse() && (invT<=0 || Math.floor(t*10)%2===0)){
      const c = stun>0 ? '#e06375' : '#2b303a';
      const r = grab>0 ? 10+(0.25-grab)*40 : 16;
      ctx.strokeStyle = c; ctx.lineWidth = stun>0 ? 3 : 2;
      ctx.beginPath(); ctx.arc(cx,cy,r,0,6.283); ctx.stroke();
      if(stun>0){
        ctx.beginPath(); ctx.moveTo(cx-9,cy-9); ctx.lineTo(cx+9,cy+9);
        ctx.moveTo(cx+9,cy-9); ctx.lineTo(cx-9,cy+9); ctx.stroke();
        ctx.fillStyle='#e06375'; ctx.font='12px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign='center'; ctx.fillText('晕', cx, cy-r-8); ctx.textAlign='left';
      } else {
        ctx.beginPath(); ctx.moveTo(cx-5,cy); ctx.lineTo(cx+5,cy);
        ctx.moveTo(cx,cy-5); ctx.lineTo(cx,cy+5); ctx.stroke();
      }
      if(grab>0){
        ctx.fillStyle='rgba(224,99,117,.12)';
        ctx.beginPath(); ctx.arc(cx,cy,r,0,6.283); ctx.fill();
      }
    }
    if(hitFlash>0){
      ctx.fillStyle='rgba(224,99,117,'+(hitFlash*0.5)+')';
      ctx.fillRect(0,0,W,H);
    }
    ctx.restore();
  }

  // 刀只认小人身体/头部：精灵可见像素占 16 格里的 x3~12、y0~15，换算成以中心为原点 ±5SC × ±8SC 的矩形。
  // 不用大圆（旧半径 8SC+8）也不认定身时半径 9.92SC 的蓝圈——刀线真穿过这个矩形才算砍中。
  function bladeHitsMan(m, x1, y1, x2, y2){
    const hw = 5*SC, hh = 8*SC;
    const dx = x2-x1, dy = y2-y1;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1-(m.x-hw), (m.x+hw)-x1, y1-(m.y-hh), (m.y+hh)-y1];
    for(let i=0;i<4;i++){
      if(Math.abs(p[i]) < 1e-9){ if(q[i] < 0) return false; continue; }
      const r = q[i]/p[i];
      if(p[i] < 0){ if(r > t1) return false; if(r > t0) t0 = r; }
      else { if(r < t0) return false; if(r < t1) t1 = r; }
    }
    return true;
  }
  function slashKnife(x1,y1,x2,y2){
    const len = Math.hypot(x2-x1,y2-y1);
    if(len < 6) return;
    sfx.play('slash');
    blades.push({x1,y1,x2,y2,life:0.34,max:0.34});
    if(blades.length>24) blades.shift();
    const dx=(x2-x1)/len, dy=(y2-y1)/len;
    let cut = false;
    for(const o of props){
      if(!nearSeg(o.x,o.y,x1,y1,x2,y2,o.r+14)) continue;
      if(o.rest){
        o.vx = dx*460; o.vy = dy*460 - 180; o.angVel = rnd(-16,16);
        o.rest = false; o.thrown = true;
      } else {
        o.vx = dx*140; o.vy = -120; o.angVel = rnd(-10,10);
      }
      puff(o.x,o.y,'#c7cfd9',5); cut = true;
    }
    if(net.state!=='idle' && nearSeg(net.x,net.y,x1,y1,x2,y2,net.r+12)){
      const m0 = men.find(m=>m.id===net.owner) || aliveMen()[0];
      net.state='idle'; net.cd=rnd(6,9); net.trail.length=0; net.flung=false; net.owner=null;
      stun=0; hitFlash=0;
      if(m0) say(m0, pick(['把网割开了！','这网困不住我','唰～']), 1.1);
      puff(net.x,net.y,'#8b95a5',10);
      cut = true;
    }
    if((laser.state==='ground' || laser.state==='fall') &&
       nearSeg(laser.x, laser.y, x1, y1, x2, y2, 22)){
      laser.state = 'fall';
      laser.vx = dx*380; laser.vy = dy*380 - 180; laser.rot = 0;
      laser.pickCd = 0.25;
      puff(laser.x, laser.y, '#e06375', 6);
      cut = true;
    }
    // 一刀可同时砍中所有命中的小人
    let hitAny = false;
    for(const m of aliveMen()){
      if(bladeHitsMan(m, x1, y1, x2, y2)){
        killMan(m, '被刀砍中');
        hitAny = true;
      }
    }
    if(hitAny) return;
    if(cut){ shake=Math.max(shake,0.2); sfx.play('hit'); }
  }
  function fireArrow(){
    const dx = bow.ox - bow.mx, dy = bow.oy - bow.my;
    const pull = Math.min(115, Math.hypot(dx,dy));
    if(pull < 18) return false;
    const len = Math.hypot(dx,dy) || 1;
    const sp = clamp(320 + pull*6.2, 380, 1180);
    arrows.push({x:bow.sx, y:bow.sy, vx:dx/len*sp, vy:dy/len*sp,
                 angle:Math.atan2(dy,dx), life:2.6, dead:false});
    tries++;
    sfx.play('arrow');
    puff(bow.sx, bow.sy, '#9aa4b3', 5);
    return true;
  }
  function doGrab(){
    if(won) return;
    if(netHoldsMouse()){ const m0=aliveMen()[0]; if(m0) say(m0,'手被网住了…',0.8); return; }
    if(stun > 0){ const m0=aliveMen()[0]; if(m0) say(m0,'手还在晕…',0.8); return; }
    if(toolBan > 0){ const m0=aliveMen()[0]; if(m0) say(m0,'工具还没解封…',0.8); return; }
    // 拾取地上的镭射炮 / 从持炮小人手里抢回
    if((laser.state==='ground' || laser.state==='fall') &&
       Math.hypot(laser.x-cx, laser.y-cy) < 36){
      mouseTakeLaser(null);
      return;
    }
    if(laser.state==='man' && laser.pickCd<=0){
      const owner = men.find(o=>o.id===laser.holder && !o.dead);
      if(owner && Math.hypot(owner.x-cx, owner.y-cy) < hitRadius()+14){
        mouseTakeLaser(owner);
        return;
      }
    }
    tries++; grab = 0.25;
    for(let i=decoys.length-1;i>=0;i--){
      if(Math.hypot(decoys[i].x-cx,decoys[i].y-cy)<40){
        for(const m of men) m.clickGuard = 0;
        puff(decoys[i].x,decoys[i].y,'#b8c0cc');
        decoys.splice(i,1);
        sfx.play('decoy');
        const m0=aliveMen()[0];
        if(m0) say(m0, pick(['这个是假的','抓错啦','影分身～']), 1.2);
        if(throwCd<=0){ const mt=aliveMen()[0]; if(mt && mt.freezeT<=0 && mt.throwCd<=0) throwProp(mt); }
        return;
      }
    }
    for(const o of props){
      if(o.rest && Math.hypot(o.x-cx, o.y-cy) < o.r+16){
        for(const m of men) m.clickGuard = 0;
        const m0=aliveMen().find(m=>m.freezeT<=0);
        if(m0){
          o.vx = (o.x-m0.x)*1.6; o.vy = -rnd(220,380);
          o.angVel = rnd(-12,12); o.rest = false; o.thrown = true;
          puff(o.x,o.y,'#b8c0cc',5);
          say(m0,'这东西我先用啦～',1.0);
        }
        return;
      }
    }
    const sorted = aliveMen().slice().sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy));
    const m = sorted[0];
    const d = m ? Math.hypot(m.x-cx,m.y-cy) : 9999;
    if(m && d < hitRadius()){
      m.clickStreak = (m.clickStreak||0) + 1;
      m.clickGuard = 0.45;
      puff(m.x, m.y, '#e06375', 8);
      if(m.clickStreak >= 3){
        killMan(m, '被连点三下');
      } else {
        floatTxt(m.x, m.y-16*SC/2-12, m.clickStreak+'/3', '#e06375');
        shake = Math.max(shake, 0.18);
        sfx.play(m.clickStreak === 2 ? 'grab2' : 'grab1');
        say(m, '还差 '+(3-m.clickStreak)+' 下…', 0.8);
      }
      return;
    }
    for(const mm of men) mm.clickGuard = 0;
    if(d < 60 && m){
      puff(cx,cy,'#e06375');
      escapeBurst(m);
      if(throwCd<=0 && m.freezeT<=0 && m.slipT<=0) throwProp(m);
    } else if(m){
      say(m, pick(TALK), 1.1);
      if(Math.random()<0.5 && throwCd<=0 && m.freezeT<=0 && m.slipT<=0) throwProp(m);
    }
  }
  function touchKnifeSlash(){
    const fx = mx - press.krx, fy = my - press.kry;
    const d = Math.hypot(fx, fy);
    if(d < 6) return;
    const maxLen = Math.min(W, H) * 0.42; // 约 3cm（手机屏宽按约 7cm 估）
    const len = Math.min(d, maxLen);
    slashKnife(press.kx, press.ky, press.kx + fx/d*len, press.ky + fy/d*len);
  }
  function pointerPos(e){
    const px = mx, py = my;
    mx = e.clientX; my = e.clientY; inside = true;
    if(weather !== 'snow'){ cx = mx; cy = my; }
    // 激光射向由鼠标甩动方向决定
    if(started && !won && laser.state==='mouse' && toolBan<=0 && !laser.locked && px > -900){
      const ddx = mx-px, ddy = my-py;
      if(Math.hypot(ddx,ddy) > 3){
        laser.aim = Math.atan2(ddy, ddx);
        laser.swing = 0.35;
      }
    }
    if(!started || won || !press.active) return;
    if(press.touch){
      // 触屏：刀只走一条直线；弓用真实手指位置拉
      if(press.mode==='knife' && toolBan<=0) touchKnifeSlash();
      else if(press.mode==='bow'){ bow.mx = mx; bow.my = my; }
      return;
    }
    if(press.mode==='knife' && toolBan<=0){
      slashKnife(press.lx, press.ly, cx, cy);
      press.lx = cx; press.ly = cy;
    } else if(press.mode==='bow'){
      bow.mx = mx; bow.my = my;
    } else if(press.mode==='pending'){
      const d = Math.hypot(cx-press.sx, cy-press.sy);
      press.travel = Math.max(press.travel, d);
      if(d > 18 && !netHoldsMouse() && stun<=0 && toolBan<=0){
        press.mode = 'knife';
        const m0=aliveMen()[0]; if(m0) say(m0, '唰——', 0.7);
        slashKnife(press.sx, press.sy, cx, cy);
        press.lx = cx; press.ly = cy;
      }
    }
  }
  window.addEventListener('pointermove', e => { if(e.target === giveupEl) return; pointerPos(e); }, {passive:true});
  window.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('pointerdown', e => {
    if(e.target === giveupEl) return;
    if(e.button === 2){ rightDown = true; return; }
    if(e.button !== 0) return;
    pointerPos(e);
    if(!started) return;
    tryFullscreen();
    if(won){ if(winT > 0.6) backToMenu(); return; }
    const now = performance.now();
    const nearMan = aliveMen().some(m=>Math.hypot(m.x-cx, m.y-cy) < hitRadius()+14);
    const isDouble = now-lastClickT < 280 && Math.hypot(cx-lastDownX, cy-lastDownY) < 28;
    lastClickT = now; lastDownX = cx; lastDownY = cy;
    // 空白处双击：固定 / 解除镭射炮射击方向
    if(isDouble && laser.state==='mouse' && toolBan<=0 && !nearMan){
      press.pendingGrab = -1; press.active = false; press.mode = 'none';
      laser.locked = !laser.locked;
      if(laser.locked) laser.lockAngle = laser.aim;
      floatTxt(cx, cy-36, laser.locked ? '方向已锁定' : '方向已解锁', '#e06375');
      return;
    }
    if(press.pendingGrab > 0){ press.pendingGrab = -1; doGrab(); }
    if(netHoldsMouse() || stun > 0) return;
    press.active = true; press.sx = cx; press.sy = cy;
    press.rawx = mx; press.rawy = my;
    press.touch = (e.pointerType === 'touch');
    press.t = 0; press.mode = 'pending'; press.travel = 0;
    press.lx = cx; press.ly = cy; press.knifeCd = 0;
  });
  window.addEventListener('pointerup', e => {
    if(e.target === giveupEl) return;
    if(e.button === 2){ rightDown = false; return; }
    if(e.button !== 0) return;
    pointerPos(e);
    if(!started || won || !press.active) return;
    const mode = press.mode;
    press.active = false; press.mode = 'none';
    bow.drawing = false;
    if(mode === 'bow' && toolBan<=0) fireArrow();
    else if(mode === 'pending'){
      if(laser.state==='mouse') press.pendingGrab = 0.16;
      else doGrab();
    }
    updateHud();
  });
  window.addEventListener('pointercancel', ()=>{
    press.active=false; press.mode='none'; press.pendingGrab=-1;
    rightDown=false; bow.drawing=false; showHold('');
  });
  window.addEventListener('pointerleave', ()=>{ inside=false; });
  window.addEventListener('blur', ()=>{
    inside=false; press.active=false; press.mode='none'; press.pendingGrab=-1;
    rightDown=false; bow.drawing=false; showHold('');
  });
  const countRange = document.getElementById('countRange'), countNum = document.getElementById('countNum');
  const diffRange = document.getElementById('diffRange'), diffNum = document.getElementById('diffNum');
  const startBtn = document.getElementById('startBtn');
  function clampInput(el){
    const v = clamp(Math.floor(Number(el.value)) || 1, 1, 10000);
    el.value = String(v);
    return v;
  }
  function syncPair(range, num){
    range.addEventListener('input', ()=>{ num.value = range.value; });
    num.addEventListener('input', ()=>{
      const n = Number(num.value);
      if(Number.isFinite(n) && n >= 1)
        range.value = String(clamp(Math.floor(n), Number(range.min), Number(range.max)));
    });
    num.addEventListener('blur', ()=>clampInput(num));
  }
  syncPair(countRange, countNum); syncPair(diffRange, diffNum);
  function confirmStart(){ sfx.play('ui'); startGame(clampInput(countNum), clampInput(diffNum)); }
  startBtn.addEventListener('click', confirmStart);
  // 开始按钮右端的书本按钮 → 玩法教程弹层
  const ruleBtn = document.getElementById('ruleBtn');
  const tutEl = document.getElementById('tut');
  const tutOk = document.getElementById('tutOk'), tutClose = document.getElementById('tutClose');
  function setTut(open){
    if(!tutEl) return;
    tutEl.classList.toggle('open', open);
    tutEl.setAttribute('aria-hidden', open ? 'false' : 'true');
    const body = tutEl.querySelector('.tut-body');
    if(open && body) body.scrollTop = 0;
  }
  if(ruleBtn) ruleBtn.addEventListener('click', e => { e.stopPropagation(); sfx.play('ui'); setTut(true); });
  if(tutClose) tutClose.addEventListener('click', ()=>{ sfx.play('ui'); setTut(false); });
  if(tutOk) tutOk.addEventListener('click', ()=>{ sfx.play('ui'); setTut(false); });
  if(tutEl) tutEl.addEventListener('click', e => { if(e.target === tutEl){ sfx.play('ui'); setTut(false); } });
  if(endRestartEl){
    endRestartEl.addEventListener('pointerdown', e => e.stopPropagation());
    endRestartEl.addEventListener('click', ()=>{ sfx.play('ui'); if(started) startGame(menCount, level); });
  }
  giveupEl.addEventListener('input', ()=>{
    if(giveupEl.value.trim().toLowerCase() === 'fuck') surrender();
  });
  for(const el of [countNum, diffNum]){
    el.addEventListener('keydown', e => {
      if(e.key === 'Enter'){ e.preventDefault(); confirmStart(); }
    });
  }
  window.addEventListener('keydown', e => {
    if(document.activeElement === giveupEl) return;
    if(e.key === 'Escape' && tutEl && tutEl.classList.contains('open')){ setTut(false); return; }
    if(started && (e.key==='r' || e.key==='R') && !e.metaKey && !e.ctrlKey && !e.altKey){
      if(won) startGame(menCount, level); else reset(menCount, level);
    }
  });
  window.addEventListener('load', ()=>{ window.focus(); });
  document.addEventListener('fullscreenchange', resize);

  function loop(ts){
    if(!last) last=ts;
    const dt=Math.min(0.05,(ts-last)/1000); last=ts;
    update(dt); draw(); requestAnimationFrame(loop);
  }
  resize(); reset(1, 1); requestAnimationFrame(loop);
})();
