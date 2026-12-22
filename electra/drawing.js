/* Parametric CNC drawing geometry, mm modelspace. No speed/power instructions. */
function makeDrawing(j){
 const round=n=>Math.round(n*1e6)/1e6;
 const m=j.unit==='in'?25.4:1, eps=1e-7, n=v=>Number(v)*m;
 const len=v=>{let x=n(v);if(!(x>0&&Number.isFinite(x)&&x<=100000))throw Error('Dimensions must be positive and finite.');return x};
 let W,H,pts,outerCircle=false,ents=[];
 const point=(x,y)=>({x,y});
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const onseg=(a,b,c)=>Math.abs(cross(a,b,c))<eps&&c.x>=Math.min(a.x,b.x)-eps&&c.x<=Math.max(a.x,b.x)+eps&&c.y>=Math.min(a.y,b.y)-eps&&c.y<=Math.max(a.y,b.y)+eps;
 function intersect(a,b,c,d){let f=cross(a,b,c),g=cross(a,b,d),h=cross(c,d,a),i=cross(c,d,b);return ((f>eps&&g< -eps||f< -eps&&g>eps)&&(h>eps&&i< -eps||h< -eps&&i>eps))||onseg(a,b,c)||onseg(a,b,d)||onseg(c,d,a)||onseg(c,d,b)}
 function edges(p){return p.map((a,i)=>[a,p[(i+1)%p.length]])}
 function inside(pt,p){let yes=false;for(let [a,b] of edges(p)){if(onseg(a,b,pt))return false;if((a.y>pt.y)!==(b.y>pt.y)&&pt.x<(b.x-a.x)*(pt.y-a.y)/(b.y-a.y)+a.x)yes=!yes}return yes}
 function distance(p,a,b){let dx=b.x-a.x,dy=b.y-a.y,t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}
 function rect(x,y,w,h){return [point(x-w/2,y-h/2),point(x+w/2,y-h/2),point(x+w/2,y+h/2),point(x-w/2,y+h/2)]}
 function poly(p,layer){for(let [a,b] of edges(p))ents.push({type:'LINE',layer,x1:round(a.x),y1:round(a.y),x2:round(b.x),y2:round(b.y)})}
 function circle(x,y,r,layer){ents.push({type:'CIRCLE',layer,x:round(x),y:round(y),r:round(r)})}
 if(j.shape==='circle'){W=H=len(j.w);outerCircle=true;circle(W/2,H/2,W/2,'CUT_OUTER')}
 else if(j.shape==='polygon'){
  let parts=String(j.points||'').trim().split(/\n|;/).map(s=>s.trim()).filter(Boolean);
  if(parts.length<3||parts.length>100)throw Error('Polygon: enter 3 to 100 ordered X,Y vertices, without repeating the first vertex.');
  pts=parts.map(s=>{let a=s.split(',');if(a.length!==2||a.some(v=>!v.trim()))throw Error('Polygon format: X,Y per line.');let x=n(a[0]),y=n(a[1]);if(!Number.isFinite(x+y)||x<0||y<0||x>100000||y>100000)throw Error('Polygon coordinates must be nonnegative.');return point(x,y)});
  if(Math.min(...pts.map(p=>p.x))>eps||Math.min(...pts.map(p=>p.y))>eps)throw Error('Polygon starts at bottom-left datum: minimum X and Y must both be 0.');
  W=Math.max(...pts.map(p=>p.x));H=Math.max(...pts.map(p=>p.y));let ed=edges(pts);if(!(W>0&&H>0)||ed.some(([a,b])=>Math.hypot(b.x-a.x,b.y-a.y)<eps))throw Error('Polygon has zero-length edges.');
  let area=Math.abs(ed.reduce((a,[p,q])=>a+p.x*q.y-q.x*p.y,0))/2;if(area<eps)throw Error('Polygon must enclose an area.');
  for(let a=0;a<ed.length;a++)for(let b=a+1;b<ed.length;b++)if(b!==a+1&&!(a===0&&b===ed.length-1)&&intersect(...ed[a],...ed[b]))throw Error('Polygon edges cross or touch. Correct the vertex order.');
  poly(pts,'CUT_OUTER');
 }else if(j.shape==='rect'){W=len(j.w);H=len(j.h);pts=rect(W/2,H/2,W,H);poly(pts,'CUT_OUTER')}
 else throw Error('Select a drawing shape.');
 let features=[];
 for(let [i,h] of (j.features||[]).entries()){
  let x=n(h.x),y=n(h.y),w=len(h.w),height=h.type==='circle'?w:len(h.h),p=point(x,y),corn=rect(x,y,w,height),radius=w/2;
  if(h.x===''||h.y===''||!Number.isFinite(x+y))throw Error('Cutout '+(i+1)+': enter centre X and Y.');
  if(h.type!=='circle'&&h.type!=='rect')throw Error('Unknown cutout shape.');
  let valid;
  if(outerCircle)valid=h.type==='circle'?Math.hypot(x-W/2,y-H/2)+radius<W/2-eps:corn.every(q=>Math.hypot(q.x-W/2,q.y-H/2)<W/2-eps);
  else valid=h.type==='circle'?inside(p,pts)&&edges(pts).every(([a,b])=>distance(p,a,b)>radius+eps):corn.every(q=>inside(q,pts))&&edges(corn).every(e=>edges(pts).every(f=>!intersect(...e,...f)));
  if(!valid)throw Error('Cutout '+(i+1)+' is outside or touching the outer boundary.');
  for(let f of features){let collide;if(h.type==='circle'&&f.type==='circle')collide=Math.hypot(x-f.x,y-f.y)<=radius+f.w/2+eps;else if(h.type==='rect'&&f.type==='rect')collide=Math.abs(x-f.x)<=w/2+f.w/2+eps&&Math.abs(y-f.y)<=height/2+f.h/2+eps;else{let c=h.type==='circle'?{x,y,w}:f,r=h.type==='rect'?{x,y,w,h:height}:f;let dx=Math.max(Math.abs(c.x-r.x)-r.w/2,0),dy=Math.max(Math.abs(c.y-r.y)-r.h/2,0);collide=Math.hypot(dx,dy)<=c.w/2+eps}if(collide)throw Error('Cutout '+(i+1)+' overlaps or touches another cutout.')}
  if(h.type==='circle')circle(x,y,radius,'CUT_INNER');else poly(corn,'CUT_INNER');features.push({type:h.type,x,y,w,h:height});
 }
 return {width:round(W),length:round(H),ents,features};
}
if(typeof module!=='undefined')module.exports={makeDrawing};
