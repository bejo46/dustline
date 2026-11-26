// shots.js — deterministic staging for the maker's screenshots. The game
// reads ?shot=<name> and poses a real mid-game moment: plane placed, fields
// pre-painted with honest swath rows, HUD showing a live sortie. Nothing is
// composited; the renderer draws exactly what a player would see.

import * as THREE from 'three';

function fillTrail(G, seconds) {
  // walk the plane forward while spraying so a real particle trail forms
  const step = 1 / 30;
  for (let t = 0; t < seconds; t += step) {
    G.plane.pos.addScaledVector(G.plane.forward(), G.plane.speed * step);
    G.spray.emit(G.plane, step);
    G.spray.update(step);
  }
  G.plane.syncMesh(0);
}

function chaseCam(G, back, up, side) {
  const f = G.plane.forward();
  const s = new THREE.Vector3(-f.z, 0, f.x);
  const pos = G.plane.pos.clone().addScaledVector(f, -back)
    .addScaledVector(s, side).add(new THREE.Vector3(0, up, 0));
  const look = G.plane.pos.clone().addScaledVector(f, 26).add(new THREE.Vector3(0, 1, 0));
  G.state.camShot = { pos, look };
}

function baseState(G) {
  G.state.mode = 'flying';
  G.hud.showStart(false);
  G.state.dayTime = 96;               // 09:12 on the workday clock
  G.state.tank = 64; G.state.fuel = 78; G.state.hull = 100;
}

export function stageShot(name, G) {
  const { world, plane, spray } = G;
  baseState(G);
  if (name === 'strip') {
    // final approach down the farm strip, tanks low, barn and silo ahead
    plane.pos.set(-168, 15, 539);
    plane.heading = -Math.PI / 2;
    plane.pitch = -0.06; plane.roll = 0.03;
    plane.speed = 34; plane.throttle = 0.42; plane.onGround = false;
    plane.syncMesh(0);
    G.state.tank = 16; G.state.fuel = 21;
    G.state.target = world.fields[10];
    G.hud.setMessage('Tanks low — roll the farm strip to refill.');
    chaseCam(G, 15, 5.5, -4);
    return;
  }
  if (name === 'birds') {
    // a flock ferrying straight across the spray line, windmill below
    const f = world.fields[15];
    spray.prepaint(f, 0.47);
    G.state.target = f;
    plane.pos.set(250, 30, 250);
    plane.heading = -2.36; plane.pitch = 0.02; plane.roll = 0.14;
    plane.speed = 41; plane.throttle = 0.6; plane.onGround = false;
    plane.syncMesh(0);
    G.state.hull = 88;
    G.hazards.stageFlock(0, plane.pos.clone().addScaledVector(plane.forward(), 34).add(new THREE.Vector3(0, 2, 0)), -0.7);
    G.hud.warn('BIRD STRIKE!', false, 0, 9999);
    G.hud.setMessage('Flock on the spray line — hull took a knock.');
    chaseCam(G, 14, 4.6, 4.5);
    return;
  }
  if (name === 'swath') {
    // front-quarter pass: painted swath rows behind, fresh spray under the boom
    const f = world.fields[9];
    spray.prepaint(f, 0.4);
    G.state.target = f;
    plane.pos.set(f.cx - 62, 15, f.cz + 66);
    plane.heading = 0.5; plane.pitch = -0.02; plane.roll = 0.1;
    plane.speed = 37; plane.throttle = 0.55; plane.onGround = false;
    G.state.spraying = true;
    fillTrail(G, 1.5);
    const fwd = plane.forward();
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const pos = plane.pos.clone().addScaledVector(fwd, 17)
      .addScaledVector(side, 13).add(new THREE.Vector3(0, 4.5, 0));
    G.state.camShot = { pos, look: plane.pos.clone().add(new THREE.Vector3(0, 0.5, 0)) };
    G.hud.setMessage('Swath by swath — keep the boom under 90 feet.');
    return;
  }
  // default: 'cover' — the money shot. Low over a gold wheat field, spray on,
  // patchwork rolling away to the horizon.
  const f = world.fields[6];
  spray.prepaint(f, 0.55);
  G.state.target = f;
  plane.pos.set(f.cx + 26, 14, f.cz + 118);
  plane.heading = 0.38; plane.pitch = -0.03; plane.roll = 0.13;
  plane.speed = 39; plane.throttle = 0.58; plane.onGround = false;
  G.state.spraying = true;
  fillTrail(G, 1.25);
  // side-tracking shot, the classic duster photo: profile across the frame,
  // spray streaming out behind the boom in one long white ribbon
  const fwd = plane.forward();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const pos = plane.pos.clone().addScaledVector(side, 16.5)
    .addScaledVector(fwd, 5).add(new THREE.Vector3(0, 2.1, 0));
  const look = plane.pos.clone().addScaledVector(fwd, -3).add(new THREE.Vector3(0, 0.4, 0));
  G.state.camShot = { pos, look };
  G.hud.setMessage('Field 7 wheat — hold her low and steady.');
}
