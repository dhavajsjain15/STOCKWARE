import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function Product3DViewer({ sku = 'SKU-WM01', name = 'Wireless Ergonomic Mouse' }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 320;
    const height = mount.clientHeight || 220;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 2, 5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    // Lights
    const amb = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(amb);

    const spot = new THREE.PointLight(0x6366f1, 3, 20);
    spot.position.set(5, 5, 5);
    scene.add(spot);

    const rim = new THREE.PointLight(0x06b6d4, 2, 20);
    rim.position.set(-5, -2, -5);
    scene.add(rim);

    // Generate Distinct 3D Geometry Based on Product Category/SKU
    const productGroup = new THREE.Group();

    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      wireframe: true,
      roughness: 0.2,
      metalness: 0.8
    });

    const solidMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.3,
      metalness: 0.7,
      transparent: true,
      opacity: 0.85
    });

    if (sku.includes('WM01')) {
      // Ergonomic Mouse Geometry (curved ellipsoid)
      const mouseGeo = new THREE.SphereGeometry(1.2, 24, 16);
      mouseGeo.scale(0.8, 0.5, 1.4);
      const m1 = new THREE.Mesh(mouseGeo, solidMat);
      const m2 = new THREE.Mesh(mouseGeo, wireMat);
      productGroup.add(m1);
      productGroup.add(m2);

      // Scroll wheel
      const wheelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16);
      const wheel = new THREE.Mesh(wheelGeo, new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
      wheel.position.set(0, 0.35, 0.5);
      productGroup.add(wheel);
    } else if (sku.includes('KB02')) {
      // Mechanical Keyboard Geometry
      const kbGeo = new THREE.BoxGeometry(2.6, 0.25, 1.2);
      productGroup.add(new THREE.Mesh(kbGeo, solidMat));
      productGroup.add(new THREE.Mesh(kbGeo, wireMat));

      // Keycaps grid
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 10; c++) {
          const key = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.1, 0.18),
            new THREE.MeshStandardMaterial({ color: 0x4f46e5 })
          );
          key.position.set(-1.0 + c * 0.22, 0.2, -0.4 + r * 0.26);
          productGroup.add(key);
        }
      }
    } else if (sku.includes('HB03')) {
      // USB-C Hub Geometry
      const hubGeo = new THREE.BoxGeometry(1.8, 0.22, 0.7);
      productGroup.add(new THREE.Mesh(hubGeo, solidMat));
      productGroup.add(new THREE.Mesh(hubGeo, wireMat));

      // Ports
      [-0.5, 0, 0.5].forEach((px) => {
        const port = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.08, 0.1),
          new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
        );
        port.position.set(px, 0, 0.36);
        productGroup.add(port);
      });
    } else if (sku.includes('TM04')) {
      // Water Tumbler Geometry
      const tumblerGeo = new THREE.CylinderGeometry(0.7, 0.55, 2.2, 24);
      productGroup.add(new THREE.Mesh(tumblerGeo, solidMat));
      productGroup.add(new THREE.Mesh(tumblerGeo, wireMat));

      // Lid
      const lidGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.25, 24);
      const lid = new THREE.Mesh(lidGeo, new THREE.MeshStandardMaterial({ color: 0x6366f1 }));
      lid.position.y = 1.2;
      productGroup.add(lid);
    } else {
      // Noise Cancelling Headphones Geometry
      const bandGeo = new THREE.TorusGeometry(1.0, 0.1, 16, 32, Math.PI);
      const band = new THREE.Mesh(bandGeo, wireMat);
      band.rotation.z = Math.PI;
      band.position.y = 0.4;
      productGroup.add(band);

      [-1.0, 1.0].forEach((cx) => {
        const earGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 20);
        const ear = new THREE.Mesh(earGeo, solidMat);
        ear.rotation.z = Math.PI / 2;
        ear.position.set(cx, -0.4, 0);
        productGroup.add(ear);
        productGroup.add(new THREE.Mesh(earGeo, wireMat));
      });
    }

    scene.add(productGroup);

    // Orbit Animation Loop
    let animId;
    let clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      productGroup.rotation.y = t * 0.9;
      productGroup.rotation.x = Math.sin(t * 0.6) * 0.2;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      if (mount && renderer.domElement) {
        mount.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [sku, name]);

  return (
    <div className="relative w-full h-[200px] bg-slate-950/80 rounded-2xl border border-indigo-500/30 overflow-hidden shadow-inner flex items-center justify-center">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute top-2 left-2 text-[10px] font-mono font-bold text-cyan-400 bg-slate-900/80 px-2 py-0.5 rounded-md border border-slate-800">
        Holographic Specimen • {sku}
      </div>
      <div className="absolute bottom-2 right-2 text-[10px] text-slate-400">
        Continuous 3D Spatial Rotation
      </div>
    </div>
  );
}
