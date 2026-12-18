import * as THREE from "three";

// THE ASCENT preloader -- "the world before it opens".
//
// The glass sphere lives in the MAIN scene, so the dissolve is a genuine
// camera move from the object into the mountain sky, not a cut. Phases:
//
// hold -> sky light builds -> camera pushes toward the sphere ->
// sphere dissolves into mist -> mist clears to the sky -> headline.

const MAX_WAIT_MS = 4000;
const DISSOLVE_S = 1.6;

export function createPreloader({ scene, camera, renderer }) {
 const el = document.querySelector("#preloader");
 const bar = document.querySelector("#preloader-bar");

 // ---- Sculptural object: glass sphere, restrained reflections ----
 // MeshPhysicalMaterial with transmission forces an extra render pass every
 // frame. A polished standard material reads as glass here at a fraction of
 // the cost, which matters because this runs before anything else loads.
 // The sphere is only a few units across and sits close to the camera, so it
 // must opt out of scene fog or it disappears entirely at this scale.
 const sphere = new THREE.Mesh(
 new THREE.SphereGeometry(1.1, 48, 24),
 new THREE.MeshStandardMaterial({
 color: 0xdfe6ee,
 metalness: 0.15,
 roughness: 0.08,
 envMapIntensity: 1.4,
 transparent: true,
 opacity: 1,
 fog: false,
 depthTest: false,
 }),
 );
 sphere.name = "preloaderSphere";
 scene.add(sphere);

 // Sparse mist field -- no runes, no neon.
 const count = 200;
 const positions = new Float32Array(count * 3);
 for (let i = 0; i < count; i++) {
 const r = 2 + Math.random() * 3.5;
 const theta = Math.random() * Math.PI * 2;
 const phi = Math.acos(2 * Math.random() - 1);
 positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
 positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.5;
 positions[i * 3 + 2] = r * Math.cos(phi);
 }
 const particles = new THREE.Points(
 new THREE.BufferGeometry().setAttribute(
 "position",
 new THREE.BufferAttribute(positions, 3),
 ),
 new THREE.PointsMaterial({
 color: 0xcdd6e0,
 size: 0.025,
 transparent: true,
 opacity: 0.45,
 depthWrite: false,
 }),
 );
 sphere.add(particles);

 const key = new THREE.DirectionalLight(0xffe0bd, 2.4);
 key.position.set(2, 3, 2);
 sphere.add(key);
 sphere.add(new THREE.AmbientLight(0x8a94a6, 0.5));

 // ---- Camera framing: tight on the object, landing on the journey's first
 // keyframe so the dissolve hands off seamlessly to the scroll path ----
 const START_POS = new THREE.Vector3(620, 300, 900);
 const START_TARGET = new THREE.Vector3(0, 180, 0);

 // The object is parked a short distance in front of the opening camera rather
 // than out in the terrain, which is why it was previously invisible: a 1.1
 // unit sphere four hundred units away is a sub-pixel dot.

 const _from = new THREE.Vector3();
 const _look = new THREE.Vector3();

 let phase = "hold";
 let phaseT = 0;
 let elapsed = 0;

 // Hard release so a stalled asset never traps the visitor.
 const timeout = setTimeout(() => release(), MAX_WAIT_MS);

 // Object sits between the opening camera and the peak; pushing through it
 // lands the viewer on the journey's opening pose.
 // Parked ~14 units ahead of the opening camera: big enough to read as a
 // sculptural object, close enough that fog never swallows it.
 sphere.position.copy(START_POS).lerp(START_TARGET, 0.975);

 function setProgress(p) {
 if (bar) bar.style.transform = `scaleX(${p})`;
 }

 function release() {
 if (phase === "dissolve" || phase === "done") return;
 clearTimeout(timeout);
 setProgress(1);
 phase = "dissolve";
 phaseT = 0;
 el?.classList.add("is-dissolving");
 // Overlay fades under the 3D transition, not before it.
 setTimeout(() => el?.classList.add("is-hidden"), 900);
 }

 setProgress(0);

 return {
 setProgress,

 // Called when real assets are ready; the timeout covers the skip case.
 markReady: release,

 start() {},

 // Returns true while the camera belongs to the preloader.
 isActive() {
 return phase !== "done";
 },

 update(dt) {
 if (phase === "done") return false;

 elapsed += dt;
 sphere.rotation.y += dt * 0.22;

 if (phase === "hold" && elapsed > 0.6) {
 phase = "reveal";
 phaseT = 0;
 }

 if (phase === "reveal") {
 // Object catches stronger sky light before the push.
 phaseT += dt;
 key.intensity = THREE.MathUtils.lerp(2.4, 4.2, Math.min(phaseT / 0.9, 1));
 if (phaseT > 0.9) {
 phase = "push";
 phaseT = 0;
 }
 }

 if (phase === "push" || phase === "dissolve") {
 phaseT += dt;

 const raw = phase === "dissolve" ? 1 : Math.min(phaseT / 1.5, 1) * 0.55;
 const eased = raw * raw * (3 - 2 * raw); // smoothstep, deliberate movement

 _from.copy(START_POS).lerp(sphere.position, eased);

 // Gentle orbit that decays as the push completes -- reads as directed, not
 // a straight dolly.
 const orbit = (1 - eased) * 0.35;
 _from.x += Math.sin(elapsed * 0.5) * 40 * orbit;
 _from.y += Math.cos(elapsed * 0.4) * 20 * orbit;

 camera.position.copy(_from);
 _look.copy(sphere.position).lerp(START_TARGET, eased);
 camera.lookAt(_look);

 if (phase === "dissolve") {
 const d = Math.min(phaseT / DISSOLVE_S, 1);

 sphere.material.opacity = Math.max(0, 1 - d * 1.4);
 particles.material.opacity = Math.max(0, 0.45 - d * 0.7);

 // Mist fills the frame, then clears to reveal the sky.
 const veil = scene.getObjectByName("fogVeil");
 if (veil) {
 veil.material.opacity = Math.sin(d * Math.PI) * 0.9;
 }

 if (d >= 1) {
 phase = "done";
 sphere.visible = false;
 }
 }
 }

 renderer.render(scene, camera);
 return phase !== "done";
 },
 };
}
