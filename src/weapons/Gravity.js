import * as T from 'three';

// Gravity-9. A shot opens a well: whatever stands near it is lifted, held for a
// breath, then thrown the way you are looking.
const HOLD = 1.35, REACH = 5, MOTES = 220;
const { smoothstep, lerp } = T.MathUtils;
export function gravityGun(scene, horde, nav, sound, fx, game, warp) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const clock = { value: 0 }, life = { value: 0 };
  // Energy rings: thin bands with charge running round them.
  const ringMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: clock, life },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t,life;void main(){float edge=pow(1.-abs(v.y*2.-1.),1.6),run=.35+.65*pow(.5+.5*sin(v.x*37.7-t*14.),3.),arc=step(.72,fract(sin(floor(v.x*60.+t*30.)*91.7)*437.5))*.8;
      gl_FragColor=vec4(mix(vec3(.75,.2,3.4),vec3(1.2,2.2,4.),run)*(run+arc),edge*life);}`,
  });
  const rings = [1.0, 1.32, 1.7].map((r, i) => {
    const m = new T.Mesh(new T.TorusGeometry(r, 0.035 - i * 0.006, 10, 128), ringMat);
    m.layers.set(1);
    root.add(m);
    return m;
  });
  const seed = new Float32Array(MOTES * 3);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(seed, 3));
  const motes = new T.Points(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: clock, life },
    vertexShader: `uniform float t,life;varying float a;void main(){float f=fract(position.z+t*(.35+position.x*.5)),r=mix(4.6,.25,f*f),q=position.x*6.283+t*(1.4+3.*f);
      vec3 p=vec3(cos(q)*r,(position.y-.5)*mix(3.6,.3,f)+mix(-1.1,0.,f),sin(q)*r);vec4 w=modelViewMatrix*vec4(p,1.);a=sin(f*3.14)*life;gl_PointSize=min(14.,(22.+20.*position.y)/-w.z);gl_Position=projectionMatrix*w;}`,
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(.8,.3,3.),vec3(2.4,2.6,4.),smoothstep(.25,0.,d)),smoothstep(.5,0.,d)*a);}',
  }));
  motes.frustumCulled = false;
  motes.layers.set(1);
  root.add(motes);
  // The beam from the emitter to the well, as a stretched ribbon of two planes.
  const beam = new T.Group(), beamMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: clock, power: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t,power;void main(){float y=(v.x-.5)*2.,w=.35*sin(v.y*22.-t*26.)*(1.-v.y)*v.y*2.4,c=exp(-pow((y-w)*7.,2.))+exp(-pow((y+w)*7.,2.));gl_FragColor=vec4(vec3(.9,.45,3.2)*c+vec3(1.)*c*c*.3,c*power);}`,
  });
  for (const a of [0, Math.PI / 2]) {
    const m = new T.Mesh(new T.PlaneGeometry(0.5, 1).translate(0, 0.5, 0).rotateY(a), beamMat);
    m.layers.set(1);
    m.frustumCulled = false;
    beam.add(m);
  }
  scene.add(beam);
  beam.visible = false;
  const at = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 1, 0), aim = new T.Vector3(), ray = new T.Ray();
  let t = -1, held = [], thrown = [], damage = 0, big = false;
  function drop(z) {
    z.held = false;
    z.root.rotation.x = z.root.rotation.z = 0;
  }
  function release() {
    for (const o of held) {
      const { z } = o;
      a.copy(z.p).sub(at).multiplyScalar(0.7);
      o.v = new T.Vector3().copy(aim).multiplyScalar(17 + Math.random() * 5).add(a).setY(3.4 + Math.random() * 2.2 + Math.max(0, aim.y * 12));
      o.age = 0;
      thrown.push(o);
    }
    held = [];
    sound('boom', at, 1.7);
    sound.cue('launch9');
    game.shake = Math.max(game.shake, 0.4);
    game.noise = 2.4;
    if (big) {
      big = false;
      game.boss.hurt(damage * 1.35, false);
      game.mark?.(1);
    }
  }
  return {
    get open() {
      return t >= 0;
    },
    get lifted() {
      return held.length;
    },
    get flying() {
      return thrown.length;
    },
    shoot(from, direction, far, amount) {
      if (t >= 0) release();
      damage = amount;
      ray.set(from, direction);
      // Snap to the first body near the line of sight, else a point in the open.
      let best = Math.min(17, far - 0.6), found = null;
      for (const z of horde.pool) {
        if (!z.active || z.hp <= 0 || z.held) continue;
        a.copy(z.p).setY(z.p.y + 1);
        const along = b.copy(a).sub(from).dot(direction);
        if (along < 0.8 || along > Math.min(30, far + 0.5) || ray.distanceToPoint(a) > 0.6 + along * 0.035 || (found && along > best)) continue;
        best = along;
        found = z;
      }
      const giant = game.boss?.test(ray, far);
      big = !!giant && (!found || giant.distance < best);
      if (big) best = giant.distance;
      at.copy(from).addScaledVector(direction, Math.max(1.6, best));
      const ground = nav.floor(at.x, at.z), roof = (nav.deck?.hi ?? 90) - 0.9;
      at.y = Math.min(roof, Math.max(at.y, ground + 1.7));
      root.position.copy(at);
      root.visible = beam.visible = true;
      beam.position.copy(from);
      beam.quaternion.setFromUnitVectors(up, a.copy(at).sub(from).normalize());
      beam.scale.set(1, at.distanceTo(from), 1);
      aim.copy(direction);
      t = 0;
      for (const z of horde.pool) {
        if (!z.active || z.hp <= 0 || z.held || held.length > 11 || z.p.distanceTo(a.copy(at).setY(z.p.y)) > REACH) continue;
        z.held = true;
        z.alert = true;
        z.corner = null;
        z.crawl = false;
        z.lodged = z.guard = false;
        held.push({ z, from: z.p.clone(), turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 3, up: 1.1 + Math.random() * 1.1 });
      }
    },
    update(dt, look) {
      clock.value += dt;
      if (look) aim.copy(look);
      if (t >= 0) {
        t += dt;
        const u = Math.min(1, t / HOLD), open = smoothstep(u, 0, 0.18) * (1 - smoothstep(u, 0.94, 1));
        life.value = open;
        beamMat.uniforms.power.value = Math.max(0, 1 - t * 3.4);
        beam.visible = t < 0.3;
        rings.forEach((r, i) => {
          r.rotation.set(clock.value * (1.6 + i * 0.7) + i, clock.value * (1.1 - i * 0.8), i);
          r.scale.setScalar(lerp(0.2, 1, open) * (1 + 0.05 * Math.sin(clock.value * 9 + i)) * lerp(1, 0.72, smoothstep(u, 0.7, 1)));
        });
        warp(at, 2.4 * lerp(0.4, 1, open), 0.85 * open, 'gun');
        for (const o of held) {
          const { z } = o, k = smoothstep(t, 0, 0.75), q = o.turn + t * 1.1, r = 0.9 + (o.turn % 1.3);
          b.set(at.x + Math.cos(q) * r, 0, at.z + Math.sin(q) * r);
          // Never carried through a wall.
          if (nav.blocked(b.x, b.z, 0.25)) b.copy(z.p);
          z.p.x = lerp(o.from.x, b.x, k);
          z.p.z = lerp(o.from.z, b.z, k);
          z.p.y = o.from.y + o.up * k + Math.sin(clock.value * 3 + o.turn) * 0.09 * k;
          z.root.rotation.x = Math.sin(t * 1.7 + o.turn) * 0.7 * k;
          z.root.rotation.z = Math.cos(t * 1.4 + o.turn) * 0.7 * k;
          z.root.rotation.y += o.spin * dt;
          z.clip = 'hit';
        }
        if (t >= HOLD) {
          release();
          t = -1;
        }
      } else if (root.visible) {
        life.value = Math.max(0, life.value - dt * 4);
        if (!life.value) root.visible = false;
      }
      for (let i = thrown.length - 1; i >= 0; i--) {
        const o = thrown[i], { z, v } = o;
        o.age += dt;
        v.y -= 13 * dt;
        const x = z.p.x + v.x * dt, zz = z.p.z + v.z * dt;
        const wall = nav.blocked(x, zz, 0.22) || nav.vehicle(x, zz, 0.2);
        if (!wall) {
          z.p.x = x;
          z.p.z = zz;
        }
        z.p.y += v.y * dt;
        z.root.rotation.x += dt * 7;
        z.root.rotation.z += dt * 3;
        // They bowl over whoever they land on.
        for (const other of horde.pool)
          if (other.active && other !== z && other.hp > 0 && !other.held && other.p.distanceToSquared(z.p) < 1.1) {
            horde.shove(other, damage * 0.45, a.copy(v).setY(0).normalize(), 6);
          }
        const floor = nav.floor(z.p.x, z.p.z);
        if (!wall && z.p.y > floor && o.age < 3) continue;
        z.p.y = floor;
        drop(z);
        fx.emit(a.copy(z.p).setY(floor + 0.9), 2);
        fx.emit(a, 3);
        sound(wall ? 'crack' : 'punch', z.p);
        if (z.active && z.hp > 0) horde.shove(z, damage, a.copy(v).setY(0).normalize(), wall ? -2 : 4);
        thrown.splice(i, 1);
      }
    },
    reset() {
      for (const o of [...held, ...thrown]) drop(o.z);
      held = [];
      thrown = [];
      t = -1;
      big = false;
      root.visible = beam.visible = false;
      life.value = 0;
    },
  };
}
