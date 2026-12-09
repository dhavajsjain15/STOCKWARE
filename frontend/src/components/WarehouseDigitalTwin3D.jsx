import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Create high-res dynamic 2D canvas texture for 3D billboard labels
function createLabelTexture(sku, name, stock, isAlert) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Background rounded plate
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.roundRect(4, 4, 248, 120, 16);
  ctx.fill();

  ctx.strokeStyle = isAlert ? '#ef4444' : '#10b981';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.length > 16 ? name.substring(0, 15) + '…' : name, 128, 40);

  // SKU Subtitle
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(sku, 128, 66);

  // Stock Units Badge
  ctx.fillStyle = isAlert ? '#f87171' : '#34d399';
  ctx.font = 'bold 22px Inter, system-ui, sans-serif';
  ctx.fillText(`${stock} Units`, 128, 102);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

// Create suspended glowing neon aisle signage texture
function createAisleSignTexture(text, accentColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Plate background
  ctx.fillStyle = 'rgba(10, 15, 30, 0.92)';
  ctx.roundRect(6, 6, 500, 116, 20);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Glow line
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 14;

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 75);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

export default function WarehouseDigitalTwin3D({
  inventory = [],
  onSelectItem,
  selectedItemId,
  isDark = false
}) {
  const mountRef = useRef(null);
  const [hoveredItem, setHoveredItem] = useState(null);
  const [cameraMode, setCameraMode] = useState('ISOMETRIC'); // ISOMETRIC | DRONE | TOPDOWN | AISLE_A | AISLE_B | AISLE_C
  const cameraModeRef = useRef('ISOMETRIC');
  const selectedIndexRef = useRef(null);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    if (selectedItemId && inventory.length > 0) {
      const idx = inventory.findIndex((it) => it.id === selectedItemId);
      selectedIndexRef.current = idx !== -1 ? idx : null;
    }
  }, [selectedItemId, inventory]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 900;
    const height = mount.clientHeight || 420;

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060913);
    scene.fog = new THREE.FogExp2(0x060913, 0.025);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 600);
    camera.position.set(26, 26, 32);
    camera.lookAt(0, 2, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    // 2. Lighting System
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    scene.add(ambientLight);

    const mainSpot = new THREE.DirectionalLight(0x818cf8, 3.4);
    mainSpot.position.set(20, 40, 15);
    mainSpot.castShadow = true;
    mainSpot.shadow.mapSize.width = 1024;
    mainSpot.shadow.mapSize.height = 1024;
    scene.add(mainSpot);

    const cyanRim = new THREE.DirectionalLight(0x06b6d4, 2.5);
    cyanRim.position.set(-22, 16, -22);
    scene.add(cyanRim);

    // 3. Grid Floor & Reflective Ground
    const gridHelper = new THREE.GridHelper(52, 52, 0x6366f1, 0x1e293b);
    gridHelper.position.y = -0.05;
    scene.add(gridHelper);

    const groundGeo = new THREE.PlaneGeometry(60, 60);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x070b16,
      roughness: 0.45,
      metalness: 0.35
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    // 4. Floating Atmospheric Dust Particles
    const particleCount = 350;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let p = 0; p < particleCount * 3; p += 3) {
      particlePositions[p] = (Math.random() - 0.5) * 44;
      particlePositions[p + 1] = Math.random() * 16;
      particlePositions[p + 2] = (Math.random() - 0.5) * 44;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x06b6d4,
      size: 0.14,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // 5. Overhead Aisle Signage Signs
    const aislesConfig = [
      { name: 'AISLE A • COMPUTING & HARDWARE', z: -7.5, color: '#38bdf8' },
      { name: 'AISLE B • AUDIO & WEARABLES', z: 0.0, color: '#818cf8' },
      { name: 'AISLE C • SMART OFFICE & HOME', z: 7.5, color: '#34d399' }
    ];

    aislesConfig.forEach((aisle) => {
      const signTex = createAisleSignTexture(aisle.name, aisle.color);
      const signMat = new THREE.SpriteMaterial({ map: signTex, transparent: true, opacity: 0.95 });
      const signSprite = new THREE.Sprite(signMat);
      signSprite.position.set(-17.5, 8.2, aisle.z);
      signSprite.scale.set(6.4, 1.6, 1.0);
      scene.add(signSprite);

      // Hanging structural cables
      const cableGeo = new THREE.CylinderGeometry(0.03, 0.03, 3.5);
      const cableMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
      const cable1 = new THREE.Mesh(cableGeo, cableMat);
      cable1.position.set(-19.5, 9.8, aisle.z);
      scene.add(cable1);
      const cable2 = new THREE.Mesh(cableGeo, cableMat);
      cable2.position.set(-15.5, 9.8, aisle.z);
      scene.add(cable2);
    });

    // 6. Multi-Aisle Warehouse Racks & Pallets
    const bayMeshes = [];
    const xPositions = [-12, -6, 0, 6, 12]; // 5 bays along X axis

    inventory.forEach((item, index) => {
      const isReorder = item.status === 'REORDER_NEEDED';

      // Determine Aisle assignment (0=A, 1=B, 2=C)
      let aisleIndex = Math.floor(index / 5);
      if (item.warehouse_location?.includes('Aisle A')) aisleIndex = 0;
      else if (item.warehouse_location?.includes('Aisle B')) aisleIndex = 1;
      else if (item.warehouse_location?.includes('Aisle C')) aisleIndex = 2;

      const bayIndex = index % 5;
      const posX = xPositions[bayIndex] ?? ((index % 5) * 6 - 12);
      const posZ = aislesConfig[Math.min(aisleIndex, 2)].z;

      const bayGroup = new THREE.Group();
      bayGroup.position.set(posX, 0, posZ);
      bayGroup.userData = { item, index, aisleIndex };

      // Upright Posts
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
      [-1.35, 1.35].forEach((xOff) => {
        [-0.95, 0.95].forEach((zOff) => {
          const postGeo = new THREE.BoxGeometry(0.16, 6.2, 0.16);
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(xOff, 3.1, zOff);
          post.castShadow = true;
          bayGroup.add(post);
        });
      });

      // Shelves (3 levels)
      const shelfMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 });
      [0.2, 2.2, 4.2].forEach((yLvl) => {
        const shelfGeo = new THREE.BoxGeometry(2.85, 0.12, 2.05);
        const shelf = new THREE.Mesh(shelfGeo, shelfMat);
        shelf.position.y = yLvl;
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        bayGroup.add(shelf);
      });

      // Stock Level Boxes
      const visibleBoxes = Math.min(6, Math.max(1, Math.round(item.current_stock / 15)));
      const boxMat = new THREE.MeshStandardMaterial({
        color: isReorder ? 0xef4444 : 0x10b981,
        roughness: 0.3,
        metalness: 0.35,
        emissive: isReorder ? 0x7f1d1d : 0x064e3b,
        emissiveIntensity: 0.45
      });

      for (let b = 0; b < visibleBoxes; b++) {
        const boxGeo = new THREE.BoxGeometry(0.85, 0.65, 0.85);
        const box = new THREE.Mesh(boxGeo, boxMat);
        const level = Math.floor(b / 2);
        const col = b % 2;
        box.position.set(
          col === 0 ? -0.55 : 0.55,
          0.6 + level * 2.0,
          0
        );
        box.castShadow = true;
        box.receiveShadow = true;
        bayGroup.add(box);
      }

      // 3D Floating Billboard Label
      const labelTex = createLabelTexture(item.sku, item.name, item.current_stock, isReorder);
      const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, opacity: 0.95 });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.position.set(0, 7.0, 0);
      labelSprite.scale.set(3.4, 1.7, 1.0);
      bayGroup.add(labelSprite);

      // Rotating Holographic Crystal Beacon
      const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);
      const crystalMat = new THREE.MeshStandardMaterial({
        color: isReorder ? 0xf87171 : 0x34d399,
        emissive: isReorder ? 0xef4444 : 0x10b981,
        emissiveIntensity: 0.9,
        wireframe: true
      });
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.y = 5.6;
      crystal.name = 'crystal';
      bayGroup.add(crystal);

      // Glowing PointLight
      const beaconLight = new THREE.PointLight(
        isReorder ? 0xef4444 : 0x10b981,
        isReorder ? 2.2 : 1.4,
        7.5
      );
      beaconLight.position.y = 5.6;
      bayGroup.add(beaconLight);

      scene.add(bayGroup);
      bayMeshes.push(bayGroup);
    });

    // 7. Dual Autonomous Guided Robot Vehicles (AGV 1 & AGV 2)
    function buildAGV(colorHex) {
      const agvGroup = new THREE.Group();
      const agvMat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.7, roughness: 0.3 });
      const agvBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 1.1), agvMat);
      agvBody.position.y = 0.3;
      agvBody.castShadow = true;
      agvGroup.add(agvBody);

      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
      [-0.6, 0.6].forEach((wx) => {
        [-0.55, 0.55].forEach((wz) => {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), wheelMat);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.18, wz);
          agvGroup.add(wheel);
        });
      });

      // Amber Flasher Beacon
      const flasher = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      flasher.position.set(0, 0.6, 0);
      flasher.name = 'flasher';
      agvGroup.add(flasher);

      // Cargo Pallet
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.7, 0.8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
      );
      cargo.position.set(0, 0.85, 0);
      cargo.castShadow = true;
      agvGroup.add(cargo);

      return agvGroup;
    }

    const agv1 = buildAGV(0x3b82f6); // AGV 1: Blue (Corridor A-B at z = -3.75)
    scene.add(agv1);

    const agv2 = buildAGV(0x8b5cf6); // AGV 2: Purple (Corridor B-C at z = +3.75)
    scene.add(agv2);

    // 8. Sweeping LiDAR Laser Plane
    const scannerGeo = new THREE.CylinderGeometry(0.04, 0.04, 34, 8);
    const scannerMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.75
    });
    const scanner = new THREE.Mesh(scannerGeo, scannerMat);
    scanner.rotation.z = Math.PI / 2;
    scanner.position.set(0, 3.5, 0);
    scene.add(scanner);

    // 9. Mouse Raycasting Interactivity
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(-100, -100);

    const onMouseMove = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onClick = () => {
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(scene.children, true);
      if (intersects.length > 0) {
        let parent = intersects[0].object;
        while (parent && !parent.userData?.item) {
          parent = parent.parent;
        }
        if (parent?.userData?.item && onSelectItem) {
          onSelectItem(parent.userData.item);
        }
      }
    };

    renderer.domElement.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('click', onClick);

    // 10. Animation Loop
    let animationFrameId;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Animate AGV 1 (in Corridor A-B, z = -3.75)
      agv1.position.x = Math.sin(elapsed * 0.45) * 14;
      agv1.position.z = -3.75;
      agv1.rotation.y = Math.cos(elapsed * 0.45) > 0 ? Math.PI / 2 : -Math.PI / 2;

      // Animate AGV 2 (in Corridor B-C, z = +3.75, antiphase)
      agv2.position.x = -Math.sin(elapsed * 0.45) * 14;
      agv2.position.z = 3.75;
      agv2.rotation.y = Math.cos(elapsed * 0.45) < 0 ? Math.PI / 2 : -Math.PI / 2;

      // Pulse AGV flashers
      const flasher1 = agv1.getObjectByName('flasher');
      if (flasher1) flasher1.visible = Math.floor(elapsed * 5) % 2 === 0;
      const flasher2 = agv2.getObjectByName('flasher');
      if (flasher2) flasher2.visible = Math.floor(elapsed * 5) % 2 === 0;

      // LiDAR laser sweep
      scanner.position.x = Math.sin(elapsed * 1.5) * 15;

      // Animate floating crystal beacons
      bayMeshes.forEach((group, idx) => {
        const crystal = group.getObjectByName('crystal');
        if (crystal) {
          crystal.rotation.y = elapsed * 2.2;
          crystal.rotation.x = Math.sin(elapsed + idx) * 0.4;
          crystal.position.y = 5.6 + Math.sin(elapsed * 3 + idx) * 0.25;
        }

        // Highlight selected bay with gentle elevation pulse
        if (selectedIndexRef.current === idx) {
          group.position.y = Math.sin(elapsed * 4) * 0.15;
        } else {
          group.position.y = 0;
        }
      });

      // Particle subtle drift
      particles.rotation.y = elapsed * 0.02;

      // Camera Position Interpolations
      const mode = cameraModeRef.current;
      if (mode === 'ISOMETRIC') {
        camera.position.lerp(new THREE.Vector3(26, 26, 32), 0.04);
        camera.lookAt(0, 2, 0);
      } else if (mode === 'DRONE') {
        const radius = 34;
        const speed = 0.35;
        const camX = Math.sin(elapsed * speed) * radius;
        const camZ = Math.cos(elapsed * speed) * radius;
        camera.position.lerp(new THREE.Vector3(camX, 22, camZ), 0.05);
        camera.lookAt(0, 3, 0);
      } else if (mode === 'TOPDOWN') {
        camera.position.lerp(new THREE.Vector3(0, 42, 0.1), 0.05);
        camera.lookAt(0, 0, 0);
      } else if (mode === 'AISLE_A') {
        camera.position.lerp(new THREE.Vector3(18, 14, -7.5), 0.05);
        camera.lookAt(0, 3, -7.5);
      } else if (mode === 'AISLE_B') {
        camera.position.lerp(new THREE.Vector3(18, 14, 0), 0.05);
        camera.lookAt(0, 3, 0);
      } else if (mode === 'AISLE_C') {
        camera.position.lerp(new THREE.Vector3(18, 14, 7.5), 0.05);
        camera.lookAt(0, 3, 7.5);
      }

      // Hover Raycasting
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(scene.children, true);
      let foundItem = null;
      if (intersects.length > 0) {
        let parent = intersects[0].object;
        while (parent && !parent.userData?.item) {
          parent = parent.parent;
        }
        if (parent?.userData?.item) {
          foundItem = parent.userData.item;
        }
      }
      setHoveredItem(foundItem);

      renderer.render(scene, camera);
    };

    animate();

    // Handle Window Resize
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('click', onClick);
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [inventory, onSelectItem, isDark]);

  return (
    <div className={`relative w-full h-[460px] rounded-2xl overflow-hidden border shadow-xl transition-all duration-300 ${
      isDark
        ? 'border-slate-800 bg-slate-950/90 shadow-2xl'
        : 'border-slate-200/90 bg-slate-900 shadow-slate-200/60'
    }`}>
      {/* 3D WebGL Canvas Mount Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Overlay: Telemetry HUD Banner */}
      <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        <div className={`flex items-center gap-3 backdrop-blur-md px-3.5 py-1.5 rounded-xl border pointer-events-auto shadow-sm ${
          isDark
            ? 'bg-slate-900/85 border-slate-700 text-slate-300'
            : 'bg-white/95 border-slate-200 text-slate-800'
        }`}>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-mono font-bold tracking-wider text-emerald-600 dark:text-emerald-400 uppercase">
              3D Warehouse Digital Twin
            </span>
          </div>
          <span className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {inventory.length} Bays • 3 Aisles • 2 AGVs
          </span>
        </div>

        {/* Camera View Mode Selectors */}
        <div className={`flex items-center gap-1 backdrop-blur-md p-1 rounded-xl border pointer-events-auto shadow-sm ${
          isDark
            ? 'bg-slate-900/85 border-slate-700'
            : 'bg-white/95 border-slate-200'
        }`}>
          {[
            { id: 'ISOMETRIC', label: 'Isometric' },
            { id: 'DRONE', label: '360° Orbit' },
            { id: 'TOPDOWN', label: 'Radar Top' },
            { id: 'AISLE_A', label: 'Aisle A' },
            { id: 'AISLE_B', label: 'Aisle B' },
            { id: 'AISLE_C', label: 'Aisle C' },
          ].map((mode) => (
            <button
              key={mode.id}
              onClick={() => setCameraMode(mode.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                cameraMode === mode.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Floating Telemetry Hover Card */}
      {hoveredItem && (
        <div className={`absolute bottom-4 left-4 backdrop-blur-md p-3 rounded-xl border shadow-xl pointer-events-none flex items-center gap-3.5 animate-fade-in ${
          isDark
            ? 'bg-slate-900/90 border-indigo-500/50 text-white'
            : 'bg-white/95 border-indigo-200 text-slate-900'
        }`}>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 flex items-center justify-center border border-indigo-200 dark:border-indigo-400/30 text-indigo-600 dark:text-indigo-300 font-mono font-bold text-sm">
            {hoveredItem.sku.split('-')[1]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">{hoveredItem.name}</span>
              <span className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>({hoveredItem.sku})</span>
            </div>
            <div className="flex items-center gap-3 text-xs mt-1">
              <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                Stock: <strong className={hoveredItem.status === 'REORDER_NEEDED' ? 'text-rose-500 font-bold' : 'text-emerald-600 font-bold'}>{hoveredItem.current_stock}</strong>
              </span>
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Location: <strong>{hoveredItem.warehouse_location}</strong></span>
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>ML Forecast: <strong className="text-indigo-600 dark:text-indigo-400">{hoveredItem.rounded_demand} units</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* Legend & Instructions Badge */}
      <div className={`absolute bottom-4 right-4 backdrop-blur-sm px-3 py-1.5 rounded-lg border text-[11px] font-mono pointer-events-none flex items-center gap-3 shadow-sm ${
        isDark
          ? 'bg-slate-900/80 border-slate-800 text-slate-400'
          : 'bg-white/90 border-slate-200 text-slate-600'
      }`}>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block"></span> Optimal Stock
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block"></span> Reorder Needed
        </span>
        <span>• Click bay to inspect</span>
      </div>
    </div>
  );
}
