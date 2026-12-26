export const volumeShader = `
uniform int volumeSteps;
uniform float pulse,flashPower,lightning,ao;
uniform vec3 flashPoint,beacon;
uniform vec4 lampData[6];
uniform mat4 carWorld;
uniform vec2 resolution;
float occlusion(vec3 p,vec2 uv){
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 float shade=0.;
 for(int i=0;i<6;i++){
  float a=float(i)*2.4;
  vec2 u=uv+vec2(cos(a),sin(a))*(4.+float(i))/resolution;
  vec3 q=viewAt(u,texture2D(depths,u).r)-p;
  shade+=max(0.,dot(n,q)/max(.001,length(q))-.16)*(1.-smoothstep(.05,.76,length(q)));
 }
 return 1.-shade*.102;
}
vec3 mist(vec3 c,vec3 ray,float dist){
 if(volumeSteps==0)return c;
 float stepSize=min(dist,55.)/float(volumeSteps);
 vec3 sum=vec3(0.);
 float tau=0.;
 for(int i=0;i<12;i++){
  if(i>=volumeSteps)break;
  vec3 w=cameraWorld[3].xyz+ray*(float(i)+.5)*stepSize;
  vec3 q=(w-carWorld[3].xyz)*mat3(carWorld);
  float lamp=length(vec2(abs(q.x)-.67,q.y-.59));
  float beam=step(q.z,-2.)*exp(-lamp*lamp/max(.05,.024*q.z*q.z)+q.z*.132);
  vec3 lit=vec3(0.);
  for(int k=0;k<6;k++){
    vec4 lampPos=lampData[k];
    vec3 delta=w-lampPos.xyz;
    float cone=max(.22,-delta.y);
    float radius=dot(delta.xz,delta.xz);
    float shaft=exp(-radius/(.21+cone*cone*.24))*smoothstep(.1,1.,-delta.y);
    vec3 tint=lampPos.w<0.?vec3(.85,.89,1.):vec3(1.,.56,.25);
    lit+=tint*abs(lampPos.w)*shaft/(2.+abs(delta.y));
  }
  tau+=.0021*exp(-max(w.y,0.)*.95)*stepSize;
  sum+=stepSize*(vec3(.007,.009,.012)*beam+lit*.025+
    vec3(.013,.001,0.)*pulse*exp(-.58*distance(w,beacon))+
    vec3(.16,.067,.012)*flashPower*exp(-distance(w,flashPoint)));
 }
 return mix(vec3(.019,.022,.026),c,exp(-tau))+sum*(1.-day*.8);
}`;
