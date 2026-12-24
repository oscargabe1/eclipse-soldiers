// Solo para la página de la demo: opciones, pantallas y arranque.
const drawLobby=t=>drawMenu(t,true);
const live=()=>{if(phase!=='play')start(false)};
const pick=(id,list,fn)=>{const box=$(id);list.forEach(([t,v,on])=>{const b=document.createElement('button');b.textContent=t;b.dataset.v=v;b.setAttribute('aria-pressed',!!on);b.onclick=()=>{fn(v);mark(id,v)};box.append(b)})};
const mark=(id,v)=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===String(v)));
const TIP={A:'Los tres botones rodean la palanca de disparo.',B:'El escudo pasa a la mano izquierda; munición y golpe se quedan en la derecha.',C:'Un toque corto en la palanca derecha cambia la munición; uno en la izquierda gira el escudo.'};
const setHud=v=>{hudMode=v;letGo();LAY=layout();$('tip').textContent=TIP[v];mark('modo',v);try{localStorage.setItem('es-hud',v)}catch{}};
pick('modo',[['A: Arco','A',1],['B: Dos manos','B'],['C: Gestos','C']],setHud);
pick('cad',[['Cada 0.15 s','0.15'],['Cada 0.25 s','0.25',1],['Cada 0.35 s','0.35']],v=>CFG.cadencia=+v);
pick('opa',[['Baja','0.35'],['Media','0.55',1],['Alta','0.8']],v=>CFG.opacidad=+v);
$('zon').onclick=()=>{zones=!zones;$('zon').setAttribute('aria-pressed',zones)};
const boot=()=>{grow(true);start(false)};
$('abrir').onclick=$('cover').onclick=boot;
const lobby=()=>{P.forEach((p,i)=>{p.born=9;p.hill=0});inside=[];shots=[];parts=[];decals=[];show('lobby')};
const seats=()=>$('seats').replaceChildren(...P.map((p,i)=>{const d=document.createElement('div'),c=document.createElement('canvas'),n=document.createElement('b'),t=document.createElement('span');d.className='seat';d.style.setProperty('--c',COL[p.u]);c.width=c.height=128;n.textContent=nm(i);t.textContent=i?'NPC':'Tú, listo';t.className=i?'':'ok';d.append(c,n,t);const q=c.getContext('2d'),a=p.a;q.imageSmoothingEnabled=false;p.a=-Math.PI/2;q.drawImage(ring(p),0,0);q.drawImage(I['s'+p.u],8,12);p.a=a;p.key='';return d}));
const leave=()=>{grow(false);start(true)};
const see={inicio:()=>show('menu'),sala:lobby,pausa:()=>{live();show('pause')},victoria:()=>{live();podium(me)},derrota:()=>{live();podium(P[3])}};
document.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{if(matchMedia('(pointer:coarse)').matches)grow(true);else wrap.scrollIntoView({block:'center'});see[b.dataset.ver]()});
document.querySelectorAll('[data-hud]').forEach(b=>b.onclick=()=>{setHud(b.dataset.hud);if(matchMedia('(pointer:coarse)').matches)boot();else{live();wrap.scrollIntoView({block:'center'})}});
$('play').onclick=lobby;$('begin').onclick=$('again').onclick=()=>start(false);$('back').onclick=()=>show('menu');$('cont').onclick=()=>show('play');$('quit').onclick=$('home').onclick=$('exit').onclick=leave;
$('vfx').oninput=e=>{fxVol=e.target.value/100;$('vfxn').textContent=e.target.value+'%'};$('vfx').onchange=()=>play('disparo-blanco');
$('share').onclick=async()=>{let ok=1;try{await navigator.clipboard.writeText('https://eclipse-soldiers.example/#'+$('sid').textContent)}catch{ok=0}$('share').textContent=ok?'Enlace copiado':'Aquí se abre Compartir';setTimeout(()=>$('share').textContent='Compartir enlace',1500)};
$('win').onpointerdown=stage.onpointerdown=()=>{if(phase==='win'&&winT>.3&&winT<WIN)winT=WIN};
// teclado, para probar en computadora: WASD mueve mientras el mouse usa la palanca derecha
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input'))return;const k=e.key.toLowerCase();if(phase!=='play')return;if(k.length===1&&'wasd'.includes(k))keys[k]=1;else if(k==='escape')show('pause')});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=0});
for(const e of['pointerdown','keydown'])addEventListener(e,()=>audio(),{capture:true});
try{const v=localStorage.getItem('es-hud');if(TIP[v])setHud(v)}catch{}
window.demo={tick,step,draw,start,show,grow,podium,lobby,fit,setHud,seats,P,pad,CFG,hold:false,get lay(){return LAY},get T(){return T},get phase(){return phase},get shots(){return shots},get box(){return{LW,LH,Z,K,VW,VH,rot,inset}},get wet(){return wetq},snap};
Promise.all([fetch('data.json').then(r=>r.json()),...['font','arte/s0','arte/s1','arte/s2','arte/s3'].map(n=>load(n+'.png'))]).then(async([d,font,...sp])=>{D=d;I.font=font;SPR.push(...sp);await setArt();new ResizeObserver(()=>{if(!full)fit()}).observe(wrap);seats();start(true);window.demo.ready=1;let l=performance.now();const f=n=>{const dt=Math.min(.05,(n-l)/1000);l=n;if(!window.demo.hold){pace(dt);tick(dt,n/1000)}requestAnimationFrame(f)};requestAnimationFrame(f)}).catch(e=>{console.error(e);$('fallo').hidden=false});
