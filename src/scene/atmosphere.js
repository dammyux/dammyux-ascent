import * as THREE from "three";

// Sky dome, cloud banks, and exponential fog tuned for cold alpine depth.

export function createSky() {
 // gradient shader: zenith cool blue, horizon warm near the sun
 const material = new THREE.ShaderMaterial({
 uniforms: {
 uZenith: { value: new THREE.Color(0x1e2a3d) },
 uHorizon: { value: new THREE.Color(0x8a7a6d) },
 uSunColor: { value: new THREE.Color(0xffd9a8) },
 uSunDir: { value: new THREE.Vector3(0.4, 0.25, -1).normalize() },
 },
 vertexShader: `
 varying vec3 vWorldPos;
 void main() {
 vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
 gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 }
 `, 
 fragmentShader: `
 uniform vec3 uZenith;
 uniform vec3 uHorizon;
 uniform vec3 uSunColor;
 uniform vec3 uSunDir;
 varying vec3 vWorldPos;
 void main() {
 vec3 dir = normalize(vWorldPos);

 // Height above horizon drives the blue-to-warm gradient.
 float h = clamp(dir.y, -1.0, 1.0);

 // Mie-style forward scattering around the sun: the bright halo that makes
 // low light read as atmospheric rather than painted.
 float sunDot = max(dot(dir, uSunDir), 0.0);
 float mie = pow(sunDot, 8.0) * 0.35;
 float glow = pow(sunDot, 2.0) * 0.12;

 // Zenith deepens overhead; horizon warms and desaturates.
 vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.6));
 col = mix(col, uSunColor, mie + glow);

 // Visible sun disc with a soft limb -- a hard dot looks fake at distance.
 float disc = smoothstep(0.9994, 0.99975, sunDot);
 col += uSunColor * disc * 3.0;

 // Ground hemisphere darkens so the dome never glows below the ridge line.
 col *= mix(0.35, 1.0, smoothstep(-0.15, 0.05, h));

 gl_FragColor = vec4(col, 1.0);
 }
 `, 
 side: THREE.BackSide,
 depthWrite: false,
 fog: false,
 });

 const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), material);
 mesh.name = "sky";
 return mesh;
}

// Soft additive planes read as drifting cloud banks wrapping the elevations.
export function createCloudBanks({ count = 26 } = {}) {
 const group = new THREE.Group();
 group.name = "clouds";

 const material = new THREE.MeshBasicMaterial({
 color: 0xd8dde4,
 transparent: true,
 opacity: 0.22,
 depthWrite: false,
 fog: true,
 blending: THREE.AdditiveBlending,
 });

 for (let i = 0; i < count; i++) {
 // Flatter, wider banks sit in valleys; tall ones drift past summits.
 const size = 420 + Math.random() * 700;
 const geo = new THREE.PlaneGeometry(size, size * 0.3);
 const mesh = new THREE.Mesh(geo, material);

 const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
 const radius = 520 + Math.random() * 900;
 mesh.position.set(
 Math.cos(angle) * radius,
 40 + Math.random() * 110,
 Math.sin(angle) * radius,
 );
 mesh.rotation.y = angle + Math.PI / 2;
 mesh.userData.drift = 0.02 + Math.random() * 0.04;
 group.add(mesh);
 }

 return group;
}

// Full-fog veil used to mask scene transitions and the preloader handoff.
export function createFogVeil() {
 const material = new THREE.MeshBasicMaterial({
 color: 0xcfd6de,
 transparent: true,
 opacity: 0,
 depthWrite: false,
 fog: false,
 });
 const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
 mesh.name = "fogVeil";
 mesh.renderOrder = 10;
 return mesh;
}

export function setupLighting(scene) {
 // low, warm key = sunrise raking across the ridges
 const sun = new THREE.DirectionalLight(0xffd7ad, 2.6);
 sun.position.set(700, 420, -1200);
 sun.castShadow = true;
 sun.shadow.mapSize.set(2048, 2048);
 sun.shadow.camera.near = 100;
 sun.shadow.camera.far = 3200;
 const s = 900;
 sun.shadow.camera.left = -s;
 sun.shadow.camera.right = s;
 sun.shadow.camera.top = s;
 sun.shadow.camera.bottom = -s;
 sun.shadow.bias = -0.0008;
 scene.add(sun);

 // cool fill so shadows read blue rather than crushed black
 scene.add(new THREE.HemisphereLight(0xbcd0e4, 0x2b2a28, 0.7));

 return { sun };
}

export function setupFog(scene) {
// Denser haze pushes distant ranges back, which is most of the depth cue.
scene.fog = new THREE.FogExp2(0x9fadbe, 0.00055);
return scene.fog;
}
