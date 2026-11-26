// hazards.js — what ends a dust pilot's day early: bird flocks crossing the
// spray lines and the valley's windmill towers. Birds are little two-wing
// flappers on straight ferry routes; a strike costs hull and scatters them.

import * as THREE from 'three';
import { mulberry32 } from './world.js';

class Bird {
  constructor(mat) {
    this.group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.6, 6), mat);
    body.rotation.x = -Math.PI / 2;
    this.group.add(body);
    const wingGeo = new THREE.BoxGeometry(2.3, 0.06, 0.62);
    this.wingL = new THREE.Mesh(wingGeo, mat);
    this.wingL.position.x = -1.15;
    this.wingR = new THREE.Mesh(wingGeo, mat);
    this.wingR.position.x = 1.15;
    const pivotL = new THREE.Group(); pivotL.add(this.wingL);
    const pivotR = new THREE.Group(); pivotR.add(this.wingR);
    this.pivotL = pivotL; this.pivotR = pivotR;
    this.group.add(pivotL); this.group.add(pivotR);
    this.phase = Math.random() * Math.PI * 2;
  }
  flap(t) {
    const a = Math.sin(t * 9 + this.phase) * 0.75;
    this.pivotL.rotation.z = a;
    this.pivotR.rotation.z = -a;
  }
}

export class Hazards {
  constructor(scene, seed = 11) {
    this.rand = mulberry32(seed);
    this.flocks = [];
    const mat = new THREE.MeshLambertMaterial({ color: 0x37424e });
    const routes = [
      { from: new THREE.Vector3(-900, 34, -260), to: new THREE.Vector3(900, 40, -140), speed: 16 },
      { from: new THREE.Vector3(700, 27, 300), to: new THREE.Vector3(-800, 33, 180), speed: 13 },
      { from: new THREE.Vector3(-500, 44, 700), to: new THREE.Vector3(600, 38, -700), speed: 18 },
    ];
    for (const r of routes) {
      const birds = [];
      const flock = { ...r, t: this.rand() * 0.7, birds, scatter: 0 };
      for (let i = 0; i < 7; i++) {
        const b = new Bird(mat);
        b.offset = new THREE.Vector3(
          (this.rand() - 0.5) * 16, (this.rand() - 0.5) * 4, (this.rand() - 0.5) * 16);
        scene.add(b.group);
        birds.push(b);
      }
      this.flocks.push(flock);
    }
    this.hitCooldown = 0;
  }

  // Returns 'bird' | 'windmill' | null for a fresh collision this frame.
  update(dt, t, plane, world) {
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    let hit = null;
    for (const f of this.flocks) {
      f.t += dt * f.speed / f.from.distanceTo(f.to);
      if (f.t > 1) f.t = 0;
      const centre = f.from.clone().lerp(f.to, f.t);
      const dir = f.to.clone().sub(f.from).normalize();
      if (f.scatter > 0) f.scatter -= dt;
      for (const b of f.birds) {
        const off = b.offset.clone();
        if (f.scatter > 0) off.y += 6 * f.scatter;
        b.group.position.copy(centre).add(off);
        b.group.rotation.y = Math.atan2(-dir.x, -dir.z) + Math.PI;
        b.flap(t);
        if (!hit && this.hitCooldown <= 0 && plane.pos.distanceTo(b.group.position) < 4.2) {
          hit = 'bird';
          f.scatter = 1.6;
          this.hitCooldown = 1.2;
        }
      }
    }
    if (!hit && this.hitCooldown <= 0) {
      for (const w of world.windmills) {
        const dx = plane.pos.x - w.x, dz = plane.pos.z - w.z;
        if (dx * dx + dz * dz < w.radius * w.radius && plane.pos.y < w.height) {
          hit = 'windmill';
          this.hitCooldown = 1.2;
        }
      }
    }
    return hit;
  }

  // Place one flock dead ahead of a point — screenshot staging helper.
  stageFlock(index, centre, headingDeg) {
    const f = this.flocks[index % this.flocks.length];
    const dir = new THREE.Vector3(Math.sin(headingDeg), 0, Math.cos(headingDeg));
    f.from.copy(centre).addScaledVector(dir, -60);
    f.to.copy(centre).addScaledVector(dir, 60);
    f.t = 0.5;
    return f;
  }
}
