import * as THREE from "three";
import { createMountain, createRanges } from "./mountain.js";
import {
 createSky,
 createCloudBanks,
 createFogVeil,
 setupLighting,
 setupFog,
} from "./atmosphere.js";
import { createCameraPath, activeKeyframe } from "./cameraPath.js";
import { createPreloader } from "./preloader.js";
import { scroll, ScrollTrigger } from "../main.js";

export function initScene() {
 const canvas = document.querySelector("#scene");
 const isMobile = window.matchMedia("(max-width: 768px)").matches;

 const renderer = new THREE.WebGLRenderer({
 canvas,
 antialias: !isMobile,
 powerPreference: "high-performance",
 });
 renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
 renderer.setSize(window.innerWidth, window.innerHeight);
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure = 1.05;
 renderer.shadowMap.enabled = !isMobile;
 renderer.shadowMap.type = THREE.PCFShadowMap;

 const scene = new THREE.Scene();
 const camera = new THREE.PerspectiveCamera(
 52,
 window.innerWidth / window.innerHeight,
 1,
 12000,
 );
 camera.userData.isMobile = isMobile;

 setupFog(scene);
 setupLighting(scene);
 scene.add(createSky());
 scene.add(createRanges({ count: isMobile ? 2 : 3 }));

 const { mesh: mountain } = createMountain({
 size: 2000,
 segments: isMobile ? 140 : 220,
 });
 scene.add(mountain);

 const clouds = createCloudBanks({ count: isMobile ? 14 : 26 });
 scene.add(clouds);

 const veil = createFogVeil();
 camera.add(veil);
 veil.position.z = -50;
 veil.scale.set(180, 110, 1);
 scene.add(camera);

 const path = createCameraPath();
 path.sample(0, camera);

 const preloader = createPreloader({ scene, camera, renderer });

 // Timer freezes its delta while the tab is hidden.
 const timer = new THREE.Timer();
 timer.connect(document);

 // Watchdog. A lost context or a missing GPU must not leave the visitor
 // behind an opaque overlay -- but a slow first frame must not be mistaken
 // for failure either, so this waits generously and only fires once.
 let frames = 0;
 let gaveUp = false;

 const watchdog = setTimeout(() => {
 if (gaveUp || frames > 0) return;
 gaveUp = true;
 console.error("Scene rendered no frames; falling back to static content");
 document.body.classList.add("no-webgl");
 document.querySelector("#preloader")?.classList.add("is-hidden");
 renderer.setAnimationLoop(null);
 }, 12000);

 // A lost context means the GPU went away; fall back rather than spin.
 canvas.addEventListener("webglcontextlost", () => {
 if (gaveUp) return;
 gaveUp = true;
 clearTimeout(watchdog);
 console.error("WebGL context lost; falling back to static content");
 document.body.classList.add("no-webgl");
 document.querySelector("#preloader")?.classList.add("is-hidden");
 renderer.setAnimationLoop(null);
 });

 function animate() {
 timer.update();
 const dt = timer.getDelta();
 const elapsed = timer.getElapsed();

 // Preloader owns the camera until its dissolve completes, then hands it
 // back to the scroll path -- no competing animation systems.
 const preloaderActive = preloader.update(dt);

 if (!preloaderActive) {
 path.sample(scroll.progress, camera);
 }

 for (const bank of clouds.children) {
 bank.position.x += Math.sin(elapsed * bank.userData.drift) * 0.06;
 bank.lookAt(camera.position.x, bank.position.y, camera.position.z);
 }

 // Veil peaks between keyframes so transitions never read as hard cuts.
 if (!preloaderActive) {
 const near = activeKeyframe(scroll.progress);
 veil.material.opacity = THREE.MathUtils.clamp(
 0.55 - Math.abs(near.t - scroll.progress) * 2.2,
 0,
 0.55,
 );
 }

 renderer.render(scene, camera);
 frames++;
 if (frames === 1) clearTimeout(watchdog);
 }
 renderer.setAnimationLoop(animate);

 window.addEventListener("resize", () => {
 camera.aspect = window.innerWidth / window.innerHeight;
 camera.updateProjectionMatrix();
 renderer.setSize(window.innerWidth, window.innerHeight);
 ScrollTrigger.refresh();
 });

 return { renderer, scene, camera };
}
