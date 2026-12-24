import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const PI=Math.PI, TAU=PI*2, {sin,cos,pow,abs,sqrt,max,min}=Math, V=(...x)=>new T.Vector3(...x);
let seed=549;
const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
const between=(a,b)=>a+(b-a)*rand(),pick=arr=>arr[Math.floor(rand()*arr.length)];
const smooth=(a,b,x)=>{let t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function group(parent,x=0,y=0,z=0){let g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function paint(color,opts={}){return new T.MeshStandardMaterial({color,roughness:.75,...opts})}
function solid(color){return new T.MeshBasicMaterial({color})}
function mesh(parent,geo,material,x=0,y=0,z=0){
 const m=new T.Mesh(geo,material.isMaterial?material:paint(material));parent.add(m);m.position.set(x,y,z);return m
}
function oval(parent,mat,x,y,z,a,b,c,seg=20){
 const m=mesh(parent,new T.SphereGeometry(1,seg,Math.max(6,Math.round(seg*.62))),mat,x,y,z);m.scale.set(a,b,c);return m
}
function spline(points){return new T.CatmullRomCurve3(points.map(p=>V(...p)))}
// Sweep a smooth variable-width cross-section along a 3D curve.
function tube(parent,mat,points,r,segments=22,sides=10,flatten=1){
 const path=spline(points), geo=new T.TubeGeometry(path,segments,1,sides,false), pos=geo.attributes.position;
 for(let i=0;i<=segments;i++){
  const u=i/segments,center=path.getPointAt(u),radius=typeof r==='number'?r:r(u);
  for(let j=0;j<=sides;j++){
   let k=i*(sides+1)+j,v=V().fromBufferAttribute(pos,k).sub(center).multiplyScalar(radius);
   v.y*=flatten;v.add(center);pos.setXYZ(k,v.x,v.y,v.z)
  }
 }
 geo.computeVertexNormals();geo.computeBoundingSphere();return mesh(parent,geo,mat)
}
function geometry(pos,indices,uv){
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();return g
}
function surface(n,m,point){
 const pts=[],uv=[],ix=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m,k=j*(n+1)+i;pts.push(...point(u,v));uv.push(u,v);
  if(j<m&&i<n)ix.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)
 }
 return geometry(pts,ix,uv)
}
// Collapse static local submeshes by material to reduce draw calls.
function batch(parent){
 const bins=new Map();parent.updateMatrixWorld(true);const inv=parent.matrixWorld.clone().invert();
 parent.traverse(m=>{
  if(!m.isMesh)return;
  let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,m.matrixWorld));
  if(!bins.has(m.material))bins.set(m.material,[]);bins.get(m.material).push(g);
 });
 parent.clear();
 for(const [mat,geos] of bins)mesh(parent,mergeGeometries(geos),mat)
}
function skybox(scene,fragment,uniforms={}){
 const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,
 vertexShader:`varying vec3 dir; void main(){dir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
 fragmentShader:'varying vec3 dir;\n'+fragment});
 const sky=mesh(scene,new T.BoxGeometry(2,2,2),m);sky.frustumCulled=false;sky.renderOrder=100;return sky;
}
function particles(scene,points,color,amount){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{tint:{value:new T.Vector3(...color)}},
 vertexShader:`varying float a; void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(${amount.toFixed(2)}/max(.12,-p.z),1.,20.); a=smoothstep(.1,2.,-p.z)*(1.-smoothstep(8.,23.,-p.z));}`,
 fragmentShader:`varying float a;uniform vec3 tint;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,a*(1.-smoothstep(.03,.5,r))*.72);}`});
 const cloud=new T.Points(g,m);scene.add(cloud);return cloud;
}
let W;
const story=document.querySelector('.story'), stage=document.querySelector('.stage'), canvas=document.querySelector('canvas');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let draw,renderer,failed=false,pending=0,lastP=-1,lastW=0,lastH=0;
function fallback(){
 document.documentElement.classList.remove('live');
 stage.style.removeProperty('--caption');lastP=-1;
}
function stop(){failed=true;fallback()}
function frame(){
 pending=0;
 if(reduced.matches||failed){fallback();return}
 try{
  if(!renderer){
   const settings={alpha:false,antialias:false,powerPreference:'low-power',stencil:false};
   const context=canvas.getContext('webgl2',settings);
   if(!context){stop();return}
   renderer=new T.WebGLRenderer({canvas,context,...settings});
   renderer.debug.onShaderError=()=>{throw new Error('Shader unavailable')};
   const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.08,145);
   draw=construct(scene,camera,renderer);
  }
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  const resized=lastW!==w||lastH!==h;
  if(resized){
   lastW=w;lastH=h;
   // Preserve the DOM at full device resolution. The canvas alone uses
   // nearest-neighbour scaling, with slightly finer sampling on phones.
   renderer.setPixelRatio(min(w<640?1:.75,960/w,Math.sqrt(600000/(w*h))));
   renderer.setSize(w,h,false)
  }
  const distance=story.offsetHeight-h;
  const p=distance>1?min(1,max(0,-story.getBoundingClientRect().top/distance)):0;
  if(p===lastP&&!resized)return;
  draw(p,w/h,resized);lastP=p;
  stage.style.setProperty('--caption',1-smooth(.03,.38,p));
  if(!document.documentElement.classList.contains('live')){
   document.documentElement.classList.add('live');if(location.hash==='#projects')document.querySelector('#projects').scrollIntoView();request()
  }
 }catch(e){stop();console.warn('Showing the still scene.',e.message)}
}
function request(){if(W&&!pending&&!failed&&!reduced.matches)pending=requestAnimationFrame(frame)}
canvas.addEventListener('webglcontextlost',stop);
addEventListener('resize',request);addEventListener('scroll',request,{passive:true});
addEventListener('pageshow',request);
reduced.addEventListener('change',()=>reduced.matches?fallback():request());
if('ResizeObserver' in window)new ResizeObserver(request).observe(stage);
document.querySelector(".enter").addEventListener("click",()=>{document.documentElement.classList.add("entering");setTimeout(()=>document.documentElement.classList.remove("entering"),0)});

// Use bundled bytes even on file:// and refuse a partial interactive scene.
async function load(){
 if (W || reduced.matches || failed) return;
 const unavailable=()=>{throw Error('Unexpected I/O in pure scene math')};
 const goose=Object.fromEntries(['write','print_i64','print_u64','print_f64','print_f32','print_bool','newline','abort','exit'].map(k=>[k,unavailable]));
 const bytes=Uint8Array.from(atob('__SCENE_BYTES__'),c=>c.charCodeAt(0));
 const {instance}=await WebAssembly.instantiate(bytes,{goose,env:{gs_sin:Math.sin,gs_cos:Math.cos}});
 W=instance.exports;W._start?.();request();
}
reduced.addEventListener('change',()=>load().catch(stop));
load().catch(stop);
// All pigments below are authored in display space. A single surface shader
// combines the pattern with analytic lighting. No textures or shadow targets.
function pigment(body,variant=0){
 const shared='varying vec3 localP, worldN, eye; varying vec2 st;\n';
 return new T.ShaderMaterial({
  side:T.DoubleSide,defines:{KIND:variant},
  vertexShader:shared+`
   void main(){
    vec4 world=modelMatrix*vec4(position,1.);
    worldN=(normalMatrix*normal)*mat3(viewMatrix);
    localP=position; st=uv; eye=cameraPosition-world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
   }`,
  fragmentShader:shared+`
   float sat(float x){return clamp(x,0.,1.);}
   float band(float a,float width,float x){
    float w=max(fwidth(x)*.55,.001);
    return 1.-smoothstep(width-w,width+w,abs(a-x));
   }
   void main(){
    vec3 V=normalize(eye),N=normalize(worldN);
    if(dot(V,N)<0.) N=-N;
    float rim=1.-sat(dot(V,N)); rim*=rim;
    vec3 col;
    ${body}
    gl_FragColor=vec4(col,1.);
   }`
 })
}

const plumage=`// Amber key, sky fill, cool reflected lake and a grazing highlight.
vec3 L=normalize(vec3(-.76,.85,-.46));
float sun=dot(N,L);
float value=.45*sat(.5+.55*N.y)+.55*smoothstep(-.52,.67,sun);
vec3 shade=mix(vec3(.54,.57,.71),vec3(.945,.817,.745),smoothstep(.0,.56,value));
col=mix(shade,vec3(1.,.966,.846),smoothstep(.46,.88,value));
col+=vec3(.0,.105,.11)*sat(-N.y);
#if KIND==1
 // Overlapping rows of coverts. Project onto each wing's own curved surface.
 vec2 q=vec2(localP.x*4.1-localP.y*.7,localP.y*2.35);
 float layer=floor(q.x);
 float v=fract(q.y+layer*.5)-.5;
 float edge=fract(q.x)-.82+1.66*v*v;
 float ink=(1.-smoothstep(.015,.096,abs(edge)))*(1.-smoothstep(.32,.49,abs(v)));
 float mask=smoothstep(.12,.54,abs(localP.z));
 float spine=(1.-smoothstep(.0,.055,abs(v)))*smoothstep(.2,.58,fract(q.x));
 col+=mask*(vec3(.14,.113,.078)*spine+vec3(.056,.04,.02)*band(-.10,.052,edge)-vec3(.12,.13,.16)*ink);
 col-=vec3(.05,.055,.075)*(1.-smoothstep(-.88,.05,localP.y));
#elif KIND==2
 // Flight feathers
 col*=vec3(.99,.956,.92);
 col+=.08*band(.0,.055,localP.y);
#elif KIND==3
 // Fine down, tapered at the cheeks
 vec2 q=vec2(localP.x*9.,localP.y*6.);
 float y=fract(q.y)-.5,x=fract(q.x+floor(q.y)*.5)-.5;
 col-=vec3(.047,.037,.036)*(1.-smoothstep(.02,.11,abs(y+.8*abs(x)-.24)))*(1.-smoothstep(.14,.37,abs(x)))*sat(-localP.y+.22);
#endif
col+=vec3(.29,.18,.065)*rim*smoothstep(-.16,.66,sun);
col+=vec3(.055,.11,.16)*rim*(1.-smoothstep(-.5,.29,N.y));
`, knit=`float key=sat(dot(N,vec3(-.53,.62,.19))*.5+.54);
vec2 q=st;
#if KIND==1

 float trim=band(.82,.018,q.x)+band(.88,.009,q.x);
 float hem=band(.13,.033,q.y)+band(.87,.033,q.y);
#else
 float trim=band(.42,.019,q.y)+band(.60,.019,q.y);
 float hem=0.;
#endif
float wale=abs(fract(q.x*26.)-.5);
float loop=fract(q.y*5.+wale*.8);
float thread=1.-smoothstep(.06,.30,abs(loop-.48));
vec3 wool=mix(vec3(.39,.027,.12),vec3(.932,.159,.129),key);
col=mix(wool,vec3(1.,.79,.41),sat(trim+.56*hem));
col+=vec3(.122,.081,.054)*thread+vec3(.21,.088,.054)*rim;
#if KIND==2
 col*=.83;
#endif
`;

function construct(scene,camera,renderer){
 const fog=0xffba88;
 scene.fog=new T.FogExp2(fog,.034);
 scene.add(new T.HemisphereLight(0xfff5eb,0xa2c5ff,1.89));
 const light=new T.DirectionalLight(0xffd997,3.64);light.position.set(-5,5,-7);scene.add(light,light.target);

 const fill=new T.DirectionalLight(0xfffaff,.71);fill.position.set(4,2,6);scene.add(fill);
 skybox(scene,`
 void main(){
  vec3 d=normalize(dir);float y=max(d.y,0.);
  vec3 c=mix(vec3(1.,.82,.54),vec3(1.,.52,.37),smoothstep(.01,.18,y));
  c=mix(c,vec3(.27,.47,.79),smoothstep(.16,.62,y));
  float a=distance(d,normalize(vec3(.83,.164,-1.)));
  c+=vec3(1.,.73,.32)*(.27*exp(-a*5.)+1.-smoothstep(.078,.081,a));
  gl_FragColor=vec4(c,1.);
 }`);
 const land=group(scene);
 for(let l=0;l<3;l++){
  const bands=148, radius=19+l*12;
  const levels=Array.from({length:bands},(_,i)=>W.ridge(i*TAU/bands,l)+between(-.67,.67));
  const geo=surface(bands,5,(u,v)=>{
   let a=TAU*u, idx=Math.round(u*bands)%bands, r=radius+v*5+between(-1.2,1.2);
   if(u===1)r=radius+v*5;
   return [sin(a)*r,-1+v*(1+levels[idx]),cos(a)*r];
  });
  const mat=new T.MeshLambertMaterial({color:[0x345573,0x856383,0x82648f][l],flatShading:true,side:T.DoubleSide});
  mesh(land,geo,mat)
 }
 const clouds=group(scene),cloud=solid(0xffd8ae);
 for(let i=0;i<22;i++){
  let a=between(-1.4,2.4),x=53*sin(a),z=-53*cos(a),y=between(9,20);
  for(let k=0;k<4;k++)oval(clouds,cloud,x+between(-4,4),y+rand(),z+between(-1,1),between(1,6),between(.15,.72),1.8,9)
 }
 batch(clouds);
 const wood=paint(0x402b37), greens=[0x0b3845,0x145454,0x165e50,0x254952,0x287261].map(c=>new T.MeshLambertMaterial({color:c,flatShading:true}));
 const stones=[0x614953,0x465161,0x6b5351,0x53424d].map(c=>new T.MeshLambertMaterial({color:c,flatShading:true}));
 function fir(x,y,z,h){
  let m=pick(greens);
  mesh(land,new T.CylinderGeometry(h*.015,h*.034,h*.52,5),wood,x,y+h*.24,z);
  for(let i=0;i<3;i++){
   let b=mesh(land,new T.ConeGeometry(h*(.25-.041*i),h*(.52-.03*i),7),m,x,y+h*(.43+.18*i),z);b.rotation.y=rand()
  }
 }
 for(let i=0;i<86;i++){
  let a=i*TAU/86,r=between(11.7,17.8),x=r*sin(a),z=r*cos(a),y=between(.2,1.4);
  let b=mesh(land,new T.DodecahedronGeometry(1),pick(stones),x,-.23,z);b.scale.set(2.7,y,2.1);b.rotation.y=a;
  for(let k=0;k<3;k++)fir(x+between(-1,1),y*.4,z+between(-1,1),between(1.45,3.8)*(1+.38*cos(3*a)))
 }
 // Two near headlands frame the lake.
 for(let [x,z] of [[-7,-3.4],[9.85,-2.1],[-10,3]]){
  for(let i=0;i<12;i++){
   let dx=x+between(-1.9,1.9),dz=z+between(-1.3,1.3),h=between(.45,1.6);
   let b=mesh(land,new T.DodecahedronGeometry(1),pick(stones),dx,-.22,dz);b.scale.set(1.12,h,1.36);b.rotation.y=rand()*5;
   fir(dx,h*.53,dz,between(1.4,3.6))
  }
 }
 batch(land);
 const beds=group(scene),rush=[0x346b36,0x8a993b,0xb4b844,0x268057].map(c=>paint(c)),brown=paint(0x793920),pink=paint(0xff7c98),gold=paint(0xffca37);
 for(let [x,z] of [[-1.8,3.25],[5.8,2.7],[-5.9,4.2],[7.1,-1.7],[-7.9,1.1],[-1,-5],[1.55,-4.4]]){
  for(let j=0;j<35;j++){
   let a=between(-.85,.85),h=between(.4,.91),b=between(-.55,.55);
   let reed=mesh(beds,new T.ConeGeometry(.032,h*1.12,4),pick(rush),x+a,h*.46,z+b);
   reed.rotation.z=between(-.46,.46);
   if(j%5===0){
    let r=between(-.22,.22);
    reed.rotation.z=r;
    let tip=oval(beds,brown,x+a-sin(r)*h*.47,h*.90,z+b,.051,.195,.051,9);tip.rotation.z=r
   }
  }
 }
 for(let i=0;i<28;i++){
  let x=between(-8,8),z=(i%2?-1:1)*between(1.4,4.25),r=between(.12,.32);
  let leaf=mesh(beds,new T.CircleGeometry(r,13,.45,5.8),pick(rush),x,.012,z);leaf.rotation.x=-PI/2;leaf.rotation.z=i;
  if(i%5===0){
   for(let k=0;k<8;k++){
    let a=k*PI/4,petal=oval(beds,pink,x+.066*sin(a),.073,z+.066*cos(a),.043,.11,.042,8);
    petal.rotation.set(.84*cos(a),0,-.84*sin(a))
   }
   oval(beds,gold,x,.094,z,.053,.052,.053,7)
  }
 }
 batch(beds);
 const root=group(scene),bird=group(root), white=pigment(plumage), wing=pigment(plumage,1),edge=pigment(plumage,2),bill=paint(0xff8712,{roughness:.31}),lower=paint(0xe8460a),mouth=paint(0x701a12),black=paint(0x070817,{roughness:.19}),glint=solid(0xffffff),red=pigment(knit),dark=pigment(knit,2),woven=pigment(knit,1);
 oval(bird,white,.05,.32,0,1.01,.61,.625,32);
 oval(bird,white,-.5,.49,0,.55,.54,.55,26);
 tube(bird,white,[[.54,.37,0],[.99,.49,0],[1.41,.81,0]],u=>.466*(1-u)+.015,14,14,.56);
 tube(bird,white,[[-.52,.51,0],[-.75,.9,0],[-.825,1.34,0],[-.82,1.69,0],[-.955,1.97,0]],u=>W.neck(u),28,22);
 const head=group(bird,-.96,1.96,0);
 oval(head,pigment(plumage,3),0,.01,0,.417,.395,.39,32);
 // Bill, seam and nostrils
 oval(head,lower,-.48,-.158,0,.343,.087,.203,24);
 oval(head,mouth,-.496,-.127,0,.342,.041,.215,24);
 oval(head,bill,-.514,-.079,0,.34,.095,.222,24);
 oval(head,bill,-.344,-.03,0,.152,.145,.205);
 for(let s of [-1,1]){
  oval(head,mouth,-.549,-.003,s*.122,.042,.013,.018,10);
  oval(head,black,-.185,.067,s*.344,.065,.083,.044);
  oval(head,glint,-.205,.096,s*.382,.018,.021,.012,10);
  oval(head,paint(0xffbea0),-.10,-.061,s*.372,.076,.026,.013,12);
  const w=group(bird,0,.50,s*.49);
  oval(w,wing,.09,0,0,.76,.374,.21,24).rotation.z=.12;
  for(let k=0;k<5;k++){
   oval(w,edge,.47+.035*k,-.155+k*.089,s*.067,.47-.024*k,.10,.135,14).rotation.z=.17+.05*k
  }
 }
 const collar=group(bird,-.79,1.15,0);collar.rotation.z=.15;
 for(let i=0;i<3;i++)oval(collar,i===0?dark:red,0,.058*i,0,.32-i*.014,.116,.315-i*.012).rotation.x=i*.062;
 oval(collar,red,.221,.06,.212,.145,.145,.146);
 const ribbon=group(collar,.23,.072,.226);
 for(let i=0;i<2;i++){
  let strip=surface(30,3,(u,v)=>[1.28*u-i*.26*u,.058*cos(7*u+i)-.22*u-.18*i*u+.145*v+u*u*.13,.25*u+.175*sin(4*u)+i*.08]);
  mesh(ribbon,strip,woven)
 }
 // Sunlit ripples and a lower-resolution reflected view.
 const wake=group(root),foam=solid(0xffefd0);
 for(let s of [-1,1])for(let j=0;j<20;j++){
  const u=between(0,3.3);
  oval(wake,foam,u-.38,.015,s*(W.wake(u)+between(-.12,.12)),between(.07,.32),.006,.013,7).rotation.y=-s*.23
 }
 batch(wake);
 
 const mirror=new T.PerspectiveCamera(),target=new T.WebGLRenderTarget(480,280,{depthBuffer:true});
 const water=mesh(scene,new T.PlaneGeometry(160,160),new T.ShaderMaterial({
 uniforms:{reflection:{value:target.texture},center:{value:new T.Vector2()},phase:{value:0}},
 vertexShader:`varying vec3 wp;varying vec4 clip;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;clip=projectionMatrix*viewMatrix*vec4(wp,1.);gl_Position=clip;}`,
 fragmentShader:`varying vec3 wp;varying vec4 clip;uniform sampler2D reflection;uniform vec2 center;uniform float phase;
 float hash(vec2 a){return fract(sin(dot(a,vec2(41.7,278.1)))*2536.57);}
 void main(){
 vec3 v=normalize(cameraPosition-wp);
 vec2 q=wp.xz;float t=phase; float d=length(q-center);
 float w=sin(q.y*27.+sin(q.x*5.+t))*sin(q.x*3.-t)+.8*sin(43.*q.y+sin(q.x*2.)+t);
 w+=sin(d*21.-t*2.)*exp(-d*.54);
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec3 refl=texture2D(reflection,vec2(uv.x+.003*w,1.-uv.y+.011*w)).rgb;
 vec3 base=mix(vec3(.02,.39,.48),vec3(.08,.67,.68),smoothstep(0.,.7,v.y));
 vec3 color=mix(base,refl,.56-.32*v.y);
 color*=.55+.45*smoothstep(.45,1.48,d);
 float cell=hash(floor(q*vec2(3.,41.)));
 float sparkle=smoothstep(1.0,1.65,w)*smoothstep(.73,.95,cell);
 color+=vec3(1.,.94,.65)*sparkle*.79;
 gl_FragColor=vec4(color,1.);
 }`
 }));
 water.rotation.x=-PI/2;
 return (p,a,resize)=>{
  let x=W.swim_x(p),z=W.swim_z(p),y=W.camera_y(p),aim=V(x,W.target_y(p),z);
  light.position.set(x-5,5,z-7);light.target.position.set(x,0,z);root.position.set(x,0,z);root.rotation.y=W.yaw(p);bird.position.y=W.bob(p);
  head.rotation.set(0,W.head(p),W.tilt(p));ribbon.rotation.y=W.flutter(p);
  camera.aspect=a;camera.fov=39+max(0,.86-a)*23;camera.updateProjectionMatrix();
  camera.position.set(W.camera_x(p,a),y,W.camera_z(p,a));camera.lookAt(aim);camera.rotateZ(W.bank(p));
  if(resize)target.setSize(Math.round(canvas.width*.46),Math.round(canvas.height*.46));
  mirror.copy(camera);mirror.position.y=-y;aim.y*=-1;mirror.lookAt(aim);mirror.rotateZ(-W.bank(p));
  water.material.uniforms.center.value.set(x,z);water.material.uniforms.phase.value=p*18;
  water.visible=false;renderer.setRenderTarget(target);renderer.render(scene,mirror);
  water.visible=true;renderer.setRenderTarget(null);renderer.render(scene,camera)
 };
}

