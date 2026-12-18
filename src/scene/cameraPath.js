import * as THREE from "three";

// THE ASCENT camera choreography.
//
// A single CatmullRomCurve3 drives position; a second curve drives the look-at
// target. Keeping them separate lets the camera orbit the massif while still
// framing the next content point, which one curve alone cannot do.
//
// Scroll progress (0..1) maps to a curve parameter that is then eased through
// the keyframe table below, so the camera slows at reading moments and never
// fights the user's scroll velocity.

const PEAK = new THREE.Vector3(140, 150, -60);

// t = normalized journey position. Each entry is a viewpoint, not a scene.
export const KEYFRAMES = [
 { t: 0.0, name: "preloader", pos: [620, 300, 900], target: [0, 180, 0] },
 { t: 0.12, name: "sky", pos: [520, 340, 780], target: [80, 170, -40] },
 { t: 0.28, name: "descent", pos: [300, 250, 620], target: [60, 120, -30] },
 { t: 0.42, name: "lowerSlopes", pos: [-40, 170, 520], target: [0, 110, 0] },
 { t: 0.56, name: "ascentRoute", pos: [-420, 190, 240], target: [0, 140, -20] },
 { t: 0.7, name: "upperRidge", pos: [-260, 250, -360], target: [60, 160, -40] },
 { t: 0.84, name: "ridgePanorama", pos: [220, 300, -420], target: [80, 170, -60] },
 { t: 1.0, name: "summit", pos: [120, 420, -140], target: [140, 190, -60] },
];

export function createCameraPath() {
 const positionCurve = new THREE.CatmullRomCurve3(
 KEYFRAMES.map((k) => new THREE.Vector3(...k.pos)),
 false,
 "catmullrom",
 0.35, // low tension: keeps the route from overshooting ridges
 );

 const targetCurve = new THREE.CatmullRomCurve3(
 KEYFRAMES.map((k) => new THREE.Vector3(...k.target)),
 false,
 "catmullrom",
 0.5,
 );

 const _pos = new THREE.Vector3();
 const _target = new THREE.Vector3();

 return {
 positionCurve,
 targetCurve,
 keyframes: KEYFRAMES,

 // Reads scroll progress and writes camera transform. Eased per-segment so
 // the camera settles near each named viewpoint instead of drifting linearly.
 sample(progress, camera) {
 const p = THREE.MathUtils.clamp(progress, 0, 1);
 const eased = easeSegments(p);

 positionCurve.getPointAt(eased, _pos);
 targetCurve.getPointAt(eased, _target);

 // Mobile path: pull back and up so the massif still frames in portrait.
 if (camera.userData.isMobile) {
 _pos.multiplyScalar(1.22);
 _pos.y += 60;
 }

 camera.position.copy(_pos);
 camera.lookAt(_target);
 return { position: _pos, target: _target };
 },
 };
}

// Slow-in / slow-out around each keyframe so reading moments feel deliberate.
function easeSegments(p) {
 const n = KEYFRAMES.length - 1;
 const scaled = p * n;
 const i = Math.min(Math.floor(scaled), n - 1);
 const local = scaled - i;
 const eased = local * local * (3 - 2 * local); // smoothstep within the segment
 return (i + eased) / n;
}

// Nearest named viewpoint, used to time HTML section reveals.
export function activeKeyframe(progress) {
 const p = THREE.MathUtils.clamp(progress, 0, 1);
 let best = KEYFRAMES[0];
 for (const k of KEYFRAMES) {
 if (Math.abs(k.t - p) < Math.abs(best.t - p)) best = k;
 }
 return best;
}
