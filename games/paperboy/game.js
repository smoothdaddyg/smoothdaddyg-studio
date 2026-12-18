(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const cv = $("road"), c = cv.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audio = typeof makeAudio === "function" ? makeAudio() : null;
  const music = audio?.makeMusic({
    bpm: 121, div: 4, steps: 32,
    lead: [0,523,0,622,698,0,523,0,0,466,0,523,0,415,0,0,0,523,0,622,784,0,698,0,0,622,0,523,0,466,0,0],
    harmony: [311,0,0,0,0,0,0,0,262,0,0,0,0,0,0,0,311,0,0,0,0,0,0,0,349,0,0,0,0,0,0,0],
    bass: [65,0,65,0,98,0,0,58,65,0,78,0,98,0,52,0,65,0,65,0,131,0,98,0,87,0,0,78,65,0,58,0],
    bassVol: .22, leadVol: .043, harmonyVol: .027, kickVol: .090, snareVol: .024, hatVol: .010,
    kicks: [0,6,8,15,16,22,24,31], snares: [4,12,20,28]
  });
  const stages = [{speed:.21,goal:8},{speed:.34,goal:12},{speed:.53,goal:15}];
  const themes = [
    {grass:"#346f65",lawn:"#3f8270",edge:"#a7c8ad",road:"#283b4b",side:"#e2c6a3",stripe:"#ffdb8c", roofs:["#ed957d","#8484aa","#e2ab75"]},
    {grass:"#435b75",lawn:"#536b81",edge:"#afbbd5",road:"#28344b",side:"#c9bccb",stripe:"#ffd39e", roofs:["#d58195","#798db7","#dea37f"]},
    {grass:"#3b385a",lawn:"#51476d",edge:"#a49bae",road:"#242739",side:"#b49fba",stripe:"#fdba74", roofs:["#af6b9f","#6c81b6","#de8d77"]}
  ];
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const mix = (a,b,t) => a+(b-a)*t;
  let w=390,h=720, road=130, curb=230, lot=160, mode="start", stage=0, score=0, route=0;
  let rows=[], cars=[], papers=[], particles=[], messages=[], gps=0, visual=0;
  let patternBag=[], carGap=2, index=0, prev=null, last=-Infinity, drought=0, goodTap=false, finishT=0;
  const bikeY = () => Math.round(h*.725), roofW = () => Math.min(126,lot*.72);
  const height = () => clamp(h*.30,145,232);
  const speed = () => clamp(h*stages[stage].speed,113,stage===2?570:stage===1?420:265);
  const homeX = side => w*.5 + side*(curb*.5 + lot*.53);
  const frontX = side => homeX(side)-side*roofW()*.42;
  const walkX = side => w*.5+side*(road*.5+9);
  const rw = (n) => Math.min(n, Math.max(10,lot));
  function rect(x,y,a,b,color){ c.fillStyle=color;c.fillRect(x,y,a,b); }
  function circle(x,y,r,color){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();}
  function line(x,y,x2,y2,color,thick=2){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.lineWidth=thick;c.strokeStyle=color;c.stroke();}
  function box(x,y,a,b,r,color){c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=color;c.fill();}
  function resize(){
    const {width, height: hh}=cv.getBoundingClientRect(), ratio=Math.min(2,devicePixelRatio||1);
    if(!width||!hh)return;
    const sx=width/w,sy=hh/h;
    rows.forEach(r=>r.y*=sy); cars.forEach(r=>r.y*=sy);
    for(const p of papers){for(const k of ["ax","bx","x"])p[k]*=sx;for(const k of ["ay","by","y"])p[k]*=sy;}
    for(const p of [...particles,...messages]){p.x*=sx;p.y*=sy;}
    w=width;h=hh;road=clamp(w*.325,92,460);curb=road+clamp(w*.11,31,94);lot=(w-curb)*.5;
    cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio);c.setTransform(ratio,0,0,ratio,0,0);
  }
  function makeRow(y, playing){
    const n=index++;
    if(!patternBag.length){
      patternBag=[-1,-1,1,1,0,2,stage===0?1:2];
      for(let j=patternBag.length-1;j>0;j--){
        const i=Math.floor(Math.random()*(j+1));
        [patternBag[i],patternBag[j]]=[patternBag[j],patternBag[i]];
      }
    }
    const pattern = n===1 ? (Math.random()<.5?-1:1) : patternBag.pop();
    const side = pattern===-1||pattern===1 ? pattern : Math.random()<.5?-1:1;
    rows.push({y,n,side,both:pattern===2,
      target:playing&&pattern!==0, left:false,right:false, stagger:Math.random()*24-12,
      boxSide:n>1&&Math.random()<(stage===0?.25:.42)?side:0,
      person:playing&&Math.random()>.36,dog:playing&&Math.random()>(stage>0?.34:.66)});
    if(playing && stage>0 && n>0 && --carGap<=0){
      carGap=(stage===2?2:3)+Math.floor(Math.random()*3);
      cars.push({y:y-height()*(.12+Math.random()*.51), side:Math.random()<.5?-1:1,
        landed:false,color:Math.random()<.5?"#f482a4":"#ffa86b"});
    }
  }
  const dropX=(row, side)=>row.boxSide===side ? walkX(side)+side*clamp(lot*.21,13,40):frontX(side);
  const dropY=(row, side)=>row.y+(row.boxSide===side?70:30)+row.stagger;
  function clearField(playing){
    rows=[];cars=[];papers=[];particles=[];messages=[];index=0;patternBag=[];carGap=2;gps=0;drought=0;goodTap=false;
    for(let y=h+height()*.25;y>-height()*.38;y-=height())makeRow(y,playing);
    if(playing && rows.length>1){
      // Leave an unmistakable first porch within easy tapping reach.
      rows[1].person=false; rows[1].dog=false;
    }
  }
  function updateHUD(){
    $("level").textContent=stage+1;$("delivered").textContent=route;$("goal").textContent=stages[stage].goal;$("total").textContent=String(score).padStart(2,"0");
    const p=$("pips"),goal=stages[stage].goal;p.setAttribute("aria-valuemax",goal);p.setAttribute("aria-valuenow",route);
    p.replaceChildren(...Array.from({length:goal},(_,i)=>{const el=document.createElement("b");if(i<route)el.className="in";return el;}));
  }
  function start(e){
    if(mode==="play")return;
    if(mode==="next")stage++;
    else{stage=0;score=0;window.SDGplays?.played("paperboy");}
    route=0;last=-Infinity;mode="play";$("overlay").hidden=true;$("overlay").classList.remove("win");
    clearField(true);updateHUD();audio?.unlock();music?.start();
    if(e.detail===0)cv.focus({preventScroll:true});
  }
  function complete(){
    const won=stage===2; mode=won?"win":"next";finishT=0;papers=[];
    const o=$("overlay");o.hidden=false;o.classList.toggle("win",won);
    $("kicker").textContent=won?"ALL THREE ROUTES":"ROUTE "+(stage+1)+" DELIVERED";
    $("title").textContent=won?"EXTRA!":"NICE RIDE!";
    $("caption").textContent=won?score+" papers delivered. The whole town got the news.": "Next route: deliver "+stages[stage+1].goal+" papers to clear it.";
    $("action").textContent=won?"Ride again":"Ride next";
    if(won){music?.stop();audio?.arp([262,392,523,622,784,1047,1318],.105,"square",.125);}
    else audio?.arp([392,523,698,880],.105,"triangle",.15);
  }
  const targetRad = () => clamp(w*.04,18,30)+Math.min(9,drought*.30)+(stage===0?5:1);
  const units = () => {
    const t=[], hazards=[], walls=[];
    for(const r of rows){
      if(r.y< -height()*.5 || r.y>h+height()*.5)continue;
      for(const side of [-1,1]){
        const sideKey=side<0?"left":"right";
        if(r.target&&(r.side===side||r.both)&&!r[sideKey])
          t.push({x:dropX(r,side),y:dropY(r,side),rad:targetRad(),item:r,key:sideKey,type:"porch"});
        walls.push({x:homeX(side),y:r.y-13,rx:roofW()*.48,ry:36});
        const treeX=homeX(side)+side*Math.min(22,lot*.17);
        hazards.push({x:treeX,y:r.y+height()*.36,rad:rw(18),type:"tree"});
      }
      if(r.person)hazards.push({x:walkX(-r.side)+Math.sin(visual*2+r.n)*3,y:r.y+74,rad:12,type:"person",n:r.n});
      if(r.dog)hazards.push({x:walkX(r.side)+Math.cos(visual*2.8+r.n)*5,y:r.y-71,rad:11,type:"dog",n:r.n});
    }
    for(const car of cars){
      const x=w*.5+car.side*road*.28;
      if(!car.landed)t.push({x,y:car.y+3,rad:targetRad()*.92,item:car,key:"landed",type:"car"});
    }
    return {t,hazards,walls};
  };
  function toss(x,y){
    const now=performance.now();
    if(mode!=="play"||now-last<105||papers.length>14)return;
    last=now;
    const ax=w*.5,ay=bikeY(), d=Math.hypot(x-ax,y-ay);
    papers.push({ax,ay,bx:x,by:y,x:ax,y:ay,age:0,duration:clamp(.145+d/2150,.165,.355)});
    audio?.tone(224,.13,{type:"triangle",vol:.09,slideTo:440});
  }
  function burst(x,y,palette,count=12,power=90){
    for(let i=0;i<(reduced?Math.ceil(count*.38):count)&&particles.length<350;i++){
      const a=i*2.39996, p=power*(.35+(i%7)*.13);
      particles.push({x,y,vx:Math.cos(a)*p,vy:Math.sin(a)*p,life:.42+(i%5)*.083,color:palette[i%palette.length],n:i});
    }
  }
  function message(x,y,s,color){messages.push({x:clamp(x,28,w-28),y,s,color,t:.76});}
  function advance(dt){
    visual+=dt;
    if(mode==="play"){
      const vy=speed();gps+=vy*dt;drought+=dt;
      for(const r of rows)r.y+=vy*dt;
      for(const k of cars)k.y+=vy*dt*1.54;
      const top=rows.at(-1);if(top&&top.y>height()*.24)makeRow(top.y-height(),true);
      rows=rows.filter(r=>r.y<h+height()*.67);cars=cars.filter(k=>k.y<h+95);
      const world=units();
      papers=papers.filter(p=>{
        if(route>=stages[stage].goal)return false;
        p.age+=dt;
        const t=p.age/p.duration;
        p.x=mix(p.ax,p.bx,t);p.y=mix(p.ay,p.by,t);
        const out=p.x< -25||p.x>w+25||p.y< -25||p.y>h+25;
        if(t>=.71&&!out){
          // Sidewalk characters never get hurt. Their clear-space bubble deflects a low throw.
          const blocker=world.hazards.find(q=>q.type!=="tree"&&Math.hypot(q.x-p.x,q.y-p.y)<q.rad+6);
          const hit=!blocker&&world.t.find(q=>!q.item[q.key]&&Math.hypot(q.x-p.x,q.y-p.y)<q.rad);
          if(hit){
            hit.item[hit.key]=true;route++;score++;drought=0;goodTap=true;updateHUD();
            burst(hit.x,hit.y,["#83ffdb","#fff2b3","#eafdf6"],19,123);message(hit.x,hit.y-10,"+1","#a0ffe0");
            audio?.arp([523,659,880],.042,"triangle",.125);
            return false;
          }
          if(blocker){
            burst(p.x,p.y,["#e5f3ff","#bbdbeb"],8,68);
            message(p.x,p.y-15,"↷","#ddeaff");audio?.tone(310,.13,{type:"triangle",vol:.075,slideTo:170});return false;
          }
          if(t>=.91){
            const tree=world.hazards.find(q=>q.type==="tree"&&Math.hypot(q.x-p.x,q.y-p.y)<q.rad);
            const wall=world.walls.some(b=>Math.abs(p.x-b.x)<b.rx&&Math.abs(p.y-b.y)<b.ry);
            if(tree||wall){burst(p.x,p.y,["#fff4df","#eddebd","#aebcce"],14,84);audio?.noise(.12,{vol:.10,freq:1900,slideTo:540});return false;}
          }
        }
        return !out&&t<1.72;
      });
      if(route>=stages[stage].goal)complete();
    }else if(mode==="win"){
      const was=finishT;finishT+=dt;
      for(let i=0;i<8;i++)if(was<=i*.24&&finishT>i*.24)
        burst(w*(i%2?.80:.20),h*(.18+.12*(i%4)),["#83ffdb","#ffcf86","#f9a9d4","#fff4de"],26,195);
    }
    for(const p of particles){p.life-=dt;if(!reduced){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=126*dt;}}
    particles=particles.filter(p=>p.life>0);
    for(const m of messages){m.t-=dt;if(!reduced)m.y-=39*dt;}
    messages=messages.filter(m=>m.t>0);
    music?.tick(dt);
  }
  function drawHouse(r,side,pal){
    const y=r.y,x=homeX(side),a=roofW(),j=(r.n+(side+1))%3;
    rect(x-lot*.49,y-height()*.49,lot*.98,height()-3,pal.lawn);
    rect(Math.min(frontX(side),walkX(side)),y+25,Math.abs(frontX(side)-walkX(side)),14,pal.edge);
    box(x-a*.49+5,y-47,a,77,5,"#101b2c48");
    box(x-a*.49,y-53,a,77,4,pal.roofs[j]);
    rect(x-a*.48,y-49,a*.96,8,"#fff3db53");
    rect(x-a*.48,y+5,a*.96,18,"#16213843");
    for(let yy=y-42;yy<y+14;yy+=10)line(x-a*.46,yy,x+a*.46,yy,"#17274443",1);
    line(x-a*.46,y-13,x+a*.46,y-13,"#f8e5bf70",2);
    box(x-a*.29,y-32,a*.24,18,3,"#28394c");
    box(x+a*.09,y-32,a*.24,18,3,"#28394c");
    rect(x-a*.26,y-29,a*.17,7,"#f4d397");rect(x+a*.12,y-29,a*.17,7,"#a5ecdc");
    rect(x+a*.22,y-55,a*.15,13,"#b3bbc5");rect(x+a*.22,y-55,a*.15,4,"#edf4ea");
    box(frontX(side)-12,y+20,24,17,3,"#665356");
    if(r.target&&r.boxSide===side&&(r.side===side||r.both)){
      const bx=dropX(r,side),by=dropY(r,side);
      rect(bx-2,by,4,12,"#564756");
      box(bx-8,by-8,16,12,4,"#d99479");
      rect(bx-6,by-5,11,3,"#554958");
    }
    if(r[side<0?"left":"right"])label(dropX(r,side),dropY(r,side),"✓","#94ffce",15);
  }
  function label(x,y,s,col,size=17){
    c.font="900 "+size+"px ui-monospace, monospace";c.textAlign="center";c.textBaseline="middle";
    c.lineWidth=3;c.strokeStyle="#152136";c.strokeText(s,x,y);c.fillStyle=col;c.fillText(s,x,y);
  }
  function drawTarget(t){
    if(t.y<10||t.y>h-8)return;
    const r=t.rad*.68;
    circle(t.x,t.y,r+4,"#0a2e42bb");
    c.beginPath();c.arc(t.x,t.y,r,0,2*Math.PI);c.lineWidth=3;c.strokeStyle="#7dffe1";c.stroke();
    c.beginPath();c.arc(t.x,t.y,r*.75,0,2*Math.PI);c.lineWidth=1;c.strokeStyle="#b7ffeb";c.stroke();
    rect(t.x-4,t.y-2,8,4,"#f7fff3");rect(t.x-2,t.y-4,4,8,"#f7fff3");
  }
  function curbArt(q){
    const {x,y}=q;
    if(q.type==="tree"){
      circle(x+4,y+3,q.rad,"#112f3290");circle(x,y,q.rad,"#164d49");circle(x-4,y-4,q.rad*.65,"#509a7c");
      circle(x+5,y-6,q.rad*.44,"#7bbf8b");circle(x-6,y+4,2,"#f0bf74");
    }else if(q.type==="person"){
      const stride=Math.sin(visual*8+q.n)*3;
      circle(x+2,y+5,9,"#50465a55");
      rect(x-5,y+4,3,7+stride,"#3a3b63");rect(x+2,y+4,3,7-stride,"#3a3b63");
      box(x-7,y-3,14,11,3,"#9587d0");circle(x,y-6,5,"#efb092");
      line(x-4,y-8,x+3,y-8,"#f3ebd8",3);line(x+7,y-1,x+10,y+12,"#745950",2);
    }else{
      box(x-6,y-5,12,16,4,"#bf763f");circle(x,y-7,6,"#f4c08a");
      rect(x-7,y-11,3,8,"#744c47");rect(x+4,y-11,3,8,"#744c47");
      line(x,y+7,x+Math.sin(visual*13)*6,y+14,"#eab27c",3);rect(x-5,y-2,10,3,"#b3f9dc");
    }
  }
  function drawCar(car){
    const x=w*.5+car.side*road*.28,y=car.y;
    box(x-14,y-23,30,56,7,"#101b2b88");
    for(const k of [-14,10]){box(x+k,y-16,5,12,2,"#172332");box(x+k,y+13,5,12,2,"#172332");}
    box(x-13,y-23,26,52,6,car.color);box(x-10,y-8,20,14,2,"#b6e4f1");rect(x-8,y+10,16,7,"#315464");
    rect(x-10,y+22,6,5,"#fff1bb");rect(x+4,y+22,6,5,"#fff1bb");
    if(car.landed)label(x,y,"✓","#94ffce",14);
  }
  function drawBike(){
    const x=w*.5,y=bikeY(),bob=(!reduced&&mode==="play")?Math.sin(visual*14)*1.2:0;
    box(x-11,y-24,26,62,9,"#10182879");box(x-5,y-29,10,18,3,"#101828");box(x-7,y+14,14,22,4,"#101828");
    box(x-9,y-23,18,44,5,"#ee9a58");box(x-6,y-22,12,15,4,"#fff1b6");
    box(x-7,y+7,14,18,4,"#2e4158");rect(x-7,y+23,14,4,"#ff7b78");line(x-15,y-10,x+15,y-10,"#bed3de",4);
    circle(x,y-4+bob,10,"#122139");circle(x,y-5+bob,8,"#79edd9");rect(x-6,y-11+bob,12,4,"#dffff1");
    box(x-19,y+11,11,13,2,"#e1cba4");rect(x-18,y+12,9,3,"#fff3d6");
  }
  function draw(){
    const pal=themes[stage];rect(0,0,w,h,pal.grass);
    rect((w-curb)/2,0,curb,h,pal.side);
    rect((w-road)/2,0,road,h,pal.road);
    const sideY=(gps%34+34)%34;for(let y=sideY-34;y<h;y+=34){
      for(const s of [-1,1]){const a=w*.5+s*(road*.5+2),b=w*.5+s*(curb*.5-2);line(a,y,b,y,"#645c7466",1);}
    }
    for(let y=gps%76-76;y<h;y+=76){rect(w*.5-2,y,4,38,pal.stripe); if(stage===2)rect(w*.5+5,y+7,1,23,"#fcb58066");}
    for(const s of [-1,1]){line(w*.5+s*(road*.5-4),0,w*.5+s*(road*.5-4),h,"#eef8e79a",2);}
    for(const r of rows){drawHouse(r,-1,pal);drawHouse(r,1,pal);}
    const world=units();world.hazards.forEach(curbArt);cars.forEach(drawCar);drawBike();world.t.forEach(drawTarget);
    if(mode==="play"&&stage===0&&!goodTap&&!reduced){
      const q=world.t.find(o=>o.y>h*.24&&o.y<h*.57);
      if(q){c.globalAlpha=.28+Math.sin(visual*4)*.17;circle(q.x,q.y+speed()*.20,5,"#f7ffbf");c.globalAlpha=1;}
    }
    for(const p of papers){
      const t=p.age/p.duration, z=reduced?0:Math.max(0,Math.sin(Math.PI*Math.min(t,1))*14);
      c.save();c.translate(p.x,p.y-z);c.rotate(reduced?0:t*8);
      box(-8,-5,16,10,2,"#fff3d9");rect(-5,-2,10,2,"#554a72");rect(-5,1,7,1,"#8594ad");c.restore();
    }
    for(const p of particles){c.globalAlpha=Math.min(1,p.life*2.4);rect(p.x,p.y,p.n%4===0?6:3,p.n%3===0?3:5,p.color);}c.globalAlpha=1;
    for(const m of messages){c.globalAlpha=Math.min(1,m.t*4);label(m.x,m.y,m.s,m.color,21);}c.globalAlpha=1;
  }
  function frame(now){const dt=prev===null?0:clamp((now-prev)/1000,0,.044);prev=now;advance(dt);draw();requestAnimationFrame(frame);}
  $("action").addEventListener("click",start);
  cv.addEventListener("pointerdown",e=>{if(e.button!==0)return;const r=cv.getBoundingClientRect();toss(e.clientX-r.left,e.clientY-r.top);});
  cv.addEventListener("keydown",e=>{
    if(!["Enter"," "].includes(e.key)||e.repeat||mode!=="play")return;
    e.preventDefault();
    const q=units().t.filter(t=>t.y>40&&t.y<h-110).sort((a,b)=>Math.abs(a.y-h*.45)-Math.abs(b.y-h*.45))[0];
    toss(q?.x??w*.5,q?Math.min(h-20,q.y+speed()*(q.type==="car"?1.54:1)*.23):h*.42);
  });
  resize();clearField(false);updateHUD();new ResizeObserver(resize).observe(cv);requestAnimationFrame(frame);
})();
