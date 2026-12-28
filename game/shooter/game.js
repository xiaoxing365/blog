(() => {
  'use strict';
  const sfx = window.GSfx || { play(){}, bgm(){} };
  sfx.init('shooter');
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const W = 520, H = 520;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W*DPR; cv.height = H*DPR; ctx.scale(DPR, DPR);
  const scoreEl = document.getElementById('score');
  const hintEl = document.getElementById('hint');
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  const rnd = (a,b) => a + Math.random()*(b-a);
  const LEVELS = [
    {name:'简单', hp:1.0, spawn:0.95, spd:1.0,  eb:1.0,  heavy:0.12, zig:0.30, shoot:1.0,  mul:1},
    {name:'普通', hp:1.7, spawn:0.72, spd:1.25, eb:1.15, heavy:0.20, zig:0.40, shoot:0.80, mul:1.5},
    {name:'困难', hp:2.6, spawn:0.55, spd:1.5,  eb:1.35, heavy:0.28, zig:0.48, shoot:0.62, mul:2},
    {name:'地狱', hp:3.8, spawn:0.40, spd:1.8,  eb:1.6,  heavy:0.36, zig:0.55, shoot:0.48, mul:3}
  ];
  const HINT = {
    1: '方向键 / WASD / 鼠标移动 · 自动开火 · 漏机即输 · R 重开',
    2: 'P1 WASD · P2 方向键 · 自动开火 · 任一被击落或漏机即输 · R 重开'
  };
  const P_COLORS = ['#6fd3ff', '#ff8fc7'];
  let s, last = 0, t = 0, level = 1, mode = 1;
  const keys = {};

  function refresh(){ scoreEl.textContent = LEVELS[level].name + (mode===2?' · 双人':'') + ' · 分数 ' + s.score; }
  function reset(){
    const stars = [];
    for(let i=0;i<55;i++) stars.push({x:rnd(0,W),y:rnd(0,H),s:rnd(0.5,1.6),v:rnd(18,60)});
    const mk = id => ({
      id, px: mode===2 ? W*(id===0?0.3:0.7) : W/2, py: H-56,
      hp:100, maxHp:100, inv:0, hurt:0, fire:0, color:P_COLORS[id]
    });
    const players = [mk(0)];
    if(mode===2) players.push(mk(1));
    s = {players,score:0,time:0,bullets:[],ebullets:[],foes:[],parts:[],stars,
         spawn:LEVELS[level].spawn,over:false,reason:''};
    if(hintEl) hintEl.textContent = HINT[mode];
    refresh();
    sfx.bgm('shooter');
  }
  function boom(x,y,color,n){
    for(let i=0;i<(n||12);i++){
      const a=rnd(0,6.283), sp=rnd(30,140);
      s.parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:rnd(1.5,3.5),life:rnd(.25,.6),color});
    }
  }
  function hitPlayer(p, dmg){
    if(s.over || p.hp<=0) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.inv = 1.4; p.hurt = 0.35;
    boom(p.px,p.py,p.color,18);
    sfx.play('hurt');
    if(p.hp<=0){
      s.over = true;
      s.reason = mode===2 ? (p.id===0 ? 'P1 被击落' : 'P2 被击落') : '击落';
      sfx.play('over'); sfx.bgm(null); refresh();
    }
  }
  function update(dt){
    t += dt;
    s.stars.forEach(st=>{ st.y+=st.v*dt; if(st.y>H){ st.y=0; st.x=rnd(0,W); } });
    if(s.over) return;
    s.time += dt;
    const spd = 330;
    for(const p of s.players){
      p.inv = Math.max(0,p.inv-dt); p.hurt = Math.max(0,p.hurt-dt);
      if(mode===1){
        if(keys.ArrowLeft||keys.a) p.px -= spd*dt;
        if(keys.ArrowRight||keys.d) p.px += spd*dt;
        if(keys.ArrowUp||keys.w) p.py -= spd*dt;
        if(keys.ArrowDown||keys.s) p.py += spd*dt;
      } else if(p.id===0){
        if(keys.a) p.px -= spd*dt;
        if(keys.d) p.px += spd*dt;
        if(keys.w) p.py -= spd*dt;
        if(keys.s) p.py += spd*dt;
      } else {
        if(keys.ArrowLeft) p.px -= spd*dt;
        if(keys.ArrowRight) p.px += spd*dt;
        if(keys.ArrowUp) p.py -= spd*dt;
        if(keys.ArrowDown) p.py += spd*dt;
      }
      p.px=clamp(p.px,18,W-18); p.py=clamp(p.py,30,H-28);
      p.fire -= dt;
      if(p.fire<=0){
        p.fire=0.145;
        s.bullets.push({x:p.px-7,y:p.py-14,color:p.color},{x:p.px+7,y:p.py-14,color:p.color});
        sfx.play('shoot');
      }
    }
    const L = LEVELS[level];
    s.spawn -= dt;
    if(s.spawn<=0){
      s.spawn = Math.max(0.22, L.spawn - s.time*0.006);
      const r = Math.random();
      const kind = r<L.heavy ? 2 : (r<L.heavy+L.zig ? 1 : 0);
      const hp = Math.round((kind===2?10:(kind===1?5:3))*L.hp);
      s.foes.push({x:rnd(28,W-28),y:-24,kind,hp,maxHp:hp,
                   r:kind===2?17:12,t:rnd(0,6.28),shoot:rnd(1.0,2.4)*L.shoot});
    }
    for(const b of s.bullets) b.y -= 520*dt;
    s.bullets = s.bullets.filter(b=>b.y>-10);
    for(const b of s.ebullets) b.y += 175*L.eb*dt;
    s.ebullets = s.ebullets.filter(b=>b.y<H+10);

    for(const f of s.foes){
      f.y += (f.kind===2?62:105)*L.spd*dt;
      f.t += dt*3;
      f.x = clamp(f.x+(f.kind===1?Math.sin(f.t)*95*dt:0),20,W-20);
      if(f.y<H*0.7){
        f.shoot -= dt;
        if(f.shoot<=0){ f.shoot=rnd(1.8,3.4)*L.shoot; s.ebullets.push({x:f.x,y:f.y+12}); sfx.play('eshoot'); }
      }
      for(const b of s.bullets){
        if(b.dead) continue;
        if(Math.abs(b.x-f.x)<f.r && Math.abs(b.y-f.y)<f.r){
          b.dead=true; f.hp--;
          if(f.hp<=0){
            f.dead=true; s.score += Math.round((f.kind===2?30:(f.kind===1?20:10))*L.mul);
            boom(f.x,f.y,f.kind===2?'#ffb35c':'#ff6b81',f.kind===2?20:12);
            sfx.play(f.kind===2 ? 'bigboom' : 'eboom');
            refresh();
          } else { boom(b.x,b.y,'#9de6ff',4); sfx.play('ehit'); }
        }
      }
    }
    for(const f of s.foes){
      if(!f.dead && f.y + f.r*0.6 >= H){
        s.over = true; s.reason = '突破'; s.hurt = 0.5;
        boom(f.x,H-4,'#ff5c72',24);
        sfx.play('bigboom'); sfx.play('over'); sfx.bgm(null);
        break;
      }
    }
    s.foes = s.foes.filter(f=>!f.dead && f.y<H+30);
    s.bullets = s.bullets.filter(b=>!b.dead);

    if(!s.over){
      for(const p of s.players){
        if(p.hp<=0 || p.inv>0) continue;
        for(const b of s.ebullets){
          if(b.dead) continue;
          if(Math.hypot(b.x-p.px,b.y-p.py)<13){ b.dead=true; hitPlayer(p,20); break; }
        }
        if(s.over || p.inv>0) continue;
        for(const f of s.foes){
          if(f.y>H+10) continue;
          if(Math.hypot(f.x-p.px,f.y-p.py)<f.r+10){
            f.dead=true; boom(f.x,f.y,'#ff6b81',18); hitPlayer(p,35); break;
          }
        }
        if(s.over) break;
      }
    }
    s.foes = s.foes.filter(f=>!f.dead);
    s.ebullets = s.ebullets.filter(b=>!b.dead);
    s.parts = s.parts.filter(p=>{ p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=.96; p.vy*=.96; return p.life>0; });
  }
  function roundRect(x,y,w,h,r){
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
  function drawHpBar(p, y, bw, label){
    const bx=16, bh=9, ratio=p.hp/p.maxHp;
    ctx.fillStyle='rgba(255,255,255,.12)';
    roundRect(bx,y,bw,bh,4); ctx.fill();
    if(ratio>0){
      ctx.fillStyle = p.hurt>0 ? '#ffffff'
        : (mode===2 ? p.color : (ratio>0.6?'#6fd3ff':(ratio>0.3?'#ffd36b':'#ff5c72')));
      roundRect(bx,y,Math.max(4,bw*ratio),bh,4); ctx.fill();
    }
    ctx.fillStyle=p.hurt>0?'#ffffff':'#b9c4d4';
    ctx.font='12px sans-serif'; ctx.textBaseline='middle';
    ctx.fillText(label+' '+Math.ceil(p.hp), bx+bw+10, y+bh/2+0.5);
    ctx.textBaseline='alphabetic';
  }
  function drawPlane(p){
    ctx.fillStyle=p.color;
    ctx.beginPath(); ctx.moveTo(p.px,p.py-15); ctx.lineTo(p.px-12,p.py+12);
    ctx.lineTo(p.px,p.py+6); ctx.lineTo(p.px+12,p.py+12); ctx.closePath(); ctx.fill();
  }
  function draw(){
    ctx.fillStyle='#0d111a'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(255,255,255,.35)';
    s.stars.forEach(st=>{ ctx.globalAlpha=st.s/2; ctx.fillRect(st.x,st.y,st.s,st.s); });
    ctx.globalAlpha=1;
    for(const p of s.parts){
      ctx.globalAlpha=clamp(p.life*2,0,1); ctx.fillStyle=p.color;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1;
    s.bullets.forEach(b=>{ ctx.fillStyle=b.color||'#9de6ff'; ctx.fillRect(b.x-1.5,b.y-8,3,10); });
    ctx.fillStyle='#ff8a7a'; s.ebullets.forEach(b=>{ ctx.beginPath(); ctx.arc(b.x,b.y,3.5,0,6.283); ctx.fill(); });
    for(const f of s.foes){
      ctx.fillStyle=f.kind===2?'#ff9f5c':(f.kind===1?'#c78bff':'#ff6b81');
      ctx.beginPath();
      if(f.kind===2){
        for(let i=0;i<6;i++){ const a=i/6*6.283+f.t*.2;
          i?ctx.lineTo(f.x+Math.cos(a)*f.r,f.y+Math.sin(a)*f.r):ctx.moveTo(f.x+Math.cos(a)*f.r,f.y+Math.sin(a)*f.r); }
        ctx.closePath();
      } else {
        ctx.moveTo(f.x,f.y+f.r); ctx.lineTo(f.x-f.r,f.y-f.r*.8);
        ctx.lineTo(f.x,f.y-f.r*.3); ctx.lineTo(f.x+f.r,f.y-f.r*.8); ctx.closePath();
      }
      ctx.fill();
      const ratio = f.hp/f.maxHp;
      const bw = f.r*2.2, bx = f.x-bw/2, by = f.y-f.r-9;
      ctx.fillStyle='rgba(255,255,255,.16)'; ctx.fillRect(bx,by,bw,3);
      ctx.fillStyle = ratio>0.5?'#7fe0a6':(ratio>0.25?'#ffd36b':'#ff5c72');
      ctx.fillRect(bx,by,bw*clamp(ratio,0,1),3);
    }
    for(const p of s.players){
      if(p.hp<=0) continue;
      if(!s.over && (p.inv<=0 || Math.floor(t*14)%2===0)) drawPlane(p);
    }
    ctx.fillStyle='rgba(255,92,114,.45)'; ctx.fillRect(0,H-2,W,2);
    if(mode===1){
      drawHpBar(s.players[0], 16, 128, 'HP');
    } else {
      drawHpBar(s.players[0], 14, 104, 'P1');
      drawHpBar(s.players[1], 32, 104, 'P2');
    }
    if(s.over){
      if(s.hurt>0){ ctx.fillStyle='rgba(255,60,80,'+(s.hurt*0.7)+')'; ctx.fillRect(0,0,W,H); }
      ctx.fillStyle='rgba(12,15,20,.78)'; ctx.fillRect(0,0,W,H);
      ctx.textAlign='center';
      ctx.fillStyle='#e8ecf2'; ctx.font='600 26px sans-serif';
      ctx.fillText(s.reason==='突破' ? '防线被突破' : (s.reason==='击落' ? '被击落' : s.reason),W/2,H/2-8);
      ctx.fillStyle='#93a0b2'; ctx.font='14px sans-serif';
      ctx.fillText('分数 '+s.score+'  ·  按 R 重开',W/2,H/2+24);
      ctx.textAlign='left';
    }
  }
  document.querySelectorAll('.diff button').forEach(btn => {
    btn.onclick = () => {
      level = +btn.dataset.l;
      document.querySelectorAll('.diff button').forEach(b => b.classList.toggle('on', b===btn));
      sfx.play('ui');
      reset();
    };
  });
  document.querySelectorAll('.mode button').forEach(btn => {
    btn.onclick = () => {
      mode = +btn.dataset.m;
      document.querySelectorAll('.mode button').forEach(b => b.classList.toggle('on', b===btn));
      sfx.play('ui');
      reset();
    };
  });
  cv.addEventListener('mousemove', e => {
    if(mode!==1) return;
    const b=cv.getBoundingClientRect(), p=s.players[0];
    p.px=clamp((e.clientX-b.left)*W/b.width,18,W-18);
    p.py=clamp((e.clientY-b.top)*H/b.height,30,H-28);
  });
  window.addEventListener('keydown', e => {
    const k=e.key.toLowerCase();
    keys[e.key]=true; keys[k]=true;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    if(k==='r') reset();
  });
  window.addEventListener('keyup', e => { keys[e.key]=false; keys[e.key.toLowerCase()]=false; });
  window.addEventListener('load', () => window.focus());
  document.addEventListener('click', () => window.focus());
  function loop(ts){
    if(!last) last=ts;
    const dt=Math.min(0.05,(ts-last)/1000); last=ts;
    update(dt); draw(); requestAnimationFrame(loop);
  }
  reset(); requestAnimationFrame(loop);
})();
