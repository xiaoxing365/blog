(() => {
  'use strict';
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const W = 520, H = 520;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W*DPR; cv.height = H*DPR; ctx.scale(DPR, DPR);
  const scoreEl = document.getElementById('score');
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  const rnd = (a,b) => a + Math.random()*(b-a);
  const LEVELS = [
    {name:'简单', hp:1.0, spawn:0.95, spd:1.0,  eb:1.0,  heavy:0.12, zig:0.30, shoot:1.0,  mul:1},
    {name:'普通', hp:1.7, spawn:0.72, spd:1.25, eb:1.15, heavy:0.20, zig:0.40, shoot:0.80, mul:1.5},
    {name:'困难', hp:2.6, spawn:0.55, spd:1.5,  eb:1.35, heavy:0.28, zig:0.48, shoot:0.62, mul:2},
    {name:'地狱', hp:3.8, spawn:0.40, spd:1.8,  eb:1.6,  heavy:0.36, zig:0.55, shoot:0.48, mul:3}
  ];
  let s, last = 0, t = 0, level = 1;
  const keys = {};

  function refresh(){ scoreEl.textContent = LEVELS[level].name + ' · 分数 ' + s.score; }
  function reset(){
    const stars = [];
    for(let i=0;i<55;i++) stars.push({x:rnd(0,W),y:rnd(0,H),s:rnd(0.5,1.6),v:rnd(18,60)});
    s = {px:W/2,py:H-56,hp:100,maxHp:100,inv:0,hurt:0,score:0,time:0,
         bullets:[],ebullets:[],foes:[],parts:[],stars,spawn:LEVELS[level].spawn,fire:0,
         over:false,reason:''};
    refresh();
  }
  function boom(x,y,color,n){
    for(let i=0;i<(n||12);i++){
      const a=rnd(0,6.283), sp=rnd(30,140);
      s.parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:rnd(1.5,3.5),life:rnd(.25,.6),color});
    }
  }
  function hitPlayer(dmg){
    s.hp = Math.max(0, s.hp - dmg);
    s.inv = 1.4; s.hurt = 0.35;
    boom(s.px,s.py,'#6fd3ff',18);
    if(s.hp<=0){ s.over=true; s.reason='击落'; refresh(); }
  }
  function update(dt){
    t += dt;
    s.stars.forEach(st=>{ st.y+=st.v*dt; if(st.y>H){ st.y=0; st.x=rnd(0,W); } });
    if(s.over) return;
    s.time += dt; s.inv = Math.max(0,s.inv-dt); s.hurt = Math.max(0,s.hurt-dt);
    const spd = 330;
    if(keys.ArrowLeft||keys.a) s.px -= spd*dt;
    if(keys.ArrowRight||keys.d) s.px += spd*dt;
    if(keys.ArrowUp||keys.w) s.py -= spd*dt;
    if(keys.ArrowDown||keys.s) s.py += spd*dt;
    s.px=clamp(s.px,18,W-18); s.py=clamp(s.py,30,H-28);

    s.fire -= dt;
    if(s.fire<=0){ s.fire=0.145; s.bullets.push({x:s.px-7,y:s.py-14},{x:s.px+7,y:s.py-14}); }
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
        if(f.shoot<=0){ f.shoot=rnd(1.8,3.4)*L.shoot; s.ebullets.push({x:f.x,y:f.y+12}); }
      }
      for(const b of s.bullets){
        if(b.dead) continue;
        if(Math.abs(b.x-f.x)<f.r && Math.abs(b.y-f.y)<f.r){
          b.dead=true; f.hp--;
          if(f.hp<=0){
            f.dead=true; s.score += Math.round((f.kind===2?30:(f.kind===1?20:10))*L.mul);
            boom(f.x,f.y,f.kind===2?'#ffb35c':'#ff6b81',f.kind===2?20:12);
            refresh();
          } else boom(b.x,b.y,'#9de6ff',4);
        }
      }
    }
    for(const f of s.foes){
      if(!f.dead && f.y + f.r*0.6 >= H){
        s.over = true; s.reason = '突破'; s.hurt = 0.5;
        boom(f.x,H-4,'#ff5c72',24);
        break;
      }
    }
    s.foes = s.foes.filter(f=>!f.dead && f.y<H+30);
    s.bullets = s.bullets.filter(b=>!b.dead);

    if(s.inv<=0){
      for(const b of s.ebullets){
        if(Math.hypot(b.x-s.px,b.y-s.py)<13){ b.dead=true; hitPlayer(20); break; }
      }
      for(const f of s.foes){
        if(Math.hypot(f.x-s.px,f.y-s.py)<f.r+10){
          f.dead=true; boom(f.x,f.y,'#ff6b81',18); hitPlayer(35); break;
        }
      }
    }
    s.ebullets = s.ebullets.filter(b=>!b.dead);
    s.parts = s.parts.filter(p=>{ p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=.96; p.vy*=.96; return p.life>0; });
  }
  function roundRect(x,y,w,h,r){
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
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
    ctx.fillStyle='#9de6ff'; s.bullets.forEach(b=>ctx.fillRect(b.x-1.5,b.y-8,3,10));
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
    if(!s.over && (s.inv<=0 || Math.floor(t*14)%2===0)){
      ctx.fillStyle='#6fd3ff';
      ctx.beginPath(); ctx.moveTo(s.px,s.py-15); ctx.lineTo(s.px-12,s.py+12);
      ctx.lineTo(s.px,s.py+6); ctx.lineTo(s.px+12,s.py+12); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle='rgba(255,92,114,.45)'; ctx.fillRect(0,H-2,W,2);
    const bx=16, by=16, bw=128, bh=9, ratio=s.hp/s.maxHp;
    ctx.fillStyle='rgba(255,255,255,.12)';
    roundRect(bx,by,bw,bh,4); ctx.fill();
    if(ratio>0){
      ctx.fillStyle = s.hurt>0 ? '#ffffff'
        : (ratio>0.6?'#6fd3ff':(ratio>0.3?'#ffd36b':'#ff5c72'));
      roundRect(bx,by,Math.max(4,bw*ratio),bh,4); ctx.fill();
    }
    ctx.fillStyle=s.hurt>0?'#ffffff':'#b9c4d4';
    ctx.font='12px sans-serif'; ctx.textBaseline='middle';
    ctx.fillText('HP '+Math.ceil(s.hp), bx+bw+10, by+bh/2+0.5);
    ctx.textBaseline='alphabetic';
    if(s.over){
      if(s.hurt>0){ ctx.fillStyle='rgba(255,60,80,'+(s.hurt*0.7)+')'; ctx.fillRect(0,0,W,H); }
      ctx.fillStyle='rgba(12,15,20,.78)'; ctx.fillRect(0,0,W,H);
      ctx.textAlign='center';
      ctx.fillStyle='#e8ecf2'; ctx.font='600 26px sans-serif';
      ctx.fillText(s.reason==='突破'?'防线被突破':'被击落',W/2,H/2-8);
      ctx.fillStyle='#93a0b2'; ctx.font='14px sans-serif';
      ctx.fillText('分数 '+s.score+'  ·  按 R 重开',W/2,H/2+24);
      ctx.textAlign='left';
    }
  }
  document.querySelectorAll('.diff button').forEach(btn => {
    btn.onclick = () => {
      level = +btn.dataset.l;
      document.querySelectorAll('.diff button').forEach(b => b.classList.toggle('on', b===btn));
      reset();
    };
  });
  cv.addEventListener('mousemove', e => {
    const b=cv.getBoundingClientRect();
    s.px=clamp((e.clientX-b.left)*W/b.width,18,W-18);
    s.py=clamp((e.clientY-b.top)*H/b.height,30,H-28);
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
