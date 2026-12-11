'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function ThreeBookIcon() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0, 1.45, 3.1);
    camera.lookAt(0, 0, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 72, container.clientHeight || 72);
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(2.5, 4, 3);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd4d4d4, 0.6);
    fillLight.position.set(-3, 2, -2);
    scene.add(fillLight);

    const bookGroup = new THREE.Group();
    bookGroup.rotation.x = 0.28;
    bookGroup.rotation.y = -0.18;
    scene.add(bookGroup);

    const coverMat = new THREE.MeshStandardMaterial({
      color: 0x171717,
      roughness: 0.4,
      metalness: 0.2,
    });
    const pageMat = new THREE.MeshStandardMaterial({
      color: 0xfafafa,
      roughness: 0.55,
      metalness: 0.05,
    });
    const turningPageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    // Cover & spine
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 1.24), coverMat);
    leftCover.position.set(-0.5, -0.08, 0);
    leftCover.rotation.z = -0.06;

    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 1.24), coverMat);
    rightCover.position.set(0.5, -0.08, 0);
    rightCover.rotation.z = 0.06;

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.24, 16), coverMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(0, -0.1, 0);

    // Static page blocks
    const leftStack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.09, 1.14), pageMat);
    leftStack.position.set(-0.46, 0, 0);
    leftStack.rotation.z = -0.06;

    const rightStack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.09, 1.14), pageMat);
    rightStack.position.set(0.46, 0, 0);
    rightStack.rotation.z = 0.06;

    bookGroup.add(leftCover, rightCover, spine, leftStack, rightStack);

    // 3 continuously flipping pages pivoted at spine (x = 0)
    const pageGeo = new THREE.BoxGeometry(0.86, 0.015, 1.12);
    pageGeo.translate(0.43, 0, 0);

    const turningPages: { mesh: THREE.Mesh; offset: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(pageGeo, turningPageMat);
      mesh.position.set(0, 0.055, 0);
      bookGroup.add(mesh);
      turningPages.push({ mesh, offset: i / 3 });
    }

    const syncTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      coverMat.color.setHex(isDark ? 0x262626 : 0x111111);
      pageMat.color.setHex(isDark ? 0xf5f5f5 : 0xfafafa);
      turningPageMat.color.setHex(0xffffff);
    };
    syncTheme();

    const themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      bookGroup.position.y = Math.sin(t * 2) * 0.05;
      bookGroup.rotation.y = -0.18 + Math.sin(t * 0.9) * 0.08;

      for (const p of turningPages) {
        const cycle = (t * 0.42 + p.offset) % 1;
        // Smoothly flip from right (0.06 rad) to left (Math.PI - 0.06 rad)
        const ease = 0.5 - 0.5 * Math.cos(Math.min(cycle / 0.72, 1) * Math.PI);
        p.mesh.rotation.z = 0.06 + ease * (Math.PI - 0.12);
        p.mesh.visible = cycle < 0.88;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      themeObserver.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="mx-auto mb-3 h-20 w-20" aria-hidden="true" />;
}
