// All distances in metres. Inverse projection includes both camera clip planes.
export const reconstruction = `
uniform mat4 invProj, cameraWorld;
uniform sampler2D depths;
uniform vec2 clipRange;
vec3 viewAt(vec2 uv,float d){
  vec4 p=invProj*vec4(uv*2.-1.,d*2.-1.,1.);
  return p.xyz/p.w;
}
float linearZ(float d){
  return clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,d);
}
vec3 direction(vec2 uv){
  return mat3(cameraWorld)*normalize(viewAt(uv,1.));
}
`;
export const atmosphere = `
uniform vec3 absorption,lightDir;
uniform float fogHeight,day,dusk;
vec3 sky(vec3 dir){
  float h=max(dir.y,0.);
  float sun=pow(max(dot(dir,lightDir),0.),12.);
  vec3 horizon=mix(vec3(.017,.023,.037),vec3(.95,1.26,1.68),day);
  vec3 zenith=mix(vec3(.0009,.002,.006),vec3(.12,.39,.92),day);
  vec3 sky=mix(horizon,zenith,1.-exp(-h*6.8));
  // Low sun: embers along the horizon on its side, violet opposite.
  float side=.5+.5*dot(normalize(dir.xz+1e-4),normalize(lightDir.xz+1e-4));
  sky=mix(sky,mix(vec3(.3,.2,.34),vec3(1.9,.74,.24),side*side)*exp(-h*4.2)+sky*.42,dusk*.85);
  return sky+mix(vec3(.007,.006,.005),vec3(2.,1.75,1.34),day)*sun*exp(-h*3.);
}
vec3 air(vec3 col,vec3 pos,vec3 ray){
  vec3 end=(cameraWorld*vec4(pos,1.)).xyz;
  float falloff=exp(-max(0.,end.y+cameraWorld[3].y)*.5/fogHeight);
  vec3 T=exp(-absorption*length(pos)*falloff);
  vec3 scatter=mix(vec3(.012,.016,.021),vec3(.64,.83,1.11),day);
  scatter=mix(scatter,mix(vec3(.2,.17,.26),vec3(.85,.42,.2),pow(max(dot(ray,lightDir),0.),2.)),dusk);
  scatter+=vec3(.005,.004,.003)*pow(max(dot(ray,lightDir),0.),9.);
  return col*T+scatter*(1.-T);
}
`;
