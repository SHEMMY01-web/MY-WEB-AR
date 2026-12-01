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
  statusText.innerHTML = '⚠️ <strong>Camera unavailable in this tab:</strong> Embedded IDE preview tabs often block camera hardware.<br><br>👉 Please open in an external browser:<br><a href="https://localhost:5173/" target="_blank" style="color: #60a5fa; text-decoration: underline; font-weight: 600;">Open in Chrome / Safari</a>';
  statusText.style.color = '#fbbf24';
}

// Initialize MindARThree tuned for low-latency tracking & immediate appear/disappear
const mindarThree = new MindARThree({
  container: container,
  imageTargetSrc: '/targets.mind',
  maxTrack: 1,
  warmupTolerance: 1, // Appear quickly once target is seen
  missTolerance: 0,   // Disappear immediately when target is lost
  filterMinCF: 0.001,
  filterBeta: 1000,
  uiLoading: 'yes',
  uiScanning: 'yes',
  uiError: 'yes',
});

const { renderer, scene, camera, cssRenderer } = mindarThree;

// Cap pixel ratio to <= 1.5 to prevent 4x-9x fragment overload on high-DPI mobile screens
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setClearColor(0x000000, 0);

// Hide unused CSS3DRenderer DOM layer to avoid extra compositor overhead
if (cssRenderer?.domElement) {
  cssRenderer.domElement.style.display = 'none';
}

// Efficient 2-light setup (Hemisphere + Directional) for fast mobile shading
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.3);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
dirLight.position.set(3, 8, 6);
scene.add(dirLight);

// Anchor index 0 corresponds to the first image target inside targets.mind
const anchor = mindarThree.addAnchor(0);
anchor.group.visible = false;

// Animation clock, mixer, and strict visibility state
const clock = new THREE.Clock();
let mixer = null;
let danceAction = null;
let characterModel = null;
let isARStarted = false;
let isTargetVisible = false;
let needsClear = true;

// Load the optimized 3D character (Hip_Hop_Dancing.glb)
const loader = new GLTFLoader();
statusText.textContent = 'Loading 3D character...';

loader.load(
  '/Hip_Hop_Dancing.glb',
  (gltf) => {
    characterModel = gltf.scene;

    // Prevent SkinnedMesh frustum culling during dance animations
    characterModel.traverse((child) => {
      if (child.isMesh) {
        child.frustumCulled = false;
      }
    });

    // Mixamo GLB animated height is ~1.76 units; scale to ~0.97 units to match the 1-unit target marker
    characterModel.scale.setScalar(0.55);

    // Stand upright on top of the marker plane (popping out along +Z)
    characterModel.rotation.x = Math.PI / 2;
    characterModel.position.set(0, 0, 0);

    // Stay hidden until the target image is actively detected
    characterModel.visible = isTargetVisible;

    // Setup animation playback (paused when target is not visible)
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(characterModel);
      danceAction = mixer.clipAction(gltf.animations[0]);
      danceAction.play();
      danceAction.paused = !isTargetVisible;
      mixer.update(0);
    }

    anchor.group.add(characterModel);

    if (isARStarted) {
      statusText.textContent = isTargetVisible
        ? '🎯 Target detected! Dancing character active.'
        : 'Character ready! Point at your marker image.';
    } else {
      statusText.textContent = 'Character ready. Click "Start AR" to begin.';
    }
    statusText.style.color = isTargetVisible ? '#4ade80' : '#e2e8f0';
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

// Strict appear on target found
anchor.onTargetFound = () => {
  isTargetVisible = true;
  anchor.group.visible = true;
  if (characterModel) {
    characterModel.visible = true;
  }
  if (danceAction) {
    danceAction.paused = false;
  }
  clock.getDelta(); // Reset delta to prevent animation jump
  statusText.textContent = '🎯 Target detected! Dancing character active.';
  statusText.style.color = '#4ade80';
};

// Strict disappear on target lost
anchor.onTargetLost = () => {
  isTargetVisible = false;
  anchor.group.visible = false;
  if (characterModel) {
    characterModel.visible = false;
  }
  if (danceAction) {
    danceAction.paused = true;
  }
  needsClear = true;
  statusText.textContent = '🔍 Target lost. Point camera back at the marker image.';
  statusText.style.color = '#f87171';
};

// Helper: start MindAR while constraining camera stream resolution (640x480 @ 30fps)
// to avoid feeding heavy 1080p/4K frames into TensorFlow.js on every tracking tick.
async function startMindAROptimized() {
  const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (constraints) => {
    if (constraints && typeof constraints.video === 'object') {
      const optimized = {
        ...constraints,
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 30, max: 30 },
          ...constraints.video,
        },
      };
      return originalGetUserMedia(optimized);
    }
    return originalGetUserMedia(constraints);
  };

  try {
    try {
      await mindarThree.start();
    } catch (firstErr) {
      console.warn('Initial camera start failed, attempting user-facing camera fallback...', firstErr);
      statusText.textContent = 'Environment camera not found, trying front webcam...';
      container.querySelectorAll('video').forEach((v) => v.remove());
      mindarThree.shouldFaceUser = true;
      await mindarThree.start();
    }
  } finally {
    navigator.mediaDevices.getUserMedia = originalGetUserMedia;
  }
}

async function startAR() {
  startBtn.disabled = true;
  startBtn.textContent = 'Starting...';
  statusText.textContent = 'Requesting camera permissions...';
  statusText.style.color = '#93c5fd';

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access API is not supported in this preview tab. Please open in Google Chrome or Safari.');
    }

    await startMindAROptimized();

    // Re-apply capped pixel ratio after MindAR resize/init
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    // Ensure video element stays unpaused on mobile browsers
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

    // Conditional render loop: only animate & render 3D scene while target is actively tracked
    renderer.setAnimationLoop(() => {
      if (isTargetVisible && characterModel) {
        const delta = Math.min(clock.getDelta(), 0.05);
        if (mixer) {
          mixer.update(delta);
        }
        renderer.render(scene, camera);
        needsClear = true;
      } else if (needsClear) {
        renderer.clear();
        needsClear = false;
      }
    });
  } catch (err) {
    console.error('Failed to start MindAR:', err);
    startBtn.disabled = false;
    startBtn.textContent = 'Retry Start AR';

    const errMsg = err?.message || (typeof err === 'string' ? err : 'Camera access failed or permission denied.');
    statusText.innerHTML = `⚠️ <strong>Camera Error:</strong> ${errMsg}<br><small style="opacity: 0.85; margin-top: 6px; display: block;">If you are in an embedded IDE tab, open <a href="${window.location.href}" target="_blank" style="color: #60a5fa; text-decoration: underline;">${window.location.href}</a> in Google Chrome.</small>`;
    statusText.style.color = '#ef4444';
  }
}

startBtn.addEventListener('click', startAR);
startBtn.addEventListener('touchend', (e) => {
  e.preventDefault();
  startAR();
});
