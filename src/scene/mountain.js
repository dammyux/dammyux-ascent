import * as THREE from "three";

// Procedural alpine mountain: deterministic fBm ridge field, sculpted so the
// summit reads as one peak with subsidiary ridges rather than uniform noise.

const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

function valueNoise(x, y) {
 const xi = Math.floor(x);
 const yi = Math.floor(y);
 const xf = x - xi;
 const yf = y - yi;
 // smoothstep fade for C1 continuity across cell boundaries
 const u = xf * xf * (3 - 2 * xf);
 const v = yf * yf * (3 - 2 * yf);
 const a = hash(xi, yi);
 const b = hash(xi + 1, yi);
 const c = hash(xi, yi + 1);
 const d = hash(xi + 1, yi + 1);
 return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, u), THREE.MathUtils.lerp(c, d, u), v);
}

function fbm(x, y, octaves = 6) {
 let sum = 0;
 let amp = 0.5;
 let freq = 1;
 for (let i = 0; i < octaves; i++) {
 sum += amp * valueNoise(x * freq, y * freq);
 freq *= 2.03;
 amp *= 0.5;
 }
 return sum;
}

// Radial falloff keeps the massif an island rather than an endless range.
function massif(r) {
 const t = THREE.MathUtils.clamp(1 - r, 0, 1);
 return t * t * (3 - 2 * t);
}

function heightAt(x, z, size) {
 const r = Math.hypot(x, z) / (size * 0.5);
 const base = fbm(x * 0.012 + 40, z * 0.012 + 40, 6);
 // ridged component: sharp crests, the visual signature of alpine rock
 const ridge = 1 - Math.abs(fbm(x * 0.006 - 20, z * 0.006 - 20, 4) * 2 - 1);
 const detail = fbm(x * 0.06, z * 0.06, 3) * 0.25;
 let h = (base * 0.6 + ridge * 0.75 + detail) * massif(r);
 // asymmetric summit: bias elevation toward +X so the peak is off-centre
 h *= 1 + 0.25 * (x / (size * 0.5));
 return Math.max(h * 120, 0);
}

export function createMountain({ size = 2000, segments = 220 } = {}) {
 const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
 geometry.rotateX(-Math.PI / 2);

 const pos = geometry.attributes.position;
 const colors = new Float32Array(pos.count * 3);

 // elevation-banded palette: charcoal rock, muted earth, cool snow
 const rock = new THREE.Color(0x3b3f46);
 const earth = new THREE.Color(0x5c5348);
 const snow = new THREE.Color(0xdfe4ea);
 const tmp = new THREE.Color();

 for (let i = 0; i < pos.count; i++) {
 const x = pos.getX(i);
 const z = pos.getZ(i);
 const y = heightAt(x, z, size);
 pos.setY(i, y);

 // slope drives vegetation/rock mix; steep faces stay bare rock
 const t = THREE.MathUtils.clamp(y / 90, 0, 1);
 tmp.copy(rock).lerp(earth, THREE.MathUtils.smoothstep(t, 0.1, 0.45));
 tmp.lerp(snow, THREE.MathUtils.smoothstep(t, 0.72, 0.95));
 colors[i * 3] = tmp.r;
 colors[i * 3 + 1] = tmp.g;
 colors[i * 3 + 2] = tmp.b;
 }

 geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();

 const material = new THREE.MeshStandardMaterial({
 vertexColors: true,
 roughness: 0.92,
 metalness: 0,
 flatShading: false,
 });

 const mesh = new THREE.Mesh(geometry, material);
 mesh.receiveShadow = true;
 mesh.castShadow = true;
 mesh.name = "mountain";

 return { mesh, heightAt };
}

// Distant ranges: cheap low-poly silhouettes for atmospheric depth.
export function createRanges({ count = 3, radius = 2600 } = {}) {
 const group = new THREE.Group();
 group.name = "ranges";

 for (let ring = 0; ring < count; ring++) {
 const r = radius * (1 + ring * 0.35);
 const geo = new THREE.CylinderGeometry(r, r, 260 + ring * 120, 64, 1, true);
 const mat = new THREE.MeshBasicMaterial({
 color: new THREE.Color().setHSL(0.6, 0.12, 0.42 - ring * 0.07),
 side: THREE.BackSide,
 fog: true,
 });
 const mesh = new THREE.Mesh(geo, mat);
 mesh.position.y = -60 + ring * 20;
 group.add(mesh);
 }

 return group;
}
