// aircraft.js — the Dustline duster: a bright yellow crop-duster built from
// primitives (hopper, high wing, spray boom, spinning prop), and an arcade
// flight model that still punishes sloppy throttle and turn discipline:
// bank to turn, stall if you get slow, sink if you hang on the prop.

import * as THREE from 'three';

const YELLOW = 0xffc61a;
const RED = 0xd23c22;
const DARK = 0x27313c;

export class Aircraft {
  constructor(scene) {
    this.group = new THREE.Group();
    this.buildMesh();
    scene.add(this.group);
    this.reset();
  }

  buildMesh() {
    const paint = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.45, metalness: 0.08 });
    const trim = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.5, metalness: 0.05 });
    const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.35, metalness: 0.3 });

    // fuselage, nose toward -Z in local space (we yaw the group to heading)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 5.6, 12), paint);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0, 0.2);
    this.group.add(body);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 1.1, 12), trim);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0, -2.9);
    this.group.add(nose);
    // the signature chemical hopper ahead of the cockpit
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.95, 1.7), paint);
    hopper.position.set(0, 0.85, -0.9);
    this.group.add(hopper);
    // canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x9fd4ff, roughness: 0.08, metalness: 0.4 }));
    canopy.scale.set(0.85, 0.75, 1.5);
    canopy.position.set(0, 0.92, 0.75);
    this.group.add(canopy);
    // high wing with red tips, slight dihedral
    const wingGeo = new THREE.BoxGeometry(5.4, 0.16, 1.7);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, paint);
      wing.position.set(side * 2.72, 1.32, -0.55);
      wing.rotation.z = side * -0.055;
      this.group.add(wing);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 1.72), trim);
      tip.position.set(side * 5.55, 1.47, -0.55);
      tip.rotation.z = side * -0.055;
      this.group.add(tip);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a1a : 0x2aff5a }));
      light.position.set(side * 5.95, 1.47, -0.55);
      this.group.add(light);
      // wing struts
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), dark);
      strut.position.set(side * 1.9, 0.62, -0.55);
      strut.rotation.z = side * 0.5;
      this.group.add(strut);
    }
    // tail feathers
    const stab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.13, 1.05), paint);
    stab.position.set(0, 0.28, 3.15);
    this.group.add(stab);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.5, 1.15), trim);
    fin.position.set(0, 0.85, 3.15);
    this.group.add(fin);
    // propeller (spins with throttle)
    this.prop = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(0.34, 3.1, 0.07);
    const blade = new THREE.Mesh(bladeGeo, dark);
    this.prop.add(blade);
    const blade2 = new THREE.Mesh(bladeGeo, dark);
    blade2.rotation.z = Math.PI / 2;
    this.prop.add(blade2);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 10), trim);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.3;
    this.prop.add(spinner);
    this.prop.position.set(0, 0, -3.55);
    this.group.add(this.prop);
    // fixed gear with fat tundra tyres
    const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 12);
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.15, -1.25, -0.9);
      this.group.add(wheel);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), dark);
      leg.position.set(side * 0.85, -0.55, -0.9);
      leg.rotation.z = side * 0.42;
      this.group.add(leg);
    }
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 10), dark);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -0.75, 3.2);
    this.group.add(tailWheel);
    // spray boom under the trailing edge — the business end
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 9.6, 6), dark);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(0, -0.55, 0.65);
    this.group.add(boom);
    const nozzleGeo = new THREE.ConeGeometry(0.09, 0.3, 6);
    for (let i = -4; i <= 4; i++) {
      const nz = new THREE.Mesh(nozzleGeo, trim);
      nz.rotation.x = Math.PI;
      nz.position.set(i * 1.1, -0.72, 0.65);
      this.group.add(nz);
    }
  }

  reset() {
    this.pos = new THREE.Vector3(0, 1.6, 539);       // on the farm strip
    this.heading = -Math.PI / 2;                     // face +X, along the strip
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.onGround = true;
    this.stalled = false;
    this.propAngle = 0;
    this.syncMesh(0);
  }

  // input: {pitch: -1..1, roll: -1..1, throttleDelta: -1..1}
  update(dt, input) {
    this.throttle = THREE.MathUtils.clamp(this.throttle + input.throttleDelta * dt * 0.55, 0, 1);
    const targetRoll = input.roll * 1.05;
    const targetPitch = input.pitch * 0.5;
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 5.5);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 4.2);

    const maxSpeed = 74;
    const targetSpeed = this.throttle * maxSpeed;
    const accel = targetSpeed > this.speed ? 9.5 : 13;
    this.speed += THREE.MathUtils.clamp(targetSpeed - this.speed, -accel * dt, accel * dt);

    // turning: bank bites harder with speed, mushy when slow
    const turnAuthority = THREE.MathUtils.clamp(this.speed / 40, 0, 1);
    this.heading -= Math.sin(this.roll) * 0.85 * turnAuthority * dt;

    const stallSpeed = 21;
    this.stalled = !this.onGround && this.speed < stallSpeed;
    let effPitch = this.pitch;
    if (this.stalled) effPitch -= 0.38;              // nose drops away
    if (this.onGround && this.speed < stallSpeed) effPitch = Math.max(0, effPitch * 0.3);

    const fwd = new THREE.Vector3(
      -Math.sin(this.heading) * Math.cos(effPitch), 0,
      -Math.cos(this.heading) * Math.cos(effPitch));
    const climb = Math.sin(effPitch) * this.speed;
    // lift sag: at low speed the plane sinks even level
    const sag = this.onGround ? 0 : Math.max(0, (stallSpeed + 6 - this.speed)) * 0.16;

    this.pos.addScaledVector(fwd, this.speed * dt);
    this.pos.y += (climb - sag) * dt;
    if (this.onGround) {
      this.pos.y = 1.6;
      if (this.speed >= stallSpeed && this.pitch > 0.06) this.onGround = false; // rotate!
    }
    // world bounds: gentle push back toward the valley
    const lim = 1500;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -lim, lim);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -lim, lim);
    this.pos.y = Math.min(this.pos.y, 420);

    this.propAngle += dt * (4 + this.throttle * 55) * (this.speed > 2 || this.throttle > 0.05 ? 1 : 0.25);
    this.syncMesh(dt);
    return { stalled: this.stalled };
  }

  syncMesh() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, 0, 0);
    this.group.rotateY(this.heading);   // model nose is -Z; forward() agrees
    this.group.rotateX(this.pitch);
    this.group.rotateZ(-this.roll);
    this.prop.rotation.z = this.propAngle;
  }

  forward() {
    return new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
  }
}
