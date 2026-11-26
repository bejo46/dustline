// world.js — the Dustline valley: a patchwork of sprayable fields around a
// farm strip, built from flat-shaded primitives under a bright morning sky.
// Every field carries a canvas texture so sprayed swaths stay visible, and a
// coarse coverage grid the spray system paints into.

import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FIELD_SIZE = 200;          // metres, square
export const FIELD_PITCH = 216;         // field + dirt road
export const GRID_CELLS = 20;           // coverage cells per side (10 m each)
export const FIELD_ACRES = 9.88;        // 200 m x 200 m in acres

const CROPS = [
  { name: 'Wheat',   base: '#d9a72e', dark: '#c1911f', row: '#e8bc4a' },
  { name: 'Corn',    base: '#4f9e35', dark: '#3f8529', row: '#63b845' },
  { name: 'Ploughed', base: '#8a5a2b', dark: '#774c22', row: '#9c6c36' },
  { name: 'Alfalfa', base: '#69b44c', dark: '#57a03c', row: '#7fc75f' },
  { name: 'Soy',     base: '#7fbf3f', dark: '#6cab31', row: '#93d154' },
  { name: 'Fallow',  base: '#c2a15c', dark: '#ad8c4c', row: '#d2b26e' },
  { name: 'Canola',  base: '#e5c93c', dark: '#d0b22c', row: '#f2da58' },
  { name: 'Sorghum', base: '#a8722c', dark: '#935f22', row: '#bc8438' },
];

export class World {
  constructor(scene, seed = 7) {
    this.rand = mulberry32(seed);
    this.fields = [];
    this.windmills = [];
    this.rotors = [];
    this.clouds = [];
    this.strip = { x0: -110, x1: 110, z0: 512, z1: 566 }; // refill strip
    this.buildSky(scene);
    this.buildGround(scene);
    this.buildFields(scene);
    this.buildFarm(scene);
    this.buildWindmills(scene);
    this.buildTrees(scene);
    this.buildClouds(scene);
  }

  buildSky(scene) {
    scene.fog = new THREE.Fog(0xd6ecff, 500, 2800);
    const skyGeo = new THREE.SphereGeometry(3200, 24, 12);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f7fe0) },
        mid: { value: new THREE.Color(0x8ec7f5) },
        low: { value: new THREE.Color(0xeaf7ff) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;' +
        'void main(){ float h = normalize(vP).y; vec3 c = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.75, h)) : mix(low, mid, smoothstep(-0.06, 0.18, h)); gl_FragColor = vec4(c, 1.0); }',
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    sun.position.set(600, 900, -400);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xbfdcff, 0x8a9a5b, 1.15));
    // a fat friendly sun disc
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(120, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
    disc.position.set(1500, 1900, -1000);
    disc.lookAt(0, 0, 0);
    scene.add(disc);
  }

  buildGround(scene) {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(7000, 7000),
      new THREE.MeshLambertMaterial({ color: 0xa9a06b }));
    g.rotation.x = -Math.PI / 2;
    g.position.y = -0.25;
    scene.add(g);
    // one long dirt road south to the farm
    const roadMat = new THREE.MeshLambertMaterial({ color: 0xb59a67 });
    const south = new THREE.Mesh(new THREE.PlaneGeometry(12, 260), roadMat);
    south.rotation.x = -Math.PI / 2;
    south.position.set(0, 0.02, 452);
    scene.add(south);
  }

  makeFieldTexture(crop) {
    const c = document.createElement('canvas');
    c.width = c.height = 200;
    const ctx = c.getContext('2d');
    ctx.fillStyle = crop.base;
    ctx.fillRect(0, 0, 200, 200);
    // crop rows, kept subtle so painted swaths stay the loudest stripes
    ctx.fillStyle = crop.row;
    ctx.globalAlpha = 0.38;
    for (let x = 0; x < 200; x += 8) ctx.fillRect(x, 0, 3, 200);
    ctx.globalAlpha = 1;
    // speckle so the field does not read as flat plastic
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = this.rand() > 0.5 ? crop.dark : crop.row;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(this.rand() * 200, this.rand() * 200, 3, 3);
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, ctx, tex };
  }

  buildFields(scene) {
    let n = 0;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        n++;
        const crop = CROPS[(r * 4 + col + 2) % CROPS.length];
        const cx = (col - 1.5) * FIELD_PITCH;
        const cz = (r - 1.5) * FIELD_PITCH;
        const { canvas, ctx, tex } = this.makeFieldTexture(crop);
        const mat = new THREE.MeshLambertMaterial({ map: tex });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_SIZE, FIELD_SIZE), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(cx, 0.06 + n * 0.0004, cz);
        scene.add(mesh);
        // corner posts so field edges read from the air
        const postGeo = new THREE.BoxGeometry(1.4, 3.4, 1.4);
        const postMat = new THREE.MeshLambertMaterial({ color: 0xf3ead2 });
        for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(cx + px * (FIELD_SIZE / 2 - 2), 1.7, cz + pz * (FIELD_SIZE / 2 - 2));
          scene.add(post);
        }
        this.fields.push({
          id: n, name: 'Field ' + n, crop: crop.name, cropRef: crop, cx, cz,
          grid: new Uint8Array(GRID_CELLS * GRID_CELLS),
          coveredCells: 0, coverage: 0, complete: false,
          canvas, ctx, tex, mesh,
        });
      }
    }
  }

  // Wipe every field back to a fresh, unsprayed morning (the R restart).
  resetFields() {
    for (const f of this.fields) {
      f.grid.fill(0);
      f.coveredCells = 0;
      f.coverage = 0;
      f.complete = false;
      const fresh = this.makeFieldTexture(f.cropRef);
      f.ctx.globalAlpha = 1;
      f.ctx.drawImage(fresh.canvas, 0, 0);
      f.tex.needsUpdate = true;
    }
  }

  fieldAt(x, z) {
    for (const f of this.fields) {
      if (Math.abs(x - f.cx) <= FIELD_SIZE / 2 && Math.abs(z - f.cz) <= FIELD_SIZE / 2) return f;
    }
    return null;
  }

  buildFarm(scene) {
    const s = this.strip;
    const stripMat = new THREE.MeshLambertMaterial({ color: 0xcbb27f });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0), stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set((s.x0 + s.x1) / 2, 0.08, (s.z0 + s.z1) / 2);
    scene.add(strip);
    // white threshold bars
    const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(3, 34), barMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(s.x0 + 8, 0.1, (s.z0 + s.z1) / 2 + i * 6.4);
      scene.add(bar);
    }
    const wood = new THREE.MeshLambertMaterial({ color: 0x9c4a2f });
    const roofM = new THREE.MeshLambertMaterial({ color: 0x6e3b26 });
    // barn
    const barn = new THREE.Group();
    const barnBody = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 18), new THREE.MeshLambertMaterial({ color: 0xb33a26 }));
    barnBody.position.y = 6;
    barn.add(barnBody);
    const barnRoof = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 26.6, 3, 1), roofM);
    barnRoof.rotation.z = Math.PI / 2; barnRoof.rotation.y = Math.PI / 2;
    barnRoof.position.y = 14.4; barnRoof.scale.set(1, 1, 0.62);
    barn.add(barnRoof);
    barn.position.set(150, 0, 545);
    scene.add(barn);
    // silo
    const silo = new THREE.Group();
    const siloBody = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 26, 14),
      new THREE.MeshLambertMaterial({ color: 0xd8dde2 }));
    siloBody.position.y = 13;
    silo.add(siloBody);
    const siloCap = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x9aa2ab }));
    siloCap.position.y = 26;
    silo.add(siloCap);
    silo.position.set(182, 0, 540);
    scene.add(silo);
    // farmhouse
    const house = new THREE.Group();
    const hw = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), new THREE.MeshLambertMaterial({ color: 0xf2ead8 }));
    hw.position.y = 4; house.add(hw);
    const hr = new THREE.Mesh(new THREE.ConeGeometry(11.5, 5.5, 4), roofM);
    hr.position.y = 10.7; hr.rotation.y = Math.PI / 4; house.add(hr);
    house.position.set(205, 0, 592);
    scene.add(house);
    // fuel tank on a stand
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 11, 12),
      new THREE.MeshLambertMaterial({ color: 0xe8b13c }));
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-40, 5.4, 588);
    scene.add(tank);
    const legM = new THREE.MeshLambertMaterial({ color: 0x5c5148 });
    for (const dx of [-4, 4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.4, 0.8), legM);
      leg.position.set(-40 + dx, 2.2, 588);
      scene.add(leg);
    }
    void wood;
  }

  buildWindmills(scene) {
    const spots = [[-440, -440], [440, -440], [-440, 440], [440, 440], [0, -452], [-452, 0]];
    const poleM = new THREE.MeshLambertMaterial({ color: 0xcfd6dd });
    const bladeM = new THREE.MeshLambertMaterial({ color: 0xe8edf2 });
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 30, 8), poleM);
      pole.position.y = 15;
      g.add(pole);
      const rotor = new THREE.Group();
      for (let i = 0; i < 12; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.12), bladeM);
        blade.position.y = 3.4;
        const holder = new THREE.Group();
        holder.rotation.z = (i / 12) * Math.PI * 2;
        holder.add(blade);
        rotor.add(holder);
      }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), poleM);
      rotor.add(hub);
      rotor.position.set(0, 30, 1.2);
      g.add(rotor);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 3.6), bladeM);
      tail.position.set(0, 30, -3.4);
      g.add(tail);
      g.position.set(x, 0, z);
      g.rotation.y = this.rand() * Math.PI * 2;
      scene.add(g);
      this.rotors.push(rotor);
      this.windmills.push({ x, z, height: 33, radius: 4.5 });
    }
  }

  buildTrees(scene) {
    const trunkM = new THREE.MeshLambertMaterial({ color: 0x6e4a26 });
    const leafM = new THREE.MeshLambertMaterial({ color: 0x3e7d2c });
    const leafM2 = new THREE.MeshLambertMaterial({ color: 0x529c38 });
    const trunkG = new THREE.CylinderGeometry(0.5, 0.8, 5, 6);
    const blobG = new THREE.SphereGeometry(4.4, 8, 6);
    for (let i = 0; i < 90; i++) {
      // scatter along the roads and the farm, never inside a field
      const alongX = this.rand() > 0.5;
      const lane = (Math.floor(this.rand() * 5) - 2) * FIELD_PITCH + (this.rand() > 0.5 ? 108 : -108);
      const t = (this.rand() - 0.5) * 980;
      const x = alongX ? t : lane + (this.rand() - 0.5) * 10;
      const z = alongX ? lane + (this.rand() - 0.5) * 10 : t;
      if (Math.abs(x) < 470 && Math.abs(z) < 470 && this.fieldAt(x, z)) continue;
      if (z > 490 && z < 590 && Math.abs(x) < 240) continue;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkG, trunkM);
      trunk.position.y = 2.5;
      tree.add(trunk);
      const blob = new THREE.Mesh(blobG, this.rand() > 0.5 ? leafM : leafM2);
      blob.position.y = 8.4;
      blob.scale.y = 0.85;
      tree.add(blob);
      const s = 0.8 + this.rand() * 0.9;
      tree.scale.setScalar(s);
      tree.position.set(x, 0, z);
      scene.add(tree);
    }
  }

  buildClouds(scene) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
    const puff = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 15; i++) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(this.rand() * 3);
      for (let j = 0; j < n; j++) {
        const p = new THREE.Mesh(puff, m);
        p.position.set(j * 16 - n * 8 + this.rand() * 6, this.rand() * 5, this.rand() * 8);
        p.scale.set(16 + this.rand() * 14, 5.5 + this.rand() * 3, 11 + this.rand() * 6);
        g.add(p);
      }
      g.position.set((this.rand() - 0.5) * 2600, 190 + this.rand() * 110, (this.rand() - 0.5) * 2600);
      scene.add(g);
      this.clouds.push({ g, speed: 1.1 + this.rand() * 1.4 });
    }
  }

  inStrip(x, z) {
    return x >= this.strip.x0 && x <= this.strip.x1 && z >= this.strip.z0 && z <= this.strip.z1;
  }

  update(dt, t) {
    for (const r of this.rotors) r.rotation.z = t * 1.7;
    for (const c of this.clouds) {
      c.g.position.x += c.speed * dt;
      if (c.g.position.x > 1600) c.g.position.x = -1600;
    }
  }
}
