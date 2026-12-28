(() => {
  'use strict';
  const sfx = window.GSfx || { play(){}, bgm(){} };
  sfx.init('snake');
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const W = 520, H = 520, N = 26, CS = W/N;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W*DPR; cv.height = H*DPR; ctx.scale(DPR, DPR);
  const scoreEl = document.getElementById('score');
  let s, last = 0;
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));

  function reset(){
    const body = [{x:12,y:13},{x:11,y:13},{x:10,y:13}];
    s = {body, dir:{x:1,y:0}, queue:[], food:null, score:0,
         acc:0, step:0.115, dead:false, won:false, paused:false};
    placeFood(); refresh();
    sfx.bgm('snake');
  }
  function refresh(){ scoreEl.textContent = '分数 ' + s.score; }
  function placeFood(){
    const free = [];
    for(let y=0;y<N;y++) for(let x=0;x<N;x++)
      if(!s.body.some(b=>b.x===x&&b.y===y)) free.push({x,y});
    s.food = free.length ? free[Math.floor(Math.random()*free.length)] : null;
  }
  function turn(dx,dy){
    const lastDir = s.queue.length ? s.queue[s.queue.length-1] : s.dir;
    if(lastDir.x===-dx && lastDir.y===-dy) return;
    if(lastDir.x===dx && lastDir.y===dy) return;
    if(s.queue.length<2) s.queue.push({x:dx,y:dy});
  }
  function update(dt){
    if(s.dead || s.paused) return;
    if(s.queue.length) s.dir = s.queue.shift();
    s.acc += dt;
    while(s.acc >= s.step){
      s.acc -= s.step;
      const head = {x:s.body[0].x+s.dir.x, y:s.body[0].y+s.dir.y};
      if(head.x<0||head.x>=N||head.y<0||head.y>=N ||
         s.body.slice(0,-1).some(b=>b.x===head.x&&b.y===head.y)){
        s.dead = true; sfx.play('die'); sfx.bgm(null); break;
      }
      s.body.unshift(head);
      if(s.food && head.x===s.food.x && head.y===s.food.y){
        s.score += 10;
        s.step = Math.max(0.065, 0.115 - s.score*0.00035);
        sfx.play('eat');
        placeFood(); refresh();
        if(!s.food){ s.dead = true; s.won = true; sfx.play('win'); sfx.bgm(null); }
      } else s.body.pop();
    }
  }
  function roundRect(x,y,w,h,r){
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
  function draw(){
    ctx.fillStyle = '#151920'; ctx.fillRect(0,0,W,H);
    ctx.strokeStyle = 'rgba(255,255,255,.028)'; ctx.lineWidth = 1;
    for(let i=1;i<N;i++){
      ctx.beginPath(); ctx.moveTo(i*CS,0); ctx.lineTo(i*CS,H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0,i*CS); ctx.lineTo(W,i*CS); ctx.stroke();
    }
    if(s.food){
      ctx.fillStyle = '#ff6b81';
      ctx.beginPath(); ctx.arc((s.food.x+.5)*CS,(s.food.y+.5)*CS,CS*.3,0,6.283); ctx.fill();
    }
    const len = s.body.length;
    s.body.forEach((b,i)=>{
      ctx.fillStyle = `rgba(111,211,255,${(1-i/len*.55).toFixed(2)})`;
      const pad = i===0?2:2.5;
      roundRect(b.x*CS+pad,b.y*CS+pad,CS-pad*2,CS-pad*2,4); ctx.fill();
    });
    if(s.dead || s.paused){
      ctx.fillStyle='rgba(12,15,20,.78)'; ctx.fillRect(0,0,W,H);
      ctx.textAlign='center';
      ctx.fillStyle='#e8ecf2'; ctx.font='600 26px sans-serif';
      ctx.fillText(s.dead ? (s.won?'通关':'结束') : '暂停', W/2, H/2-8);
      ctx.fillStyle='#93a0b2'; ctx.font='14px sans-serif';
      ctx.fillText(s.dead ? ('分数 '+s.score+'  ·  按 R 重开') : '按空格继续', W/2, H/2+24);
      ctx.textAlign='left';
    }
  }
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    if(k==='r'){ reset(); return; }
    if(k==='arrowup'||k==='w') turn(0,-1);
    else if(k==='arrowdown'||k==='s') turn(0,1);
    else if(k==='arrowleft'||k==='a') turn(-1,0);
    else if(k==='arrowright'||k==='d') turn(1,0);
    else if(e.key===' ' && !s.dead){
      s.paused=!s.paused;
      sfx.play(s.paused?'pause':'resume');
      sfx.bgm(s.paused?null:'snake');
    }
  });
  window.addEventListener('load', () => window.focus());
  document.addEventListener('click', () => window.focus());
  function loop(ts){
    if(!last) last=ts;
    const dt=Math.min(0.05,(ts-last)/1000); last=ts;
    update(dt); draw(); requestAnimationFrame(loop);
  }
  reset(); requestAnimationFrame(loop);
})();
