import * as THREE from 'three';
import { MindARThree } from 'mind-ar/dist/mindar-image-three.prod.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const container = document.querySelector('#ar-container');
const startBtn = document.querySelector('#start-btn');
const statusText = document.querySelector('#status-text');

// Pre-flight check for browser environment
if (!window.isSecureContext) {
  statusText.innerHTML = '⚠️ <strong>HTTPS Required:</strong> WebAR camera access requires a secure context (HTTPS or localhost).';
  statusText.style.color = '#f87171';
} else if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
  statusText.innerHTML = '⚠️ <strong>Camera unavailable in this tab:</strong> Embedded IDE preview tabs often block camera hardware.<br><br>👉 Please open in an external browser:<br><a href="https://localhost:5173/" target="_blank" style="color: #60a5fa; text-decoration: underline; font-weight: 600;">Open https://localhost:5173/ in Chrome</a>';
  statusText.style.color = '#fbbf24';
}

// Initialize MindARThree with your uploaded target
const mindarThree = new MindARThree({
  container: container,
  imageTargetSrc: '/targets.mind',
  uiLoading: 'yes',
  uiScanning: 'yes',
  uiError: 'yes',
});

const { renderer, scene, camera } = mindarThree;

// Enable tone mapping and keep WebGL background transparent so camera video shows through
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setClearColor(0x000000, 0);

// Add ambient & directional lights for rich character illumination
const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
dirLight.position.set(5, 10, 7.5);
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 0.9);
fillLight.position.set(-5, -5, 5);
scene.add(fillLight);

// Anchor index 0 corresponds to the first image target inside targets.mind
const anchor = mindarThree.addAnchor(0);

// Animation clock and mixer
const clock = new THREE.Clock();
let mixer = null;
let characterModel = null;
let isARStarted = false;

// Load the 3D character (Hip_Hop_Dancing.glb)
const loader = new GLTFLoader();
statusText.textContent = 'Loading 3D character...';

loader.load(
  '/Hip_Hop_Dancing.glb',
  (gltf) => {
    characterModel = gltf.scene;

    // Prevent SkinnedMesh from being frustum-culled during dance animations
    characterModel.traverse((child) => {
      if (child.isMesh) {
        child.frustumCulled = false;
      }
    });

    // Mixamo GLB animated height is ~1.76 units; scale to ~0.97 units to match the 1-unit target marker
    characterModel.scale.setScalar(0.55);

    // Rotate so the character stands upright on top of the marker plane (popping out along +Z)
    characterModel.rotation.x = Math.PI / 2;
    characterModel.position.set(0, 0, 0);

    // Setup animation playback if clips exist
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(characterModel);
      const action = mixer.clipAction(gltf.animations[0]);
      action.play();
      mixer.update(0);
      console.log('Started animation:', gltf.animations[0].name);
    }

    anchor.group.add(characterModel);
    console.log('3D Character loaded and attached to AR anchor.');

    if (isARStarted) {
      statusText.textContent = 'Character ready! Point at your marker image.';
    } else {
      statusText.textContent = 'Character ready. Click "Start AR" to begin.';
    }
    statusText.style.color = '#e2e8f0';
  },
  (progress) => {
    if (progress.total > 0) {
      const percent = Math.round((progress.loaded / progress.total) * 100);
      statusText.textContent = `Loading 3D character: ${percent}%...`;
    }
  },
  (error) => {
    console.error('Failed to load 3D character GLB:', error);
    statusText.textContent = `Error loading 3D character: ${error.message || error}`;
    statusText.style.color = '#ef4444';
  }
);

// Track detection events
anchor.onTargetFound = () => {
  statusText.textContent = '🎯 Target detected! Dancing character active.';
  statusText.style.color = '#4ade80';
};

anchor.onTargetLost = () => {
  statusText.textContent = '🔍 Target lost. Point camera back at the marker image.';
  statusText.style.color = '#f87171';
};

async function startAR() {
  startBtn.disabled = true;
  startBtn.textContent = 'Requesting camera...';
  statusText.textContent = 'Requesting camera permissions...';
  statusText.style.color = '#93c5fd';

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access API is not supported in this preview tab. Please open in Google Chrome or Safari.');
    }

    // Try starting with default environment/rear camera
    try {
      await mindarThree.start();
    } catch (firstErr) {
      console.warn('Initial camera start failed, attempting user-facing camera fallback...', firstErr);
      statusText.textContent = 'Environment camera not found, trying front webcam...';

      // Clean up any orphaned <video> created by the failed start attempt
      container.querySelectorAll('video').forEach((v) => v.remove());

      // Fallback: Use webcam on laptops/desktops
      mindarThree.shouldFaceUser = true;
      await mindarThree.start();
    }

    // Ensure video element stays unpaused on mobile browsers (iOS Safari / Chrome)
    if (mindarThree.video) {
      mindarThree.video.muted = true;
      mindarThree.video.setAttribute('playsinline', '');
      await mindarThree.video.play().catch(() => {});
    }

    isARStarted = true;
    startBtn.style.display = 'none';
    statusText.textContent = characterModel
      ? 'Camera active. Point at your marker image.'
      : 'Camera active. Finishing character download...';
    statusText.style.color = '#ffffff';

    // Start render & animation loop
    renderer.setAnimationLoop(() => {
      const delta = clock.getDelta();
      if (mixer) {
        mixer.update(delta);
      }
      renderer.render(scene, camera);
    });

  } catch (err) {
    console.error('Failed to start MindAR:', err);
    startBtn.disabled = false;
    startBtn.textContent = 'Retry Start AR';

    const errMsg = err?.message || (typeof err === 'string' ? err : 'Camera access failed or permission denied.');
    statusText.innerHTML = `⚠️ <strong>Camera Error:</strong> ${errMsg}<br><small style="opacity: 0.85; margin-top: 6px; display: block;">If you are in an embedded IDE tab, open <a href="https://localhost:5173/" target="_blank" style="color: #60a5fa; text-decoration: underline;">https://localhost:5173/</a> in Google Chrome.</small>`;
    statusText.style.color = '#ef4444';
  }
}

// Bind both click and touchstart for mobile responsiveness
startBtn.addEventListener('click', startAR);
startBtn.addEventListener('touchend', (e) => {
  e.preventDefault();
  startAR();
});
