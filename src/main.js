import "./style.css";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import Lenis from "lenis";
import sections from "./ui/sections.js";

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglAvailable() {
 try {
 const c = document.createElement("canvas");
 return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
 } catch {
 return false;
 }
}

// A failed 3D load must never trap the visitor behind an opaque overlay.
function fallback() {
 document.body.classList.add("no-webgl");
 document.querySelector("#preloader")?.classList.add("is-hidden");
}

function boot() {
 if (!webglAvailable()) {
 fallback();
 return;
 }
 // Fetch the 3D bundle immediately; waiting on window.load freezes the
 // preloader for seconds while every image and subresource finishes.
 import("./scene/init.js")
 .then(({ initScene }) => initScene())
 .catch((err) => {
 console.error("Scene failed to load", err);
 fallback();
 });
}

// ---- Content layer ----
// The opening section is never animated: it must be readable the moment the
// preloader clears, whatever the layout or scroll position turns out to be.
function initContent() {
 sections.forEach((el, i) => {
 if (i === 0 || reducedMotion) {
 el.classList.add("is-visible");
 return;
 }
 gsap.fromTo(
 el,
 { autoAlpha: 0, y: 40 },
 {
 autoAlpha: 1,
 y: 0,
 duration: 0.9,
 scrollTrigger: {
 trigger: el,
 start: "top bottom-=100",
 toggleActions: "play none none reverse",
 },
 },
 );
 });
}

let lenis = null;

if (!reducedMotion) {
 lenis = new Lenis({ duration: 1.2, smoothWheel: true });
 lenis.on("scroll", ScrollTrigger.update);
 gsap.ticker.add((time) => lenis.raf(time * 1000));
 gsap.ticker.lagSmoothing(0);
}

// Single scroll source of truth: the scene reads this and nothing else
// animates the camera.
export const scroll = { progress: 0 };

const progressTween = gsap.to(scroll, {
 progress: 1,
 ease: "none",
 scrollTrigger: {
 trigger: "#scroll-track",
 start: "top top",
 end: "bottom bottom",
 scrub: reducedMotion ? 0.4 : 1.2,
 },
});

export { progressTween, ScrollTrigger };

initContent();
boot();
