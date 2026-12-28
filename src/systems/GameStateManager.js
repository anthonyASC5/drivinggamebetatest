import { breathe } from './Pace.js';
import { playerLighting } from '../graphics.js';
import { driftChain } from './Drift.js';
import { ejection } from '../player/Ejection.js';
import { district } from './District.js';
import { ironSights } from '../weapons/IronSights.js';
import * as T from 'three';
import { actors } from '../player/PlayerAnimations.js';
import { audio } from './AudioManager.js';
import { navigation } from './NavigationGrid.js';
import { zombies } from '../zombies/ZombieManager.js';
import { effects } from '../weapons/WeaponEffects.js';
import { launcher } from '../weapons/Launcher.js';
import { blank, figures, fittings, melee, weapons as stats } from '../weapons/Catalog.js';
import { combatHUD } from '../ui/CombatHUD.js';
import { flames } from '../effects/Flames.js';
import { openingScene } from '../opening/Opening.js';
import { worldGun } from '../weapons/Arsenal.js';
import { awakening } from '../story/Awakening.js';
import { rescue } from '../story/Rescue.js';
import { inPark, park } from '../Park.js';
import { alleyHalf, alleys, roads } from '../world.js';
import { dressAlleys } from '../Brownstones.js';
import { buildHotel } from './Hotel.js';
import { boss } from '../zombies/Boss.js';
import { places as hiddenPlaces } from '../places/Places.js';
import { gravityGun } from '../weapons/Gravity.js';
import { airdrop } from '../story/Airdrop.js';
import { passenger } from '../story/Passenger.js';
import { deathScene } from '../player/Death.js';
import { daylight } from './Daylight.js';
import { missionEngine, missionHUD } from '../story/Missions.js';
import { ambulance } from '../story/Ambulance.js';
import { catalog } from './Fleet.js';

const V = T.Vector3,
  clamp = T.MathUtils.clamp,
  smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
export async function survival(scene, camera, car, world, s, keys, panel, canvas, cast) {
  // The body rig supplies third-person vehicle transitions and the weapon attachment point.
  const streets = [...scene.children];
  const make = await cast,
    player = make('player'),
    body = player.root,
    p = body.position;
  let zoom = 0,
    viewGun;
  function lowerWeapon() {
    document.body.classList.remove('sighting');
    if (g.mode === 'AIMING') g.mode = 'ON_FOOT';
  }
  const muzzle = new T.Group();
  scene.add(muzzle);
  const fx = effects(scene, muzzle),
    nav = navigation(world, car),
    sound = audio(scene, camera, s),
    hud = combatHUD(),
    sights = await ironSights(scene, sound),
    grenades = launcher(scene, nav, sound, scene.userData.flash);
  scene.add(body);
  body.visible = false;
  // Keep restartable combat counters separate from scene objects and callbacks.
  const initial = {
    mode: 'WAKING',
    beacon: null,
    // Which half of the opening you are in, and whether you hold the car keys.
    chapter: 'hotel',
    carKeys: false,
    meds: 0,
    thanked: false,
    coins: 0,
    armor: 0,
    prompt: '',
    caption: '',
    hp: 100,
    kills: 0,
    weapon: 'Fists',
    mag: 0,
    reserve: 0,
    noise: 0,
    hit: 0,
    hurt: 0,
    shake: 0,
    reload: 0,
    message: 0,
    moving: false,
    marker: 0,
    marks: 0,
    duel: false,
    aloft: false,
    // Test mode: straight to the lobby with money, a gun and the keys.
    test: false,
  };
  const g = {
    ...initial,
    p,
    // Body armor absorbs incoming damage before health and the brief hit cooldown.
    damage(n) {
      if (!foot() || g.hurt > 0) return;
      const absorbed = Math.min(n, g.armor);
      g.armor -= absorbed;
      g.hp = Math.max(0, g.hp - n + absorbed);
      g.hurt = 0.43;
      if (!g.hp) die();
    },
    // Hit confirmation: one cross for a kill, a second for a headshot.
    mark(n) {
      g.marks = n;
      g.marker = 0.42;
      sound.cue(n > 1 ? 'headshot' : 'kill');
    },
    // Fallen infected sometimes leave a medkit where they dropped.
    drop: (at, kind) => districtMap.drop(at, kind),
  };
  await breathe();
  const horde = zombies(scene, camera, make, nav, car, s, sound, fx, g, world.corners);
  const builds = new Map();
  // Repopulate the pooled crowd after a restart or vehicle reset.
  const drift = driftChain();
  // The body keeps its place in the world; the scene takes over the camera.
  function die(late = false) {
    jobs.fail('death');
    dropHold();
    g.hp = 0;
    g.mode = 'DEAD';
    g.duel = g.aloft = false;
    g.prompt = '';
    height = vy = 0;
    p.y = nav.floor(p.x, p.z);
    release();
    keys.clear();
    death.start(p, yaw, player, late);
  }
  // Leave any interior and put every pickup and encounter back in place.
  function clearStage() {
    death.stop();
    jobs.decline();
    dropHold();
    if (act) endAct(true);
    if (g.mode === 'PASSENGER') rider.end();
    if (secrets.current) {
      secrets.leave();
      g.indoors = false;
      conceal(false);
      horde.evict(() => true);
    }
    well.reset();
    queue.length = 0;
    telling = false;
    if (shop.root.visible) enterShop(false);
    if (hotel.level) settle(0);
    waking.stop();
    saviour.reset(false);
    grenades.reset();
    document.body.classList.remove('cinema');
    rooftop = shopping = g.aloft = false;
    birdFlight = introPull = tumble = height = vy = swing = doorway = 0;
    sights.cancel();
    drift.clear();
    keys.clear();
    release();
    camera.up.set(0, 1, 0);
  }
  // `fresh` plays everything again from the bed on the seventh floor. Otherwise
  // you pick up at the start of the half of the opening you had reached.
  function restart(fresh, test = !fresh && g.test) {
    const street = !fresh && g.chapter === 'street',
      armed = !fresh && ambushed;
    clearStage();
    jobs.reset();
    if (fresh) clock.reset();
    owned.clear();
    owned.add('Fists');
    builds.clear();
    if (armed || street) owned.add('Desert Eagle');
    for (const item of districtMap.sites) {
      if (item.kind === 'lot') continue;
      if (item.collider) item.collider.disabled = false;
      item.used = !!item.dropped;
      item.root.visible = !item.dropped;
      if (item.root.userData.drop) item.root.userData.drop.visible = true;
    }
    mia.root.visible = false;
    aid.parcel.visible = true;
    hotel.refurbish();
    districtMap.stock();
    // Reset both stages of the parrot encounter before rebuilding the player loadout.
    birdSite.kind = 'bird';
    birdSite.title = 'Approach parrot';
    bird.reset();
    car.tune({});
    car.switchCar('Audi');
    ammo.clear();
    g.weapon = 'Fists';
    Object.assign(g, initial);
    car.reset();
    demon.reset(fresh);
    saviour.reset(fresh);
    secrets.reset(fresh);
    drop.reset();
    g.beacon = null;
    if (armed || street) ammo.set('Desert Eagle', [STARTER, 0]);
    ambushed = armed;
    if (test) {
      Object.assign(g, { test: true, chapter: 'street', carKeys: true, coins: 30000 });
      ambushed = true;
      owned.add('Desert Eagle');
      ammo.set('Desert Eagle', [7, 63]);
      opening.finish();
      lobby();
      select('Desert Eagle');
      // From the title screen the menu closes first and then takes the mouse.
      if (!document.body.dataset.screen) captureMouse();
      return;
    }
    if (street) {
      Object.assign(g, { chapter: 'street', carKeys: true, mode: 'AWAKENING' });
      startStreet();
      // Wake just before the attack rather than from the start.
      select('Fists');
      opening.start(true);
      return;
    }
    opening.finish();
    settle(7);
    if (armed) select('Desert Eagle');
    if (fresh) waking.wake();
    else stand();
  }
  // Just inside the front doors, looking across the lobby.
  function lobby() {
    p.set(hotel.exit.x - 0.6, 0, hotel.exit.z);
    settle(1);
    // A moment to look round before anyone is on you.
    horde.evict((q) => Math.hypot(q.x - p.x, q.z - p.z) < 10);
    p.y = nav.floor(p.x, p.z);
    yaw = Math.PI / 2;
    pitch = -0.04;
    g.mode = 'ON_FOOT';
  }
  // On your feet in room 704, facing the door.
  function stand() {
    const at = hotel.home.spot(3.45, 2.55), look = hotel.home.spot(3.1, 0);
    p.copy(at);
    p.y = nav.floor(p.x, p.z);
    yaw = Math.atan2(p.x - look.x, p.z - look.z);
    pitch = -0.06;
    g.mode = 'ON_FOOT';
    if (ambushed) waking.done();
    captureMouse();
  }
  // Back to the street outside the hotel in good health, keeping what you carry.
  function respawn() {
    const indoors = g.chapter === 'hotel';
    clearStage();
    opening.finish();
    districtMap.storey();
    Object.assign(g, { hp: 100, hurt: 0, reload: 0, shake: 0, prompt: '', marker: 0, moving: false });
    demon.reset(false);
    if (g.test) return car.reset(), lobby(), captureMouse();
    if (indoors) {
      settle(7);
      if (!ambushed) g.mode = 'ON_FOOT';
      return stand();
    }
    g.mode = 'DRIVING';
    car.reset();
    startStreet();
  }
  // Move between the street (0) and a storey of the hotel. Each storey keeps its
  // own residents, and whoever was chasing you up the stairs keeps chasing.
  let chasers = [],
    chaseIn = 0;
  function settle(n, via = null) {
    const was = hotel.level;
    if (via) {
      for (const z of horde.pool)
        if (z.active && z.hp > 0 && z.alert && z.p.distanceTo(p) < 6.5 && chasers.length < 3) {
          chasers.push({ kind: z.kind });
          if (z.resident) z.resident.dead = true;
        }
      chaseIn = 1.5;
    } else {
      chasers = [];
      if (hotel.level !== n) hotel.go(n);
    }
    g.indoors = n > 0;
    if (!was !== !n) conceal(n > 0);
    horde.evict(() => true);
    if (!n) nav.deck = null;
    districtMap.storey();
    if (n) horde.lodge(p, hotel.residents);
    waking.corpse.visible = n === 7 && ambushed;
  }
  // Hide the city while you are indoors. Lamps stay in the scene graph so that
  // the light count, and with it every shader, is unchanged.
  const concealed = [];
  function conceal(on) {
    scene.userData.indoors = on;
    camera.far = on ? 70 : 920;
    camera.updateProjectionMatrix();
    if (!on) {
      for (const o of concealed) o.visible = true;
      concealed.length = 0;
      return;
    }
    const lamps = (o) => {
      let found = false;
      o.traverse((c) => (found ||= c.isLight));
      return found;
    };
    const cover = (o) => {
      if (!o.visible || o.isLight || o.isCamera) return;
      if (lamps(o)) return o.children.forEach(cover);
      o.visible = false;
      concealed.push(o);
    };
    city.forEach(cover);
  }
  function startStreet() {
    drift.clear();
    horde.reset();
    g.indoors = false;
    horde.start(foot() ? p : car.pos, huracan.used ? null : huracan.root.position);
  }
  const lighting = playerLighting(scene,camera,car);
  const { flashlight } = lighting;
  let glare = 1;
  function prepare() {
    const { visible } = shop.root;
    lighting.update(g.mode === 'PASSENGER' ? 'CUTSCENE' : g.mode, opening, visible, secrets.current?.torch ?? hotel.level > 0, p, foot());
    // Eyes adjust: the beam stops down for whoever stands right in front of it.
    let close = 5;
    const beside = (at) => {
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      if (d < close && dx * -Math.sin(yaw) + dz * -Math.cos(yaw) > d * 0.7) close = d;
    };
    for (const z of horde.pool) if (z.active) beside(z.p);
    if (nearby) beside(nearby.root.position);
    if (saviour.near(p)) beside(saviour.gina.root.position);
    if (g.boss?.state.mode === 'FIGHT') beside(lair(g.boss));
    glare += (clamp((close / 5) ** 1.5, 0.16, 1) - glare) * 0.12;
    flashlight.intensity *= glare;
    fire.update(time, camera, !!scene.userData.indoors);
    if (!scene.userData.indoors) districtMap.traffic.update(time, camera);
    world.motelLights(foot() ? p : car.pos, time);
    if (!shop.root.visible) horde.prepare();
  }
  // Schedule distant ambient sounds independently of the fixed physics timestep.
  let rainAt = 0,
    sirenAt = 6,
    thunderAt = 14;
  let yaw = 0,
    pitch = -0.08,
    vy = 0,
    height = 0,
    trans = 0,
    trigger = false,
    pendingShot = false,
    delay = 0,
    steps = 0,
    time = 0,
    door,
    kick = 0;
  const foot = () => g.mode === 'ON_FOOT' || g.mode === 'AIMING';
  const at = (x, z = 0) => new V(x, 0, z).applyQuaternion(car.root.quaternion).add(car.pos);
  // Long vehicles are boarded at the cab.
  const cab = () => (car.dims.l > 3 ? -car.dims.l * 0.6 : 0);
  const near = () => foot() && !scene.userData.indoors && p.distanceTo(at(-car.dims.w, cab())) <= 2.5;
  const view = new V(),
    birdEye = new V(),
    anchor = new V(),
    start = new V(),
    end = new V(),
    rot = new T.Quaternion(),
    endRot = new T.Quaternion(),
    caster = new T.Raycaster(),
    aim = new T.Vector2();
  let fov, finalFov;
  // Clear held fire and sights when menus or a lost pointer lock interrupt play.
  let letting = false;
  function release() {
    if (document.pointerLockElement === canvas) {
      letting = true;
      document.exitPointerLock();
    }
    trigger = pendingShot = false;
    lowerWeapon();
    zoom = 0;
    sights.rig.visible = false;
    body.visible = false;
  }
  function mount() {
    const exiting = g.mode === 'DRIVING';
    if (!exiting && !near()) return;
    if (!exiting && !g.carKeys) {
      say('Locked · You need the keys');
      sound.cue('locked');
      return;
    }
    const launch = exiting ? car.state.speed : 0;
    let out = at(-car.dims.w - 0.87, 0.19 + cab());
    if (exiting && nav.blocked(out.x, out.z)) {
      out = at(-car.dims.w - 0.54, 0.8 + cab());
      if (nav.blocked(out.x, out.z)) out = at(car.dims.w + 0.8, 0.19 + cab());
      if (nav.blocked(out.x, out.z)) return;
    }
    // Attach a hinge to the imported driver door while retaining its world transform.
    if (!door) {
      const mesh = car.root.getObjectByName('DriverDoor');
      if (mesh) {
        door = new T.Group();
        door.position.set(-0.88, 0.68, -0.73);
        mesh.parent.add(door);
        door.attach(mesh);
      }
    }
    drift.clear();
    release();
    keys.clear();
    g.reload = 0;
    g.moving = false;
    car.state.flare = 0;
    if (Math.abs(launch) <= 3) car.state.speed = 0;
    car.update(0, keys);
    vy = height = 0;
    // Save the current view as the starting pose for the entry or exit blend.
    trans = 0;
    start.copy(camera.position);
    rot.copy(camera.quaternion);
    fov = camera.fov;
    if (exiting) {
      view.copy(camera.position);
      yaw = car.state.yaw;
      pitch = -0.083;
      p.copy(out);
      end.copy(out);
      body.rotation.y = yaw;
      g.mode = 'EXITING_VEHICLE';
      if (Math.abs(launch) > 3) {
        tumble = Math.min(2.6, 0.8 + Math.abs(launch) * 0.055);
        ragdoll.launch(p, yaw, launch);
        g.mode = 'FALLING';
      }
      captureMouse();
    } else {
      end.copy(p);
      g.mode = 'ENTERING_VEHICLE';
      car.follow(0, true, s.fov);
      endRot.copy(camera.quaternion);
      finalFov = camera.fov;
      view.copy(camera.position);
    }
    sound('door', car.pos);
  }
  // Numbers for the weapon in hand, including whatever is bolted to it.
  const buildOf = (name) => {
    if (!builds.has(name)) builds.set(name, blank());
    return builds.get(name);
  };
  let sheet = figures('Fists');
  const refit = () => (sheet = figures(g.weapon, buildOf(g.weapon), { damage: s.damage, rpm: s.rpm }));
  const pistol = () => !!sheet.pistol;
  const capacity = (name = g.weapon) => (name === g.weapon ? sheet : figures(name, buildOf(name), { damage: s.damage, rpm: s.rpm })).mag;
  function reload() {
    if (!sheet.melee && !g.reload && g.mag < capacity() && g.reserve) {
      pendingShot = false;
      g.reload = sheet.reload;
    }
  }
  // --- Tap or hold: a tap shows more, a hold of most of a second commits. ----------
  const HOLD = 0.85;
  let holding = null, showing = null;
  function dropHold() {
    holding = showing = null;
    board.hold(0);
    board.stats(null);
  }
  function lift(k) {
    if (k !== 'KeyX' || !holding) return;
    const { t, tap } = holding;
    holding = null;
    board.hold(0);
    if (t < 0.32) tap?.();
  }
  function hold(dt) {
    if (showing && (g.mode !== 'ON_FOOT' && g.mode !== 'AIMING' || nearby !== showing)) dropHold();
    if (!holding) return;
    holding.t += dt;
    board.hold(clamp((holding.t - 0.12) / (HOLD - 0.12), 0, 1));
    if (holding.t < HOLD) return;
    const { full } = holding;
    holding = null;
    board.hold(0);
    full();
  }
  function command(k) {
    // A briefing holds everything else until it is answered.
    if (jobs.offer) {
      if (k === 'KeyX' && !holding) holding = { t: 0, tap: () => jobs.decline(), full: () => jobs.accept() };
      return;
    }
    if (g.mode === 'WAKING') {
      if (['Enter', 'Space'].includes(k)) waking.phase === 'rise' && stand();
      return;
    }
    if (g.mode === 'AMBUSH') {
      if ((k === 'KeyX' || k === 'Space') && waking.struggle()) {
        owned.add('Desert Eagle');
        select('Desert Eagle');
      }
      return;
    }
    if (g.mode === 'SCENE') {
      if (['Enter', 'Space', 'KeyX'].includes(k)) saviour.skip();
      return;
    }
    if (g.mode === 'CUTSCENE') {
      if (['Enter', 'Space', 'KeyX'].includes(k)) skipAct();
      return;
    }
    if (g.mode === 'PASSENGER') {
      if (k === 'KeyX') rider.grab();
      return;
    }
    if (k === 'KeyX') {
      if (g.mode === 'AWAKENING') {
        if (opening.grab()) {
          select('Desert Eagle');
          // Never sent into the street with an empty gun.
          if (g.mag + g.reserve < STARTER) [g.mag, g.reserve] = [STARTER, 0];
        }
        return;
      }
      if (doorway) return;
      if (foot() && interact()) return;
      if (g.mode === 'DRIVING' || foot()) mount();
      return;
    }
    if (g.mode === 'DEAD') {
      if (k === 'KeyR') restart(false);
      return;
    }
    if (g.mode === 'BOSS_INTRO') {
      if (['Enter', 'Space', 'KeyX'].includes(k)) demon.skip();
      return;
    }
    // The opening and the dealer temporarily assign context-specific button actions.
    if (g.mode === 'AWAKENING') {
      if (k === 'Enter') opening.skip();
      return;
    }
    if (!foot()) return;
    if (k === 'KeyH' && !g.reload && swing <= 0) {
      sights.inspect(g.weapon);
      return;
    }
    // Number keys follow the order in which weapons were collected.
    if (/^Digit[1-9]$/.test(k)) select([...owned][+k.slice(-1) - 1]);
    if (k === 'NextWeapon') cycle(1);
    if (k === 'PreviousWeapon') cycle(-1);
    if (k === 'KeyR') reload();
    if (k === 'Space' && height <= 0) vy = 5.3;
  }
  // Esc drops the pointer lock, which the browser reports here and not as a key.
  // Free look then waits for a fresh canvas gesture.
  let mouseReleased = false;
  function captureMouse() {
    mouseReleased = false;
    if (!document.pointerLockElement) canvas.requestPointerLock?.()?.catch(() => {});
  }
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) {
      mouseReleased = true;
      lowerWeapon();
      trigger = pendingShot = false;
      if (!letting && !document.body.dataset.screen && panel.hidden && (foot() || ['WAKING', 'AMBUSH', 'SCENE', 'CUTSCENE', 'PASSENGER', 'AWAKENING', 'BOSS_INTRO', 'CLIMBING', 'FALLING'].includes(g.mode))) g.pause?.();
      letting = false;
    } else if (
      (!foot() && !['WAKING', 'AMBUSH', 'SCENE', 'CUTSCENE', 'PASSENGER'].includes(g.mode) && g.mode !== 'AWAKENING' && g.mode !== 'BOSS_INTRO' && g.mode !== 'EXITING_VEHICLE' && g.mode !== 'FALLING') ||
      document.body.dataset.screen ||
      !panel.hidden
    )
      document.exitPointerLock();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (document.body.dataset.screen || !panel.hidden) return;
    if (foot() && !document.pointerLockElement) {
      canvas.setPointerCapture(e.pointerId);
      captureMouse();
    }
  });
  // Mouse events also fire for additional buttons during a captured drag.
  canvas.addEventListener('mousedown', (e) => {
    if (document.body.dataset.screen || !panel.hidden) return;
    if (g.mode === 'BOSS_INTRO') return demon.skip();
    if (g.mode === 'SCENE') return saviour.skip();
    if (g.mode === 'CUTSCENE') return skipAct();
    if (g.mode === 'PASSENGER') {
      captureMouse();
      if (e.button === 0 && rider.shoot()) {
        g.coins += 665;
        g.kills++;
        g.mark(2);
        secrets.discover('passenger');
      }
      return;
    }
    if (g.mode === 'WAKING' || g.mode === 'AMBUSH') {
      captureMouse();
      if (g.mode === 'AMBUSH' && e.button === 0 && waking.fire()) {
        g.mag--;
        g.coins += 150;
        g.kills++;
        g.mark(2);
        sound('eagle', p);
        fx.fire(viewGun ?? muzzle, true);
        fx.emit(waking.corpse.position.clone().setY(p.y + 1), 2);
      }
      return;
    }
    if (g.mode === 'AWAKENING') {
      captureMouse();
      if (e.button === 0) openingShot();
      return;
    }
    if (jobs.offer) return;
    // The second pistol uses the aim button for its own shot.
    if (foot() && g.weapon === 'Akimbo' && (e.button === 0 || e.button === 2)) {
      const hand = e.button === 0 ? 0 : 1;
      if (time >= dualReady[hand] && !g.reload && g.mag) {
        leftHand = hand === 0;
        dualReady[hand] = time + 0.3;
        sights.cancel();
        follow(0);
        shoot();
      }
      return;
    }
    if (e.button === 2) {
      if (foot() && !melee(g.weapon)) {
        sights.cancel();
        g.mode = 'AIMING';
        document.body.classList.add('sighting');
      }
    }
    if (e.button === 0 && foot()) {
      // Keep short clicks that begin and end between two rendered frames.
      leftHand = true;
      pendingShot = delay <= 0 && !g.reload;
      sights.cancel();
      trigger = !!sheet.auto || !!sheet.melee;
    }
  });
  addEventListener('mouseup', (e) => {
    if (!e.button) trigger = false;
    if (e.button === 2) {
      lowerWeapon();
    }
  });
  // One switch per notch. The pause absorbs trackpad and high-resolution wheel bursts.
  let wheelAt = 0;
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!foot() || document.body.dataset.screen || !panel.hidden || !e.deltaY) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelAt < 160) return;
      wheelAt = now;
      command(e.deltaY > 0 ? 'NextWeapon' : 'PreviousWeapon');
    },
    { passive: false },
  );
  addEventListener('blur', release);
  canvas.addEventListener('pointercancel', release);
  document.addEventListener('mousemove', (e) => {
    if (g.mode === 'AWAKENING' && !document.body.dataset.screen && panel.hidden) opening.look(e.movementX, e.movementY);
    if (
      !document.body.dataset.screen &&
      panel.hidden &&
      g.mode === 'DRIVING' &&
      e.buttons & 2 &&
      (keys.has('ShiftLeft'))
    )
      car.pan(e.movementX);
    if (!mouseReleased && foot() && !document.body.dataset.screen && panel.hidden && e.target === canvas) {
      const pace = s.sensitivity * (1 - zoom * 0.45);
      yaw -= e.movementX * 0.004 * pace;
      pitch = clamp(pitch - e.movementY * 0.003 * pace, -0.95, 0.85);
    }
  });
  // Keep the on-foot camera at eye height while interpolating the weapon between hip and sights.
  function follow(dt, mix = 1) {
    const aiming = g.mode === 'AIMING';
    q.setFromEuler(euler.set(pitch, yaw, 0, 'YXZ'));
    anchor.copy(p);
    zoom = clamp(zoom + (aiming ? 1 : -1) * dt * 5.5 * sheet.aim, 0, 1);
    const blend = smooth(zoom);
    anchor.y += 1.58;
    // Walking rolls the view a little; running jolts it with every footfall.
    const weight = s.bob * (1 - blend * 0.8),
      up = -Math.abs(Math.cos(stride)) * (0.026 * walkMix + 0.062 * runMix) + 0.02 * walkMix + 0.045 * runMix,
      across = Math.sin(stride) * (0.014 * walkMix + 0.034 * runMix);
    camera.position.copy(anchor);
    camera.position.y += up * weight + dip;
    camera.position.x += Math.cos(yaw) * across * weight;
    camera.position.z -= Math.sin(yaw) * across * weight;
    camera.quaternion.copy(q);
    camera.rotateZ(-Math.sin(stride) * (0.0035 * walkMix + 0.013 * runMix) * weight);
    camera.rotateX((Math.cos(stride * 2) * (0.0015 * walkMix + 0.0075 * runMix)) * weight);
    body.visible = false;
    viewGun = sights.pose(camera, {
      name: g.weapon, build: builds.get(g.weapon), kick, blend, dt,
      cycle: sheet.delay ? clamp(delay / sheet.delay, 0, 1) : 0,
      run: runMix, walk: walkMix * (g.moving ? 1 : 0.4), step: stride,
      reload: g.reload, reloadTime: sheet.reload || 1, swing: swing / swingTime, hand: leftHand ? 0 : 1, leftHand,
    });
    camera.fov = T.MathUtils.lerp(75 + 4 * runMix, sheet.zoom ?? 75, blend);
    if (mix < 1) {
      camera.position.lerp(start, 1 - mix);
      camera.quaternion.slerp(rot, 1 - mix);
      camera.fov = T.MathUtils.lerp(fov, 75, mix);
    }
    camera.updateProjectionMatrix();
  }
  const q = new T.Quaternion(),
    euler = new T.Euler(),
    tmp = new V(),
    localRay = new T.Ray(),
    inverse = new T.Matrix4(),
    carBounds = new T.Box3(new V(-1, 0, -2.3), new V(1, 1.23, 2.3));
  // Resolve one discharge against the world and the visible infected hit volumes.
  function shoot() {
    if (sheet.melee) return strike();
    delay = sheet.delay || 60 / s.rpm;
    pendingShot = false;
    if (!g.mag) {
      sound('click', p);
      delay = 0.38;
      return;
    }
    g.mag--;
    g.noise = sheet.noise;
    kick = sheet.kick;
    // Thrown by hand: no flash, no recoil, and nothing left in it afterwards.
    if (sheet.thrown) {
      sound('swing', p);
      sound.cue('whoosh');
      camera.updateMatrixWorld();
      caster.setFromCamera(aim.set(0, 0), camera);
      grenades.shoot(sights.muzzle(tmp, g.weapon), caster.ray.direction, { radius: sheet.blast, damage: sheet.damage, speed: 15 });
      if (!g.mag && !g.reserve) later(0.45, () => {
        if (g.weapon !== 'Grenade' || g.mag + g.reserve) return;
        select([...owned].filter((n) => n !== 'Grenade').at(-1));
        owned.delete('Grenade');
        ammo.delete('Grenade');
      });
      return;
    }
    const quiet = sheet.silent || buildOf(g.weapon).muzzle === 3;
    sound(quiet ? 'pop' : sheet.voice ?? (sheet.launcher ? 'launch' : g.weapon === 'Desert Eagle' ? 'eagle' : g.weapon), p);
    if (g.weapon === 'Pump Shotgun') sound.cue('pump');
    const source = g.weapon === 'Akimbo' && !leftHand ? sights.twin : viewGun;
    muzzle.userData.muzzle = sights.barrel(g.weapon);
    fx.fire(source, pistol(), sights.bore(g.weapon), sights.barrel(g.weapon), quiet ? 0.25 : 1);
    if (sheet.gravity) {
      camera.updateMatrixWorld();
      caster.setFromCamera(aim.set(0, 0), camera);
      well.shoot(sights.muzzle(tmp, g.weapon), caster.ray.direction.clone(), nav.distance(caster.ray, 60), sheet.damage);
      sound.cue('well');
      return;
    }
    if (sheet.launcher) {
      sights.turnDrum();
      camera.updateMatrixWorld();
      caster.setFromCamera(aim.set(0, 0), camera);
      grenades.shoot(sights.muzzle(tmp, g.weapon), caster.ray.direction, { radius: sheet.blast, damage: sheet.damage });
      pitch = Math.min(0.85, pitch + sheet.climb);
      return;
    }
    camera.updateMatrixWorld();
    const spread = ((g.mode === 'AIMING' ? 0.002 : 0.025 * sheet.hip) + (g.moving ? 0.024 * sheet.hip : 0) + runMix * 0.03) * sheet.spread;
    // A shell throws a pattern; everything else sends one round.
    for (let i = 0; i < (sheet.pellets ?? 1); i++) send(spread, i ? 0.075 : 0);
    pitch = Math.min(0.85, pitch + sheet.climb);
    yaw += (Math.random() - 0.5) * sheet.climb * 0.35;
  }
  function send(spread, fan) {
    const turn = Math.random() * 6.283, out = fan * Math.sqrt(Math.random());
    aim.set((Math.random() - 0.5) * spread + (Math.cos(turn) * out) / camera.aspect, (Math.random() - 0.5) * spread + Math.sin(turn) * out);
    caster.setFromCamera(aim, camera);
    caster.far = nav.distance(caster.ray, sheet.range ?? 125);
    // Reject shots which miss the vehicle before testing the detailed mesh.
    carBounds.min.set(-car.dims.w, 0, -car.dims.l);
    carBounds.max.set(car.dims.w, car.dims.h, car.dims.l);
    localRay.copy(caster.ray).applyMatrix4(inverse.copy(car.root.matrixWorld).invert());
    const hit = localRay.intersectsBox(carBounds)
      ? caster.intersectObject(car.root, true).find((h) => h.object.visible && !h.object.material.transparent)
      : null;
    horde.shoot(
      caster.ray,
      hit?.distance ?? caster.far,
      sheet.damage,
    );
  }
  // Swing now, land the blow when the weapon arrives.
  function strike() {
    pendingShot = false;
    delay = sheet.delay;
    swing = swingTime = Math.min(0.62, sheet.delay * 0.95);
    struck = false;
    if (g.weapon === 'Fists') leftHand = !leftHand;
    sound('swing', p);
  }
  function land() {
    struck = true;
    camera.updateMatrixWorld();
    caster.setFromCamera(aim.set(0, 0), camera);
    const reach = sheet.reach, hit = horde.shoot(caster.ray, nav.distance(caster.ray, reach + 0.35), sheet.damage, { knock: sheet.knock });
    // A swing that just misses the centre still catches what is in front of you.
    const before = g.kills;
    if (hit !== undefined) horde.cleave(p, yaw, reach, sheet.damage, sheet.knock, hit ? sheet.arc ?? 1 : 2, hit);
    if (hit || g.kills > before || hit === undefined || horde.pool.some((z) => z.active && z.state === 'STAGGERED' && z.p.distanceTo(p) < reach && z.timer > 0.25)) {
      sound(sheet.sound, p);
      g.shake = Math.max(g.shake, 0.05 * sheet.knock ** 0.5);
      g.hit = 0.16;
    }
    g.noise = Math.max(g.noise, 0.25);
  }
  // Splash damage: worst at the centre, and no kinder to you.
  function burst(at, { radius, damage }) {
    horde.blast(at, radius, damage);
    const foe = g.boss, reach = lair(foe).distanceTo(at) - 1.2;
    if (foe.state.mode === 'FIGHT' && reach < radius) foe.hurt(damage * (1 - Math.max(0, reach) / radius * 0.7), false);
    const mine = p.distanceTo(at);
    if (mine < radius * 0.7) g.damage(Math.round(55 * (1 - mine / (radius * 0.8))));
    g.shake = Math.max(g.shake, 0.55 * Math.max(0, 1 - mine / 26));
    g.noise = 3;
  }
  const strikes = (at) => horde.pool.some((z) => z.active && z.hp > 0 && Math.hypot(z.p.x - at.x, z.p.z - at.z) < 0.55 && at.y > z.p.y && at.y < z.p.y + 1.9) || (g.boss.state.mode === 'FIGHT' && Math.hypot(lair(g.boss).x - at.x, lair(g.boss).z - at.z) < 1.1 && at.y < 3.4 + lair(g.boss).y);
  const lair = (foe) => foe.at ?? foe.root.position;
  // Resolve relative movement before applying gravity, footsteps and reload timers.
  function walk(dt) {
    let x = +keys.has('KeyD') - keys.has('KeyA'),
      z = +keys.has('KeyS') - keys.has('KeyW'),
      aiming = g.mode === 'AIMING',
      fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    fast &&= z < 0;
    const speed = (aiming ? 1.65 : fast ? (g.indoors ? 5.4 : 6.6) : z < 0 ? 3.4 : 2.6) * sheet.pace;
    g.moving = !!(x || z);
    // Ease between standing, walking and running so the hands follow smoothly.
    const settleIn = 1 - Math.exp(-dt * 9),
      firing = trigger || delay > -0.12 || g.reload > 0 || swing > 0 || sights.inspecting || sights.busy;
    walkMix += ((g.moving && !fast ? 1 : 0) - walkMix) * settleIn;
    runMix += ((g.moving && fast && !firing ? 1 : 0) - runMix) * settleIn;
    if (g.moving && !height) stride = (stride + dt * (1.75 + speed * 1.42)) % (Math.PI * 40);
    dip *= Math.exp(-dt * 9);
    body.rotation.y = yaw;
    tmp
      .set(x, 0, z)
      .normalize()
      .applyQuaternion(body.quaternion)
      .multiplyScalar(speed * dt);
    // The shop and roof constrain movement to their own walkable floors.
    if (rooftop) {
      p.x = clamp(p.x + tmp.x, roof.x0, roof.x1);
      p.z = clamp(p.z + tmp.z, roof.z0, roof.z1);
    } else if (shop.root.visible) {
      shop.move(p, tmp.x, tmp.z);
    } else nav.move(p, tmp.x, tmp.z);
    vy -= 15 * dt;
    const falling = vy;
    height = Math.max(0, height + vy * dt);
    if (!height) {
      if (falling < -3) {
        dip = -0.075;
        sound(footing(true), p);
      }
      vy = 0;
    }
    p.y = height + (rooftop ? roof.top.y : nav.floor(p.x, p.z));
    if (g.moving && !height && (steps -= dt) <= 0) {
      steps = Math.PI / (1.75 + speed * 1.42);
      sound(footing(fast), p, 0.92 + Math.random() * 0.16);
    }
    // Reserve ammunition feeds a timed reload after the last shot.
    if (!g.mag && !g.reload) reload();
    if (g.reload > 0 && (g.reload -= dt) <= 0) {
      let a = Math.min(capacity() - g.mag, g.reserve);
      g.mag += a;
      g.reserve -= a;
      g.reload = 0;
    }
    kick *= Math.exp(-dt * 11);
    if (swing > 0) {
      swing = Math.max(0, swing - dt);
      if (!struck && swing < swingTime * 0.56) land();
    }
    follow(dt);
    if ((pendingShot || trigger) && delay <= 0 && !g.reload) shoot();
  }
  // Each floor sounds like what it is made of.
  function footing(fast) {
    const { current } = secrets;
    if (current) return current.step === 'tap_' ? (fast ? 'tapRun' : 'tap_') : current.step === 'pad' ? (fast ? 'padRun' : 'pad') : fast ? 'run' : 'step';
    if (hotel.level) {
      const soft = hotel.level > 1 && !hotel.well;
      return soft ? (fast ? 'padRun' : 'pad') : fast ? 'tapRun' : 'tap_';
    }
    if (shop.root.visible) return fast ? 'run' : 'pad';
    if (inPark(p.x, p.z) && Math.hypot(p.x - park.x, p.z - park.z) > 24 && Math.min(Math.abs(p.x - park.x), Math.abs(p.z - park.z)) > 5) return fast ? 'grassRun' : 'grass';
    return fast ? 'run' : 'step';
  }
  // Share a normalized timeline for entering and leaving through the driver door.
  function transition(dt) {
    trans = Math.min(1, trans + dt / 1.38);
    const exiting = g.mode === 'EXITING_VEHICLE',
      u = exiting ? trans : 1 - trans,
      m = smooth((u - 0.26) / 0.49);
    if (door) {
      const lift = Math.min(smooth(trans / 0.31), smooth((1 - trans) / 0.27));
      door.rotation.x = -lift * 1.23;
      door.rotation.y = -lift * 0.32;
    }
    body.visible = u > 0.29;
    body.rotation.y = car.state.yaw + Math.sin(m * Math.PI) * 1.3;
    p.lerpVectors(at(-0.46, 0.1 + cab()), end, m);
    p.y = nav.floor(p.x, p.z) - 0.43 * (1 - smooth(m * 2));
    player.play('walk', dt);
    const k = smooth(trans);
    if (exiting) follow(dt, k);
    else {
      camera.position.lerpVectors(start, view, k);
      camera.quaternion.slerpQuaternions(rot, endRot, k);
      camera.fov = T.MathUtils.lerp(fov, finalFov, k);
      camera.updateProjectionMatrix();
    }
    if (trans === 1) {
      g.mode = exiting ? 'ON_FOOT' : 'DRIVING';
      body.visible = false;
      sound('door', p);
      if (!exiting && g.chapter === 'street' && !g.test) rider.board();
      // The first time you sit in it, something is waiting for you to stop.
      if (!exiting && g.chapter === 'hotel') {
        g.chapter = 'street';
        g.mode = 'AWAKENING';
        g.message = 0;
        opening.start(true);
      }
    }
  }
  // Construct encounters once and keep their pickup state for the current run.
  const fire = flames(scene),
    hotel = await buildHotel(scene, world, nav);
  const inner = new Set(scene.children);
  const districtMap = await district(scene, make, world, nav, car, fire, hotel);
  const { shop, alex } = districtMap;
  // Side missions, who gives them, and where they lead.
  await breathe();
  const clock = daylight(),
    board = missionHUD(camera, roads),
    aid = ambulance(scene, world, nav, districtMap.site, districtMap.cast);
  districtMap.people.push(aid.nurse);
  const refuge = [[-168.4, 66], [-168.4, 52], [-163.6, 58], [-168.4, 40], [-166, 60]].find(([x, z]) => !nav.blocked(x, z, 0.5)) ?? [-166, 60];
  const mia = districtMap.site('mia', ...refuge, 'Give Mia the supplies');
  mia.root.visible = false;
  mia.root.rotation.y = refuge[0] < -166 ? -Math.PI / 2 : Math.PI / 2;
  mia.cast = districtMap.cast(mia.root, 'mia', 'wounded', 'talk');
  districtMap.people.push(mia.cast);
  const jobs = missionEngine({ g, supply }, {
    offer(m) {
      board.offer(m);
      if (!m) return;
      g.message = 0;
      trigger = pendingShot = false;
      lowerWeapon();
      sound.cue('cloth');
    },
    start(m) {
      kit.announce(m.title, m.objectives[0].text, 3);
      sound.cue('latch');
    },
    step(a) {
      say(a.mission.objectives[a.step].text);
      sound.cue('chime');
    },
    done(m) {
      board.outcome(true, m.title, m.rewards);
      sound.cue('jackpot');
    },
    fail(m, why) {
      board.outcome(false, m.title, why);
      sound.cue('dread');
      if (m.id === 'dead-on-arrival') {
        mia.root.visible = false;
        aid.parcel.visible = true;
      }
    },
  });
  Object.assign(jobs.missions['dead-on-arrival'].location, aid.at);
  jobs.waypoints.mia = mia.root.position;
  // What the hidden places and the surprises need from the rest of the game.
  const kit = {
    scene, world, nav, make, sound, fx, g, p, car, camera, horde,
    get demon() {
      return demon;
    },
    get owned() {
      return owned;
    },
    say, act: (name) => sights.act(name),
    later: (delay, run) => later(delay, run),
    acquire, supply,
    // Kept high on the screen, clear of the prompt.
    announce(...a) {
      demon.announce(...a);
      document.getElementById('banner').classList.add('high');
    },
    play: (scene) => startAct(scene),
    crossed: (t, dt, x) => t - dt < x && t >= x,
    stage: (...a) => lighting.stage(...a),
    face(y, x = pitch) {
      yaw = y;
      pitch = x;
    },
    reachFor(cam, target, k) {
      if (k > 0) sights.stretch(cam, target, k);
      else sights.rig.visible = false;
    },
    warp(at, size, strength, key = 'place') {
      (scene.userData.warps ??= new Map()).set(key, { at: at.clone(), size, strength });
    },
    go: (place, door) => travel(place, door),
    cross: (place, door) => (crossOver(place, door), fade()),
    cast: districtMap.cast,
    jobs,
    takeHuracan,
    // Out of the Exchange by the service stair, beside the marksman.
    toRoof: () => travel(null, null, () => {
      p.copy(roof.top);
      rooftop = g.aloft = true;
      yaw = Math.PI;
      pitch = -0.05;
      height = vy = 0;
    }),
    mark: (spot) => (g.beacon = spot),
  };
  await breathe();
  const secrets = hiddenPlaces(scene, kit, hotel);
  Object.assign(jobs.missions['cleanup-on-aisle-6'].location, { x: secrets.shopfront.at.x, z: secrets.shopfront.at.z });
  const won = () => ['DYING', 'GONE'].includes(demon.state.mode);
  const huracan = districtMap.sites.find((item) => item.name === 'Lamborghini');
  await breathe();
  const demon = (g.boss = await boss(scene, world, nav, sound, fx, g, car)),
    death = deathScene(camera, nav, horde, sound, canvas);
  await breathe();
  dressAlleys(scene, alleys, alleyHalf, [...districtMap.sites.map((item) => item.root.position), ...secrets.doors.map((d) => d.at)]);
  // Everything that belongs to the street, for hiding while you are indoors.
  const indoorsOnly = new Set([shop.root, alex.root, secrets.call, ...districtMap.estate.map((o) => o.item.root), ...districtMap.kits.map((o) => o.root)]);
  const city = [...streets, ...scene.children.filter((o) => !inner.has(o) && !indoorsOnly.has(o))];
  await breathe();
  const prizeGun = worldGun('Desert Eagle');
  const waking = awakening(scene, camera, hotel, make, sound, fx, sights, prizeGun),
    saviour = rescue(scene, camera, make, nav, sound),
    well = gravityGun(scene, horde, nav, sound, fx, g, kit.warp),
    drop = airdrop(scene, kit, roads);
  let ambushed = false,
    doorway = 0,
    passage = null;
  const roof = world.exchange,
    climbLength = roof.path.reduce((sum, q, i) => (i ? sum + q.distanceTo(roof.path[i - 1]) : 0), 0),
    birdSite = districtMap.sites.find((s) => s.kind === 'bird'),
    bird = birdSite.root.userData.bird;
  const ammo = new Map();
  const owned = new Set(['Fists']);
  const emptyKeys = new Set(),
    dualReady = [0, 0];
  await breathe();
  const ragdoll = ejection(nav),
    opening = await openingScene(scene, camera, car, world, fx, sound, g, canvas);
  const rider = passenger(scene, kit, opening);
  g.yaw = () => yaw;
  // --- Scripted scenes: a clock, a camera, and a soft hand back to the player.
  let act = null,
    actAt = 0,
    ease_ = 0;
  function startAct(scene_) {
    if (act) endAct(true);
    act = scene_;
    actAt = 0;
    ease_ = 0;
    trigger = pendingShot = false;
    lowerWeapon();
    zoom = 0;
    sights.cancel();
    sights.rig.visible = false;
    g.reload = 0;
    g.moving = false;
    g.prompt = '';
    g.mode = 'CUTSCENE';
    document.body.classList.add('cinema');
  }
  function skipAct() {
    if (act && actAt > 0.5 && !ease_) finishAct();
  }
  function finishAct() {
    start.copy(camera.position);
    rot.copy(camera.quaternion);
    fov = camera.fov;
    ease_ = 0.001;
    act.done?.();
    // Some endings hand over to something else entirely.
    if (g.mode !== 'CUTSCENE') endAct(true);
  }
  function endAct(quiet) {
    act = null;
    document.body.classList.remove('cinema');
    if (!quiet) g.mode = 'ON_FOOT';
  }
  function runAct(dt) {
    g.message = g.marker = 0;
    const mine = act;
    if (!ease_) {
      actAt += dt;
      mine.update(actAt, dt, camera);
      camera.updateProjectionMatrix();
      if (act === mine && actAt >= mine.length) finishAct();
      return;
    }
    ease_ += dt * 2.2;
    p.y = nav.floor(p.x, p.z);
    follow(dt, smooth(ease_));
    if (ease_ >= 1) endAct(false);
  }
  // Step through a hidden door: `place` going in, null coming out.
  const travel = (place, door, then) => through(null, 0, () => crossOver(place, door, then));
  function crossOver(place, door, then) {
      if (place) {
        if (door?.hotel) {
          settle(0);
          door.back = door.hotel;
        }
        horde.evict(() => true);
        well.reset();
        g.indoors = true;
        conceal(true);
        const first = !secrets.found.has(place);
        secrets.enter(place, door);
        if (place === 'exchange') kit.announce('Harbor Exchange', 'Vault below the board · Stairs to the roof', 2.6);
        else if (first && secrets.names[place]) kit.announce(secrets.names[place], 'Secret found', 2.6);
        if (place === 'bunker' && !huracan.used) later(2.8, () => {
          if (g.message > 1) return;
          say('Gold Huracán · Find its four wheels, and ask Sterling for the keys');
          g.message = 4;
        });
      } else {
        const back = secrets.leave() ?? door;
        well.reset();
        horde.evict(() => true);
        g.indoors = false;
        conceal(false);
        if (back?.hotel) {
          settle(back.hotel);
          p.copy(back.at);
          p.y = nav.floor(p.x, p.z);
          yaw = -Math.PI / 2;
          return;
        }
        if (back) {
          p.copy(back.at);
          if (back.place === 'depths') p.x += 1.2;
          p.y = nav.floor(p.x, p.z);
          yaw = back.yaw + Math.PI;
        }
        horde.refill(p);
        then?.();
      }
  }
  // Out of the bunker at the wheel, into the alley above it.
  function takeHuracan(color) {
    const back = secrets.leave();
    horde.evict(() => true);
    g.indoors = false;
    conceal(false);
    huracan.used = true;
    huracan.root.visible = false;
    // Your own styling stays; only the paint is the bunker's.
    const styled = car.builds.get('Lamborghini');
    if (styled) car.builds.set('Lamborghini', { ...styled, color });
    car.state.speed = car.state.steer = 0;
    car.state.yaw = car.root.rotation.y = 0;
    car.pos.set(166, 0, back.root.position.z);
    car.switchCar('Lamborghini', color);
    p.copy(car.pos);
    g.mode = 'DRIVING';
    release();
    body.visible = false;
    car.follow(0, true, s.fov);
    horde.refill(car.pos);
    kit.announce('Huracán', 'Solid gold', 3.2);
    fade();
  }
  const PULL = 1.7;
  let introPull = 0,
    tumble = 0,
    swing = 0,
    swingTime = 1,
    struck = true,
    stride = 0,
    walkMix = 0,
    runMix = 0,
    dip = 0,
    shopping = false,
    rooftop = false,
    climbDir = 1,
    climbDistance = 0;
  let nearby = null,
    birdFlight = 0,
    leftHand = true;
  function say(caption) {
    g.caption = caption;
    g.message = 2;
  }
  // Store magazine and reserve together so swapping weapons cannot create ammunition.
  function select(name) {
    if (!name || g.weapon === name) return;
    ammo.set(g.weapon, [g.mag, g.reserve]);
    if (!melee(g.weapon)) lastGun = g.weapon;
    trigger = pendingShot = false;
    kick = swing = 0;
    delay = 0.28;
    lowerWeapon();
    sights.cancel();
    sound.cue('cloth');
    g.weapon = name;
    refit();
    [g.mag, g.reserve] = ammo.get(name) ?? (sheet.melee ? [0, 0] : [capacity(), sheet.launcher ? 12 : capacity() * 4]);
    g.reload = 0;
  }
  let lastGun = 'Desert Eagle';
  // The first gun has one loose cylinder in it and nothing to spare.
  const STARTER = 6;
  // Rounds go to the gun in hand, or the last one you held.
  function supply(clips, loose = 0) {
    const name = !melee(g.weapon) ? g.weapon : owned.has(lastGun) ? lastGun : [...owned].find((n) => !melee(n));
    if (!name) return null;
    const cap = capacity(name), n = loose || (stats[name].launcher ? 3 : cap * clips);
    if (name === g.weapon) g.reserve += n;
    else {
      const rounds = ammo.get(name) ?? [cap, 0];
      ammo.set(name, [rounds[0], rounds[1] + n]);
    }
    return name + ' ammunition +' + n;
  }
  function acquire(name, extra = {}) {
    if (owned.has(name)) return melee(name) ? name + ' already carried' : supply(2);
    owned.add(name);
    if (extra.build) builds.set(name, extra.build);
    if (extra.rounds) ammo.set(name, extra.rounds);
    select(name);
    return name + ' found';
  }
  // Put something down. It lies where you stand, with its rounds and fittings.
  function discard(name) {
    if (name === 'Fists' || !owned.has(name)) return false;
    if (name === g.weapon) {
      const rest = [...owned].filter((n) => n !== name);
      select(rest.at(-1));
    }
    const rounds = ammo.get(name);
    owned.delete(name);
    ammo.delete(name);
    const at = tmp.set(-Math.sin(yaw) * 0.9, 0, -Math.cos(yaw) * 0.9).add(p);
    if (shop.root.visible || nav.blocked(at.x, at.z, 0.1)) at.copy(p);
    districtMap.drop(at, name, { rounds, build: builds.get(name) });
    builds.delete(name);
    sound.cue('thud');
    return true;
  }
  function discardGear(id) {
    if (id === 'med' && g.meds) g.meds--;
    else if (id === 'armor' && g.armor) g.armor = 0;
    else return false;
    districtMap.drop(tmp.set(-Math.sin(yaw) * 0.7, 0, -Math.cos(yaw) * 0.7).add(p), id);
    return true;
  }
  function heal() {
    if (!g.meds || g.hp === 100) return;
    g.meds--;
    g.hp = Math.min(100, g.hp + 40);
    sound.cue('hiss');
  }
  const gauge = (name) => figures(name, buildOf(name), { damage: s.damage, rpm: s.rpm });
  function cycle(step) {
    const guns = [...owned];
    select(guns[(guns.indexOf(g.weapon) + step + guns.length) % guns.length]);
  }
  // Take the money, hand it over, and have it in your hands when you turn away.
  // Returns why not, or null when the deal is done.
  function buy(name) {
    const { price = 0, thrown } = stats[name], again = owned.has(name) && !thrown;
    if (again && melee(name)) return 'You already have one';
    if (!again && g.coins < price) return 'Need ' + (price - g.coins).toLocaleString() + ' more coins';
    if (!again) g.coins -= price;
    shop.perform('offer');
    sound.cue('cloth');
    sound.cue('keys');
    if (again) {
      const rounds = capacity(name) * 2;
      if (name === g.weapon) g.reserve += rounds;
      else ammo.set(name, ((a) => [a[0], a[1] + rounds])(ammo.get(name) ?? [capacity(name), 0]));
    } else if (owned.has(name)) {
      if (name === g.weapon) g.reserve += 4;
      else ammo.set(name, ((a) => [a[0], a[1] + 4])(ammo.get(name) ?? [0, 0]));
    } else {
      if (thrown) ammo.set(name, [1, 3]);
      owned.add(name);
      select(name);
    }
    return null;
  }
  // The interaction prompt and the action use the same proximity selection.
  function refreshPrompt() {
    nearby = null;
    g.prompt = '';
    if (shop.root.visible) {
      if (p.distanceTo(shop.door) < 1.5) g.prompt = 'X · Leave shop';
      else if (p.distanceTo(shop.bench) < 1.5) g.prompt = 'X · Customise weapons';
      else if (atCounter()) g.prompt = 'X · See what he’s selling';
      return;
    }
    spotted = secrets.reach(p);
    if (spotted) return void (g.prompt = 'X · ' + spotted.text);
    // Roof interactions use the ladder edge and the marksman’s position.
    if (rooftop) {
      if (p.distanceTo(roof.marksman) < 2.4) g.prompt = 'X · Speak to marksman';
      else if (p.distanceTo(roof.top) < 1.7) g.prompt = 'X · Descend ladder';
      return;
    }
    let best = hotel.level ? 1.75 : 2.5;
    for (const item of districtMap.sites) {
      if (item.used || !item.root.visible || (hotel.level ? !hotel.shows(item) : item.floor)) continue;
      // Vehicles are reached from their bodywork rather than their centre.
      const d = item.root.position.distanceTo(p) - (item.reach || 0);
      // Nothing is taken through a wall or a shut door.
      if (d < best && !(hotel.level && nav.walled(p, item.root.position))) {
        best = d;
        nearby = item;
      }
    }
    if (nearby?.kind === 'vehicle') return void (g.prompt = nearby.title + '\nHold X · Buy     Tap X · Stats');
    if (nearby) return void (g.prompt = 'X · ' + nearby.title);
    if (hotel.level) {
      passage = hotel.reach(p);
      if (hotel.level === 1 && Math.hypot(p.x - hotel.exit.x, p.z - hotel.exit.z) < 1.7) g.prompt = 'X · Leave the hotel';
      else if (passage && passage.kind !== 'stair') g.prompt = passage.locked ? 'Locked' : passage.want ? 'X · Close door' : 'X · Open door';
    } else if (Math.hypot(p.x - hotel.street.x, p.z - hotel.street.z) < 2) g.prompt = 'X · Enter the hotel';
    else if (drop.target && Math.hypot(p.x - drop.target.x, p.z - drop.target.z) < 2.4) g.prompt = 'X · Open the airdrop';
    else if (saviour.near(p)) g.prompt = 'X · Talk to Gina';
    else if (near() && !g.carKeys) g.prompt = 'Locked · You need the keys';
  }
  let spotted = null;
  const atCounter = () => shop.root.visible && p.distanceTo(shop.counter) < 2.6 && p.z < 450.6;
  // Things that happen a moment after a gesture starts.
  let telling = false;
  const queue = [];
  const later = (delay, act) => queue.push({ delay, act });
  function enterShop(inside) {
    if (inside) for (const z of horde.pool) z.root.visible = false;
    shop.root.visible = inside;
    conceal(inside);
    for (const l of shop.lights) l.userData.off = !inside;
    nav.deck = inside ? { lo: 0, hi: 3.5 } : null;
  }
  // Doors open before you step through them: hand out, leaf round, then a cut.
  function through(leaf, wide, act) {
    if (doorway) return;
    doorway = 0.95;
    trigger = pendingShot = false;
    sights.act('door');
    sound.cue('creak');
    leaving = { leaf, wide, act };
    canvas.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 950 });
  }
  let leaving = null;
  function goThrough(dt) {
    if (!doorway) return;
    doorway = Math.max(0, doorway - dt);
    if (leaving?.leaf) leaving.leaf.rotation.y = leaving.wide * smooth(Math.min(1, (0.95 - doorway) / 0.7));
    if (doorway) return;
    const { leaf, act } = leaving;
    if (leaf) leaf.rotation.y = 0;
    leaving = null;
    act();
    fade();
  }
  // Transfer the parked chassis and clear its static footprint in the same step.
  function purchase(item) {
    if (g.coins < item.price) return say('Need ' + (item.price - g.coins).toLocaleString() + ' more coins');
    g.coins -= item.price;
    item.collider.disabled = true;
    car.state.speed = car.state.steer = 0;
    car.state.yaw = car.root.rotation.y = item.yaw || 0;
    car.switchCar(item.name, item.color);
    car.pos.copy(item.root.position);
    item.used = true;
    item.root.visible = false;
    g.mode = 'DRIVING';
    release();
    body.visible = false;
    car.follow(0, true, s.fov);
    sound('door', p);
    say(item.name);
  }
  // Route X according to the same interior, rooftop or street target shown by the HUD.
  function interact() {
    refreshPrompt();
    if (shop.root.visible) {
      if (p.distanceTo(shop.door) < 1.5)
        through(shop.pivot, -1.7, () => {
          enterShop(false);
          p.copy(districtMap.door.root.position);
          p.x -= 1.1;
          yaw = Math.PI / 2;
          shopping = false;
        });
      else if (p.distanceTo(shop.bench) < 1.5) g.openBench?.();
      else if (atCounter() && !shopping) {
        shopping = true;
        shop.perform('talk');
        sights.act('greet');
        say('Dealer · Take your time. They’re slow, mostly.');
        g.message = 1.4;
        later(1.1, () => {
          shopping = false;
          if (atCounter() && foot()) g.openStore?.();
        });
      }
      return true;
    }
    if (spotted) {
      spotted.act();
      return true;
    }
    if (secrets.current && !nearby) return true;
    if (hotel.level && !nearby) {
      if (hotel.level === 1 && Math.hypot(p.x - hotel.exit.x, p.z - hotel.exit.z) < 1.7) {
        through(null, 0, () => {
          settle(0);
          p.copy(hotel.street);
          p.y = nav.floor(p.x, p.z);
          yaw = -Math.PI / 2;
          startStreet();
        });
        return true;
      }
      const d = passage;
      if (!d) return true;
      if (d.locked) {
        sights.act('door');
        sound.cue('locked');
        return true;
      }
      if (d.kind === 'stair') return true;
      sights.act('door');
      sound.cue('creak');
      if (d === hotel.home.door && hotel.level === 7 && !ambushed) {
        trigger = pendingShot = false;
        later(0.5, () => {
          hotel.swing(d, true);
          g.mode = 'AMBUSH';
          g.prompt = '';
          waking.ambush();
        });
      } else later(0.3, () => {
        hotel.swing(d);
        if (d.want) horde.startle(d.p, p);
      });
      return true;
    }
    if (!hotel.level && !nearby && !rooftop) {
      if (Math.hypot(p.x - hotel.street.x, p.z - hotel.street.z) < 2) {
        through(null, 0, () => {
          p.set(hotel.exit.x - 0.6, 0, hotel.exit.z);
          settle(1);
          p.y = nav.floor(p.x, p.z);
          yaw = Math.PI / 2;
        });
        return true;
      }
      if (drop.target && Math.hypot(p.x - drop.target.x, p.z - drop.target.z) < 2.4) {
        drop.open();
        secrets.discover('airdrop');
        return true;
      }
      if (saviour.near(p)) {
        const free = won();
        say(free ? 'Gina · You did it. I can’t believe you did it.' : 'Gina · I’m staying right here. Please, finish it.');
        if (free && !g.thanked) {
          g.thanked = true;
          g.coins += 500;
        }
        sights.act('greet');
        return true;
      }
    }
    if (rooftop && p.distanceTo(roof.marksman) < 2.4) {
      const fresh = !owned.has('Sniper');
      sights.act(fresh ? 'receive' : 'greet');
      say(fresh ? 'Marksman · Take my rifle. Something sleeps in that park.' : 'Marksman · Aim for the third eye.');
      if (fresh)
        later(1.3, () => {
          owned.add('Sniper');
          select('Sniper');
        });
      return true;
    }
    if (rooftop && p.distanceTo(roof.top) >= 1.7) return true;
    if (rooftop || nearby?.kind === 'ladder') {
      if (nav.vehicle(roof.base.x, roof.base.z, 0.32)) {
        say('Vehicle blocking the ladder');
        return true;
      }
      trigger = pendingShot = false;
      height = vy = 0;
      climbDir = rooftop ? -1 : 1;
      climbDistance = rooftop ? climbLength : 0;
      p.copy(rooftop ? roof.top : roof.base);
      yaw = 0;
      pitch = rooftop ? -0.45 : 0.28;
      g.prompt = '';
      g.mode = 'CLIMBING';
      return true;
    }
    if (!nearby) return false;
    const item = nearby;
    if (item.kind === 'vehicle') {
      const open = showing === item;
      showing = item;
      board.stats({ ...catalog[item.name], name: item.name });
      holding = { t: 0, tap: () => open && dropHold(), full: () => (dropHold(), purchase(item)) };
      return true;
    }
    if (item.kind === 'nurse') {
      const state = jobs.status['dead-on-arrival'];
      aid.nurse.speaking = 3.5;
      sights.act('greet');
      if (state === 'active') say('Nurse · Go. She doesn’t have long.');
      else if (state === 'done') say('Nurse · She made it. Because of you.');
      else if (jobs.active) say('Nurse · Finish what you’re doing. Then come back.');
      else {
        say('Nurse · There’s a girl across the city. I can’t leave the others.');
        g.message = 1.6;
        later(1.5, () => foot() && jobs.propose('dead-on-arrival', () => {
          aid.nurse.perform('offer');
          sights.act('receive');
          later(1.1, () => (aid.parcel.visible = false));
          mia.used = false;
          mia.root.visible = true;
        }));
      }
      g.message = Math.max(g.message, 1.6);
      return true;
    }
    if (item.kind === 'mia') {
      mia.used = true;
      // She has them now, so the clock no longer matters.
      if (jobs.active) jobs.active.left = null;
      mia.cast.speaking = 6;
      mia.cast.perform('offer');
      sights.act('receive');
      say('Mia · You came. Nobody comes out here.');
      g.message = 2.6;
      later(1.5, () => jobs.advance('deliver'));
      return true;
    }
    if (item.kind === 'Kate' || item.kind === 'Shifu') {
      item.used = true;
      const kate = item.kind === 'Kate';
      item.cast.speaking = 5;
      item.cast.perform(kate ? 'offer' : 'bow');
      sights.act(kate ? 'receive' : 'greet');
      say(kate ? 'Kate · Take these 3,000 coins.' : 'Shifu · This blade is yours.');
      g.message = 3;
      later(kate ? 1.2 : 2.2, () => {
        if (kate) {
          g.coins += 3000;
          sound.cue('keys');
        } else {
          sights.act('receive');
          later(1.2, () => (owned.add('Katana'), select('Katana')));
        }
      });
      return true;
    }
    // Alex has minutes left, a box of rounds and the keys to the Audi.
    if (item.kind === 'Alex') {
      if (g.carKeys) {
        alex.cast.speaking = 3;
        say('Alex · Go on. Don’t look back.');
        return true;
      }
      if (telling) return true;
      telling = true;
      alex.cast.speaking = 13;
      const lines = ['Alex · Hey. You’re not one of them. Good.', 'Alex · It got me in the side. I’m not going to make it.', 'Alex · My Audi’s out front. Take the keys, and what’s left of my ammo.', 'Alex · You have to get out of this city. Promise me.'];
      lines.forEach((line, i) => later(i * 3.1, () => {
        say(line);
        g.message = 3;
      }));
      later(6.4, () => {
        alex.cast.perform('handover');
        sights.act('receive');
      });
      later(7.7, () => {
        g.carKeys = true;
        telling = false;
        sound.cue('keys');
        if (!owned.has('Desert Eagle')) owned.add('Desert Eagle');
        say(supply(1));
      });
      later(12.6, () => {
        say('Audi keys · Take the stairs down to the lobby');
        g.message = 4;
      });
      return true;
    }
    if (item.kind === 'mystery') {
      if (g.coins < 3000) { say('Need 3,000 coins'); return true; }
      if (item.reveal > 0) return true;
      item.reveal = 1;
      sound.cue('creak');
      sights.act('receive');
      const pool = ['Sniper', 'Akimbo', 'LMG'];
      const prize = pool[Math.floor(Math.random() * pool.length)];
      const duplicate = owned.has(prize);
      g.coins -= 3000;
      later(1.2, () => {
        owned.add(prize);
        select(prize);
        if (duplicate) g.reserve += capacity() * 3;
      });
      say('Mystery box · ' + prize + (duplicate ? ' + ammunition' : ''));
      return true;
    }
    // Entering the shop swaps the exterior for a bounded interior during the fade.
    if (item.kind === 'door') {
      through(item.root.userData.leaf, 1.75, () => {
        enterShop(true);
        p.set(450, 0, 453.4);
        yaw = 0;
        pitch = -0.03;
      });
      return true;
    }
    if (item.kind === 'med' && g.hp === 100) {
      if (g.meds >= 3) say('Health full · Carrying three medkits');
      else {
        g.meds++;
        item.used = true;
        item.root.visible = false;
        sights.act('take');
        say('Medkit stowed · I to open inventory');
        return true;
      }
    }
    if (item.kind === 'med' && g.hp < 100) {
      sights.act('heal');
      later(0.8, () => (g.hp = Math.min(100, g.hp + 40)));
      item.used = true;
      item.root.visible = false;
    }
    if (item.kind === 'armor') {
      sights.act('take');
      g.armor = 75;
      item.used = true;
      if (item.rifle && !owned.has('M4')) {
        owned.add('M4');
        select('M4');
        say('Body armor +75 · M4 found');
      } else {
        g.coins += 150;
        say('Body armor +75 · 150 coins');
      }
    }
    if (item.kind === 'cache') {
      item.used = true;
      item.root.visible = false;
      sights.act('take');
      if (item.loot === 'armor') {
        g.armor = 75;
        say('Body armor +75');
      } else if (item.loot === 'coins') {
        g.coins += item.coins;
        say('+' + item.coins + ' coins');
        sound.cue('keys');
      } else if (item.loot === 'ammo') {
        // The hotel has been picked clean: a round or two is all you ever find.
        say(supply(2, hotel.level ? 1 + Math.floor(Math.random() * 2) : 0) ?? 'Ammunition · No gun to load');
      }
      else {
        const { loot, rounds, build } = item;
        later(0.35, () => {
          say(acquire(loot, { rounds, build }));
          if (melee(loot) || loot === 'Grenade Launcher') say(loot + ' · H to inspect');
        });
      }
    }
    // Wait for the bird to clear the weapon before enabling the second interaction.
    if (item.kind === 'dual' && birdFlight > 2) return true;
    if (item.kind === 'bird') {
      birdFlight = 3.2;
      item.kind = 'dual';
      item.title = 'Take paired Desert Eagles';
      say('Parrot · Squawk!');
      sights.act('stroke');
      sound('parrot', p);
    } else if (item.kind === 'dual' || item.kind === 'loot') {
      const name = item.kind === 'dual' ? 'Akimbo' : item.title.slice(5);
      sights.act('take');
      later(0.35, () => say(acquire(name)));
      item.used = true;
      item.root.userData.drop.visible = false;
    }
    return true;
  }
  function fade() {
    canvas.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 650 });
  }
  // The cabin sequence owns the camera until the car pulls away.
  function awaken(dt) {
    p.copy(car.pos);
    const done = opening.update(dt, s.fov),
      { phase } = opening;
    g.prompt = phase === 'gun' ? 'X · Grab the gun' : phase === 'aim' ? 'Left click · Shoot' : '';
    fx.update(dt);
    // Hesitate and it gets in. You are dragged out beside the driver door.
    if (opening.lost) {
      opening.finish();
      car.breakWindow();
      yaw = car.state.yaw + 0.4;
      p.copy(at(-car.dims.w - 1.05, 0.35));
      die(true);
      return;
    }
    if (done) leaveCabin();
  }
  function openingShot() {
    if (!opening.shoot()) return;
    // The scripted shot costs nothing, so you drive off with all you had.
    g.coins += 150;
    g.kills++;
    g.mark(2);
    car.breakWindow();
  }
  // Drift out through the broken window and settle behind the car.
  function leaveCabin() {
    start.copy(camera.position);
    rot.copy(camera.quaternion);
    release();
    g.mode = 'DRIVING';
    g.prompt = '';
    introPull = PULL;
  }
  // Inherit velocity on ejection and dissipate momentum through ground contact.
  function fall(dt) {
    tumble -= dt;
    const head = ragdoll.step(dt);
    p.set(head.x, nav.floor(head.x, head.z), head.z);
    car.update(dt, emptyKeys);
    follow(dt);
    const weight = smooth(tumble / 0.55);
    camera.position.lerp(head, weight);
    camera.rotateZ(ragdoll.tilt() * weight);
    sights.rig.visible = false;
    if (tumble <= 0) {
      g.mode = 'ON_FOOT';
    }
  }
  // Fixed by the setting, or whatever the hour is.
  function sunlight(dt) {
    if (g.chapter === 'street' && s.day === 'Cycle') {
      const turn = clock.step(dt);
      if (turn && !g.indoors && (foot() || g.mode === 'DRIVING')) {
        if (turn === 'dawn') kit.announce('Dawn', 'They keep to the alleys and sidewalks', 3);
        else kit.announce('Nightfall', 'The streets are theirs again', 3);
      }
    }
    g.daylight = scene.userData.daylight = s.day === 'Day' ? 1 : s.day === 'Night' ? 0 : clock.level;
  }
  function update(dt) {
    time += dt;
    sunlight(dt);
    hold(dt);
    if (jobs.offer) {
      // Nothing moves while you read, except the person asking.
      g.prompt = '';
      g.moving = false;
      districtMap.stepVehicles(dt, camera.position);
      follow(dt);
      return;
    }
    jobs.update(dt);
    if (mia.used && mia.root.visible && !jobs.active && mia.root.position.distanceTo(camera.position) > 40) mia.root.visible = false;
    districtMap.stepVehicles(dt, camera.position);
    world.stepPoles(dt);
    world.fabric.step(dt, camera.position, s.wind);
    if (introPull > 0 && g.mode !== 'DRIVING') {
      introPull = 0;
      opening.finish();
    }
    for (let i = queue.length - 1; i >= 0; i--)
      if ((queue[i].delay -= dt) <= 0) queue.splice(i, 1)[0].act();
    grenades.update(dt, strikes, burst);
    well.update(dt, foot() ? camera.getWorldDirection(end) : null);
    if (!['WAKING', 'AMBUSH', 'DEAD'].includes(g.mode)) secrets.update(dt, time, camera);
    drop.tick(dt, foot() && !g.indoors && !rooftop && !doorway && !g.duel && g.chapter === 'street' && !jobs.active);
    saviour.live(dt, camera.position, won());
    if (g.mode === 'WAKING') {
      p.copy(hotel.home.spot(3.45, 2.55));
      p.y = nav.floor(p.x, p.z);
      scene.userData.target = p;
      hotel.update(dt, p);
      if (waking.update(dt, lighting.stage) === 'stand') stand();
      return;
    }
    if (g.mode === 'AMBUSH') {
      const end = waking.update(dt, lighting.stage);
      scene.userData.target = p;
      hotel.update(dt, p);
      fx.update(dt);
      for (const k of ['message', 'marker', 'shake']) g[k] = Math.max(0, g[k] - dt);
      g.prompt = waking.phase === 'pinned' ? 'X · Reach for the gun' : waking.phase === 'armed' ? 'Left click · Shoot' : '';
      if (end === 'dead') die(true);
      if (end === 'over') {
        ambushed = true;
        waking.done();
        [g.mag, g.reserve] = [STARTER, 0];
        p.copy(hotel.home.spot(3.3, 2.5));
        p.y = nav.floor(p.x, p.z);
        const e = new T.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
        yaw = e.y;
        pitch = e.x;
        g.mode = 'ON_FOOT';
        g.noise = 1;
        say('Find a way down · The lifts are dead');
        g.message = 4;
      }
      return;
    }
    if (g.mode === 'CUTSCENE') {
      goThrough(dt);
      if (act) runAct(dt);
      scene.userData.target = p;
      fx.update(dt);
      return;
    }
    if (g.mode === 'PASSENGER') {
      const end_ = rider.update(dt), { phase } = rider;
      g.message = 0;
      g.prompt = phase === 'gun' ? 'X · Grab the gun' : phase === 'aim' ? 'Left click · Shoot' : '';
      for (const k of ['marker', 'shake', 'hurt']) g[k] = Math.max(0, g[k] - dt);
      scene.userData.target = car.pos;
      p.copy(car.pos);
      fx.update(dt);
      if (!end_) return;
      rider.end();
      document.body.classList.remove('cinema');
      if (end_ === 'dead') {
        yaw = car.state.yaw - 0.4;
        p.copy(at(car.dims.w + 1.05, 0.35));
        car.state.speed = 0;
        die(true);
        return;
      }
      release();
      g.mode = 'DRIVING';
      car.follow(0, true, s.fov);
      say('+665 coins');
      return;
    }
    if (g.mode === 'SCENE') {
      g.message = g.marker = 0;
      g.prompt = '';
      scene.userData.target = p;
      fx.update(dt);
      if (saviour.update(dt, p, lighting.stage)) {
        document.body.classList.remove('cinema');
        g.mode = 'ON_FOOT';
        horde.lodge(p, saviour.pursuers, { follows: true });
      }
      return;
    }
    goThrough(dt);
    if (g.mode === 'DEAD') {
      for (const k of ['hit', 'noise', 'message', 'hurt', 'shake', 'marker']) g[k] = Math.max(0, g[k] - dt);
      scene.userData.target = p;
      if (Math.abs(car.state.speed) > 0.01) car.update(dt, emptyKeys);
      death.update(dt, lighting.stage);
      horde.mourn(dt, p);
      demon.update(dt, p, null, camera);
      fx.update(dt);
      return;
    }
    if (g.mode === 'BOSS_INTRO') {
      g.message = g.marker = 0;
      horde.mourn(dt, p);
      const u = demon.state.u,
        done = demon.cinema(dt, camera, p, (k) => {
          start.copy(camera.position);
          rot.copy(camera.quaternion);
          fov = camera.fov;
          follow(dt, k);
          p.y = nav.floor(p.x, p.z);
        });
      // Moonlight from behind the camera, warmed by the lamps as he rises.
      end.copy(demon.root.position).lerp(camera.position, 0.55);
      end.y = demon.root.position.y + 3.1;
      lighting.stage(end, 0xc9dcc2, u > 2.6 && u < 5 ? 11 : u < 9.2 ? 30 : 30 * Math.max(0, 9.9 - u), 11);
      fx.update(dt);
      if (done) {
        document.body.classList.remove('cinema');
        g.mode = 'ON_FOOT';
      }
      return;
    }
    const outdoors = foot() && !rooftop && !scene.userData.indoors;
    if (outdoors && !saviour.seen && demon.state.mode === 'SLEEP' && inPark(p.x, p.z, -1.5)) {
      trigger = pendingShot = false;
      lowerWeapon();
      zoom = 0;
      sights.rig.visible = false;
      g.reload = 0;
      g.moving = false;
      g.mode = 'SCENE';
      document.body.classList.add('cinema');
      saviour.begin(p, park);
      return;
    }
    if (outdoors && demon.wakes(p)) {
      trigger = pendingShot = false;
      lowerWeapon();
      zoom = 0;
      sights.rig.visible = false;
      g.reload = 0;
      g.moving = false;
      g.mode = 'BOSS_INTRO';
      document.body.classList.add('cinema');
      return;
    }
    if (g.mode === 'AWAKENING') {
      scene.userData.target = car.pos;
      awaken(dt);
      return;
    }
    if (g.mode === 'FALLING') {
      fall(dt);
      return;
    }
    // Player-only traversal bypasses street navigation until the ladder endpoint.
    if (g.mode === 'CLIMBING') {
      climbDistance = clamp(climbDistance + dt * 3.4 * climbDir, 0, climbLength);
      let rest = climbDistance;
      for (let i = 1; i < roof.path.length; i++) {
        const span = roof.path[i].distanceTo(roof.path[i - 1]);
        p.lerpVectors(roof.path[i - 1], roof.path[i], Math.min(1, rest / span));
        if ((rest -= span) <= 0) break;
      }
      if ((steps -= dt) <= 0) {
        steps = 0.38;
        sound('rung', p);
      }
      follow(dt);
      g.aloft = true;
      horde.update(dt, roof.base, false);
      if (climbDistance === climbLength || climbDistance === 0) {
        rooftop = g.aloft = climbDir > 0;
        pitch = -0.06;
        g.mode = 'ON_FOOT';
        refreshPrompt();
      }
      return;
    }
    if (foot()) refreshPrompt();
    else g.prompt = '';
    // Move the parrot clear of the dumpster before hiding the encounter model.
    if (birdFlight > 0) {
      birdFlight -= dt;
      const lift = 1 - birdFlight / 3.2;
      bird.root.position.y += dt * (1.2 + lift * 4);
      bird.root.position.z -= dt * (0.8 + lift * 9);
      bird.root.position.x += dt * Math.sin(lift * 5) * 2;
      if (birdFlight <= 0) bird.root.visible = false;
    }
    if (camera.position.distanceToSquared(birdSite.root.position) < 900)
      bird.update(dt, birdSite.root.userData.perch.worldToLocal(birdEye.copy(camera.position)), birdFlight);
    delay -= dt;
    for (const k of ['hit', 'noise', 'message', 'hurt', 'shake', 'marker']) g[k] = Math.max(0, g[k] - dt);
    if (g.mode === 'DRIVING') {
      const wasHit = car.state.hit,
        speed = Math.abs(car.state.speed),
        flare = car.state.flare;
      car.update(dt, keys);
      drift.update(dt, car.state, g, say);
      if (!wasHit && car.state.hit && speed > 3) sound('impact', car.pos);
      if (!flare && car.state.flare) sound('pop', car.pos);
      car.follow(dt, false, s.fov);
      if (introPull <= 0 && g.chapter === 'street' && !g.test && !jobs.active && rider.tick(dt)) {
        release();
        keys.clear();
        rider.begin();
        g.mode = 'PASSENGER';
        document.body.classList.add('cinema');
        return;
      }
      if (introPull > 0) {
        introPull = Math.max(0, introPull - dt);
        // The detailed cabin stays until the camera has cleared the window.
        if (introPull < PULL * 0.62) opening.finish();
        const k = 1 - smooth(introPull / PULL),
          u = 1 - k;
        const side = at(-1.5, 0.35).setY(car.pos.y + 1.22),
          wide = at(-2.5, 3.2).setY(car.pos.y + 1.9);
        camera.position
          .multiplyScalar(k * k * k)
          .addScaledVector(wide, 3 * k * k * u)
          .addScaledVector(side, 3 * k * u * u)
          .addScaledVector(start, u * u * u);
        camera.quaternion.slerp(rot, 1 - smooth(Math.min(1, k * 1.15)));
      }
    } else if (foot()) {
      if (Math.abs(car.state.speed) > 0.01) car.update(dt, emptyKeys);
      walk(dt);
    } else transition(dt);
    if (g.mode === 'DRIVING' && g.shake) camera.position.y += Math.sin(time * 117) * g.shake * 0.19;
    if (foot() && g.shake) camera.position.y += Math.sin(time * 83) * Math.min(0.6, g.shake) * 0.12;
    // Only the active outdoor player position feeds crowd perception and ambient audio.
    const target = foot() ? p : car.pos;
    if (shop.root.visible) shop.update(dt, camera.position, shopping);
    if (hotel.level) {
      const moved = hotel.update(dt, p);
      if (moved?.to) {
        settle(moved.to, moved);
        say(hotel.label());
      } else if (moved?.shut) sound('door', p);
      // Anything that was on your heels arrives a moment after you.
      if (chasers.length && hotel.level && (chaseIn -= dt) <= 0) {
        const side = Math.sign(p.z - world.hotel.z), at = { x: world.hotel.x + 6.6, z: world.hotel.z + side * 13.5 };
        if (Math.hypot(at.x - p.x, at.z - p.z) > 2.2) {
          horde.lodge(p, [{ ...at, ...chasers.pop() }], { follows: true });
          chaseIn = 1.1;
        }
        if (Math.hypot(at.x - p.x, at.z - p.z) > 13) chasers = [];
      }
    }
    // From the roof you can shoot down at the crowd gathering round the ladder.
    if (!shop.root.visible && g.mode !== 'DEAD') {
      horde.update(dt, rooftop ? roof.base : target, !foot());
      if (g.mode !== 'DEAD' && !hotel.level && !secrets.current) demon.update(dt, target, foot() && !rooftop, camera);
    }
    if (g.mode === 'DEAD') return;
    fx.update(dt);
    scene.userData.target = target;
    if (s.rain && time >= rainAt) {
      sound('rain', target);
      rainAt = time + 2.6;
    }
    if (time >= sirenAt) {
      sound('siren', world.beacon.position);
      sirenAt = time + 18;
    }
    if (s.storm && time >= thunderAt) {
      sound('thunder', target);
      thunderAt += 19;
    }
  }
  restart(true);
  return {
    g,
    prepare,
    stick(dx, dy) {
      if (g.mode === 'AWAKENING') opening.look(dx * 900, dy * 700);
      else if (foot()) {
        yaw -= dx * 2.7;
        pitch = clamp(pitch - dy * 2.2, -0.95, 0.85);
      } else if (g.mode === 'DRIVING' && keys.has('ShiftLeft')) car.pan(dx * 360);
    },
    huracan,
    jobs,
    clock,
    aid,
    mia,
    lift,
    buy,
    secrets,
    drop,
    rider,
    well,
    hotel,
    shop,
    owned,
    builds,
    ammo,
    select,
    discard,
    discardGear,
    heal,
    tell: say,
    onFoot: foot,
    gauge,
    buildOf,
    refit() {
      refit();
      g.mag = Math.min(g.mag, capacity());
    },
    // Carry order, as arranged in the inventory.
    arrange(names) {
      owned.clear();
      for (const n of names) owned.add(n);
    },
    saviour,
    waking,
    horde,
    sights,
    die,
    districtMap,
    // Behind the loading screen: draw each thing the opening minutes show, so
    // its shaders and textures are ready before you meet it.
    async warm(draw) {
      const rest = () => new Promise((done) => setTimeout(done));
      horde.stock({ medium: 5, slow: 5, fast: 3, woman: 3, police: 3, green: 2, scary: 2 });
      opening.finish();
      settle(0);
      p.copy(hotel.street);
      g.mode = 'ON_FOOT';
      startStreet();
      owned.add('Desert Eagle');
      select('Desert Eagle');
      const kinds = ['medium', 'slow', 'fast', 'woman', 'police', 'green', 'scary'], one = horde.pool.filter((z, i, all) => all.findIndex((o) => o.kind === z.kind) === i);
      follow(0, 1);
      one.forEach((z, i) => {
        z.root.visible = true;
        z.root.position.copy(p).add(tmp.set(-Math.sin(yaw) * 5 + (i - kinds.length / 2) * Math.cos(yaw), 0, -Math.cos(yaw) * 5 - (i - kinds.length / 2) * Math.sin(yaw)));
      });
      draw();
      await rest();
      opening.start(true);
      camera.position.copy(at(-0.37, 0.2)).y += 1.15;
      camera.quaternion.copy(car.root.quaternion);
      camera.updateMatrixWorld();
      draw();
      opening.finish();
      await rest();
      // The park gate and both alleys: the busiest corners of the city.
      for (const [x, z, turn] of [[world.park.x, world.park.z + 22, 0], [world.park.x + 26, world.park.z - 30, -1.2], [46, 74, 0], [-46, 74, 0.2], [226, -170, 1.2], [234, -8, 0.4], [230, 66, 0.9]]) {
        p.set(x, nav.floor(x, z), z);
        camera.position.set(x, p.y + 1.6, z);
        camera.rotation.set(0, turn, 0, 'YXZ');
        camera.updateMatrixWorld();
        scene.userData.target = p;
        draw();
        await rest();
      }
      g.mode = 'DRIVING';
      body.visible = false;
      car.follow(0, true, s.fov);
      draw();
      for (const z of one) z.root.visible = z.active;
      await rest();
      restart(true);
      // The room you wake in, bed to bathroom.
      const bed = hotel.home.spot(3, 5), { showroom } = hotel;
      // Then every bed, chair and lamp that other rooms might hold.
      showroom.visible = true;
      showroom.getWorldPosition(camera.position).add(tmp.set(3, 1.5, 14));
      camera.rotation.set(0, 0, 0);
      camera.updateMatrixWorld();
      draw();
      showroom.visible = false;
      for (const turn of [0, 1.6, 3.1]) {
        camera.position.set(bed.x, p.y + 1.5, bed.z);
        camera.rotation.set(-0.15, turn, 0, 'YXZ');
        camera.updateMatrixWorld();
        draw();
      }
    },
    settle,
    mystery: districtMap.mystery.root.position,
    gunshop: districtMap.door.root.position,
    startStreet,
    opening,
    command,
    update,
    release,
    restart,
    respawn,
    // Nothing follows the car under the shutter.
    clearBay() {
      horde.evict((q) => q.x > 5 && q.x < 45 && Math.abs(q.z + 180) < 13);
    },
    demon,
    captureMouse,
    draw(drawHud) {
      sound.engine(car.state, g.mode === 'DRIVING' && panel.hidden && !document.body.dataset.screen);
      drawHud(g.mode === 'DRIVING' ? car : { pos: p, state: { speed: 0, yaw } }, scene.userData.indoors ? null : jobs.target ?? g.beacon ?? g.destination);
      hud(g, horde.pool, near(), owned);
      const { market } = secrets.built;
      board.draw({ jobs, eye: g.mode === 'DRIVING' ? car.pos : p, outside: !scene.userData.indoors && (foot() || g.mode === 'DRIVING'), target: jobs.target ?? g.beacon ?? g.destination, counted: market?.count() ?? 0, left: market?.left ?? null });
    },
    // Expose current combat and enemy state for the map and browser gameplay checks.
    text() {
      return {
        ...g,
        boss: { mode: demon.state.mode, hp: demon.state.hp, act: demon.state.act, x: demon.root.position.x, z: demon.root.position.z },
        weapons: [...owned],
        yaw,
        pitch,
        huracanTarget: huracan.used ? null : { x: huracan.root.position.x, z: huracan.root.position.z },
        near: near(),
        view: foot() ? (zoom > 0.9 ? 'iron sights' : 'first person') : g.mode,
        zoom,
        fov: camera.fov,
        enemies: horde.pool
          .filter((z) => z.active)
          .map((z) => [z.p.x, z.p.z, z.hp, z.state, z.variant.name, z.p.y, z.room]),
        storey: hotel.level,
        place: secrets.name,
        secrets: [...secrets.found],
      };
    },
    sound,
  };
}
