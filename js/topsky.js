/* ---------- TopSky radar view (ESAA_TWR_APP.asr) – F7 toggles between the ground radar and this view ----------
   Map data: data/topsky.js (tools/gen_topsky.py). Colours: TopSky defaults (Setup_COOPANS=0) + sector file colours. */
let TS=false;
const TSC={bg:'rgb(74,80,85)',sym:'rgb(110,130,140)',assumed:'rgb(220,220,220)',unconcerned:'rgb(135,128,118)',concerned:'rgb(111,153,110)',route:'rgb(144,238,144)',routeTxt:'rgb(144,238,144)'};
/* sector-file items as Path2D in local metres, one path per colour */
const TSMAP=(()=>{const u=TSKY.u,by=new Map();
 for(const k of['geo','low','high'])for(const ls of Object.values(TSKY[k]))for(const[c,f]of ls){const col=c||'#868687';let p=by.get(col);if(!p)by.set(col,p=new Path2D());p.moveTo(f[0]*u,f[1]*u);for(let i=2;i<f.length;i+=2)p.lineTo(f[i]*u,f[i+1]*u)}
 return[...by.entries()]})();
const TSPTS=[...['fix','ndb','vor'].flatMap(k=>Object.entries(TSKY[k]).map(([n,q])=>[k,q[0]*TSKY.u,q[1]*TSKY.u]))];
/* TopSkySymbols.txt: FIX / NDB / VOR */
const TSSYM={fix:[[3,-1],[0,-4],[-3,-1],[-4,3],[4,3],[3,-2]]};
function tsSym(k,x,y){g.beginPath();TSSYM.fix.forEach((q,i)=>i?g.lineTo(x+q[0],y+q[1]):g.moveTo(x+q[0],y+q[1]));if(k==='vor'){g.moveTo(x,y-3);g.lineTo(x,y+3);g.moveTo(x-2,y);g.lineTo(x+3,y)}g.stroke()}
const llx=q=>[(q[1]-12.2832)*111320*Math.cos(57.6629*Math.PI/180),(q[0]-57.6629)*111132];
/* route points for an aircraft: ESGG, SID fixes, then the filed route (departures); filed route to ESGG (arrivals) */
function routePts(p){const out=[],add=(n,q)=>{if(q&&!out.some(o=>o.n===n))out.push({n,xy:llx(q)})};
 if(p.kind==='DEP')add('ESGG',[57.6628,12.2798]);else add(p.adep,posOf(p.adep));
 try{for(const r of fplRows(p))add(r[3],posOf(r[3]))}catch(e){}
 return out}
function drawRoutes(){for(const p of planes){if(!p.showR)continue;const R_=routePts(p);if(!R_.length)continue;
 g.strokeStyle=TSC.route;g.fillStyle=TSC.routeTxt;g.lineWidth=1.5;g.setLineDash([]);g.beginPath();
 const a=tr(p.rx??p.x,p.ry??p.y);g.moveTo(...a);let first=true;for(const o of R_){const q=tr(o.xy[0],o.xy[1]);if(first&&p.kind==='DEP'&&o.n==='ESGG'){first=false;continue}first=false;g.lineTo(...q)}g.stroke();
 g.font='12px "DejaVu Sans Mono",Menlo,Consolas,monospace';g.textAlign='left';g.textBaseline='middle';g.strokeStyle=TSC.route;g.lineWidth=1;
 for(const o of R_){if(o.n==='ESGG'&&p.kind==='DEP')continue;const q=tr(o.xy[0],o.xy[1]);tsSym('fix',q[0],q[1]);g.fillText(o.n,q[0]+7,q[1])}}}
/* ground traffic slower than 50 kt is not shown (no position symbol, no label) */
const tsHidden=p=>!p.air&&!p.app&&(p.spd||0)<50;
function tsLevel(p){if(p.air)return String(Math.min(60,5+Math.floor((p.airT||0)*2000/60/100))).padStart(3,'0');return'005'}
function drawTS(){const d=devicePixelRatio||1,s=cam.s;g.setTransform(1,0,0,1,0,0);g.fillStyle=TSC.bg;g.fillRect(0,0,cv.width,cv.height);
 g.setTransform(d*s,0,0,-d*s,d*(W/2-s*cam.x),d*(H/2+s*cam.y));g.lineWidth=1/s;for(const[c,p]of TSMAP){g.strokeStyle=c;g.stroke(p)}
 g.setTransform(d,0,0,d,0,0);g.strokeStyle=TSC.sym;g.lineWidth=1;
 for(const[k,x,y]of TSPTS){const q=tr(x,y);if(q[0]<-10||q[1]<-10||q[0]>W+10||q[1]>H+10)continue;tsSym(k,q[0],q[1])}
 drawRoutes();
 g.textAlign='start';g.textBaseline='alphabetic';
 for(const p of planes){if(p.hist&&!tsHidden(p)){g.fillStyle=TSC.unconcerned;for(const h of p.hist){const u=tr(h[0],h[1]);g.fillRect(Math.round(u[0])-1,Math.round(u[1])-1,3,3)}}}
 for(const p of planes.slice().sort((a,b)=>(a===sel)-(b===sel))){if(p.rx===undefined){p.rx=p.x;p.ry=p.y;p.rh=p.hdg}if(tsHidden(p)){p._lr=p._cs=p._sp=p._std=null;continue}const q=tr(p.rx,p.ry),hv=hovP===p;
  const col=p.own?TSC.assumed:p.xfer?TSC.concerned:TSC.unconcerned;g.fillStyle=col;g.fillRect(Math.round(q[0])-4,Math.round(q[1])-4,8,8);
  const show=true;if(!show){p._lr=p._cs=p._sp=p._std=null;continue}
  const L_=[p.cs,tsLevel(p)+' '+String(Math.round(p.spd||0)).padStart(3,'0')];g.font=LFONT;let mw=0;for(const t of L_)mw=Math.max(mw,g.measureText(t).width);
  const lh=15,pad=4,bw=mw+2*pad,bh=L_.length*lh+2*pad-1;p.lo=p.lo||[26,7];
  if(!p.la){p.ls=p.lo[0]+bw/2>0?'L':'R';p.la=[p.ls==='L'?p.lo[0]:p.lo[0]+bw,p.lo[1]+pad+lh]}
  const bx=q[0]+p.la[0]-(p.ls==='R'?bw:0),by=q[1]+p.la[1]-(pad+lh);p.lo=[bx-q[0],by-q[1]];p._lr=[bx,by,bw,bh];p._cs=[bx+pad,by+pad,g.measureText(p.cs).width,lh];p._sp=p._std=null;
  g.strokeStyle=col;g.lineWidth=1;g.beginPath();g.moveTo(q[0],q[1]);g.lineTo(q[0]+p.la[0],by+pad+lh);g.stroke();
  if(hv){g.fillStyle='rgba(60,66,70,.85)';g.fillRect(bx,by,bw,bh)}
  g.fillStyle=hv?'#fff':col;L_.forEach((t,i)=>g.fillText(t,bx+pad,by+pad+11+i*lh))}}
/* F7: switch view; each view keeps its own camera */
const TSCAM={smr:null,ts:null};
function setTS(on){if(on===TS)return;TSCAM[TS?'ts':'smr']={...cam};TS=on;
 if(TS){cr=1;sr=0;const c=TSCAM.ts;if(c)Object.assign(cam,c);else{cam.x=0;cam.y=0;cam.s=Math.min(W,H)/(2*60*1852)}}
 else{cr=Math.cos(R);sr=Math.sin(R);if(TSCAM.smr)Object.assign(cam,TSCAM.smr)}
 document.body.classList.toggle('ts',TS)}
addEventListener('keydown',e=>{if(e.key!=='F7'||/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||''))return;e.preventDefault();setTS(!TS)});
