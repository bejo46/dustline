// spray.js — the spray system: a pooled particle curtain under the boom and
// the coverage bookkeeping that turns low passes into painted fields.
// Spray only "sticks" below 28 m; above that it drifts off and is wasted,
// which is what makes the low pass a skill.

import * as THREE from 'three';
import { FIELD_SIZE, GRID_CELLS } from './world.js';

const MAX_PARTICLES = 900;
const STICK_ALTITUDE = 28;      // metres above ground
const SWATH_HALF = 7;           // half the boom width, metres

export class Spray {
  constructor(scene, world) {
    this.world = world;
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    // soft round sprite, drawn on a canvas: square points read as glitch,
    // a radial-gradient puff reads as drifting chemical mist
    const puff = document.createElement('canvas');
    puff.width = puff.height = 64;
    const pctx = puff.getContext('2d');
    const grad = pctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, 64, 64);
    const mat = new THREE.PointsMaterial({
      color: 0xf4fbff, size: 5.2, transparent: true, opacity: 0.6,
      depthWrite: false, sizeAttenuation: true,
      map: new THREE.CanvasTexture(puff),
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -50;
    this.active = false;
  }

  // Emit one frame's worth of spray from the boom line behind the aircraft.
  emit(plane, dt) {
    const back = plane.forward().multiplyScalar(-1);
    const side = new THREE.Vector3(-back.z, 0, back.x);
    const rate = 540 * dt;
    this.emitAcc = (this.emitAcc || 0) + rate;
    while (this.emitAcc >= 1) {
      this.emitAcc -= 1;
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      const along = (Math.random() * 2 - 1) * 4.6;
      const p = plane.pos.clone()
        .addScaledVector(back, 1.1)
        .addScaledVector(side, along);
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y - 0.7;
      this.positions[i * 3 + 2] = p.z;
      this.velocities[i * 3] = back.x * plane.speed * 0.35 + (Math.random() - 0.5) * 1.6;
      this.velocities[i * 3 + 1] = -4.6 - Math.random() * 2.4;
      this.velocities[i * 3 + 2] = back.z * plane.speed * 0.35 + (Math.random() - 0.5) * 1.6;
      this.life[i] = 1.7;
    }
  }

  update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      if (this.positions[i * 3 + 1] < 0.3 || this.life[i] <= 0) {
        this.life[i] = 0;
        this.positions[i * 3 + 1] = -50;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  // Mark coverage where the boom passes over a field. Returns the field hit.
  paint(plane) {
    if (plane.pos.y > STICK_ALTITUDE) return null;
    const f = this.world.fieldAt(plane.pos.x, plane.pos.z);
    if (!f) return null;
    const cell = FIELD_SIZE / GRID_CELLS;
    // sample three points across the boom so a pass paints a swath, not a line
    const side = new THREE.Vector3(Math.cos(plane.heading), 0, -Math.sin(plane.heading));
    for (const off of [-SWATH_HALF, 0, SWATH_HALF]) {
      const x = plane.pos.x + side.x * off;
      const z = plane.pos.z + side.z * off;
      if (this.world.fieldAt(x, z) !== f) continue;
      const cx = Math.floor((x - (f.cx - FIELD_SIZE / 2)) / cell);
      const cz = Math.floor((z - (f.cz - FIELD_SIZE / 2)) / cell);
      if (cx < 0 || cz < 0 || cx >= GRID_CELLS || cz >= GRID_CELLS) continue;
      const idx = cz * GRID_CELLS + cx;
      if (!f.grid[idx]) {
        f.grid[idx] = 1;
        f.coveredCells++;
        this.paintCell(f, cx, cz);
      }
    }
    f.coverage = f.coveredCells / (GRID_CELLS * GRID_CELLS);
    return f;
  }

  paintCell(f, cx, cz) {
    // canvas is 200 px for 200 m: one cell is 10 px
    const px = cx * 10, pz = cz * 10;
    f.ctx.fillStyle = 'rgba(246, 255, 214, 0.55)';
    f.ctx.fillRect(px, pz, 10, 10);
    f.ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    f.ctx.fillRect(px, pz, 10, 3);
    f.tex.needsUpdate = true;
  }

  // Used by the screenshot stager: pre-paint a believable partial job.
  prepaint(f, fraction, rand) {
    const total = GRID_CELLS * GRID_CELLS;
    const target = Math.floor(total * fraction);
    let painted = 0;
    // paint in swath rows, like real passes
    for (let row = 0; row < GRID_CELLS && painted < target; row += 2) {
      for (let col = 0; col < GRID_CELLS && painted < target; col++) {
        const idx = row * GRID_CELLS + col;
        if (!f.grid[idx]) {
          f.grid[idx] = 1; f.coveredCells++; painted++;
          this.paintCell(f, col, row);
        }
      }
    }
    void rand;
    f.coverage = f.coveredCells / total;
  }
}
