// HUD táctil de Eclipse Soldiers. Referencia para el juego real: las medidas van en px de CSS
// sobre una pantalla horizontal de 390 px de alto y se convierten a px del juego con px().
const CFG={
 vista:360,            // px del juego que se ven de alto en celular
 radio:58,perilla:25,  // palancas
 margen:22,orbita:104, // separación de la orilla; distancia del centro de la palanca a los botones
 muertoMover:.22,muertoApuntar:.3, // fracción del radio
 cadencia:.25,opacidad:.55,
 toqueMs:200,toquePx:12,esperaMs:120 // solo propuesta C
};
let hudMode='A',fxVol=1,Z=1,LW=844,LH=390,K=1,SCX=12,SCY=10,rot=false,inset={t:0,r:0,b:0,l:0},zones=false;
const pad={mx:0,my:0,fire:false,L:null,R:null,down:{},hit:{}};
const px=v=>v/Z,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const polar=(c,deg,r)=>({x:c.x+Math.cos(deg*Math.PI/180)*r,y:c.y-Math.sin(deg*Math.PI/180)*r});

// ---- posiciones, en px de CSS dentro del escenario ----
function layout(){const s=clamp(LH/390,.84,1.2),R0=CFG.radio*s,m=CFG.margen*s,o=CFG.orbita*s,y=LH-inset.b-m-R0;
 const L={x:inset.l+m+R0,y,r:R0},Q={x:LW-inset.r-m-R0,y,r:R0},b={};
 if(hudMode==='A'){b.swap={...polar(Q,177,o),r:30*s};b.spin={...polar(Q,132,o),r:28*s};b.melee={...polar(Q,87,o),r:28*s}}
 if(hudMode==='B'){b.swap={...polar(Q,170,o),r:30*s};b.melee={...polar(Q,105,o),r:30*s};b.spin={...polar(L,48,o),r:30*s}}
 if(hudMode==='C')b.melee={...polar(Q,135,o),r:30*s};
 b.pause={x:LW-inset.r-m-8,y:inset.t+30,r:19};
 return{s,L,R:Q,b}}
let LAY=layout();

// ---- dedos ----
// Un punto de la pantalla a px del escenario. Si el escenario está girado 90 grados, se gira también el dedo.
const local=e=>{if(rot)return{x:e.clientY,y:innerWidth-e.clientX};const r=stage.getBoundingClientRect();return{x:(e.clientX-r.left)/K,y:(e.clientY-r.top)/K}};
const near=(p,c,extra)=>Math.hypot(p.x-c.x,p.y-c.y)<=c.r+extra;
const buzz=n=>{try{navigator.vibrate?.(n)}catch{}};
const act={swap(){const c=me.ammo;swap();buzz(c!==me.ammo?14:4)},spin(){const s=me.spt;spin(me);buzz(me.spt<s?14:4)},melee(){melee(me);buzz(14)},pause(){show('pause')}};
function press(id){pad.hit[id]=performance.now();act[id]()}
function down(e){e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch{}const p=local(e);if(phase!=='play')return;if(board){board=false;return}
 // 1) botones, con 9 px extra alrededor; gana el más cercano
 const b=Object.entries(LAY.b).filter(([,c])=>near(p,c,9)).sort((a,c)=>Math.hypot(p.x-a[1].x,p.y-a[1].y)-Math.hypot(p.x-c[1].x,p.y-c[1].y))[0];
 if(b){pad.down[e.pointerId]=b[0];press(b[0]);return}
 // 2) marcador pequeño: abre la tabla completa
 if(p.x<(SCX+130)*Z&&p.y<(SCY+68)*Z){board=true;return}
 // 3) palanca derecha: fija, la dirección se mide desde su centro
 if(!pad.R&&near(p,LAY.R,26)){pad.R={id:e.pointerId,x0:p.x,y0:p.y,x:p.x,y:p.y,t:performance.now(),far:0};return}
 // 4) palanca izquierda: flotante, nace donde cae el dedo
 if(!pad.L&&p.x<LW*.45&&p.y>LH*.28){const c={x:clamp(p.x,inset.l+LAY.L.r,LW*.45),y:Math.min(p.y,LH-inset.b-LAY.L.r)};pad.L={id:e.pointerId,c,x0:p.x,y0:p.y,x:p.x,y:p.y,t:performance.now(),far:0}}}
function move(e){for(const s of[pad.L,pad.R])if(s&&s.id===e.pointerId){const p=local(e);s.x=p.x;s.y=p.y;s.far=Math.max(s.far,Math.hypot(p.x-s.x0,p.y-s.y0))}}
function up(e,cancel){delete pad.down[e.pointerId];const tap=s=>!cancel&&hudMode==='C'&&phase==='play'&&performance.now()-s.t<CFG.toqueMs&&s.far<CFG.toquePx;
 if(pad.L?.id===e.pointerId){const s=pad.L;pad.L=null;if(tap(s))press('spin')}
 if(pad.R?.id===e.pointerId){const s=pad.R;pad.R=null;if(tap(s))press('swap')}}
const letGo=()=>{pad.L=pad.R=null;pad.down={};pad.mx=pad.my=0;pad.fire=false;keys={}};
cv.addEventListener('pointerdown',down);cv.addEventListener('pointermove',move);
cv.addEventListener('pointerup',e=>up(e));cv.addEventListener('pointercancel',e=>up(e,true));cv.addEventListener('lostpointercapture',e=>up(e,true));
cv.addEventListener('contextmenu',e=>e.preventDefault());
// iOS: sin lupa, sin zoom por doble toque y sin deslizar la página
for(const n of['touchstart','touchmove','touchend'])cv.addEventListener(n,e=>e.preventDefault(),{passive:false});
addEventListener('blur',letGo);

// ---- lo que la palanca le dice a la simulación, una vez por paso ----
function touchStep(){const L=pad.L,Q=pad.R;pad.mx=pad.my=0;pad.fire=false;
 if(L){const dx=L.x-L.c.x,dy=L.y-L.c.y,d=Math.hypot(dx,dy);if(d>LAY.L.r*CFG.muertoMover){pad.mx=dx/d;pad.my=dy/d}}
 if(Q){const dx=Q.x-LAY.R.x,dy=Q.y-LAY.R.y,d=Math.hypot(dx,dy);
  if(d>LAY.R.r*CFG.muertoApuntar&&(hudMode!=='C'||Q.far>CFG.toquePx||performance.now()-Q.t>CFG.esperaMs)){me.a=Math.atan2(dy,dx);pad.fire=true;
   if(!flying(me)&&T-lastShot>=CFG.cadencia){lastShot=T;fire(me,me.ammo)}}}}

// ---- dibujo ----
const SPRC={};
const made=(k,n,f)=>{if(SPRC[k])return SPRC[k];const o=document.createElement('canvas');o.width=o.height=n;const old=g;g=o.getContext('2d');f(n/2);g=old;return SPRC[k]=o};
const put=(s,x,y,a)=>{g.globalAlpha=a;g.drawImage(s,Math.round(x-s.width/2),Math.round(y-s.height/2));g.globalAlpha=1};
const INK='#14110f',CREAM='#f6ead2',AMB='#f0a92c',DIM='#8d7f68';
const hoop=(c,r,w,col)=>{g.fillStyle=col;const q=Math.ceil(r);for(let y=-q;y<=q;y++)for(let x=-q;x<=q;x++){const d=Math.hypot(x+.5,y+.5);if(d<=r&&d>r-w)g.fillRect(c+x,c+y,1,1)}};
const arrow=(c,r,a,col,n=5)=>{g.fillStyle=col;for(let i=0;i<n;i++)for(let j=-i;j<=i;j++){const u=r-i,x=Math.cos(a)*u-Math.sin(a)*j,y=Math.sin(a)*u+Math.cos(a)*j;g.fillRect(Math.floor(c+x),Math.floor(c+y),1,1)}};
const tri=(x,y,a,col,n)=>{g.fillStyle=col;for(let i=0;i<n;i++)for(let j=-i;j<=i;j++)g.fillRect(Math.round(x-Math.cos(a)*(i-n/2)-Math.sin(a)*j),Math.round(y-Math.sin(a)*(i-n/2)+Math.cos(a)*j),1,1)};
const bullet=(w,x,y,k)=>{if(w){for(const[r,c]of[[5.4*k,WH.rim],[3.4*k,WH.core]])for(let i=-5*k;i<=5*k;i++)disc(x+i*.7,y-i*.7,r,c);return}
 for(const[m,n,c]of[[13*k,8*k,BK.rim],[9*k,4.6*k,BK.core]])for(let v=-20;v<=20;v++)for(let u=-20;u<=20;u++){const a=Math.abs(u-v)*.707/m,b=Math.abs(u+v)*.707/n;if(a+b<1){g.fillStyle=c;g.fillRect(Math.round(x)+u,Math.round(y)+v,1,1)}}};
const icon={
 // las dos balas: la activa grande y al frente, la otra atrás
 swap(c,r){const k=r/24,w=me.ammo==='w';bullet(!w,c+r*.34,c+r*.34,k*.72);bullet(w,c-r*.17,c-r*.15,k*1.05)},
 // el escudo como está ahora (arriba es el frente) y dos flechas de giro
 spin(c,r){const q=r*.66,th=Math.max(4,r*.2),inv=Math.round(me.sp/Math.PI)%2;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const d=Math.hypot(x,y);if(d>q||d<q-th||Math.abs(y)<r*.2)continue;const C=(y<0)!==!!inv?WH:BK;g.fillStyle=d>q-1.2||d<q-th+1.2?C.rim:C.core;g.fillRect(Math.round(c+x),Math.round(c+y),1,1)}
  const n=Math.max(4,Math.round(r*.24)),z=q-th/2;tri(c+z,c,Math.PI/2,CREAM,n);tri(c-z,c,-Math.PI/2,CREAM,n)},
 // el rifle pega con la culata
 melee(c,r){const z=r*1.5/76,a=-.62,co=Math.cos(a),si=Math.sin(a),ox=c+r*.12,oy=c-r*.05,bx=c-r*.44,by=c+r*.36;
  for(let i=0;i<8;i++){const t=i*TAU/8+.2,L=r*(i%2?.36:.56);g.fillStyle=i%2?AMB:'#fffbe0';for(let d=2;d<L;d++){const w=d<L*.5?3:2;g.fillRect(Math.round(bx+Math.cos(t)*d-w/2),Math.round(by+Math.sin(t)*d-w/2),w,w)}}
  g.fillStyle=CREAM;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const u=Math.floor((x*co+y*si)/z+38),v=Math.floor((-x*si+y*co)/z+15),k=D.rifle[v]?.[u];if(k&&k!=='.')g.fillRect(Math.round(ox+x),Math.round(oy+y),1,1)}},
 pause(c,r){g.fillStyle=CREAM;const h=Math.round(r*.8),w=Math.max(3,Math.round(r*.26));g.fillRect(Math.round(c-w*1.5),Math.round(c-h/2),w,h);g.fillRect(Math.round(c+w*.5),Math.round(c-h/2),w,h)}
};
const stateKey=id=>id==='swap'?me.ammo:id==='spin'?Math.round(me.sp/Math.PI)%2:'';
function button(id,b){const r=Math.round(px(b.r)),x=px(b.x),y=px(b.y),since=performance.now()-(pad.hit[id]||-1e4),hot=Object.values(pad.down).includes(id)||since<110;
 const k=id==='swap'?me.swt/SWAP:id==='spin'?me.spt/RELOAD:id==='melee'?me.mel/.55:1,no=(id==='swap'&&denyQ)||(id==='spin'&&deny),ready=k>=1;
 const s=made([id,r,stateKey(id),hot?1:0].join(),r*2+4,c=>{disc(c,c,r,hot?'#5a3d12':INK);hoop(c,r,2,hot?AMB:'#6e6250');icon[id](c,r)});
 const al=id==='pause'?.8:hot?1:Math.min(1,CFG.opacidad+.2);put(s,x,y,ready||hot?al:al*.6);
 if(id==='pause')return;
 // recarga: el borde se completa en el sentido del reloj; rojo si se tocó antes de tiempo
 g.globalAlpha=no?1:al;g.fillStyle=no?BK.rim:ready?CREAM:AMB;const n=Math.ceil(r*4),e=no?1:clamp(k,0,1);for(let i=0;i<n*e;i++){const a=-Math.PI/2+i/n*TAU;g.fillRect(Math.round(x+Math.cos(a)*(r-1))-1,Math.round(y+Math.sin(a)*(r-1))-1,2,2)}g.globalAlpha=1}
function stick(side){const right=side==='R',s=pad[side],c0=LAY[side],c=right||!s?c0:{...s.c,r:c0.r},r=Math.round(px(c.r)),x=px(c.x),y=px(c.y),C=right?pol(me.ammo):{core:CREAM,shade:'#a8977c',rim:INK},dead=right?CFG.muertoApuntar:CFG.muertoMover;
 const base=made(['base',side,r,right?me.ammo:''].join(),r*2+6,q=>{g.globalAlpha=.55;disc(q,q,r,INK);g.globalAlpha=1;hoop(q,r+1,2,right?C.rim:CREAM);if(right)hoop(q,Math.round(r*dead),1,'#8d7f68');for(let i=0;i<4;i++)arrow(q,r-6,i*Math.PI/2,right?C.rim:CREAM,5)});
 put(base,x,y,Math.min(1,CFG.opacidad*(s?1.35:1)));
 let kx=0,ky=0;if(s){const dx=s.x-c.x,dy=s.y-c.y,d=Math.hypot(dx,dy)||1,m=Math.min(d,c.r*.72);kx=dx/d*m;ky=dy/d*m}
 if(right&&pad.fire){g.fillStyle=C.rim;g.globalAlpha=1;for(let i=-13;i<=13;i++)for(let z=0;z<4;z++)g.fillRect(Math.round(x+Math.cos(me.a+i*.036)*(r+1-z)),Math.round(y+Math.sin(me.a+i*.036)*(r+1-z)),2,2)}
 const kr=Math.round(px(CFG.perilla*LAY.s)),gest=hudMode==='C';
 const knob=made(['knob',side,kr,right?me.ammo:'',gest?stateKey(right?'swap':'spin'):''].join(),kr*2+4,q=>{
  if(gest){disc(q,q,kr,INK);hoop(q,kr,2,right?C.rim:CREAM);icon[right?'swap':'spin'](q,kr)}
  else if(right){disc(q,q,kr,C.rim);disc(q,q,kr-2,C.core);const v=me.ammo==='w'?'#2b4a63':'#ff8a70';g.fillStyle=v;g.fillRect(q-1,q-kr*.55,2,kr*1.1);g.fillRect(q-kr*.55,q-1,kr*1.1,2);disc(q,q,3,C.core)}
  else{disc(q,q,kr,INK);disc(q,q,kr-2,C.shade);disc(q-1,q-2,kr-4,C.core)}});
 put(knob,x+px(kx),y+px(ky),Math.min(1,CFG.opacidad+(s?.45:.2)));
 if(gest){const k=right?me.swt/SWAP:me.spt/RELOAD,no=right?denyQ:deny;if(k<1){g.fillStyle=no?BK.rim:AMB;const n=kr*4;for(let i=0;i<n*k;i++){const a=-Math.PI/2+i/n*TAU;g.fillRect(Math.round(x+px(kx)+Math.cos(a)*kr)-1,Math.round(y+px(ky)+Math.sin(a)*kr)-1,2,2)}}}}
// línea de tiro: sustituye al cursor del mouse y termina en la primera barrera
function aimLine(){if(!pad.fire||me.dead||phase!=='play')return;const[x,y]=muz(me),c=Math.cos(me.a),s=Math.sin(me.a);g.fillStyle=me.ammo==='w'?'#d6f0ff':BK.rim;for(let d=14;d<230;d+=11){const q={x:x+c*d,y:y+s*d};if(walls({...q},1)||q.x<0||q.y<0||q.x>W||q.y>H)break;g.globalAlpha=.6*(1-d/260);g.fillRect(Math.round(q.x)-1,Math.round(q.y)-1,3,3)}g.globalAlpha=1}
function lifeHud(){const x=Math.round(px(LAY.b.pause.x-LAY.b.pause.r-12))-78,y=Math.round(px(inset.t+12));drawRifle(x,y,me.ammo,1);const w=76,h=11,yy=y+33;g.globalAlpha=.85;g.fillStyle=INK;g.fillRect(x,yy,w,h);g.globalAlpha=1;for(let i=0;i<LIFE;i++){const a=x+2+i*15;g.fillStyle=i<me.hp?'#ff7a5c':'#4a3d2f';g.fillRect(a,yy+2,13,h-4);if(i===me.hp&&!me.dead){g.fillStyle='#a8604c';g.fillRect(a,yy+2,Math.floor(13*me.heal/HEAL),h-4)}}}
function touchHud(){if(board)return drawBoard();score();lifeHud();
 if(me.dead){const t='REAPARECES EN '+Math.max(1,Math.ceil(RESP-me.dead)),y=Math.round(VH*.3);g.fillStyle=INK;g.fillRect(Math.round(VW/2-tw(t)/2-8),y,tw(t)+16,19);text(t,VW/2,y+4,'#fff',1,'c')}
 if(zones)drawZones();stick('L');stick('R');for(const id in LAY.b)button(id,LAY.b[id])}
function drawZones(){g.fillStyle='rgba(83,200,255,.16)';g.fillRect(0,px(LH*.28),px(LW*.45),VH);for(const c of[{...LAY.R,r:LAY.R.r+17},...Object.values(LAY.b)]){g.globalAlpha=.3;disc(px(c.x),px(c.y),px(c.r+9),'#f0a92c')}g.globalAlpha=1}

// ---- pantalla ----
const wrap=$('wrap');
function fit(){const vw=innerWidth,vh=innerHeight,port=full&&vh>vw&&phase!=='menu';rot=port;stage.classList.toggle('full',full);stage.classList.toggle('rot',port);
 if(full){LW=port?vh:vw;LH=port?vw:vh;K=1;const c=getComputedStyle($('safe')),v=n=>parseFloat(c['padding'+n])||0;inset=port?{l:v('Top'),r:v('Bottom'),t:v('Right'),b:v('Left')}:{l:v('Left'),r:v('Right'),t:v('Top'),b:v('Bottom')};stage.style.transform=port?`translateX(${vw}px) rotate(90deg)`:'none'}
 else{LW=844;LH=390;K=wrap.clientWidth/LW;inset={l:44,r:44,t:0,b:14};stage.style.transform=`scale(${K})`;wrap.style.height=LH*K+'px'}
 stage.classList.toggle('bajo',LH<350);stage.style.width=LW+'px';stage.style.height=LH+'px';for(const k in inset)stage.style.setProperty('--s'+k,inset[k]+'px');
 Z=Math.max(LH/CFG.vista,LW/(W+2*EDGE));VW=Math.ceil(LW/Z);VH=Math.ceil(LH/Z);if(cv.width!==VW||cv.height!==VH){cv.width=VW;cv.height=VH;for(const k in SPRC)delete SPRC[k]}cv.style.width=VW*Z+'px';cv.style.height=VH*Z+'px';
 LAY=layout();SCX=Math.round(px(inset.l+14));SCY=Math.round(px(inset.t+12));snap()}
function show(s){phase=s;letGo();board=false;for(const i of['menu','pause','win','lobby'])$(i).hidden=i!==s||s==='win';fit()}
function grow(on){full=on;document.documentElement.classList.toggle('lock',on);const el=document.documentElement;
 if(on)el.requestFullscreen?.({navigationUI:'hide'}).then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{});else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});fit()}
let wasFs=false;document.addEventListener('fullscreenchange',()=>{const f=!!document.fullscreenElement;if(wasFs&&!f&&full&&phase==='play')show('pause');wasFs=f;fit()});
addEventListener('resize',fit);document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='play'&&full)show('pause')});
