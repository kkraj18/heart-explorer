import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARButton } from 'three/addons/webxr/ARButton.js';

// 1. Scene, Camera & Renderer
const scene = new THREE.Scene();
scene.background = null;

const isMobilePortrait = window.innerWidth / window.innerHeight < 0.85;

const camera = new THREE.PerspectiveCamera(
  isMobilePortrait ? 52 : 40,
  window.innerWidth / window.innerHeight,
  0.01,
  50
);
camera.position.set(0.35, 0.35, isMobilePortrait ? 6.2 : 4.6);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const arButton = ARButton.createButton(renderer, {
  requiredFeatures: ['hit-test'],
  optionalFeatures: ['dom-overlay'],
  domOverlay: { root: document.body },
});
document.body.appendChild(arButton);

// Studio Environment & Lighting
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;
pmrem.dispose();

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x475569, 0.95));

const keyLight = new THREE.DirectionalLight(0xfff5f5, 2.35);
keyLight.position.set(3.5, 4.8, 4.2);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xe0f2fe, 1.05);
fillLight.position.set(-4, 1.5, 2.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xfca5a5, 0.85);
rimLight.position.set(-2.5, 3.0, -4.0);
scene.add(rimLight);

// 2. OrbitControls & Camera Presets
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);
controls.minDistance = 1.8;
controls.maxDistance = 10;

const cameraPresets = {
  front: { pos: new THREE.Vector3(0.35, 0.35, isMobilePortrait ? 6.2 : 4.6), target: new THREE.Vector3(0, 0, 0) },
  top: { pos: new THREE.Vector3(0.25, 3.6, 2.2), target: new THREE.Vector3(0, 0.35, 0) },
  side: { pos: new THREE.Vector3(4.2, 0.3, 0.9), target: new THREE.Vector3(0, 0, 0) },
};

let desiredCamPos = null;
let desiredTarget = null;

controls.addEventListener('start', () => {
  desiredCamPos = null;
  desiredTarget = null;
});

// 3. Heart Root & GLTF Model Loader
const heartRoot = new THREE.Group();
scene.add(heartRoot);

const loader = new GLTFLoader();
loader.load(
  './models/heart/scene.gltf',
  (gltf) => {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scaleFactor = 2.0 / maxDim;

    model.scale.setScalar(scaleFactor);
    model.position.sub(center.multiplyScalar(scaleFactor));

    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    heartRoot.add(model);
  },
  undefined,
  (err) => console.error('Could not load ./models/heart/scene.gltf:', err)
);

// 4. Meaningful Anatomy Data + Synced Camera Angles
const anatomyInfo = {
  lv: {
    title: 'Left Ventricle',
    tag: 'Oxygenated',
    deox: false,
    desc: 'Thickest muscular chamber; forms the cardiac apex and pumps oxygen-rich blood into the aorta.',
    metric: 'Wall thickness: ~12–15 mm · Systemic pressure',
    cam: { pos: new THREE.Vector3(1.8, -0.4, 3.4), target: new THREE.Vector3(0.15, -0.25, 0) },
  },
  rv: {
    title: 'Right Ventricle',
    tag: 'Deoxygenated',
    deox: true,
    desc: 'Wraps across the anterior heart surface and pumps oxygen-poor blood into the pulmonary artery.',
    metric: 'Wall thickness: ~3–5 mm · Low pressure',
    cam: { pos: new THREE.Vector3(-1.3, 0.1, 3.5), target: new THREE.Vector3(-0.1, -0.1, 0) },
  },
  aorta: {
    title: 'Aorta & Arch Branches',
    tag: 'Oxygenated',
    deox: false,
    desc: 'The largest artery in the body; distributes oxygen-rich blood to the head, arms, and lower body.',
    metric: 'Diameter: ~2.5–3.0 cm · High elasticity',
    cam: { pos: new THREE.Vector3(0.3, 2.7, 2.8), target: new THREE.Vector3(0.05, 0.75, 0) },
  },
  svc: {
    title: 'Vena Cava (SVC / IVC)',
    tag: 'Deoxygenated',
    deox: true,
    desc: 'Major veins returning oxygen-poor blood from the upper and lower body into the right atrium.',
    metric: 'Low-pressure return · Continuous inflow',
    cam: { pos: new THREE.Vector3(-2.6, 1.4, 2.4), target: new THREE.Vector3(-0.25, 0.45, 0) },
  },
};

const stateCaptions = {
  72: 'Resting baseline · ~5.0 L/min output',
  110: 'Moderate activity · ~9.5 L/min output',
  145: 'Peak exertion · ~16+ L/min output',
};

const infoCard = document.getElementById('infoCard');
const infoTitle = document.getElementById('infoTitle');
const infoDesc = document.getElementById('infoDesc');
const infoTag = document.getElementById('infoTag');
const infoMetric = document.getElementById('infoMetric');
const bpmDisplay = document.getElementById('bpmDisplay');
const phaseBadge = document.getElementById('phaseBadge');
const stateCaption = document.getElementById('stateCaption');

document.getElementById('closeInfo')?.addEventListener('click', () => {
  infoCard?.classList.add('hidden');
  document.querySelectorAll('.options[data-category="focus"] .opt-btn').forEach((b) => b.classList.remove('active'));
});

// 5. State & UI Controls
let targetBPM = 72;

document.querySelectorAll('.options[data-category="bpm"] .opt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.options[data-category="bpm"] .opt-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    targetBPM = Number(btn.dataset.value);
    if (bpmDisplay) bpmDisplay.textContent = String(targetBPM);
    if (stateCaption) stateCaption.textContent = stateCaptions[targetBPM] || '';
  });
});

document.querySelectorAll('.options[data-category="focus"] .opt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const info = anatomyInfo[btn.dataset.value];
    if (!info) return;

    document.querySelectorAll('.options[data-category="focus"] .opt-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    infoTitle.textContent = info.title;
    infoDesc.textContent = info.desc;
    infoTag.textContent = info.tag;
    infoTag.classList.toggle('deox', info.deox);
    infoMetric.textContent = info.metric;
    infoCard?.classList.remove('hidden');

    desiredCamPos = info.cam.pos.clone();
    desiredTarget = info.cam.target.clone();
  });
});

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = cameraPresets[btn.dataset.view];
    if (preset) {
      desiredCamPos = preset.pos.clone();
      desiredTarget = preset.target.clone();
    }
  });
});

document.getElementById('resetBtn')?.addEventListener('click', () => {
  targetBPM = 72;
  if (bpmDisplay) bpmDisplay.textContent = '72';
  if (stateCaption) stateCaption.textContent = stateCaptions[72];
  infoCard?.classList.add('hidden');
  document.querySelectorAll('.options[data-category="focus"] .opt-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.options[data-category="bpm"] .opt-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.value === '72');
  });
  document.querySelectorAll('.cam-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === 'front');
  });
  desiredCamPos = cameraPresets.front.pos.clone();
  desiredTarget = cameraPresets.front.target.clone();
});

const drawerToggle = document.getElementById('drawerToggle');
const configPanel = document.getElementById('ui');

drawerToggle?.addEventListener('click', () => {
  const isOpen = configPanel.classList.toggle('open');
  drawerToggle.textContent = isOpen ? 'Hide Controls ▼' : 'Controls ▲';
});

// 6. WebXR AR Hit-Test Tabletop Placement
let hitTestSource = null;
let hitTestSourceRequested = false;
let placedInAR = false;

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.11, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.DoubleSide })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

const controller = renderer.xr.getController(0);
controller.addEventListener('select', () => {
  if (!renderer.xr.isPresenting || !reticle.visible) return;
  heartRoot.position.setFromMatrixPosition(reticle.matrix);
  heartRoot.position.y += 0.22;
  heartRoot.scale.setScalar(0.18);
  heartRoot.visible = true;
  placedInAR = true;
});
scene.add(controller);

renderer.xr.addEventListener('sessionstart', () => {
  scene.background = null;
  controls.enabled = false;
  heartRoot.visible = false;
  placedInAR = false;
  document.querySelector('.camera-bar')?.style.setProperty('display', 'none');
});

renderer.xr.addEventListener('sessionend', () => {
  window.location.reload();
});

// 7. Live ECG Waveform Canvas
const ecgCanvas = document.getElementById('ecgCanvas');
const ecgCtx = ecgCanvas ? ecgCanvas.getContext('2d') : null;
const ecgHistory = new Array(160).fill(0);

function sampleECG(phase) {
  const p = 0.14 * Math.exp(-Math.pow((phase - 0.16) / 0.032, 2));
  const q = -0.18 * Math.exp(-Math.pow((phase - 0.25) / 0.012, 2));
  const r = 1.0 * Math.exp(-Math.pow((phase - 0.28) / 0.014, 2));
  const s = -0.32 * Math.exp(-Math.pow((phase - 0.31) / 0.014, 2));
  const tWave = 0.26 * Math.exp(-Math.pow((phase - 0.48) / 0.055, 2));
  return p + q + r + s + tWave;
}

function drawECG(phase) {
  if (!ecgCtx || !ecgCanvas) return;
  const w = ecgCanvas.width;
  const h = ecgCanvas.height;

  ecgHistory.shift();
  ecgHistory.push(sampleECG(phase));

  ecgCtx.clearRect(0, 0, w, h);

  ecgCtx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ecgCtx.lineWidth = 1;
  ecgCtx.beginPath();
  ecgCtx.moveTo(0, h * 0.72);
  ecgCtx.lineTo(w, h * 0.72);
  ecgCtx.stroke();

  ecgCtx.strokeStyle = '#e11d48';
  ecgCtx.lineWidth = 1.8;
  ecgCtx.lineJoin = 'round';
  ecgCtx.beginPath();

  for (let i = 0; i < ecgHistory.length; i++) {
    const x = (i / (ecgHistory.length - 1)) * w;
    const y = h * 0.72 - ecgHistory[i] * (h * 0.56);
    if (i === 0) ecgCtx.moveTo(x, y);
    else ecgCtx.lineTo(x, y);
  }
  ecgCtx.stroke();
}

// 8. Resize & Render Loop
const clock = new THREE.Clock();
let phase = 0;

window.addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.fov = aspect < 0.85 ? 52 : 40;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop((timestamp, frame) => {
  const dt = Math.min(clock.getDelta(), 0.05);
  phase = (phase + dt * (targetBPM / 60)) % 1;

  if (phaseBadge) {
    const isSystole = phase > 0.18 && phase < 0.42;
    phaseBadge.textContent = isSystole ? 'Systole' : 'Diastole';
    phaseBadge.classList.toggle('systole', isSystole);
  }

  const lub = Math.exp(-Math.pow((phase - 0.12) / 0.05, 2));
  const dub = 0.6 * Math.exp(-Math.pow((phase - 0.28) / 0.045, 2));
  const pulse = 1 + 0.055 * (lub + dub);

  drawECG(phase);

  if (!renderer.xr.isPresenting || placedInAR) {
    const baseScale = renderer.xr.isPresenting ? 0.18 : 1.0;
    heartRoot.scale.setScalar(baseScale * pulse);
  }

  if (frame && renderer.xr.isPresenting) {
    const referenceSpace = renderer.xr.getReferenceSpace();
    const session = renderer.xr.getSession();

    if (!hitTestSourceRequested) {
      session.requestReferenceSpace('viewer').then((viewerSpace) => {
        session.requestHitTestSource({ space: viewerSpace }).then((source) => {
          hitTestSource = source;
        });
      });
      session.addEventListener('end', () => {
        hitTestSourceRequested = false;
        hitTestSource = null;
      });
      hitTestSourceRequested = true;
    }

    if (hitTestSource) {
      const hitResults = frame.getHitTestResults(hitTestSource);
      if (hitResults.length > 0) {
        reticle.visible = !placedInAR;
        reticle.matrix.fromArray(hitResults[0].getPose(referenceSpace).transform.matrix);
      } else {
        reticle.visible = false;
      }
    }
  } else {
    if (desiredCamPos && desiredTarget) {
      camera.position.lerp(desiredCamPos, 0.08);
      controls.target.lerp(desiredTarget, 0.08);
      if (camera.position.distanceTo(desiredCamPos) < 0.02) {
        desiredCamPos = null;
        desiredTarget = null;
      }
    }
    controls.update();
  }

  renderer.render(scene, camera);
});