'use strict';
const $=id=>document.getElementById(id),c=$('scene'),ctx=c.getContext('2d'),go=$('go'),veil=$('veil');
const controls={left:$('left'),up:$('up'),right:$('right')},keys=new Set(),pointers=new Map();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const target=.64, motion=matchMedia('(prefers-reduced-motion: reduce)');
let W=0,H=0,level=0,ship=0,total=0,mode='intro',last=0,phase=0,age=0,player,failCount=0,catchAge=0,audio,stars=[],musicTimer=0,beat=0,nextBeat=0,engineGain,engineFilter,engineNoise,musicBus,sfxBus;
function resize(){let r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);W=r.width;H=r.height;c.width=Math.round(W*d);c.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);stars=Array.from({length:95},(_,i)=>[(Math.sin(i*327.13)*9999%1+1)%1,(Math.cos(i*417.7)*9999%1+1)%1,.7+(i%3)*.6]);}
new ResizeObserver(resize).observe(c);resize();
// Original, looping retro game score and synthetic arcade sound effects.
function audioStart(){
 try{
 const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
 if(!audio){
 audio=new A(); musicBus=audio.createGain();musicBus.gain.value=.28;musicBus.connect(audio.destination);
 sfxBus=audio.createGain();sfxBus.gain.value=.7;sfxBus.connect(audio.destination);
 let buf=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),data=buf.getChannelData(0);
 let rumble=0;for(let i=0;i<data.length;i++){rumble=.86*rumble+.14*(Math.random()*2-1);data[i]=rumble*2.4;}
 engineNoise=audio.createBufferSource();engineNoise.buffer=buf;engineNoise.loop=true;
 engineFilter=audio.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=300;
 engineGain=audio.createGain();engineGain.gain.value=0;engineNoise.connect(engineFilter).connect(engineGain).connect(sfxBus);engineNoise.start();
 }
 if(audio.state==='suspended')audio.resume().catch(()=>{});
 if(!musicTimer){nextBeat=audio.currentTime+.05;musicTimer=setInterval(musicTick,50);}
 }catch(_){}
}
function tone(hz,t,d,volume,type='triangle',bus=musicBus,end=hz){
 let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(Math.max(18,end),t+d);
 g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+d);
 o.connect(g).connect(bus);o.start(t);o.stop(t+d+.01);
}
const bass=[49,49,58,49,65,65,58,55,46,46,55,46,58,58,55,52];
const melody=[294,0,370,330,0,440,370,0,262,0,330,294,0,392,330,0];
function musicTick(){
 if(!audio||audio.state!=='running')return;
 if(document.hidden||mode==='intro'||mode==='win'){nextBeat=audio.currentTime+.06;return}
 if(nextBeat<audio.currentTime)nextBeat=audio.currentTime+.04;
 while(nextBeat<audio.currentTime+.13){let i=beat%16,t=nextBeat;
 tone(bass[i],t,.18,.26,'triangle');tone(bass[i]*2,t,.10,.075,'square');
 if(i%2===0)tone(95,t,.095,.33,'sine',musicBus,39);
 if(i%4===2)tone(240,t,.045,.1,'triangle',musicBus,105);
 if(melody[i])tone(melody[i],t+.025,.105,.055,'square');
 if(i%4===0)tone(bass[i]*4,t,.33,.045,'triangle');
 beat++;nextBeat+=.178;
 }
}
function sound(type){
 try{audioStart();if(!audio)return;let t=audio.currentTime;
 if(type==='miss'){tone(114,t,.45,.29,'sawtooth',sfxBus,25);tone(55,t,.43,.25,'triangle',sfxBus,23);return}
 const notes=type==='win'?[196,247,294,392,494,587,784]:type==='catch'?[196,294,392]:[165,220];
 notes.forEach((hz,i)=>{tone(hz,t+i*.083,.25,.14,'triangle',sfxBus);if(type==='win')tone(hz/2,t+i*.083,.27,.09,'sine',sfxBus);});
 }catch(_){}
}
function engineSound(){
 if(!engineGain||!audio)return;let on=mode==='play'&&player.fuel>0,up=on&&active('up'),side=on&&level&&(active('left')||active('right'));
 engineGain.gain.setTargetAtTime(up?.45:side?.19:0,audio.currentTime,.035);
 engineFilter.frequency.setTargetAtTime(up?470:side?740:220,audio.currentTime,.06);
}
function active(a){return keys.has(a)||[...pointers.values()].includes(a);}
function clearInput(){keys.clear();pointers.clear();for(let b of Object.values(controls))b.classList.remove('active');}
function paintInput(){for(let [name,b] of Object.entries(controls))b.classList.toggle('active',active(name));}
for(let [name,b] of Object.entries(controls)){
 b.addEventListener('pointerdown',e=>{e.preventDefault();if(mode!=='play')return;pointers.set(e.pointerId,name);try{b.setPointerCapture(e.pointerId)}catch(_){}paintInput();if(audio?.state==='suspended')audio.resume().catch(()=>{});});
 for(let ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{pointers.delete(e.pointerId);paintInput()});
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',Space:'up'};
window.addEventListener('keydown',e=>{if(mode!=='play'||!mapping[e.code])return;e.preventDefault();keys.add(mapping[e.code]);paintInput();});
window.addEventListener('keyup',e=>{if(mapping[e.code]){keys.delete(mapping[e.code]);paintInput()}});
window.addEventListener('blur',clearInput);document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();last=0}});
function fresh(){player={x:level===0?target:(ship?.83:.23),alt:level===2?1.85:.78,vy:0,vx:0,fuel:1};phase=0;age=0;catchAge=0;clearInput();}
function display(){ $('chapter').textContent='★'.repeat(level+1)+'☆'.repeat(2-level);$('chapter').setAttribute('aria-label','Level '+(level+1)+' of 3');$('score').innerHTML=Array.from({length:6},(_,i)=>'<span class="pip'+(i<total?' done':'')+'"></span>').join('');$('score').setAttribute('aria-label',total+' of 6 catches');controls.left.hidden=controls.right.hidden=level===0;fuelHud();}
function fuelHud(){let f=clamp(player?.fuel??1,0,1),fill=$('fuelFill');fill.style.transform='scaleX('+f+')';fill.classList.toggle('low',f<.30);fill.classList.toggle('empty',f<=.01);$('fuel').setAttribute('aria-valuenow',Math.round(f*100));}
function label(s,ready=false,danger=false,accessible=''){const el=$('status');if(el.textContent!==s)el.textContent=s;el.classList.toggle('ready',ready);el.classList.toggle('danger',danger);el.setAttribute('aria-label',accessible);}
function intro(win=false){mode=win?'win':'intro';display();veil.hidden=false;clearInput();$('stage').textContent=win?'★★★':'★'.repeat(level+1)+'☆'.repeat(2-level);$('title').textContent=win?'🏆':'Double Catch';$('details').innerHTML=win?'🎉　🚀　🎉':(level?'<span class="hint">◀</span><span class="hint lift">▲</span><span class="hint">▶</span>':'<span class="hint lift">▲</span><span>🚀</span><span>◎</span>');$('details').setAttribute('aria-label',win?'All six catches complete':level?'Hold arrows to steer and slow your rocket':'Hold the up arrow to slow your rocket and catch it in the glowing ring');go.textContent=win?'↻':'▶';go.setAttribute('aria-label',win?'Play again':ship?'Start second catch':'Start first catch');label(win?'🏆':'',win);}
go.addEventListener('click',()=>{if(mode==='win'){window.SDGplays?.played('double-catch');level=0;ship=0;total=0;beat=0}failCount=0;fresh();display();mode='play';veil.hidden=true;last=0;go.blur();sound('start');});
function armAmount(){return .5-.5*Math.cos(phase*2*Math.PI/3.9);}
function arcadeStep(dt){
 if(mode==='catch'){catchAge+=dt;if(catchAge>1.35){if(ship===0){ship=1;fresh();intro()}else if(level<2){level++;ship=0;fresh();intro()}else{intro(true)}}return;}
 if(mode==='retry'){age+=dt;if(age>1.25){fresh();mode='play';label('');fuelHud();}return;}
 if(mode!=='play')return;
 age+=dt;phase+=dt;
 let lift=player.fuel>0&&active('up'),side=player.fuel>0&&level?Number(active('right'))-Number(active('left')):0;
 // Exaggerated, nonphysical arcade motion: falling builds momentum and the
 // rescue controls spend a finite meter. Values are tuning knobs, not real units.
 player.vy=clamp(player.vy+(lift?-.75:.32+level*.045)*dt,-.30,.68+level*.07);
 player.alt-=player.vy*dt;
 player.vx=lerp(player.vx,side*.39,Math.min(1,dt*(side?4.5:3.5)));
 player.x=clamp(player.x+player.vx*dt,.09,.94);
 player.fuel=Math.max(0,player.fuel-dt*((lift?(.19-level*.021):0)+(side?.055:0)));
 fuelHud();
 if(player.alt>2.02){player.alt=2.02;player.vy=0;}
 let aligned=Math.abs(player.x-target)<(level===0?.13:level===1?.095:.075),inZone=Math.abs(player.alt)<(level===0?.10:.085),closing=armAmount()>.69,soft=Math.abs(player.vy)<(level===0?.29:level===1?.24:.22);
 if(aligned&&inZone&&closing&&soft&&player.fuel>0){total++;mode='catch';catchAge=0;player.x=target;player.alt=0;clearInput();display();sound(total===6?'win':'catch');label('✓',true,false,'Caught!');return}
 if(player.alt<-.16){mode='retry';failCount++;age=0;clearInput();sound('miss');label('↻',false,true,'Try again');return;}
 if(player.fuel<=0)label('⛽',false,true,'Out of fuel');
 else if(!aligned)label(player.x<target?'▶':'◀',false,false,'Steer toward the tower');
 else if(inZone&&soft)label('◎',true,false,'Catch zone');
 else if(player.alt<.49&&player.vy>.28||player.alt<-.06)label('▲',false,true,'Use thrust to slow down');
 else label('');

}
const line=(x1,y1,x2,y2,col,w=1)=>{ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()};
function draw(t){
 let p=player||{x:target,alt:.75,vy:0,vx:0},far=level===2?clamp((p.alt-.70)/1.15,0,1):0;
 // Camera transitions from the tiny arcade sprite to the tower scene.
 let zoom=lerp(1,.25,far),scale=clamp(Math.min(W/390,H/620),.42,1.75),u=scale*zoom;
 let sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#050b1d');sky.addColorStop(.56,far>.3?'#0a1831':'#17496e');sky.addColorStop(1,'#d07e62');
 ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 for(let [a,b,s] of stars){ctx.fillStyle=far>.25?'#d9ecffb8':'#a5d4f76b';ctx.fillRect(a*W,b*H*.72,s,s)}
 let horizon=H*(.87+far*.07);
 ctx.fillStyle='#14324a';ctx.beginPath();ctx.ellipse(W*.50,H*1.31,W*.94,H*.46,0,Math.PI,Math.PI*2);ctx.fill();
 ctx.fillStyle='#16364a';ctx.fillRect(0,horizon,W,H-horizon);
 for(let i=0;i<7;i++){let y=horizon+i*H*.022;line(0,y,W,y,'#4a809657',1)}
 const base=H*.88,catchY=base-H*.28*zoom,tx=W*target, towerX=tx-74*u, top=base-305*u;
 let z=Math.max(18,27*u);
 ctx.fillStyle='#263748';ctx.fillRect(towerX-z/2,top,z,base-top);ctx.fillStyle='#637b88';ctx.fillRect(towerX-z/2,top,z*.24,base-top);ctx.fillStyle='#142a3a';ctx.fillRect(towerX+z/2-4*u,top,4*u,base-top);
 for(let y=top+15*u;y<base;y+=25*u){ctx.strokeStyle='#9eacac';ctx.lineWidth=Math.max(.7,1.8*u);ctx.strokeRect(towerX-z/2,y,z,Math.min(25*u,base-y));line(towerX-z/2,y,towerX+z/2,Math.min(y+25*u,base),'#7a96a8',1.5*u);line(towerX+z/2,y,towerX-z/2,Math.min(y+25*u,base),'#7a96a8',1.5*u)}
 ctx.fillStyle='#617481';ctx.fillRect(towerX-z*.72,top-8*u,z*1.44,8*u);ctx.fillStyle='#ef8869';ctx.fillRect(towerX-3*u,top-16*u,6*u,8*u);
 ctx.fillStyle='#1a2732';ctx.fillRect(tx-45*u,base-8*u,90*u,8*u);ctx.fillStyle='#718d9f';ctx.fillRect(tx-38*u,base-14*u,76*u,6*u);
 let arm=mode==='catch'||mode==='win'?1:armAmount(),near=arm>.76;
 // Two chunky mechanical arms with pivot cylinders and animated jaw opening.
 let gap=lerp(72,14,arm)*u,armCol=near?'#9bffd5':'#ffe0a0';
 ctx.fillStyle=near?'#58daa51e':'#71bfff16';ctx.fillRect(tx-31*u,catchY-31*u,62*u,62*u);
 ctx.setLineDash([5*u,5*u]);ctx.strokeStyle=near?'#a2ffd7':'#b6e0ff';ctx.lineWidth=Math.max(1,1.5*u);ctx.strokeRect(tx-31*u,catchY-31*u,62*u,62*u);ctx.setLineDash([]);
 for(let s of [-1,1]){let sy=catchY+s*gap*.5;
  line(towerX+z*.35,catchY+s*12*u,tx-33*u,sy,'#1f3443',13*u);
  line(towerX+z*.35,catchY+s*12*u,tx-33*u,sy,'#b0a27f',8*u);
  line(tx-33*u,sy,tx+24*u,sy,'#102939',13*u);
  line(tx-33*u,sy,tx+24*u,sy,armCol,7*u);
  line(tx+24*u,sy,tx+24*u,sy-s*6*u,armCol,6*u);
 }
 if(far<.8){ctx.strokeStyle=near?'#91ffd2':'#ffdc9d';ctx.lineWidth=2*u;ctx.beginPath();ctx.arc(tx,catchY+gap*.5+12*u,5*u,0,Math.PI*2);ctx.stroke();}
 let px=W*p.x,py=catchY-(p.alt*(H*.61))*lerp(1,.43,far);
 py=clamp(py,Math.max(70, H*.11),H*.93);
 ctx.save();ctx.translate(px,py);ctx.scale(u,u);
 let skin=ctx.createLinearGradient(-16,0,16,0);skin.addColorStop(0,'#748a9d');skin.addColorStop(.42,'#eaf4fa');skin.addColorStop(1,'#90a9bd');ctx.fillStyle=skin;
 ctx.beginPath();ctx.moveTo(-14,51);ctx.lineTo(-14,-40);if(ship){ctx.quadraticCurveTo(-13,-62,0,-78);ctx.quadraticCurveTo(13,-62,14,-40)}else{ctx.lineTo(-14,-51);ctx.quadraticCurveTo(-12,-55,-8,-55);ctx.lineTo(8,-55);ctx.quadraticCurveTo(12,-55,14,-51);ctx.lineTo(14,-40)}ctx.lineTo(14,51);ctx.closePath();ctx.fill();
 ctx.fillStyle='#324b63';for(let y of [-25,11,40])ctx.fillRect(-14,y,28,2);
 ctx.fillRect(-14,45,28,8);if(ship){ctx.beginPath();ctx.moveTo(-13,23);ctx.lineTo(-29,48);ctx.lineTo(-14,48);ctx.fill();ctx.beginPath();ctx.moveTo(13,23);ctx.lineTo(29,48);ctx.lineTo(14,48);ctx.fill()}else{ctx.fillRect(-21,-41,7,13);ctx.fillRect(14,-41,7,13)}
 if(mode==='play'&&p.fuel>0&&active('up')){let flicker=motion.matches?0:Math.sin(t/33)*5;ctx.fillStyle='#ff9958';ctx.beginPath();ctx.moveTo(-11,52);ctx.lineTo(0,85+flicker);ctx.lineTo(11,52);ctx.closePath();ctx.fill();ctx.fillStyle='#fff0a3';ctx.beginPath();ctx.moveTo(-6,52);ctx.lineTo(0,70+flicker);ctx.lineTo(6,52);ctx.closePath();ctx.fill()}
 if(mode==='play'&&p.fuel>0&&level){let s=active('left')?1:active('right')?-1:0;if(s){ctx.fillStyle='#83e4ff';ctx.beginPath();ctx.moveTo(s*14,-6);ctx.lineTo(s*35,0);ctx.lineTo(s*14,6);ctx.fill()}}
 ctx.restore();
 if(mode==='retry'){let a=age;for(let i=0;i<45;i++){let theta=i*2.39996,r=(12+i%9*9)*a*1.8*scale;ctx.globalAlpha=clamp(1-a*.69,0,1);ctx.fillStyle=['#ffb15e','#ff684b','#fff1b0','#ffda72'][i%4];ctx.beginPath();ctx.arc(px+Math.cos(theta)*r,py+Math.sin(theta)*r,Math.max(2,(8-a*4)*scale),0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;}
 if(mode==='catch'&&!motion.matches){let a=catchAge;for(let i=0;i<48;i++){let theta=i*2.39996,r=(25+i%13*10)*Math.min(1,a*1.5)*scale;ctx.globalAlpha=clamp(1-a*.6,0,1);ctx.fillStyle=['#9af6d5','#ffcb73','#e9b7ff','#a8ddfd'][i%4];ctx.fillRect(tx+Math.cos(theta)*r,catchY+Math.sin(theta)*r+a*a*20,4*scale,4*scale)}ctx.globalAlpha=1}
}
function frame(t){let dt=last?Math.min(.045,(t-last)/1000):0;last=t;arcadeStep(dt);engineSound();draw(t);requestAnimationFrame(frame)}
fresh();intro();requestAnimationFrame(frame);
