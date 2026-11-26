// main.js — DUSTLINE. One workday in a crop-duster: dust five fields to 92%
// before 18:00, nurse the tank, the fuel and the hull, and use the farm
// strip as your pit lane. Chase camera (C for cockpit), WebAudio sound,
// and ?shot= staging for the maker's screenshots.

import * as THREE from 'three';
import { World, FIELD_ACRES } from './world.js';
import { Aircraft } from './aircraft.js';
import { Spray } from './spray.js';
import { Hazards } from './hazards.js';
import { Hud } from './hud.js';
import { GameAudio } from './audio.js';
import { stageShot } from './shots.js';

const DAY_LENGTH = 300;         // seconds of flying per workday
const FIELDS_GOAL = 5;
const COMPLETE_AT = 0.92;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 7000);
camera.position.set(-24, 8, 545);

const world = new World(scene, 7);
const plane = new Aircraft(scene);
const spray = new Spray(scene, world);
const hazards = new Hazards(scene, 11);
const hud = new Hud();
const audio = new GameAudio();

const state = {
  mode: 'title',            // title | flying | done
  tank: 100, fuel: 100, hull: 100,
  score: 0, acres: 0, fieldsDone: 0, fieldsGoal: FIELDS_GOAL,
  dayTime: 0, spraying: false, target: null,
  camShot: null, cockpit: false, shake: 0, refilling: false, wasAirborne: false,
};

const keys = new Set();
let lastMsgAt = 0;

function pickTarget() {
  let best = null, bestD = Infinity;
  for (const f of world.fields) {
    if (f.complete) continue;
    const d = (f.cx - plane.pos.x) ** 2 + (f.cz - plane.pos.z) ** 2;
    if (d < bestD) { bestD = d; best = f; }
  }
  if (best !== state.target) {
    state.target = best;
    if (best && state.mode === 'flying') {
      hud.setMessage('Next up: ' + best.name + ' (' + best.crop + ') — get low and hold SPACE.');
    }
  }
}

function resetDay() {
  world.resetFields();
  plane.reset();
  state.tank = 100; state.fuel = 100; state.hull = 100;
  state.score = 0; state.acres = 0; state.fieldsDone = 0;
  state.dayTime = 0; state.spraying = false; state.camShot = null;
  state.target = null;
  pickTarget();
  hud.hideEnd();
}

function endDay(title, sub) {
  state.mode = 'done';
  state.score += Math.max(0, Math.round(state.hull)) * 2;
  hud.showEnd({
    title, sub,
    fieldsDone: state.fieldsDone, fieldsGoal: state.fieldsGoal,
    acres: state.acres, hull: state.hull, score: state.score,
  });
}

function startFlying() {
  if (state.mode === 'title') {
    audio.init();
    state.mode = 'flying';
    hud.showStart(false);
    hud.setMessage('Throttle up with SHIFT, lift off, and line up on ' +
      (state.target ? state.target.name : 'a field') + '.');
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Enter') startFlying();
  if (e.code === 'KeyR' && state.mode !== 'title') { resetDay(); state.mode = 'flying'; hud.showStart(false); }
  if (e.code === 'KeyC' && state.mode === 'flying') state.cockpit = !state.cockpit;
  if (e.code === 'KeyM') hud.setMessage(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => { audio.init(); startFlying(); });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function readInput() {
  const pitch = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) +
    (keys.has('ArrowDown') || keys.has('KeyS') ? -1 : 0);
  const roll = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) +
    (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0);
  let throttleDelta = 0;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
  return { pitch, roll, throttleDelta };
}

const camPos = new THREE.Vector3(-24, 8, 545);
let prevY = 1.6, prevVy = 0, orbitT = 0;

function step(dt, now) {
  orbitT += dt;
  if (state.frozen) {           // screenshot staging holds its pose
    world.update(dt, orbitT);
    if (state.camShot) {
      camera.position.copy(state.camShot.pos);
      camera.lookAt(state.camShot.look);
    }
    return;
  }
  world.update(dt, orbitT);
  if (state.mode === 'title') {
    // slow orbit around the parked duster behind the start card
    const a = orbitT * 0.12;
    camera.position.set(plane.pos.x + Math.sin(a) * 17, 5.5, plane.pos.z + Math.cos(a) * 17);
    camera.lookAt(plane.pos.x, 2.5, plane.pos.z);
    plane.propAngle += dt * 1.2;
    plane.syncMesh(0);
    return;
  }
  if (state.mode !== 'flying') return;

  state.dayTime += dt;
  if (state.dayTime >= DAY_LENGTH) {
    endDay(state.fieldsDone >= state.fieldsGoal ? 'ALL FIELDS DUSTED' : 'DAY DONE',
      state.fieldsDone >= state.fieldsGoal
        ? 'Every target field is done before sundown. The valley eats well this year.'
        : 'The light is gone. What is dusted is dusted.');
    return;
  }

  const input = readInput();
  if (state.fuel <= 0) input.throttleDelta = -10;   // dead engine
  const before = plane.pos.clone();
  const res = plane.update(dt, input);
  const vy = (plane.pos.y - prevY) / Math.max(dt, 0.001);
  prevY = plane.pos.y;

  // --- ground contact -------------------------------------------------
  if (!plane.onGround && plane.pos.y <= 1.6) {
    plane.pos.y = 1.6;
    if (vy < -9.5) {
      state.hull -= 16;
      state.shake = 0.9;
      audio.thud();
      hud.warn('HARD ARRIVAL', false, now);
      plane.speed *= 0.55;
    }
    plane.onGround = true;
  }
  if (plane.onGround) state.wasAirborne = false;
  else if (plane.pos.y > 4) state.wasAirborne = true;

  // --- spraying ---------------------------------------------------------
  const wantSpray = keys.has('Space') && state.tank > 0 && !plane.onGround;
  state.spraying = wantSpray;
  if (wantSpray) {
    spray.emit(plane, dt);
    state.tank = Math.max(0, state.tank - dt * 1.45);
    const hitField = spray.paint(plane);
    if (hitField && !hitField.complete && hitField.coverage >= COMPLETE_AT) {
      hitField.complete = true;
      state.fieldsDone++;
      state.score += 250;
      audio.chime();
      hud.setMessage(hitField.name + ' done! +' + '250 pts. ' +
        (state.fieldsGoal - state.fieldsDone) + ' to go.');
      if (state.fieldsDone >= state.fieldsGoal) {
        endDay('ALL FIELDS DUSTED', 'Five fields before sundown — top of the valley league.');
        return;
      }
      pickTarget();
    }
    if (plane.pos.y > 28 && state.mode === 'flying' && now - lastMsgAt > 6) {
      lastMsgAt = now;
      hud.setMessage('Too high — the spray is drifting off. Get under 90 feet.');
    }
  }
  if (keys.has('Space') && state.tank <= 0 && now - lastMsgAt > 4) {
    lastMsgAt = now;
    hud.setMessage('Tank dry. Roll the farm strip to refill.');
    hud.warn('TANK EMPTY', true, now, 0.9);
  }
  spray.update(dt);

  // --- fuel -------------------------------------------------------------
  state.fuel = Math.max(0, state.fuel - dt * (0.16 + plane.throttle * 0.34));
  if (state.fuel <= 0 && plane.onGround && plane.speed < 2 && !world.inStrip(plane.pos.x, plane.pos.z)) {
    endDay('OUT OF FUEL', 'Deadstick, down in the dirt, and a long walk back to the farm.');
    return;
  }

  // --- refill on the strip ----------------------------------------------
  const inStrip = world.inStrip(plane.pos.x, plane.pos.z);
  const canRefill = inStrip && plane.pos.y < 8 && plane.speed < 42;
  if (canRefill && (state.tank < 100 || state.fuel < 100)) {
    state.tank = Math.min(100, state.tank + dt * 26);
    state.fuel = Math.min(100, state.fuel + dt * 26);
    if (!state.refilling) hud.setMessage('Refilling on the strip…');
    state.refilling = true;
    if (state.tank >= 100 && state.fuel >= 100) { audio.refill(); hud.setMessage('Full tanks. Back to work!'); }
  } else state.refilling = false;

  // --- hazards ------------------------------------------------------------
  const hit = hazards.update(dt, orbitT, plane, world);
  if (hit === 'bird') {
    state.hull -= 12; state.shake = 0.8;
    plane.speed *= 0.92;
    audio.thud();
    hud.warn('BIRD STRIKE!', false, now);
  } else if (hit === 'windmill') {
    state.hull -= 25; state.shake = 1.2;
    const away = plane.pos.clone();
    plane.speed *= 0.45;
    plane.pos.y += 3;
    void away;
    audio.thud();
    hud.warn('WINDMILL!', false, now);
  }
  if (res.stalled) hud.warn('STALL', true, now, 0.5);
  if (state.hull <= 0) {
    state.hull = 0;
    endDay('WRECKED', 'The duster is in the dirt. The fields will have to wait for a new plane.');
    return;
  }

  // --- score ----------------------------------------------------------------
  let acres = 0;
  for (const f of world.fields) acres += f.coverage * FIELD_ACRES;
  state.acres = acres;
  state.score = Math.max(state.score, Math.round(acres * 10) + state.fieldsDone * 250);
  if (!state.target || state.target.complete) pickTarget();

  audio.update(plane.throttle, state.spraying);

  // --- camera -----------------------------------------------------------------
  state.shake = Math.max(0, state.shake - dt * 1.6);
  const shakeAmp = state.shake * 0.5;
  const sx = (Math.random() - 0.5) * shakeAmp, sy = (Math.random() - 0.5) * shakeAmp;
  if (state.camShot) {
    camera.position.copy(state.camShot.pos);
    camera.lookAt(state.camShot.look);
  } else if (state.cockpit) {
    const f = plane.forward();
    camera.position.copy(plane.pos).addScaledVector(f, 0.6).add(new THREE.Vector3(0, 1.15, 0));
    const look = camera.position.clone().addScaledVector(f, 80);
    look.y += plane.pitch * 30;
    camera.lookAt(look);
    plane.group.visible = false;
  } else {
    plane.group.visible = true;
    const f = plane.forward();
    const side = new THREE.Vector3(-f.z, 0, f.x);
    const desired = plane.pos.clone().addScaledVector(f, -13.5)
      .addScaledVector(side, plane.roll * 2.2).add(new THREE.Vector3(0, 4.6, 0));
    camPos.lerp(desired, 1 - Math.exp(-dt * 4.2));
    camera.position.copy(camPos).add(new THREE.Vector3(sx, sy, 0));
    const look = plane.pos.clone().addScaledVector(f, 24).add(new THREE.Vector3(0, 1.2, 0));
    camera.lookAt(look);
  }

  void before; void prevVy;
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = clock.elapsedTime;
  step(dt, now);
  hud.update({
    altitude: plane.pos.y, speed: plane.speed, heading: plane.heading,
    dayFraction: Math.min(1, state.dayTime / DAY_LENGTH),
    target: state.target, tank: state.tank, fuel: state.fuel, hull: state.hull,
    score: state.score, acres: state.acres,
    fieldsDone: state.fieldsDone, fieldsGoal: state.fieldsGoal,
  }, now);
  renderer.render(scene, camera);
}

pickTarget();
hud.update({
  altitude: 0, speed: 0, heading: plane.heading, dayFraction: 0,
  target: state.target, tank: 100, fuel: 100, hull: 100,
  score: 0, acres: 0, fieldsDone: 0, fieldsGoal: FIELDS_GOAL,
}, 0);

// screenshot staging: ?shot=cover|swath|strip|birds
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  hud.showStart(false);
  stageShot(shotName, { world, plane, spray, hazards, hud, state });
  state.mode = 'flying';
  state.frozen = true;
  // freeze the posed moment: step the world a few frames so particles
  // settle and the bird flocks take their staged positions
  for (let i = 0; i < 12; i++) {
    world.update(1 / 30, i / 30);
    spray.update(1 / 30);
    hazards.update(0, i / 30, plane, world);
  }
  renderer.render(scene, camera);
}
frame();
