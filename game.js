
(() => {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist2 = (ax, ay, bx, by) => { const dx=ax-bx, dy=ay-by; return dx*dx+dy*dy; };

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W=0, H=0;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W*DPR); canvas.height = Math.floor(H*DPR);
    canvas.style.width = W+'px'; canvas.style.height = H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  window.addEventListener('resize', resize, {passive:true});
  resize();

  const coinsEl = document.getElementById('coins');
  const livesEl = document.getElementById('lives');
  const waveEl = document.getElementById('wave');
  const btnStartWave = document.getElementById('btnStartWave');
  const btnSpeed = document.getElementById('btnSpeed');
  const btnPause = document.getElementById('btnPause');
  const overlay = document.getElementById('overlay');
  const btnPlay = document.getElementById('btnPlay');
  const shopButtons = [...document.querySelectorAll('.shop-btn')];

  const towerMenu = document.getElementById('towerMenu');
  const towerNameEl = document.getElementById('towerName');
  const upgradeCostEl = document.getElementById('upgradeCost');
  const sellValueEl = document.getElementById('sellValue');
  const btnUpgrade = document.getElementById('btnUpgrade');
  const btnSell = document.getElementById('btnSell');

  const TILE = 48;
  let waypoints = [];
  function buildPath() {
    waypoints = [];
    const rows = 6, cols = 10;
    const marginX = TILE*1, marginY = TILE*2;
    const usableW = W - marginX*2, usableH = H - marginY*2;
    const rowGap = Math.max(TILE*1.3, usableH/(rows-1));
    const colGap = Math.max(TILE*1.2, usableW/(cols-1));
    let dir = 1;
    for (let r=0;r<rows;r++) {
      for (let c=0;c<cols;c++) {
        const cc = dir>0 ? c : (cols-1-c);
        waypoints.push([marginX + cc*colGap, marginY + r*rowGap]);
      }
      dir *= -1;
    }
  }
  buildPath();
  window.addEventListener('resize', buildPath, {passive:true});

  function isOnPath(x,y) {
    const r = TILE*0.7;
    for (let i=0;i<waypoints.length;i++) {
      if (dist2(x,y, waypoints[i][0], waypoints[i][1]) < r*r) return true;
    }
    return false;
  }

  class Enemy {
    constructor(type) {
      const defs = {
        small: { hp: 30, speed: 70, reward: 8, color: '#ff9de1', scale: 0.9 },
        tough: { hp: 90, speed: 55, reward: 15, color: '#ffa54b', scale: 1.1 },
        boss:  { hp: 300, speed: 40, reward: 60, color: '#ffd25e', scale: 1.5 },
      };
      const d = defs[type] || defs.small;
      this.type=type; this.hp=d.hp; this.maxhp=d.hp; this.speed=d.speed;
      this.reward=d.reward; this.color=d.color; this.scale=d.scale;
      this.alive=true; this.progress=0; this.x=waypoints[0][0]; this.y=waypoints[0][1];
    }
    update(dt) {
      if (!this.alive) return;
      let distLeft = this.speed*dt;
      while (distLeft>0 && this.progress < waypoints.length-1) {
        const i = Math.floor(this.progress);
        const t = this.progress - i;
        const [x1,y1]=waypoints[i], [x2,y2]=waypoints[i+1];
        const segLen = Math.hypot(x2-x1,y2-y1);
        const remain = (1-t)*segLen;
        if (distLeft < remain) {
          const nt = t + distLeft/segLen;
          this.x = x1 + (x2-x1)*nt; this.y = y1 + (y2-y1)*nt;
          this.progress += distLeft/segLen; distLeft = 0;
        } else {
          this.x = x2; this.y = y2; this.progress = i+1; distLeft -= remain;
        }
      }
      if (this.progress >= waypoints.length-1) {
        this.alive=false; game.lives=Math.max(0, game.lives-1); updateHUD();
        if (game.lives<=0) game.lose();
      }
    }
    hit(dmg){ if (!this.alive) return; this.hp-=dmg; if (this.hp<=0){ this.alive=false; game.coins+=this.reward; updateHUD(); } }
    draw(ctx){
      if (!this.alive) return;
      ctx.save(); ctx.translate(this.x,this.y);
      const s = 16*this.scale;
      ctx.shadowColor=this.color; ctx.shadowBlur=12;
      ctx.fillStyle='#f3e9d2'; ctx.beginPath(); ctx.ellipse(0, s*0.35, s*0.35, s*0.6, 0, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur=18; ctx.fillStyle=this.color; ctx.beginPath(); ctx.ellipse(0,0, s*0.9, s*0.6, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-s*0.3,-s*0.1, s*0.16, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(s*0.25,-s*0.15, s*0.12, 0, Math.PI*2); ctx.fill();
      const w=s*1.4,h=5; ctx.shadowBlur=0; ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.fillRect(-w/2,-s*0.95, w, h);
      const ratio=clamp(this.hp/this.maxhp,0,1); ctx.fillStyle='#7CFC00'; ctx.fillRect(-w/2,-s*0.95, w*ratio, h);
      ctx.restore();
    }
  }

  class Projectile {
    constructor(x,y,target,dmg,speed){ this.x=x; this.y=y; this.target=target; this.dmg=dmg; this.speed=speed; this.alive=True=true; }
    update(dt){
      if (!this.alive || !this.target || !this.target.alive){ this.alive=false; return; }
      const dx=this.target.x-this.x, dy=this.target.y-this.y;
      const d=Math.hypot(dx,dy)||0.0001, nx=dx/d, ny=dy/d, step=this.speed*dt;
      if (step>=d){ this.target.hit(this.dmg); this.alive=false; return; }
      this.x+=nx*step; this.y+=ny*step;
    }
    draw(ctx){ if (!this.alive) return; ctx.save(); ctx.fillStyle='#b4d6ff'; ctx.beginPath(); ctx.arc(this.x,this.y,4,0,Math.PI*2); ctx.fill(); ctx.restore(); }
  }

  class Tower {
    constructor(x,y,kind){
      const defs = {
        tabby:{name:'Tabby',range:120,fireRate:1.0,dmg:18,projSpeed:320,cost:75},
        siamese:{name:'Siamese',range:100,fireRate:2.0,dmg:11,projSpeed:360,cost:120},
      };
      const d=defs[kind]||defs.tabby;
      this.kind=kind; this.name=d.name; this.x=x; this.y=y; this.base={...d};
      this.level=1; this.cooldown=0; this.range2=d.range*d.range;
    }
    getUpgradeCost(){ return Math.floor((this.base.cost/2)*this.level); }
    getSellValue(){ return Math.floor(this.base.cost*(0.6+(this.level-1)*0.15)); }
    upgrade(){ this.level+=1; this.base.dmg=Math.floor(this.base.dmg*1.18); this.base.fireRate*=1.12; this.base.range=Math.min(200,this.base.range+12); this.base.projSpeed+=12; this.range2=this.base.range*this.base.range; }
    update(dt){
      this.cooldown -= dt;
      if (this.cooldown<=0){
        let target=null, best=-1;
        for (const e of game.enemies){
          if (!e.alive) continue;
          const d2=dist2(this.x,this.y,e.x,e.y);
          if (d2<=this.range2){ if (e.progress>best){ best=e.progress; target=e; } }
        }
        if (target){ this.cooldown=1/this.base.fireRate; game.projectiles.push(new Projectile(this.x,this.y,target,this.base.dmg,this.base.projSpeed)); }
        else { this.cooldown=Math.min(this.cooldown,0.15); }
      }
    }
    draw(ctx){
      ctx.save(); ctx.translate(this.x,this.y);
      if (this===game.selectedTower){ ctx.fillStyle='rgba(180,220,255,0.08)'; ctx.beginPath(); ctx.arc(0,0,this.base.range,0,Math.PI*2); ctx.fill(); }
      ctx.shadowColor='#8feaff'; ctx.shadowBlur=10;
      ctx.fillStyle=this.kind==='siamese' ? '#e9dcc9' : '#d0d2d6';
      ctx.beginPath(); ctx.ellipse(0,10,16,12,0,0,Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(0,-4,12,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#a0a6ad'; ctx.beginPath(); ctx.moveTo(-8,-12); ctx.lineTo(-2,-6); ctx.lineTo(-10,-2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8,-12); ctx.lineTo(2,-6); ctx.lineTo(10,-2); ctx.closePath(); ctx.fill();
      ctx.shadowBlur=0; ctx.fillStyle='#1b2142'; ctx.beginPath(); ctx.arc(-4,-4,2,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(4,-4,2,0,Math.PI*2); ctx.fill();
      ctx.restore();
    }
  }

  const game = {
    coins:200, lives:20, wave:0, speed:1, paused:false, placing:null,
    towers:[], enemies:[], projectiles:[], selectedTower:null, spawnTimer:0, spawnsLeft:0, currentWaveDef:null,
    lose(){ overlay.classList.add('show'); overlay.querySelector('h1').textContent='Game Over 😿'; overlay.querySelector('p').textContent=`You held off to Wave ${this.wave}. Tap Play to try again.`; this.reset(true); },
    reset(keepOverlay=false){ this.coins=200; this.lives=20; this.wave=0; this.speed=1; this.paused=false; this.placing=null; this.towers=[]; this.enemies=[]; this.projectiles=[]; this.selectedTower=null; this.spawnTimer=0; this.spawnsLeft=0; this.currentWaveDef=null; updateHUD(); btnSpeed.textContent='1x'; if (!keepOverlay) overlay.classList.remove('show'); }
  };
  function updateHUD(){ coinsEl.textContent=game.coins; livesEl.textContent=game.lives; waveEl.textContent=game.wave; }

  const WAVE_DEFS=[
    {small:12},{small:16},{small:10,tough:6},{small:8,tough:10},{small:8,tough:12},
    {tough:12},{tough:16,small:8},{tough:10,boss:1},{tough:14,boss:2},{boss:3,tough:18}
  ];
  function startWave(){
    if (game.spawnsLeft>0) return;
    game.wave+=1; updateHUD();
    const def=WAVE_DEFS[(game.wave-1)%WAVE_DEFS.length];
    const spawn=[]; for (const [k,v] of Object.entries(def)){ for (let i=0;i<v;i++) spawn.push(k); }
    for (let i=spawn.length-1;i>0;i--){ const j=(Math.random()*(i+1))|0; [spawn[i],spawn[j]]=[spawn[j],spawn[i]]; }
    game.currentWaveDef=spawn; game.spawnsLeft=spawn.length; game.spawnTimer=0.3;
  }
  function spawnEnemy(){ if (!game.currentWaveDef || game.spawnsLeft<=0) return; const type=game.currentWaveDef[game.currentWaveDef.length-game.spawnsLeft]; game.enemies.push(new Enemy(type)); game.spawnsLeft--; game.spawnTimer=0.7; }

  let pointer={x:0,y:0,down:false};
  function getCanvasPos(e){ const r=canvas.getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top}; }
  function showTowerMenu(t,x,y){ game.selectedTower=t; towerNameEl.textContent=`${t.name} (Lv.${t.level})`; upgradeCostEl.textContent=t.getUpgradeCost(); sellValueEl.textContent=t.getSellValue(); const Ww=window.innerWidth, Hh=window.innerHeight; const left=Math.min(Ww-240, Math.max(8,x+12)); const top=Math.min(Hh-120, Math.max(8,y-10)); const tm=document.getElementById('towerMenu'); tm.style.left=left+'px'; tm.style.top=top+'px'; tm.classList.remove('hidden'); }
  function hideTowerMenu(){ document.getElementById('towerMenu').classList.add('hidden'); game.selectedTower=null; }

  canvas.addEventListener('pointerdown', (e)=>{
    const p=getCanvasPos(e); pointer={...p,down:true};
    if (game.placing){
      const kind=game.placing; const cost=kind==='siamese'?120:75;
      if (game.coins>=cost && !isOnPath(p.x,p.y)){ game.towers.push(new Tower(p.x,p.y,kind)); game.coins-=cost; updateHUD(); }
      return;
    }
    const r2=(TILE*0.7)*(TILE*0.7);
    for (let i=game.towers.length-1;i>=0;i--){ const t=game.towers[i]; if (dist2(p.x,p.y,t.x,t.y)<=r2){ showTowerMenu(t,p.x,p.y); return; } }
    hideTowerMenu();
  });
  canvas.addEventListener('pointerup', ()=>{ pointer.down=false; });

  let lastShopClick=0;
  for (const btn of shopButtons){
    btn.addEventListener('click', ()=>{
      const type=btn.dataset.type; const now=performance.now(); const already=(game.placing===type);
      shopButtons.forEach(b=>b.classList.remove('selected'));
      if (already && now-lastShopClick<400){ game.placing=null; } else { btn.classList.add('selected'); game.placing=type; }
      lastShopClick=now;
    });
  }
  btnStartWave.addEventListener('click', startWave);
  btnSpeed.addEventListener('click', ()=>{ game.speed = game.speed===1 ? 2 : (game.speed===2 ? 3 : 1); btnSpeed.textContent=game.speed+'x'; });
  btnPause.addEventListener('click', ()=>{ game.paused=!game.paused; btnPause.textContent=game.paused?'▶︎':'⏸︎'; });
  btnPlay.addEventListener('click', ()=>{ game.reset(); });

  document.getElementById('btnUpgrade').addEventListener('click', ()=>{
    const t=game.selectedTower; if (!t) return; const cost=t.getUpgradeCost();
    if (game.coins>=cost){ game.coins-=cost; t.upgrade(); updateHUD(); upgradeCostEl.textContent=t.getUpgradeCost(); sellValueEl.textContent=t.getSellValue(); }
  });
  document.getElementById('btnSell').addEventListener('click', ()=>{
    const t=game.selectedTower; if (!t) return; game.coins+=t.getSellValue(); const i=game.towers.indexOf(t); if (i>=0) game.towers.splice(i,1); hideTowerMenu(); updateHUD();
  });

  function drawBackground(){
    const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#0b0f2a'); g.addColorStop(1,'#11183b'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    ctx.save(); ctx.lineWidth=26; ctx.lineCap='round'; ctx.strokeStyle='#4c5b8b'; ctx.shadowColor='#152047'; ctx.shadowBlur=12; ctx.beginPath();
    for (let i=0;i<waypoints.length;i++){ const [x,y]=waypoints[i]; if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); } ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalAlpha=0.15; for (let i=0;i<60;i++){ const x=(i*97)%W, y=(i*106)%H; ctx.fillStyle='#ffffff'; ctx.fillRect(x,y,2,2); } ctx.restore();
  }
  function drawAll(){ for (const t of game.towers) t.draw(ctx); for (const e of game.enemies) e.draw(ctx); for (const p of game.projectiles) p.draw(ctx);
    if (game.placing){ const x=pointer.x,y=pointer.y; const blocked=isOnPath(x,y); ctx.save(); ctx.globalAlpha=0.6; ctx.fillStyle=blocked?'#6d2d36':'#2d6d36'; ctx.beginPath(); ctx.arc(x,y,18,0,Math.PI*2); ctx.fill(); ctx.restore(); } }

  let prev=performance.now();
  function loop(now){ requestAnimationFrame(loop); let dt=(now-prev)/1000; prev=now; dt=clamp(dt,0,0.05); if (game.paused){ drawBackground(); drawAll(); return; }
    if (game.spawnsLeft>0){ game.spawnTimer-=dt*game.speed; if (game.spawnTimer<=0) spawnEnemy(); }
    else { const anyAlive=game.enemies.some(e=>e.alive); if (!anyAlive && game.wave>0){ game.coins+=25; updateHUD(); } }
    for (const e of game.enemies) e.update(dt*game.speed);
    for (const t of game.towers) t.update(dt*game.speed);
    for (const p of game.projectiles) p.update(dt*game.speed);
    game.enemies=game.enemies.filter(e=>e.alive||e.hp>0);
    game.projectiles=game.projectiles.filter(p=>p.alive);
    drawBackground(); drawAll();
  }
  requestAnimationFrame(loop);
})();
