// Procedural faceted snowflake from the approved crystal preview.
 // The seal is rendered using the existing liquid-glass context and wallpaper.
const SILVER_FINISH = 0.55;
const VERT = `#version 300 es
 in vec3 aPosition;in vec3 aNormal;
 uniform mat3 uRotation;uniform vec2 uScale;
 out vec3 vNormal;out vec3 vPosition;
 void main(){
  vec3 p=uRotation*aPosition;
  vNormal=uRotation*aNormal;vPosition=p;
  gl_Position=vec4(p.x*uScale.x,p.y*uScale.y,-p.z*.38,1.);
 }`;
const FRAG = `#version 300 es
 precision highp float;
 in vec3 vNormal;in vec3 vPosition;
 uniform vec2 uSize;uniform float uDark;uniform float uSilver;
 uniform vec2 uOrigin;uniform vec2 uExtent;uniform vec2 uViewport;
 uniform sampler2D uBack;uniform vec2 uLight;
 out vec4 frag;
 vec3 wallpaper(vec2 uv){
  vec2 pixel=uOrigin+vec2(uv.x,1.-uv.y)*uExtent;
  vec2 st=pixel/max(uViewport,vec2(1.));
  return textureLod(uBack,clamp(vec2(st.x,1.-st.y),.001,.999),0.).rgb;
 }
 void main(){
  vec3 n=normalize(vNormal);
  if(n.z<0.)n=-n;
  vec3 view=vec3(0.,0.,1.);
  float nv=clamp(dot(n,view),0.,1.);
  vec3 transmitted=refract(-view,n,1./1.46);
  vec2 uv=gl_FragCoord.xy/uSize;
  vec2 shift=transmitted.xy*.154+vPosition.xy*.022;
  vec3 through=wallpaper(uv+shift);
  vec3 inner=wallpaper(uv-shift*.49);
  through=mix(through,inner,.18);
  vec3 r=reflect(-view,n);
  float upper=smoothstep(-.33,.75,r.y);
  float panel=smoothstep(.15,.84,abs(r.x+.19));
  vec3 reflected=mix(vec3(.16,.22,.28),vec3(.91,.96,.99),upper);
  reflected=mix(reflected,vec3(.97,.99,1.),panel*.62);
  float fresnel=.075+.80*pow(1.-nv,3.4);
  vec3 col=mix(through*.96+vec3(.026),reflected,fresnel*.76+.09);
  // Reflections of long white softboxes and dark flags across the cut faces.
  vec3 ray=normalize(r+vPosition*.32);
  float stripe=dot(ray,vec3(.35,.86,-.36))+.055*uLight.x;
  float softbox=smoothstep(-.48,-.12,stripe)*(1.-smoothstep(.23,.33,stripe));
  float strip=exp(-52.*abs(stripe+.63));
  float flag=1.-smoothstep(.012,.095,abs(stripe-.39));
  float shine=.52+.19*ray.y+.11*ray.x+.40*softbox+.56*strip-.36*flag;
  shine+=.28*smoothstep(.61,.95,abs(ray.x))+.09*sin(12.*stripe+ray.x*3.);
  vec3 silver=vec3(.978,.988,1.)*shine;
  float edge=pow(1.-nv,2.);
  float coverage=mix(.64,1.,edge);
  col=mix(col, silver, uSilver*coverage);
  col+=uSilver*mix(vec3(.015,-.010,-.025),vec3(.15,.13,.11),uDark);
  col-=uSilver*(1.-uDark)*(.35*pow(1.-nv,.75)+.14*(1.-softbox));
  // Directional studio lights create moving, concentrated facet glints.
  vec3 l1=normalize(vec3(-.60+.22*uLight.x,.72+.12*uLight.y,1.0));
  vec3 l2=normalize(vec3(.75,-.22,.92));
  vec3 l3=normalize(vec3(-.12,-.8,.65));
  float spec=pow(max(dot(n,normalize(l1+view)),0.),46.)*.96;
  spec+=pow(max(dot(n,normalize(l2+view)),0.),72.)*.80;
  spec+=pow(max(dot(n,normalize(l3+view)),0.),54.)*.43;
  col+=vec3(1.,1.,.98)*spec*(1.-.30*uSilver)*mix(.65,1.,uDark);
  // A small amount of edge dispersion, kept neutral at this display size.
  col=mix(col,vec3(.94,.98,1.),pow(1.-nv,6.)*.38);
  frag=vec4(clamp(col,0.,1.),1.);
 }`;

function createMesh(){
 // Every prism is a closed, bevelled solid with explicit face normals.
 const vertices=[];
 const sub=(a,b)=>a.map((v,i)=>v-b[i]);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function triangle(a,b,c){
  let n=cross(sub(b,a),sub(c,a));const len=Math.hypot(...n);
  if(len<1e-7)return;
  n=n.map(v=>v/len);
  for(const p of [a,b,c])vertices.push(...p,...n);
 }
 // Narrow polished edges around each broad crystal face.
 const section=[[-1,0],[-.88,.42],[-.52,.79],[0,1],[.52,.79],[.88,.42],[1,0],[.88,-.42],[.52,-.79],[0,-1],[-.52,-.79],[-.88,-.42]];
 function prism(x,y,angle,rings){
  const ux=Math.cos(angle),uy=Math.sin(angle),vx=-uy,vy=ux;
  const rows=rings.map(([distance,width,depth])=>section.map(([w,z])=>[
   x+distance*ux+w*width*vx,y+distance*uy+w*width*vy,z*depth
  ]));
  for(let j=1;j<rows.length;j++)for(let i=0;i<section.length;i++){
   const next=(i+1)%section.length;
   triangle(rows[j-1][i],rows[j][i],rows[j][next]);
   triangle(rows[j-1][i],rows[j][next],rows[j-1][next]);
  }
  const first=rows[0],last=rows.at(-1);
  for(let i=1;i<section.length-1;i++){triangle(first[0],first[i+1],first[i]);triangle(last[0],last[i],last[i+1]);}
 }
 for(let i=0;i<6;i++){
  const angle=Math.PI/2+i*Math.PI/3;
  prism(0,0,angle,[[.035,.061,.049],[.19,.079,.076],[.42,.052,.055],[.67,.065,.062],[.90,.042,.045],[1.032,.084,.076],[1.18,0,0]]);
  // Keep each mirrored pair inside its 60-degree sector, with room between tips.
  for(const [distance,length,width,degrees] of [[.20,.20,.033,48],[.405,.36,.053,50],[.61,.355,.046,46],[.80,.246,.039,44]]){
   for(const side of [-1,1]){
    const baseX=Math.cos(angle)*distance,baseY=Math.sin(angle)*distance;
    prism(baseX,baseY,angle+side*Math.PI*degrees/180,[[0,width*.55,width*.68],[length*.35,width*.77,width*.85],[length*.72,width,width*1.1],[length*.81,width*.86,width*.81],[length,0,0]]);
   }
  }
 }
 // A six-sided, faceted crystal hub joins the branches.
 const equator=Array.from({length:6},(_,i)=>{const a=Math.PI/2+i*Math.PI/3;return [.16*Math.cos(a),.16*Math.sin(a),0];});
 for(let i=0;i<6;i++){
  const next=(i+1)%6;
  triangle([0,0,.107],equator[i],equator[next]);
  triangle([0,0,-.095],equator[next],equator[i]);
 }

 return new Float32Array(vertices);
}

function rotation(x,y,z){
  const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
  // Column-major Rz * Ry * Rx.
  return new Float32Array([e*c,f*c,-d,e*d*b-f*a,f*d*b+e*a,c*b,e*d*a+f*b,f*d*a-e*b,c*a]);
 }


export function createGiftCrystal(gl,compileShader){
 const vs=compileShader(gl,gl.VERTEX_SHADER,VERT);
 let fs,program,vao,buffer;
 try{
  fs=compileShader(gl,gl.FRAGMENT_SHADER,FRAG);
  program=gl.createProgram();
  gl.attachShader(program,vs);
  gl.attachShader(program,fs);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  const vertices=createMesh();
  vao=gl.createVertexArray();
  buffer=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for(const [attribute,offset] of [['aPosition',0],['aNormal',12]]){
   const location=gl.getAttribLocation(program,attribute);
   gl.enableVertexAttribArray(location);
   gl.vertexAttribPointer(location,3,gl.FLOAT,false,24,offset);
  }
  const names=['uSize','uDark','uScale','uRotation','uSilver','uOrigin','uExtent','uViewport','uBack','uLight'];
  const u=Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]));
  return {
   draw({canvas,seal,rect,shell,dark,dpr,lightX,lightY}){
    const size=Math.min(gl.drawingBufferWidth,gl.drawingBufferHeight,Math.max(2,Math.round(rect.width*dpr*2)));
    const context=canvas.getContext('2d');
    if(!context)return;
    canvas.width=size;
    canvas.height=size;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.viewport(0,0,size,size);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    try{
     gl.uniform2f(u.uSize,size,size);
     gl.uniform1f(u.uDark,dark);
     gl.uniform2f(u.uScale,.79,.79);
     gl.uniformMatrix3fv(u.uRotation,false,rotation(.17+lightY*.13,-.26+lightX*.19,0));
     gl.uniform1f(u.uSilver,SILVER_FINISH);
     gl.uniform2f(u.uOrigin,rect.left-shell.left,rect.top-shell.top);
     gl.uniform2f(u.uExtent,rect.width,rect.height);
     gl.uniform2f(u.uViewport,shell.width,shell.height);
     gl.uniform1i(u.uBack,0);
     gl.uniform2f(u.uLight,lightX,lightY);
     gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
     context.drawImage(gl.canvas,0,gl.drawingBufferHeight-size,size,size,0,0,size,size);
     seal.setAttribute('data-crystal-ready','');
    }finally{
     gl.disable(gl.DEPTH_TEST);
     gl.bindVertexArray(null);
    }
   }
  };
 }catch(error){
  if(buffer)gl.deleteBuffer(buffer);
  if(vao)gl.deleteVertexArray(vao);
  if(program)gl.deleteProgram(program);
  throw error;
 }finally{
  gl.deleteShader(vs);
  if(fs)gl.deleteShader(fs);
  gl.bindVertexArray(null);
 }
}
