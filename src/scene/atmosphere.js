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
 float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
 vec3 col = mix(uHorizon, uZenith, pow(h, 0.85));
 // tight sun bloom to sell early-morning light
 float sun = pow(max(dot(dir, uSunDir), 0.0), 64.0);
 col += uSunColor * sun * 0.85;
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
 opacity: 0.16,
 depthWrite: false,
 fog: true,
 blending: THREE.AdditiveBlending,
 });

 for (let i = 0; i < count; i++) {
 const size = 320 + Math.random() * 520;
 const geo = new THREE.PlaneGeometry(size, size * 0.42);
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
 scene.fog = new THREE.FogExp2(0xa8b3c0, 0.00042);
 return scene.fog;
}
