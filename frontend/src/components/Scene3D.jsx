import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildCommercialGreenhouse } from '../scene/greenhouse';
import { buildOpenFieldSite } from '../scene/openField';
import { createSkyDome, heatColor, sampleHeatGrid } from '../scene/materials';

const GH_PRESETS = [
  { id: 'full', label: 'Full Facility', pos: [26, 15, 26], target: [0, 1.6, 0] },
  { id: 'weather', label: 'Weather & Entry', pos: [-26, 7.5, 18], target: [-19, 2.2, 10] },
  { id: 'tomato', label: 'Zone 1: Tomato', pos: [-11, 5.5, 12], target: [-12.5, 1.5, 1.5] },
  { id: 'capsicum', label: 'Zone 2: Capsicum (Cocopeat)', pos: [1.5, 5.2, 12], target: [0, 1.2, 1.5] },
  { id: 'gerbera', label: 'Zone 3: Gerbera & NFT', pos: [14, 5.2, 12], target: [11.2, 0.9, 1.5] },
  { id: 'fertigation', label: 'Fertigation Room', pos: [-10.5, 6.2, -18], target: [-8.5, 1.6, -10.2] },
  { id: 'solar', label: 'SCADA, Nursery & Solar', pos: [14, 6.8, -20], target: [8.5, 1.8, -11.0] },
  { id: 'cooling', label: 'Cooling Pads & Fans', pos: [-2, 6.2, 18], target: [-4, 2.0, 8.5] },
];

const OF_PRESETS = [
  { id: 'full', label: 'Full Site', pos: [27, 17, 26], target: [0, 0.6, 0] },
  { id: 'weather', label: 'Weather Station', pos: [-24, 6.5, 15], target: [-19.5, 2.2, 9.5] },
  { id: 'tomato', label: 'Tomato Plot', pos: [-11, 6.5, 13], target: [-11.9, 1.0, 1.0] },
  { id: 'capsicum', label: 'Capsicum Plot', pos: [0, 6.5, 13], target: [0, 0.8, 1.0] },
  { id: 'gerbera', label: 'Gerbera Plot', pos: [12, 6.5, 13], target: [11.9, 0.6, 1.0] },
  { id: 'solar', label: 'Solar & Pump Skid', pos: [-15, 6.5, -20], target: [-9, 1.4, -14] },
];

export default function Scene3D({
  twin,
  unifiedData,
  viewMode,
  heatmaps,
  activeLayer,
  showHeatmap,
  stageOverride = 'auto',
  triggers,
  onSelectEntity,
}) {
  const mountRef = useRef(null);
  const animGoalRef = useRef(null);

  const [activePreset, setActivePreset] = useState('full');
  const [showKey, setShowKey] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isGh = twin?.system === 'greenhouse';
  const presets = isGh ? GH_PRESETS : OF_PRESETS;

  const jumpCamera = (preset) => {
    setActivePreset(preset.id);
    animGoalRef.current = {
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  };

  useEffect(() => {
    setActivePreset('full');
    animGoalRef.current = null;
  }, [twin?.system]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !twin) return;

    const width = container.clientWidth || 980;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2eb);
    scene.fog = new THREE.Fog(0xeef2eb, 58, 140);
    scene.add(createSkyDome());

    const initPreset = (isGh ? GH_PRESETS : OF_PRESETS)[0];
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 240);
    camera.position.set(...initPreset.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(...initPreset.target);

    // Daylight Studio Lighting: HemisphereLight + Shadow-Casting Sun + 3 Interior Bay Fill Lights
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0xd8dfd4, 1.35));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sun.position.set(24, 36, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    scene.add(sun);

    if (isGh) {
      [-12.0, 0.0, 11.5].forEach((bx) => {
        const bayFill = new THREE.PointLight(0xffffff, 0.65, 22);
        bayFill.position.set(bx, 4.2, 1.5);
        scene.add(bayFill);
      });
    }

    const clickable = [];
    const spinningParts = [];
    const camHeads = [];
    const flowPaths = [];
    const droneObjects = [];
    const heatGrid = heatmaps?.layers?.[activeLayer] || null;

    const onRegisterClick = (obj, payload) => {
      obj.userData = payload;
      clickable.push(obj);
    };

    const cleanupBuilder = isGh
      ? buildCommercialGreenhouse({
          scene,
          twin,
          unifiedData,
          viewMode,
          heatGrid,
          showHeatmap,
          stageOverride,
          triggers,
          spinningParts,
          camHeads,
          flowPaths,
          onRegisterClick,
        })
      : buildOpenFieldSite({
          scene,
          twin,
          unifiedData,
          viewMode,
          heatGrid,
          showHeatmap,
          stageOverride,
          triggers,
          spinningParts,
          camHeads,
          flowPaths,
          droneObjects,
          onRegisterClick,
        });

    // Optional translucent spatial heatmap mesh above canopy
    if (showHeatmap && heatGrid) {
      const rows = heatGrid.length;
      const cols = heatGrid[0].length;
      const hmGeo = new THREE.PlaneGeometry(33, 17, cols - 1, rows - 1);
      hmGeo.rotateX(-Math.PI / 2);
      const posAttr = hmGeo.attributes.position;
      const colors = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const norm = sampleHeatGrid(heatGrid, c / Math.max(1, cols - 1), r / Math.max(1, rows - 1));
          posAttr.setY(idx, (isGh ? 2.45 : 1.75) + norm * 0.28);
          const col = heatColor(norm);
          colors.push(col.r, col.g, col.b);
        }
      }
      hmGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      scene.add(
        new THREE.Mesh(
          hmGeo,
          new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
        )
      );
    }

    // Animated drip emitter mist / micro-droplets when drip solenoid trigger is open
    const dripDrops = [];
    if (triggers?.irrigationOpen) {
      const dropGeo = new THREE.SphereGeometry(0.045, 6, 6);
      const dropMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.78 });
      [-11.8, -10.0, -1.0, 1.0, 10.2, 12.2].forEach((bx, bIdx) => {
        for (let i = 0; i < 6; i++) {
          const drop = new THREE.Mesh(dropGeo, dropMat);
          const z = -6.5 + i * 2.5;
          drop.position.set(bx, 0.58, z);
          scene.add(drop);
          dripDrops.push({ mesh: drop, baseX: bx, z, phase: bIdx * 0.6 + i * 0.4 });
        }
      });
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickable, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && (!obj.userData || !obj.userData.title)) obj = obj.parent;
        if (obj?.userData?.title && onSelectEntity) {
          onSelectEntity(obj.userData);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      if (animGoalRef.current) {
        camera.position.lerp(animGoalRef.current.pos, 0.08);
        controls.target.lerp(animGoalRef.current.target, 0.08);
        if (camera.position.distanceTo(animGoalRef.current.pos) < 0.08) {
          animGoalRef.current = null;
        }
      }

      spinningParts.forEach((sp) => {
        sp.mesh.rotation[sp.axis] += sp.speed;
      });
      camHeads.forEach((cm) => {
        cm.rotation.y = Math.sin(elapsed * 0.45) * 0.35;
      });
      flowPaths.forEach((fp) => {
        fp.pulses.forEach((p) => {
          p.t = (p.t + dt * fp.speed) % 1.0;
          fp.curve.getPointAt(p.t, p.mesh.position);
        });
      });
      dripDrops.forEach((d) => {
        const cyc = (elapsed * 1.45 + d.phase) % 1;
        d.mesh.position.y = 0.62 - cyc * 0.46;
        d.mesh.scale.setScalar(1 - cyc * 0.35);
      });
      droneObjects.forEach((dr) => {
        dr.position.x = Math.sin(elapsed * 0.25) * 10.5;
        dr.position.z = 1.0 + Math.sin(elapsed * 0.5) * 4.5;
        dr.position.y = 6.2 + Math.sin(elapsed * 1.3) * 0.16;
        dr.rotation.y = Math.cos(elapsed * 0.25) * 0.35;
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      if (cleanupBuilder) cleanupBuilder();
      controls.dispose();
      renderer.dispose();
    };
  }, [twin, unifiedData, viewMode, heatmaps, activeLayer, showHeatmap, stageOverride, triggers, isFullscreen]);

  return (
    <div className={`viewport-shell ${isFullscreen ? 'fullscreen' : ''}`}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      <div className="cam-bar">
        <div className="cam-pills">
          {presets.map((pr) => (
            <button
              key={pr.id}
              className={`cam-pill ${activePreset === pr.id ? 'active' : ''}`}
              onClick={() => jumpCamera(pr)}
            >
              {pr.label}
            </button>
          ))}
        </div>
        <div className="cam-pills">
          <button className="cam-pill" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'Hide Key' : 'Show Key'}
          </button>
          <button className="cam-pill active" onClick={() => setIsFullscreen(!isFullscreen)}>
            {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          </button>
        </div>
      </div>

      {showKey && (
        <div className="legend-bar">
          <span className="leg-dot"><i style={{ background: '#0284c7' }} /> Raw Water</span>
          <span className="leg-dot"><i style={{ background: '#0d9488' }} /> Nutrient Solution</span>
          <span className="leg-dot"><i style={{ background: '#d97706' }} /> Solar / Electrical</span>
          <span className="leg-dot"><i style={{ background: '#15803d' }} /> Root Zone Probe</span>
          <span className="leg-dot"><i style={{ background: '#0f172a' }} /> Spore Cam / SCADA</span>
          <span style={{ color: '#64748b' }}>Click any 3D device, tank, crop zone, or weather station to inspect</span>
        </div>
      )}
    </div>
  );
}
