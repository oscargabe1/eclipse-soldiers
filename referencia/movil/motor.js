// Motor de la demo de Eclipse Soldiers. Solo sirve de apoyo para probar el HUD movil: en el juego real ya existe todo esto.
const $=i=>document.getElementById(i),cv=$('st'),U=32,R=51.8,TAU=Math.PI*2;
const WH={core:'#ffffff',shade:'#a9c6d8',rim:'#53c8ff'},BK={core:'#0b080c',shade:'#4a3238',rim:'#ff3a20'},pol=c=>c==='w'?WH:BK;

const still=matchMedia('(prefers-reduced-motion: reduce)');
let g=cv.getContext('2d'),board=false,held=false,D,I={},swapT=9,shake=0,T=0,aim={x:560,y:100},keys={},parts=[],shots=[],decals=[];
const load=s=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=s});
const W=1536,H=960,X=x=>W/2+x*U,Y=y=>H/2-y*U,cam={x:W/2-320,y:H/2-180};
const LIFE=5,HIT=23,RESP=3,GOAL=60,HILL=125,EDGE=100,RATE=.15,HEAL=3;let lastShot=-1,VW=640,VH=360,phase='menu',active=true,drill=false,champ=null,winT=0,guest=0,full=false,showSp=false,showHb=false,inside=[];
const PUSH=5;let stop=0,deny=0,denyQ=0;const REACH=88,KF=4.5;
const mk=(x,y,u,name)=>({x:X(x),y:Y(y),x0:X(x),y0:Y(y),u,name,hp:LIFE,heal:0,swt:9,a:0,ammo:'w',red:0,mel:9,sp:0,spt:9,vx:0,vy:0,out:0,go:0,dead:0,k:0,d:0,hill:0,born:9,ring:Object.assign(document.createElement('canvas'),{width:128,height:128}),key:''});
const P=[mk(-.5,-.3,0,''),mk(7.9,.5,1,'Halcón'),mk(-8,.1,2,'Cobra'),mk(.6,3.85,3,'Nube_7')];
const me=P[0],nm=i=>(P[i].name.normalize('NFC').replace(/./gu,c=>D.chars.includes(c)?c:'').trim())||'Player #'+(i+1);
const COL=['#d9ae55','#9bbbe0','#d9788a','#86c6a2'],SPR=[];
const skin=p=>p.u;
const tint=(img,c,al,k)=>{const id=k+c+al;if(I[id])return I[id];const o=document.createElement('canvas');o.width=img.width;o.height=img.height;const q=o.getContext('2d');q.drawImage(img,0,0);q.globalCompositeOperation='source-atop';q.globalAlpha=al;q.fillStyle=c;q.fillRect(0,0,o.width,o.height);return I[id]=o};
const tw=(s,z=1)=>[...s].length*8*z;
function text(s,x,y,c='#fff',z=1,al='l'){const f=tint(I.font,c,1,'f');x=Math.round(al==='r'?x-tw(s,z):al==='c'?x-tw(s,z)/2:x);for(const ch of s){const i=D.chars.indexOf(ch),w=8;g.drawImage(f,i*9,0,9,11,x,y,9*z,11*z);x+=w*z}}
const disc=(x,y,r,c)=>{g.fillStyle=c;r=Math.max(.5,r);for(let j=-Math.ceil(r);j<=r;j++){const w=Math.sqrt(Math.max(0,r*r-j*j));if(w>=.5)g.fillRect(Math.round(x-w),Math.round(y+j),Math.round(w*2),1)}};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function ring(p){const A=sa(p),k=A.toFixed(2);if(p.key===k)return p.ring;p.key=k;const q=p.ring.getContext('2d'),im=q.createImageData(128,128),d=im.data;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){const dx=x-63.5,dy=y-63.5,r=Math.hypot(dx,dy);if(r<34||r>63)continue;let t=Math.atan2(dy,dx)-A;t=Math.abs(((t+Math.PI)%TAU+TAU)%TAU-Math.PI);
  const f=t<Math.PI/2,C=f?WH:BK,e=Math.max(0,4-Math.abs(t-Math.PI/2)*r),b=Math.abs(r-R),w=f?3.4:4.2;let c=C.rim,al=0;
  if(b<=w&&!e){al=255;if(b<=w-1.4&&Math.abs(t-Math.PI/2)*r>5)c=C.core}else{const n=Math.hypot(Math.max(0,b-w),e),v=1-n/8;if(v>0)al=Math.floor(v*v*3.4+((x+y)%2?.55:.1))/4*200;else if(r<R&&(x+y)%2&&r>42)c=C.core,al=30}
  if(al){const i=(y*128+x)*4,h=hex(c);d[i]=h[0];d[i+1]=h[1];d[i+2]=h[2];d[i+3]=al}}
 q.putImageData(im,0,0);return p.ring}
const RELOAD=3,SWAP=1.5,SPIN=.28,sa=p=>{const k=Math.min(1,p.spt/SPIN),e=k<.5?2*k*k:1-2*(1-k)*(1-k);return p.a+p.sp-(1-e)*Math.PI};
const spin=p=>{if(p.dead)return;if(p.spt<RELOAD){if(p===me)deny=.25;return}play('giro-escudo',p.x,p.y);p.sp=(p.sp+Math.PI)%TAU;p.spt=0;for(let i=0;i<26;i++){const t=i/26*TAU,C=i%2?WH:BK;parts.push({x:p.x+Math.cos(t)*(R+4),y:p.y+Math.sin(t)*(R+4),vx:-Math.sin(t)*170+Math.cos(t)*45,vy:Math.cos(t)*170+Math.sin(t)*45,t:0,l:.2+Math.random()*.18,z:2,c:[C.core,C.rim],o:C.rim,f:.93})}};
const swing=p=>{const t=p.mel;if(!(t<.3))return[0,0];return t<.08?[-.75*t/.08,-3*t/.08]:t<.15?[-.75+1.6*(t-.08)/.07,-3+17*(t-.08)/.07]:[.85*(1-(t-.15)/.15),14*(1-(t-.15)/.15)]};
function spr(img,p,ox=0,oy=0){const[w,f]=swing(p);g.save();g.translate(Math.round(p.x+ox+Math.cos(p.a)*f),Math.round(p.y+oy+Math.sin(p.a)*f));g.rotate(p.a+w+Math.PI/2);g.drawImage(img,-56,-56);g.restore()}
const muz=p=>{const c=Math.cos(p.a),s=Math.sin(p.a);return[p.x+c*46-s*8.6,p.y+s*46+c*8.6]};
function fire(p,c,a=p.a){let[x,y]=muz(p);if(x<4||x>W-4||y<4||y>H-4||!clear(p,{x,y})){x=p.x;y=p.y}shots.push({x,y,dx:Math.cos(a),dy:Math.sin(a),c,o:p,b:0,t:0});spark(x,y,pol(c),5,60);play(c==='w'?'disparo-blanco':'disparo-negro',x,y)}
function spark(x,y,C,n,v){for(let i=0;i<n;i++){const a=Math.random()*TAU,s=v*(.4+Math.random());parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,l:.18+Math.random()*.2,z:2,c:[C.core,C.rim],f:.9})}}
function kill(p,by){if(p.dead)return;p.dead=.001;p.d++;play('muerte',p.x,p.y);if(by&&by!==p)by.k++;
 for(let i=0;i<44;i++){const t=i/44*TAU,C=Math.abs(((t+Math.PI)%TAU)-Math.PI)<Math.PI/2?WH:BK,a=sa(p)+t,s=90+Math.random()*170;parts.push({x:p.x+Math.cos(a)*R,y:p.y+Math.sin(a)*R,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,l:.35+Math.random()*.35,z:4,c:[C.core,C.rim],f:.93,o:C.rim})}
 shake=.3;decals.push({x:p.x,y:p.y,t:0});
  for(let i=0;i<46;i++){const a=Math.random()*TAU,s=20+Math.random()*250;parts.push({x:p.x,y:p.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-8,t:-Math.random()*.14,l:.5+Math.random()*.5,r:9+Math.random()*12,fire:1,f:.9})}
  for(let i=0;i<22;i++){const a=Math.random()*TAU,s=240+Math.random()*320;parts.push({x:p.x,y:p.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,l:.4+Math.random()*.4,z:2,c:['#ffe08a','#ff9a2e','#4a3a33'],f:.92})}}
function hurt(p,s){play(s.mel?'golpe':'dano',p.x,p.y);p.last=s.c;p.red=.32;p.hp--;spark(s.x,s.y,{core:'#ff5a3c',rim:'#8e1f14'},9,70);if(p.hp<=0)kill(p,s.o)}
const facing=(p,x,y)=>{let t=Math.atan2(y-p.y,x-p.x)-sa(p);t=((t+Math.PI)%TAU+TAU)%TAU-Math.PI;return Math.abs(t)<Math.PI/2?'w':'b'};
function walls(o,r,dt){for(const w of D.walls){const c=Math.cos(w[2]),s=-Math.sin(w[2]),dx=o.x-X(w[0]),dy=o.y-Y(w[1]),u=dx*c+dy*s,v=-dx*s+dy*c,hu=w[3]*16+r,hv=w[4]*16+r;if(Math.abs(u)<hu&&Math.abs(v)<hv){const pu=hu-Math.abs(u),pv=hv-Math.abs(v),n=pu<pv?[c*Math.sign(u),s*Math.sign(u)]:[-s*Math.sign(v),c*Math.sign(v)],d=Math.min(pu,pv);o.x+=n[0]*d;o.y+=n[1]*d;return n}}
 for(const w of D.round){const dx=o.x-X(w[0]),dy=o.y-Y(w[1]),d=Math.hypot(dx,dy)||1,m=w[2]*U+r-d;if(m>0){const n=[dx/d,dy/d];o.x+=n[0]*m;o.y+=n[1]*m;return n}}}
const rim=(o,r)=>{const n=o.x<r?[1,0]:o.x>W-r?[-1,0]:o.y<r?[0,1]:o.y>H-r?[0,-1]:null;if(n){o.x=Math.max(r,Math.min(W-r,o.x));o.y=Math.max(r,Math.min(H-r,o.y))}return n};
const solid=p=>{walls(p,14);const n=walls(p,14);p.x=Math.max(20,Math.min(W-20,p.x));p.y=Math.max(20,Math.min(H-20,p.y));return n},flying=p=>Math.hypot(p.vx,p.vy)>70;
const aimMe=()=>{me.a=Math.atan2(aim.y+cam.y-me.y,aim.x+cam.x-me.x)};
const clear=(a,b)=>{const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6);for(let i=1;i<n;i++)if(walls({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n},1))return false;return true};
const melee=p=>{if(p.dead||p.mel<.55||flying(p))return;p.mel=0;p.struck=0};
function strike(p){if(p.mel<.1||p.struck||p.mel>.3)return;p.struck=1;for(const o of P){if(o===p||o.dead)continue;const d=Math.hypot(o.x-p.x,o.y-p.y),t=Math.atan2(o.y-p.y,o.x-p.x);let e=((t-p.a+Math.PI)%TAU+TAU)%TAU-Math.PI;if(d>REACH||Math.abs(e)>1.05||!clear(p,o))continue;
 const v=PUSH*U*KF;o.vx=Math.cos(t)*v;o.vy=Math.sin(t)*v;o.out=1.2;o.go=0;const x=o.x-Math.cos(t)*16,y=o.y-Math.sin(t)*16;stop=.06;shake=.22;parts.push({x,y,vx:0,vy:0,t:0,l:.13,burst:1,f:1});spark(x,y,{core:'#fffbe0',rim:'#ffb84a'},14,170);hurt(o,{o:p,c:p.ammo,x,y,mel:1});if(o.dead)o.vx=o.vy=0}}
function fly(p,dt){const v=Math.hypot(p.vx,p.vy);if(!v)return;const k=(1-Math.exp(-KF*dt))/KF,n=Math.ceil(v*k/6);for(let i=0;i<n;i++){p.x+=p.vx*k/n;p.y+=p.vy*k/n;const h=solid(p);if(h){const q=p.vx*h[0]+p.vy*h[1];if(q<0){p.vx=(p.vx-2*q*h[0])*.35;p.vy=(p.vy-2*q*h[1])*.35;if(v>250){shake=.15;spark(p.x-h[0]*14,p.y-h[1]*14,{core:'#e8d3a6',rim:'#9c7a48'},12,120)}break}}}
 const f=Math.exp(-KF*dt);p.vx*=f;p.vy*=f;if(v<8)p.vx=p.vy=0;if(v>110)for(let i=0;i<2;i++)parts.push({x:p.x+Math.random()*16-8,y:p.y+Math.random()*16-8,vx:0,vy:0,t:0,l:.35+Math.random()*.25,r:2+Math.random()*4,dust:1,f:.9})}
function brain(p,dt){p.a=Math.atan2(me.y-p.y,me.x-p.x);if(flying(p))return;if(p.go){p.go-=dt;if(me.dead||p.go<=0){p.go=0;p.out=.6;return}const d=Math.hypot(me.x-p.x,me.y-p.y);if(d>66){p.x+=(me.x-p.x)/d*240*dt;p.y+=(me.y-p.y)/d*240*dt;solid(p)}else{melee(p);p.go=0;p.out=1.4}return}
 if(p.out>0){p.out-=dt;p.back=0;return}const dx=p.x0-p.x,dy=p.y0-p.y,d=Math.hypot(dx,dy);if(d>2){p.back=(p.back||0)+dt;const m=Math.min(d,75*dt);p.x+=dx/d*m;p.y+=dy/d*m;solid(p);if(p.back>7){p.x=p.x0;p.y=p.y0;p.born=0}}}
function apart(){for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){const a=P[i],b=P[j];if(a.dead||b.dead)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,m=(36-d)/2;if(m>0){a.x-=dx/d*m;a.y-=dy/d*m;b.x+=dx/d*m;b.y+=dy/d*m;solid(a);solid(b)}}}
// sonido: archivos cortos, mas bajos y hacia un lado segun donde pasan respecto al jugador
const SND=[['disparo-blanco','Disparo blanco'],['disparo-negro','Disparo negro'],['absorcion-blanca','Absorción blanca'],['absorcion-negra','Absorción negra'],['cambio-municion','Cambio de munición'],['giro-escudo','Giro del escudo'],['dano','Daño'],['rebote','Rebote'],['golpe','Golpe'],['muerte','Muerte']];

let ac=null,sound=true,played={},combo=[],turn=0;const buf={},last={},clips=()=>SND.map(([n])=>clip(n).p);
try{sound=localStorage.getItem('iks-snd')!=='0'}catch{}
const clip=id=>buf[id]||(buf[id]={p:fetch('sonidos/'+id+'.wav').then(q=>{if(!q.ok)throw 0;return q.arrayBuffer()}).then(b=>ac.decodeAudioData(b)).then(b=>{buf[id].b=b}).catch(()=>{delete buf[id]})});
function audio(){if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return Promise.resolve();ac=new C;ac.out=ac.createDynamicsCompressor();ac.out.connect(ac.destination)}if(ac.state==='suspended')ac.resume();return Promise.all(clips())}
function emit(id,v,pan,rate,at=0){const c=buf[id];if(!c||!c.b)return;const q=ac.createBufferSource(),k=ac.createGain();q.buffer=c.b;q.playbackRate.value=rate;k.gain.value=1.1*v*fxVol;q.connect(k);if(ac.createStereoPanner){const w=ac.createStereoPanner();w.pan.value=pan;k.connect(w);w.connect(ac.out)}else k.connect(ac.out);q.start(ac.currentTime+at);return q}
function play(n,x=me.x,y=me.y){played[n]=(played[n]||0)+1;if(!ac||!sound)return;const v=Math.max(0,1-Math.hypot(x-me.x,y-me.y)/750),t=ac.currentTime;if(v<=.02||t-(last[n]||-1)<.03)return;last[n]=t;emit(n,v*v,Math.max(-.8,Math.min(.8,(x-me.x)/500)),.96+Math.random()*.08)}
const setSound=on=>{sound=on;$('snd').textContent='Sonido: '+(on?'sí':'no');try{localStorage.setItem('iks-snd',on?'1':'0')}catch{}};
const spot=u=>({x:X(u[0]),y:Y(u[1])});
function place(p,q){Object.assign(p,{x:q.x,y:q.y,dead:0,hp:LIFE,heal:0,born:0,vx:0,vy:0,out:0,go:0,sp:0,mel:9,spt:9,swt:9,red:0,field:null,foe:null,cd:1})}
function revive(p){if(!active&&p!==me)return place(p,{x:p.x0,y:p.y0});const all=D.spawns.map(spot),free=all.filter(q=>P.every(o=>o===p||o.dead||Math.hypot(o.x-q.x,o.y-q.y)>260)),l=free.length?free:all;place(p,l[Math.floor(Math.random()*l.length)])}
// NPC: mapa de distancias en cuadrícula hacia un destino al azar
const GC=16,GW=W/GC,GH=H/GC;let blocked;
function field(tx,ty){if(!blocked){blocked=new Uint8Array(GW*GH);for(let i=0;i<GW*GH;i++)blocked[i]=walls({x:(i%GW+.5)*GC,y:((i/GW|0)+.5)*GC},19)?1:0}
 const f=new Int16Array(GW*GH).fill(-1),s=(ty/GC|0)*GW+(tx/GC|0),q=[s];f[s]=0;for(let h=0;h<q.length;h++){const i=q[h],x=i%GW;for(const n of[x?i-1:-1,x<GW-1?i+1:-1,i-GW,i+GW])if(n>=0&&n<GW*GH&&f[n]<0&&!blocked[n]){f[n]=f[i]+1;q.push(n)}}return f}
function goal(p){let x,y,n=0;do{if(Math.random()<.65){const a=Math.random()*TAU,d=Math.random()*95;x=W/2+Math.cos(a)*d;y=H/2+Math.sin(a)*d}else{x=60+Math.random()*(W-120);y=60+Math.random()*(H-120)}}while(walls({x,y},20)&&++n<30);p.tx=x;p.ty=y;p.field=field(x,y);p.gt=5+Math.random()*5;p.rest=0}
function npc(p,dt){if(flying(p))return;if(p.out>0)p.out-=dt;if(!p.field||(p.gt-=dt)<0)goal(p);let mx=0,my=0;
 if(p.rest>0){p.rest-=dt;if(p.rest<=0)goal(p)}else{let i=(p.y/GC|0)*GW+(p.x/GC|0);for(let n=0;n<3;n++){const x=i%GW;let b=i;for(const[a,c]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const m=i+a+c*GW;if(x+a<0||x+a>=GW||m<0||m>=GW*GH||p.field[m]<0||(a&&c&&(p.field[i+a]<0||p.field[i+c*GW]<0)))continue;if(p.field[b]<0||p.field[m]<p.field[b])b=m}i=b}
  mx=(i%GW+.5)*GC-p.x;my=((i/GW|0)+.5)*GC-p.y;if(Math.hypot(p.tx-p.x,p.ty-p.y)<26)p.rest=.6+Math.random()*2;const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l;p.x+=mx*82*dt;p.y+=my*82*dt;solid(p)}}
 if((p.look=(p.look||0)-dt)<0){p.look=.3;p.err=(Math.random()-.5)*.4;p.foe=P.filter(o=>o!==p&&!o.dead&&Math.hypot(o.x-p.x,o.y-p.y)<430&&clear(p,o)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]}
 const o=p.foe&&!p.foe.dead?p.foe:null,want=o?Math.atan2(o.y-p.y,o.x-p.x)+p.err:mx||my?Math.atan2(my,mx):p.a,df=((want-p.a+Math.PI)%TAU+TAU)%TAU-Math.PI;p.a+=Math.max(-5*dt,Math.min(5*dt,df));
 if(o){const d=Math.hypot(o.x-p.x,o.y-p.y);if((p.cd-=dt)<0&&Math.abs(df)<.25){p.cd=.5+Math.random()*.9;const c=facing(o,p.x,p.y)==='w'?'b':'w';if(p.ammo!==c&&p.swt>SWAP&&Math.random()<.6){p.ammo=c;p.swt=0;play('cambio-municion',p.x,p.y)}fire(p,p.ammo)}if(d<80&&p.mel>1.6&&Math.random()<dt*3)melee(p);if(Math.random()<dt*.12)spin(p)}}
function step(dt){if(stop>0){stop-=dt;return}T+=dt;deny=Math.max(0,deny-dt);denyQ=Math.max(0,denyQ-dt);swapT+=dt;shake=Math.max(0,shake-dt);
 if(!me.dead){let vx=(keys.d||0)-(keys.a||0)+pad.mx,vy=(keys.s||0)-(keys.w||0)+pad.my,l=Math.hypot(vx,vy);if(l&&!flying(me)){me.x+=vx/l*95*dt;me.y+=vy/l*95*dt;solid(me)}touchStep(dt)}
 for(const p of P){p.red=Math.max(0,p.red-dt);p.born+=dt;p.mel+=dt;p.spt+=dt;p.swt+=dt;if(p.dead||p.hp>=LIFE)p.heal=0;else if((p.heal+=dt)>=HEAL){p.heal-=HEAL;p.hp++}if(!p.dead){fly(p,dt);if(p!==me)(active&&!p.go?npc:brain)(p,dt);strike(p)}if(p.dead){p.dead+=dt;if(p.dead>RESP)revive(p)}}
 inside=P.filter(p=>!p.dead&&Math.hypot(p.x-W/2,p.y-H/2)<HILL);if(inside.length===1){inside[0].hill+=dt;if(!drill&&inside[0].hill>=GOAL){inside[0].hill=GOAL;return end(inside[0])}}
 for(const s of shots)for(let k=0;k<4&&!s.end;k++){s.x+=s.dx*330*dt/4;s.y+=s.dy*330*dt/4;s.t+=dt/4;if(!s.out&&Math.hypot(s.x-s.o.x,s.y-s.o.y)>R+6)s.out=1;const n=walls(s,2)||rim(s,2);if(n){play('rebote',s.x,s.y);if(++s.b>2)s.end=1;const q=2*(s.dx*n[0]+s.dy*n[1]);s.dx-=q*n[0];s.dy-=q*n[1];spark(s.x,s.y,{core:'#ffd98a',rim:'#ff9a2e'},7,80)}
  for(const p of P){if(p.dead||s.end||(p===s.o&&!(s.b&&s.out)))continue;const d=Math.hypot(s.x-p.x,s.y-p.y);if(d<R+3&&d>R-6&&s.dx*(p.x-s.x)+s.dy*(p.y-s.y)>0&&facing(p,s.x,s.y)===s.c&&!(s.sure&&p===me&&Math.abs(Math.cos(Math.atan2(s.y-p.y,s.x-p.x)-sa(p)))<.4)){s.end=1;play(s.c==='w'?'absorcion-blanca':'absorcion-negra',s.x,s.y);spark(s.x,s.y,pol(s.c),12,90);p.imp={x:s.x,y:s.y,t:0,c:s.c}}else if(Math.hypot(s.x-p.x+Math.cos(p.a)*3,s.y-p.y+Math.sin(p.a)*3)<HIT){s.end=1;hurt(p,s)}}}
 apart();{const k=1-Math.exp(-9*dt);cam.x+=(Math.max(-EDGE,Math.min(W+EDGE-VW,me.x-VW/2))-cam.x)*k;cam.y+=(Math.max(-EDGE,Math.min(H+EDGE-VH,me.y-VH/2))-cam.y)*k}
 shots=shots.filter(s=>!s.end);
 for(const q of parts){q.t+=dt;if(q.t<0)continue;q.x+=q.vx*dt;q.y+=q.vy*dt;const f=Math.pow(q.f,dt*60);q.vx*=f;q.vy*=f}parts=parts.filter(q=>q.t<q.l);
 for(const d of decals)d.t+=dt;decals=decals.filter(d=>d.t<9)}
function drawRifle(x,y,c,z){const C=pol(c),m={b:C.core,s:C.shade,r:C.rim};let sq=1;if(swapT<.18)sq=Math.abs(Math.cos(swapT/.18*Math.PI));const h=30;D.rifle.forEach((row,j)=>{const yy=Math.round(y+(h/2+(j-h/2)*sq)*z),hh=Math.max(1,Math.round(y+(h/2+(j+1-h/2)*sq)*z)-yy);for(let i=0;i<row.length;){const k=row[i];let n=i;while(row[n]===k)n++;if(k!=='.'){g.fillStyle=swapT<.07?'#fff':m[k];g.fillRect(x+i*z,yy,(n-i)*z,hh)}i=n}})}
function drawBoard(){const w=380,x=Math.round(VW/2-190),n=4,y=Math.round(VH/2-(n*18+40)/2),cx=[x+248,x+304,x+w-10];g.fillStyle='rgba(18,14,11,.55)';g.fillRect(0,0,VW,VH);g.fillStyle='#14110f';g.fillRect(x-3,y-3,w+6,n*18+46);g.fillStyle='#f0a92c';g.fillRect(x-1,y-1,w+2,20);
 text('JUGADOR',x+30,y+4,'#14110f');text('SEGUNDOS',cx[0],y+4,'#14110f',1,'r');text('BAJAS',cx[1],y+4,'#14110f',1,'r');text('MUERTES',cx[2],y+4,'#14110f',1,'r');
 const cl=COL,bg=COL.map(c=>'rgb('+hex(c).map(v=>Math.round(v*.36)).join()+')');let yy=y+22;const row=(rank,s,c,b,p,own,head)=>{g.fillStyle=b;g.fillRect(x,yy,w,17);g.fillStyle=c;g.fillRect(x,yy,head?w:20,17);const k=head?'#14110f':'#fff';text(String(rank),x+10,yy+3,'#14110f',1,'c');text(s,x+(head?30:40),yy+3,k);if(own){g.fillStyle='#fff';g.fillRect(x+27,yy+6,5,5)}text(String(Math.floor(p.hill)),cx[0],yy+3,k,1,'r');text(String(p.k),cx[1],yy+3,k,1,'r');text(String(p.d),cx[2],yy+3,k,1,'r');yy+=18};
 const by=(a,b)=>b.hill-a.hill;[...P].sort(by).forEach((p,i)=>row(i+1,nm(P.indexOf(p)),cl[p.u],bg[p.u],p,p===me));
 text('TOCA PARA CERRAR',x+w/2,yy+5,'#cdbfa6',1,'c')}
const ground=()=>g.drawImage(I.bg,-EDGE,-EDGE);
function man(p,low){if(p.dead)return;if(p.born<.8&&Math.floor(p.born*14)%2)return;const s=I['s'+skin(p)];const j=p.red>.2?Math.round(Math.random()*2-1):0;if(low){g.globalAlpha=.42;spr(tint(s,'#0c0b12',1,'sh'+skin(p)),p,12,-9);g.globalAlpha=1;spr(s,p);return}
  {const[w,f]=swing(p);g.save();g.translate(Math.round(p.x+j+Math.cos(p.a)*f),Math.round(p.y+Math.sin(p.a)*f));g.rotate(p.a+w);g.fillStyle=pol(p.ammo)===WH?'#fff':BK.rim;g.fillRect(21,7,10,3);g.restore()}
  if(p.red){g.globalAlpha=Math.min(1,p.red/.2);spr(tint(s,'#ff1c10',.62,'r'+skin(p)),p,j);g.globalAlpha=1}
  if(showHb)for(const[q,c]of[[HIT,'#f0a92c']])for(let i=0;i<64;i++){const a=i/64*TAU;g.fillStyle=c;g.fillRect(Math.round(p.x-(q===HIT?Math.cos(p.a)*3:0)+Math.cos(a)*q)-1,Math.round(p.y-(q===HIT?Math.sin(p.a)*3:0)+Math.sin(a)*q)-1,2,2)}
  g.drawImage(ring(p),Math.round(p.x-64),Math.round(p.y-64));
  if(p.spt<SPIN+.06){const k=1-p.spt/(SPIN+.06),h=sa(p);for(let q=0;q<2;q++)for(let i=0;i<26;i++){g.globalAlpha=Math.max(0,k*(1-i/26));g.fillStyle=q?BK.rim:WH.rim;const a=h+Math.PI/2+q*Math.PI-i*.05;for(const z of[7,10,13])if(i<26-z)g.fillRect(Math.round(p.x+Math.cos(a)*(R+z)),Math.round(p.y+Math.sin(a)*(R+z)),2,2)}g.globalAlpha=1}
  if(p.mel>.07&&p.mel<.22){const k=(p.mel-.07)/.15;for(let i=0;i<34;i++){const q=i/33;if(q>k*1.8||q<k*1.8-.8)continue;const a=p.a-.95+q*1.9,th=Math.round(Math.sin(q*Math.PI)*7*(1-k)+2);for(let z=0;z<th;z++){g.fillStyle=z>th-3?'#fffbe0':'#f0a92c';const r=58+z*2;g.fillRect(Math.round(p.x+Math.cos(a)*r),Math.round(p.y+Math.sin(a)*r),3,3)}}}
  if(p.imp){const m=p.imp;m.t+=1/60;if(m.t>.22)p.imp=null;else{const C=pol(m.c),a=Math.atan2(m.y-p.y,m.x-p.x);g.fillStyle=C.rim;for(let i=-9;i<=9;i++){const r=R+5+m.t*36;g.fillRect(Math.round(p.x+Math.cos(a+i*.05)*r),Math.round(p.y+Math.sin(a+i*.05)*r),2,2)}disc(m.x,m.y,8-m.t*30,C.rim);disc(m.x,m.y,6-m.t*30,C.core)}}}
function draw(){g.imageSmoothingEnabled=false;g.setTransform(1,0,0,1,0,0);if(shake&&!still.matches)g.translate(Math.round((Math.random()-.5)*7*shake/.3),Math.round((Math.random()-.5)*7*shake/.3));if(phase==='win'){const z=zoom();g.scale(z,z);g.translate(-(champ.x-winX()/z),-(champ.y-winY()/z))}else g.translate(-Math.round(cam.x),-Math.round(cam.y));ground();if(phase!=='win')splash();
 if(showSp)D.spawns.forEach((u,i)=>{const q=spot(u);g.fillStyle='#f0a92c';for(const a of[-1,1])for(const b of[-1,1]){g.fillRect(Math.round(q.x+a*26-(a>0?12:0)),Math.round(q.y+b*26-(b>0?3:0)),12,3);g.fillRect(Math.round(q.x+a*26-(a>0?3:0)),Math.round(q.y+b*26-(b>0?12:0)),3,12)}text(String(i+1),q.x+1,q.y-9,'#1e1814',2,'c');text(String(i+1),q.x,q.y-10,'#f0a92c',2,'c')});
 if(inside.length&&(inside.length===1||T%.6<.42))for(let i=0;i<96;i++){if(i%4===3)continue;const a=i/96*TAU,p=inside[(i>>2)%inside.length];g.fillStyle=COL[skin(p)];g.fillRect(Math.round(W/2+Math.cos(a)*130)-2,Math.round(H/2+Math.sin(a)*130)-2,4,4)}
 for(const d of decals){g.globalAlpha=Math.min(.6,(9-d.t)*.3);for(let i=0;i<9;i++)disc(d.x+Math.cos(i*2.4)*i*2.2,d.y+Math.sin(i*2.4)*i*2.2,9-i*.6,'#2a1d14')}g.globalAlpha=1;

 for(const p of P)man(p,1);if(phase!=='win')rain();P.forEach(p=>man(p));aimLine();
 for(const s of shots){const C=pol(s.c);for(let i=1;i<8;i++){g.globalAlpha=.7-i*.09;g.fillStyle=C.rim;const L=Math.min(i*3.5,s.t*330);g.fillRect(Math.round(s.x-s.dx*L-1),Math.round(s.y-s.dy*L-1),2,2)}g.globalAlpha=1;
  if(s.c==='w'){for(const[r,c]of[[4.4,C.rim],[2.8,C.core]])for(let i=-4;i<=4;i++)disc(s.x+s.dx*i,s.y+s.dy*i,r,c)}else for(const[m,n,c]of[[11,6,C.rim],[7.5,3.4,C.core]]){for(let v=-11;v<=11;v++)for(let u=-11;u<=11;u++){const a=Math.abs(u*s.dx+v*s.dy)/m,b=Math.abs(-u*s.dy+v*s.dx)/n;if(a+b<1){g.fillStyle=c;g.fillRect(Math.round(s.x)+u,Math.round(s.y)+v,1,1)}}}}
 for(const q of parts){if(q.t<0){if(q.hold){g.fillStyle=q.c[0];g.fillRect(Math.round(q.x),Math.round(q.y),2,2)}continue}const k=q.t/q.l;if(q.burst){g.fillStyle='#fffbe0';for(let i=0;i<8;i++){const a=i*TAU/8+.3,L=(i%2?16:26)*(.5+k);for(let z=4;z<L;z+=2){const w=z<L*.5?4:2;g.fillRect(Math.round(q.x+Math.cos(a)*z)-w/2,Math.round(q.y+Math.sin(a)*z)-w/2,w,w)}}disc(q.x,q.y,9*(1-k),'#ffffff')}else if(q.fire){const c=['#fffbe0','#ffe08a','#ff9a2e','#d8481f','#6b3a28','#4a3a33'];disc(q.x,q.y,q.r*(k<.3?.5+k*1.7:1.15-k*.75),c[Math.min(5,Math.floor(k*6))])}else if(q.dust){g.globalAlpha=.75*(1-k);disc(q.x,q.y,q.r*(1+k),'#7f8798');g.globalAlpha=1}else{const z=k>.7?Math.max(1,q.z-1):q.z;if(q.o){g.fillStyle=q.o;g.fillRect(Math.round(q.x)-1,Math.round(q.y)-1,z+2,z+2)}g.fillStyle=q.c[Math.min(q.c.length-1,Math.floor(k*q.c.length))];g.fillRect(Math.round(q.x),Math.round(q.y),z,z)}}
 for(const p of P)if(p.dead&&p.dead<.07)disc(p.x,p.y,40,'#fffbe0');
 if(phase==='win')return drawWin();
 g.setTransform(1,0,0,1,0,0);if(phase==='play')touchHud()}
function hud(){const HX=VW-86,o=0;drawRifle(HX,10+o,me.ammo,1);[['Q',me.swt/SWAP,denyQ],['E',me.spt/RELOAD,deny]].forEach(([c,v,no],i)=>{const k=Math.min(1,v),x=HX+4,y=46+o+i*16;g.fillStyle='#14110f';g.fillRect(x-2,y-2,72,14);text(c,x+1,y,k<1?'#a8977c':'#fff');g.fillStyle='#4a3d2f';g.fillRect(x+12,y+2,54,6);g.fillStyle=no?BK.rim:k<1?'#a8977c':'#f0a92c';g.fillRect(x+12,y+2,Math.round(54*k),6)});
 g.fillStyle='#14110f';g.fillRect(HX+2,76+o,72,14);text('+',HX+5,78+o,'#ff7a5c');for(let i=0;i<LIFE;i++){g.fillStyle=i<me.hp?'#ff7a5c':'#4a3d2f';g.fillRect(HX+16+i*11,80+o,10,6);if(i===me.hp&&!me.dead){g.fillStyle='#a8604c';g.fillRect(HX+16+i*11,80+o,Math.floor(10*me.heal/HEAL),6)}}
 if(me.dead&&phase==='play'){const t='REAPARECES EN '+Math.max(1,Math.ceil(RESP-me.dead));g.fillStyle='#14110f';g.fillRect(Math.round(VW/2-tw(t)/2-8),VH*.3,tw(t)+16,19);text(t,VW/2,VH*.3+4,'#fff',1,'c')}
 if(board)drawBoard();else score()}
// marcador pequeno: arriba a la izquierda, a la altura del rifle
const cutName=t=>[...t].length>10?[...t].slice(0,9).join('')+'.':t;
function score(){[...P].sort((a,b)=>b.hill-a.hill).forEach((p,i)=>{const w=124,x=SCX,y=SCY+i*16,on=inside.includes(p),c=COL[skin(p)];g.globalAlpha=.6;g.fillStyle='#14110f';g.fillRect(x,y,w,15);g.globalAlpha=on&&(inside.length===1||T%.6<.3)?1:.75;g.fillStyle=c;g.fillRect(x,y,on?5:3,15);g.globalAlpha=.95;text(cutName(nm(P.indexOf(p))),x+9,y+2,p===me?'#fff':'#e2d3b4');text(String(Math.floor(p.hill)),x+w-4,y+2,'#fff',1,'r')});g.globalAlpha=1}
// animacion de victoria: acercamiento al ganador, eclipse, titulo y al final la tabla
const ease=k=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)},WIN=2.5,slide=()=>ease((winT-WIN)/.6),zoom=()=>1+1.1*ease(winT/1.1),wide=()=>VW>560;
const winX=()=>VW*(wide()?.5-.25*slide():.5),winY=()=>VH*(wide()?.56-.06*slide():.56-.37*slide());
function rays(x,y,q,a,k,z=1){for(let i=0;i<150;i++){const b=i/150*TAU,l=(10+22*Math.abs(Math.sin(i*2.7+k*.7))+14*Math.abs(Math.sin(i*.9-k*.4)))*z,d=Math.cos(b-a);g.fillStyle=d>0?WH.rim:BK.rim;for(let j=0;j<l;j+=4){g.globalAlpha=(1-j/l)*.55;g.fillRect(Math.round(x+Math.cos(b)*(q+j)),Math.round(y+Math.sin(b)*(q+j)),3,3)}}g.globalAlpha=1}
function drawWin(){const z=zoom(),x=winX(),y=winY(),p=champ,c=COL[skin(p)],k=ease((winT-.25)/.7);g.setTransform(1,0,0,1,0,0);g.fillStyle='rgba(14,10,8,'+.78*k+')';g.fillRect(0,0,VW,VH);
 if(k>0){rays(x,y,R*z+6,p.a,still.matches?0:winT*1.6,k*1.25*(1+.8*Math.max(0,1-(winT-.4)*2.2)));g.globalAlpha=k*.8;disc(x,y,R*z-2,'#0d0a09');g.globalAlpha=1}
 g.save();g.translate(x,y);g.scale(z,z);g.translate(-p.x,-p.y);man(p,1);man(p);g.restore();
 if(winT<.9){const q=winT/.9,n=120;g.globalAlpha=1-q;g.fillStyle=c;for(let i=0;i<n;i++){const a=i/n*TAU,d=R*z+q*VW*.55;g.fillRect(Math.round(x+Math.cos(a)*d)-3,Math.round(y+Math.sin(a)*d)-3,6,6)}g.globalAlpha=1}
 if(winT<.12){g.fillStyle='rgba(255,251,224,'+(1-winT/.12)*.8+')';g.fillRect(0,0,VW,VH)}
 const o=1-slide(),h=winT-.75;if(h>0&&o>0){const t=p===me?'¡VICTORIA!':'DERROTA',m=Math.max(2,Math.min(6,Math.floor(VW/110))),f=1+Math.max(0,1-h/.16)*1.2,yy=Math.max(8,Math.round(y-R*z-52-11*m)),W2=tw(t,m);g.globalAlpha=Math.min(1,h/.1)*o;g.save();g.translate(VW/2,yy+5.5*m);g.scale(f,f);text(t,Math.round(-W2/2)+m,-5.5*m+m,'#14110f',m);text(t,Math.round(-W2/2),-5.5*m,p===me?'#ffd23f':'#ff7a5c',m);g.restore();
  if(h>.5){const u=nm(P.indexOf(p))+'  '+GOAL+' SEGUNDOS',w=tw(u)+20,by=Math.min(VH-26,Math.round(y+R*z+48));g.globalAlpha=Math.min(1,(h-.5)/.2)*o;g.fillStyle='#14110f';g.fillRect(Math.round(VW/2-w/2),by,w,19);g.fillStyle=c;g.fillRect(Math.round(VW/2-w/2),by,4,19);text(u,VW/2+2,by+4,'#fff',1,'c')}g.globalAlpha=1}}
function winStep(dt){const q=winT;winT=still.matches?Math.max(winT,WIN+.6):winT+dt;for(const p of P){p.born+=dt;p.red=0}for(const d of parts){d.t+=dt*.5;if(d.t>0){d.x+=d.vx*dt*.35;d.y+=d.vy*dt*.35}}parts=parts.filter(d=>d.t<d.l);if(winT>=WIN+.15&&$('win').hidden){$('win').hidden=false}}
const sync=()=>{};
const swap=()=>{if(me.dead)return;if(me.swt<SWAP){denyQ=.25;return}me.swt=0;play('cambio-municion');me.ammo=me.ammo==='w'?'b':'w';swapT=0},toggle=()=>{board=!board;sync()};
// pantallas
const stage=$('stage');
const snap=()=>{cam.x=Math.max(-EDGE,Math.min(W+EDGE-VW,me.x-VW/2));cam.y=Math.max(-EDGE,Math.min(H+EDGE-VH,me.y-VH/2))};
function start(practice){active=!practice;drill=!!practice;shots=[];parts=[];decals=[];stop=shake=0;const pts=D.spawns.map(spot).sort(()=>Math.random()-.5);P.forEach((p,i)=>{place(p,practice?{x:p.x0,y:p.y0}:pts[i]);p.k=practice?[3,4,2,1][i]:0;p.d=practice?[2,2,3,4][i]:0;p.hill=practice?[22,18,7,13][i]:0;p.ammo='w'});snap();show('play')}

function end(p){const l=[...P].sort((a,b)=>b.hill-a.hill);champ=p;winT=0;shake=0;p.dead=0;p.red=0;p.born=9;p.mel=9;$('wt').textContent=p===me?'¡Victoria!':'Derrota';$('wp').textContent=(p===me?'Llegaste':nm(P.indexOf(p))+' llegó')+' primero a '+GOAL+' segundos en la colina.';
 $('wb').replaceChildren(...l.map((q,n)=>{const t=document.createElement('tr');t.style.background=COL[q.u]+'44';t.style.animationDelay=.25+n*.12+'s';for(const v of[n+1,nm(P.indexOf(q))+(q===me?' (tú)':''),Math.floor(q.hill),q.k,q.d]){const c=document.createElement('td');c.textContent=v;t.append(c)}return t}));show('win')}
// arte: mapa Arcos, esquinas arboladas con tormenta. Los soldados se oscurecen un poco para ir con la escena
const shadeTo=(img,c)=>{const o=document.createElement('canvas');o.width=img.width;o.height=img.height;const q=o.getContext('2d');q.drawImage(img,0,0);q.globalCompositeOperation='multiply';q.fillStyle=c;q.fillRect(0,0,o.width,o.height);q.globalCompositeOperation='destination-in';q.drawImage(img,0,0);return o};
async function setArt(){I.bg=await load('arte/arcos.png');for(let i=0;i<4;i++)I['s'+i]=shadeTo(SPR[i],'#cdd3e4')}
// lluvia: salpicaduras en el piso y gotas; se dibuja debajo de escudos, proyectiles y HUD
const h1=n=>{const v=Math.sin(n*127.1+11.7)*43758.5453;return v-Math.floor(v)};
// Cada gota y cada salpicadura es una imagen ya dibujada. Si el equipo va lento, wetq baja la cantidad de gotas.
let wetq=1,slow=0,fast=0;const pix=(w,h,f)=>{const o=document.createElement('canvas');o.width=w;o.height=h;const q=o.getContext('2d');q.fillStyle='#a4b6d3';f(q);return o};
const DROP=pix(6,16,q=>{for(let j=0;j<7;j++)q.fillRect(Math.round(5-j*.62),j*2,1,2)}),RING=[0,1,2,3,4,5].map(k=>pix(15,15,q=>{q.globalAlpha=1-k/6;const u=1.5+k*.85;for(let b=0;b<8;b++)q.fillRect(Math.round(7+Math.cos(b*.785)*u),Math.round(7+Math.sin(b*.785)*u*.8),1,1)}));
function pace(dt){if(phase!=='play')return;if(dt>.026)slow++;else slow=Math.max(0,slow-.5);if(slow>45&&wetq>.2){wetq*=.6;slow=0}}
function splash(){if(still.matches)return;const t=performance.now()/1000,n=Math.round(VW*VH/230400*70*wetq),x0=Math.floor(cam.x),y0=Math.floor(cam.y);g.globalAlpha=.42;for(let i=0;i<n;i++){const u=t*2.4+h1(i)*9,k=Math.floor(u),m=i*31+k*7.3;let x=h1(m)*(W+80)-40,y=h1(m+.37)*(H+80)-40;x=x0+((x-x0)%VW+VW)%VW;y=y0+((y-y0)%VH+VH)%VH;if(x<0||y<0||x>W||y>H)continue;g.drawImage(RING[Math.floor((u-k)*6)],Math.round(x)-7,Math.round(y)-7)}g.globalAlpha=1}
function rain(){if(still.matches)return;const t=performance.now()/1000,n=Math.round(VW*VH/230400*170*wetq),x0=Math.floor(cam.x),y0=Math.floor(cam.y);g.globalAlpha=.42;for(let i=0;i<n;i++){const v=.8+h1(i+.5)*.4;let x=h1(i)*VW*3-t*190*v-x0,y=h1(i+.21)*VH*3+t*620*v-y0;x=x0+((x%VW)+VW)%VW;y=y0+((y%VH)+VH)%VH;g.drawImage(DROP,Math.round(x),Math.round(y))}g.globalAlpha=1}
function drawMenu(t,plain){g.setTransform(1,0,0,1,0,0);g.imageSmoothingEnabled=false;const k=still.matches?0:t;g.drawImage(I.bg,-Math.round((W+2*EDGE-VW)*(.5+.25*Math.sin(k*.05))),-Math.round((H+2*EDGE-VH)*(.5+.25*Math.cos(k*.04))));g.fillStyle='rgba(20,14,10,.62)';g.fillRect(0,0,VW,VH);if(plain)return;
 const wide=VW>520,x=Math.round(VW*(wide?.73:.5)),y=Math.round(VH*.5),z=2,a=-Math.PI/2+.5+Math.sin(k*.4)*.35;
 rays(x,y,R*z+8,a,k);disc(x,y,R*z,'#0d0a09');
 const q=me.a,o=me.spt,e=me.sp;me.a=a;me.spt=9;me.sp=0;g.drawImage(ring(me),x-64*z,y-64*z,128*z,128*z);me.a=q;me.spt=o;me.sp=e;g.save();g.translate(x,y);g.rotate(a+Math.PI/2);g.drawImage(I.s0,-56*z,-56*z,112*z,112*z);g.restore()}
const podium=p=>{P.forEach((q,i)=>{q.hill=q===p?GOAL:[41,33,18,27][i];q.k=[7,5,4,6][i];q.d=[3,5,6,4][i]});p.x=W/2;p.y=H/2;p.a=-.6;end(p)};
const tick=(dt,t)=>{if(phase==='menu')drawMenu(t);else if(phase==='lobby'){for(const p of P)p.born+=dt;drawLobby(t)}else{if(phase==='play')step(dt);else if(phase==='win')winStep(dt);draw()}};
