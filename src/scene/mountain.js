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

// Named peaks the camera can visit. Each is a cone with a concave profile,
// blended rather than max'd so the saddles between them read as passes.
// Positions are in the same normalised space as the terrain (0..1 across the
// plane), so the layout survives any change to `size`.
const PEAKS = [
 { x: -0.22, z: 0.10, h: 1.00, r: 0.38 }, // main summit
 { x: 0.18, z: -0.15, h: 0.82, r: 0.30 }, // secondary, ridge panorama
 { x: 0.38, z: 0.22, h: 0.60, r: 0.24 }, // outlier spire
 { x: -0.10, z: -0.38, h: 0.70, r: 0.26 }, // lower shoulder
 { x: 0.00, z: 0.40, h: 0.55, r: 0.28 }, // northern buttress
];

function peakField(u, v) {
 let total = 0;
 let weightSum = 0;
 for (const p of PEAKS) {
 const d = Math.hypot(u - p.x, v - p.z);
 if (d > p.r) continue;
 const t = 1 - d / p.r;
 // concave profile: steep near the summit, easing into the slopes
 const cone = Math.pow(t, 1.6);
 const w = cone * cone; // smoother weighting than a plain max
 total += p.h * cone * w;
 weightSum += w;
 }
 return weightSum > 0 ? total / weightSum : 0;
}

// Finite-difference surface normal, used to decide rock vs snow. Cheaper and
// more reliable than reading the geometry attribute before it exists.
function normalYAt(x, z, y, size) {
 const e = size / 400;
 const dx = heightAt(x + e, z, size) - heightAt(x - e, z, size);
 const dz = heightAt(x, z + e, size) - heightAt(x, z - e, size);
 // normal = (-dx, 2e, -dz) normalised
 const len = Math.hypot(dx, 2 * e, dz);
 return len > 0 ? (2 * e) / len : 1;
}

function heightAt(x, z, size) {
 const u = x / size;
 const v = z / size;

 const base = peakField(u, v);
 if (base <= 0.001) return 0;

 // ridged component: sharp crests, the visual signature of alpine rock
 const ridge = 1 - Math.abs(fbm(x * 0.006 - 20, z * 0.006 - 20, 4) * 2 - 1);
 const detail = fbm(x * 0.06, z * 0.06, 3) * 0.25;

 let h = base * (110 + ridge * 55 + detail * 16);

 // Worn crests: convex ridges pull down slightly so they look eroded
 // rather than extruded.
 h -= Math.max(0, fbm(x * 0.01 + 5, z * 0.01 + 5, 2) * 2 - 0.6) * 8;

 return Math.max(h, 0);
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
 const t = THREE.MathUtils.clamp(y / 130, 0, 1);
 tmp.copy(rock).lerp(earth, THREE.MathUtils.smoothstep(t, 0.1, 0.45));
 tmp.lerp(snow, THREE.MathUtils.smoothstep(t, 0.72, 0.95));

 // Slope drives surface type: steep faces stay bare rock, flats collect snow
 // and scree. Elevation alone made every peak look equally smooth.
 const slope = Math.max(0, 1 - normalYAt(x, z, y, size));
 const bareRock = THREE.MathUtils.smoothstep(slope, 0.35, 0.7);
 tmp.lerp(rock, bareRock * 0.85);

 // Fine mottling breaks up the flat vertex-colour gradient.
 const mottle = (hash(x * 0.4, z * 0.4) - 0.5) * 0.08;
 tmp.offsetHSL(0, mottle * 0.3, mottle);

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
