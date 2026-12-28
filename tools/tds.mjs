import fs from 'fs';
// Minimal 3DS reader that honors per-face material lists.
export function parse3ds(file){
 const b=fs.readFileSync(file),mats={},objs=[];
 const str=p=>{let e=p;while(b[e])e++;return [b.toString('latin1',p,e),e+1]};
 function color(p,end){while(p<end){const id=b.readUInt16LE(p),l=b.readUInt32LE(p+2);if(id===0x11||id===0x12)return [b[p+6]/255,b[p+7]/255,b[p+8]/255];if(id===0x10||id===0x13)return [0,4,8].map(k=>b.readFloatLE(p+6+k));p+=l}}
 function pct(p,end){while(p<end){const id=b.readUInt16LE(p),l=b.readUInt32LE(p+2);if(id===0x30)return b.readUInt16LE(p+6)/100;if(id===0x31)return b.readFloatLE(p+6);p+=l}return 0}
 function mat(p,end){const m={color:[.7,.7,.7],opacity:1};while(p<end){const id=b.readUInt16LE(p),l=b.readUInt32LE(p+2),q=p+6,e=p+l;if(l<6)break;
  if(id===0xa000)m.name=str(q)[0];if(id===0xa020)m.color=color(q,e)||m.color;if(id===0xa050)m.opacity=1-pct(q,e);
  if(id===0xa200){let r=q;while(r<e){const i=b.readUInt16LE(r),n=b.readUInt32LE(r+2);if(i===0xa300)m.map=str(r+6)[0];r+=n}}p=e}mats[m.name]=m}
 function mesh(name,p,end){const o={name,pos:null,faces:null,fm:null,uv:null};while(p<end){const id=b.readUInt16LE(p),l=b.readUInt32LE(p+2),q=p+6,e=p+l;if(l<6)break;
  if(id===0x4110){const n=b.readUInt16LE(q);o.pos=new Float32Array(n*3);for(let i=0;i<n*3;i++)o.pos[i]=b.readFloatLE(q+2+i*4)}
  if(id===0x4140){const n=b.readUInt16LE(q);o.uv=new Float32Array(n*2);for(let i=0;i<n*2;i++)o.uv[i]=b.readFloatLE(q+2+i*4)}
  if(id===0x4120){const n=b.readUInt16LE(q);o.faces=new Uint32Array(n*3);o.fm=new Array(n).fill('');for(let i=0;i<n;i++)for(let k=0;k<3;k++)o.faces[i*3+k]=b.readUInt16LE(q+2+i*8+k*2);
   let r=q+2+n*8;while(r<e){const i=b.readUInt16LE(r),n2=b.readUInt32LE(r+2);if(i===0x4130){const [m,s]=str(r+6);const c=b.readUInt16LE(s);for(let k=0;k<c;k++)o.fm[b.readUInt16LE(s+2+k*2)]=m}if(n2<6)break;r+=n2}}
  p=e}if(o.faces&&o.pos)objs.push(o)}
 (function walk(p,end){while(p+6<=end){const id=b.readUInt16LE(p),l=b.readUInt32LE(p+2),e=p+l;if(l<6)break;
  if(id===0x4d4d||id===0x3d3d)walk(p+6,e);if(id===0xafff)mat(p+6,e);
  if(id===0x4000){const [n,s]=str(p+6);let r=s;while(r<e){const i=b.readUInt16LE(r),m=b.readUInt32LE(r+2);if(i===0x4100)mesh(n,r+6,r+m);if(m<6)break;r+=m}}p=e}})(0,b.length);
 return {mats,objs};
}
