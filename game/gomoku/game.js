(() => {
  'use strict';
  const sfx = window.GSfx || { play(){}, bgm(){} };
  sfx.init('gomoku');
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const W = 520, H = 520, GN = 15, GW = 32, GO = (W-(GN-1)*GW)/2;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W*DPR; cv.height = H*DPR; ctx.scale(DPR, DPR);
  const statusEl = document.getElementById('status');
  let g, last = 0;

  function refresh(){ statusEl.textContent = g.status; }
  function reset(){
    g = {board:Array.from({length:GN},()=>Array(GN).fill(0)),
         over:false, win:null, status:'轮到你', hover:null, think:0};
    refresh();
    sfx.bgm('gomoku');
  }
  function checkWin(b,r,c,p){
    const dirs = [[1,0],[0,1],[1,1],[1,-1]];
    for(const [dr,dc] of dirs){
      const line = [[r,c]];
      for(const sign of [1,-1]){
        let rr=r+dr*sign, cc=c+dc*sign;
        while(rr>=0&&rr<GN&&cc>=0&&cc<GN&&b[rr][cc]===p){
          line.push([rr,cc]); rr+=dr*sign; cc+=dc*sign;
        }
      }
      if(line.length>=5) return line;
    }
    return null;
  }
  function evaluate(b,r,c,p){
    let total = 0;
    for(const [dr,dc] of [[1,0],[0,1],[1,1],[1,-1]]){
      let count=1, open=0, blocked=0;
      for(const sign of [1,-1]){
        let rr=r+dr*sign, cc=c+dc*sign;
        while(rr>=0&&rr<GN&&cc>=0&&cc<GN){
          if(b[rr][cc]===p){ count++; rr+=dr*sign; cc+=dc*sign; }
          else { if(b[rr][cc]===0) open++; else blocked++; break; }
        }
      }
      if(count>=5) total += 100000;
      else if(count===4) total += open===2?12000:(open===1?1400:0);
      else if(count===3) total += open===2?1300:(open===1?130:0);
      else if(count===2) total += open===2?110:(open===1?15:0);
      else total += open*3;
      if(blocked===2) total *= 0.3;
    }
    return total;
  }
  function aiMove(){
    const b = g.board, near = [];
    let any = false;
    for(let r=0;r<GN;r++) for(let c=0;c<GN;c++){
      if(b[r][c]){ any=true; continue; }
      let adj=false;
      for(let dr=-2;dr<=2&&!adj;dr++) for(let dc=-2;dc<=2;dc++){
        const rr=r+dr, cc=c+dc;
        if(rr>=0&&rr<GN&&cc>=0&&cc<GN&&b[rr][cc]){ adj=true; break; }
      }
      if(adj) near.push([r,c]);
    }
    if(!any){ b[7][7]=2; return; }
    if(!near.length) near.push([7,7]);
    let best=null, bestScore=-1;
    for(const [r,c] of near){
      const score = evaluate(b,r,c,2)*1.08 + evaluate(b,r,c,1) + Math.random()*12;
      if(score>bestScore){ bestScore=score; best=[r,c]; }
    }
    if(best && !b[best[0]][best[1]]) b[best[0]][best[1]]=2;
  }
  function place(r,c){
    if(g.over || g.think>0 || g.board[r][c]) return;
    g.board[r][c]=1;
    sfx.play('placeP');
    const line = checkWin(g.board,r,c,1);
    if(line){ g.over=true; g.win=line; g.status='你赢了'; sfx.play('win'); sfx.bgm(null); refresh(); return; }
    if(g.board.every(row=>row.every(v=>v))){ g.over=true; g.status='平局'; sfx.play('draw'); sfx.bgm(null); refresh(); return; }
    g.think=0.28; g.status='电脑思考'; refresh();
  }
  function update(dt){
    if(g.think<=0) return;
    g.think -= dt;
    if(g.think>0) return;
    aiMove();
    sfx.play('placeA');
    let win=null;
    for(let r=0;r<GN&&!win;r++) for(let c=0;c<GN;c++)
      if(g.board[r][c]===2){ const l=checkWin(g.board,r,c,2); if(l){ win=l; break; } }
    if(win){ g.over=true; g.win=win; g.status='电脑赢'; sfx.play('lose'); sfx.bgm(null); }
    else if(g.board.every(row=>row.every(v=>v))){ g.over=true; g.status='平局'; sfx.play('draw'); sfx.bgm(null); }
    else g.status='轮到你';
    refresh();
  }
  function roundRect(x,y,w,h,r){
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
  function draw(){
    ctx.fillStyle='#171b22'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#e6d3ad';
    roundRect(GO-20,GO-20,(GN-1)*GW+40,(GN-1)*GW+40,8); ctx.fill();
    ctx.strokeStyle='rgba(80,58,32,.75)'; ctx.lineWidth=1;
    for(let i=0;i<GN;i++){
      const p=GO+i*GW;
      ctx.beginPath(); ctx.moveTo(GO,p); ctx.lineTo(GO+(GN-1)*GW,p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p,GO); ctx.lineTo(p,GO+(GN-1)*GW); ctx.stroke();
    }
    ctx.fillStyle='rgba(80,58,32,.9)';
    [[3,3],[3,11],[7,7],[11,3],[11,11]].forEach(([r,c])=>{
      ctx.beginPath(); ctx.arc(GO+c*GW,GO+r*GW,3,0,6.283); ctx.fill();
    });
    if(g.hover && !g.over && g.think<=0 && !g.board[g.hover.r][g.hover.c]){
      ctx.fillStyle='rgba(0,0,0,.22)';
      ctx.beginPath(); ctx.arc(GO+g.hover.c*GW,GO+g.hover.r*GW,GW*.42,0,6.283); ctx.fill();
    }
    for(let r=0;r<GN;r++) for(let c=0;c<GN;c++){
      const v=g.board[r][c]; if(!v) continue;
      const x=GO+c*GW, y=GO+r*GW, rad=GW*.43;
      const gr=ctx.createRadialGradient(x-rad*.35,y-rad*.35,1,x,y,rad);
      if(v===1){ gr.addColorStop(0,'#5a5a5a'); gr.addColorStop(1,'#111111'); }
      else { gr.addColorStop(0,'#ffffff'); gr.addColorStop(1,'#c9c9c9'); }
      ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(x,y,rad,0,6.283); ctx.fill();
    }
    if(g.win){
      ctx.strokeStyle='rgba(255,90,90,.85)'; ctx.lineWidth=4; ctx.lineCap='round';
      const a=g.win[0], b=g.win[g.win.length-1];
      ctx.beginPath(); ctx.moveTo(GO+a[1]*GW,GO+a[0]*GW);
      ctx.lineTo(GO+b[1]*GW,GO+b[0]*GW); ctx.stroke();
      ctx.fillStyle='rgba(12,15,20,.72)'; ctx.fillRect(0,0,W,H);
      ctx.textAlign='center';
      ctx.fillStyle='#e8ecf2'; ctx.font='600 26px sans-serif';
      ctx.fillText(g.status, W/2, H/2-8);
      ctx.fillStyle='#93a0b2'; ctx.font='14px sans-serif';
      ctx.fillText('按 R 重开', W/2, H/2+24);
      ctx.textAlign='left';
    }
  }
  function cellAt(e){
    const b=cv.getBoundingClientRect();
    const x=(e.clientX-b.left)*W/b.width, y=(e.clientY-b.top)*H/b.height;
    const c=Math.round((x-GO)/GW), r=Math.round((y-GO)/GW);
    return (r>=0&&r<GN&&c>=0&&c<GN) ? {r,c} : null;
  }
  cv.addEventListener('mousemove', e => { g.hover = cellAt(e); });
  cv.addEventListener('mouseleave', () => { g.hover=null; });
  cv.addEventListener('click', e => { const p=cellAt(e); if(p) place(p.r,p.c); });
  window.addEventListener('keydown', e => {
    if(e.key.toLowerCase()==='r'){ reset(); }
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
