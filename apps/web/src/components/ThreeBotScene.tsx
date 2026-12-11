'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type AuthSceneMode = 'login' | 'signup' | 'forgot' | 'otp';

interface ThreeBotSceneProps {
  mode: AuthSceneMode;
  isTypingPassword?: boolean;
}

const MODE_COLORS: Record<AuthSceneMode, number> = {
  login: 0xffffff,
  signup: 0xe5e5e5,
  forgot: 0xd4d4d4,
  otp: 0xf5f5f5,
};

export function ThreeBotScene({ mode, isTypingPassword = false }: ThreeBotSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<AuthSceneMode>(mode);
  const typingPasswordRef = useRef<boolean>(isTypingPassword);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    typingPasswordRef.current = isTypingPassword;
  }, [isTypingPassword]);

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
    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100
    );
    camera.position.set(0, 0.15, 6.2);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(MODE_COLORS[modeRef.current], 3.5, 14);
    accentLight.position.set(-2.5, 1.5, 3);
    scene.add(accentLight);

    const rimLight = new THREE.PointLight(0xd4d4d4, 2.2, 12);
    rimLight.position.set(2.5, -1.5, -2);
    scene.add(rimLight);

    // Bot root group
    const botGroup = new THREE.Group();
    scene.add(botGroup);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.55;
    botGroup.add(headGroup);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x262626,
      metalness: 0.7,
      roughness: 0.22,
    });
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 36, 36), shellMat);
    headMesh.scale.set(1.12, 0.92, 0.96);
    headGroup.add(headMesh);

    // Visor
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x050505,
      metalness: 0.9,
      roughness: 0.1,
    });
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.84, 32, 24), visorMat);
    visor.scale.set(1.06, 0.62, 0.55);
    visor.position.set(0, 0.02, 0.52);
    headGroup.add(visor);

    // Glowing Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeGeo = new THREE.CapsuleGeometry(0.09, 0.14, 8, 16);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.3, 0.04, 0.95);
    rightEye.position.set(0.3, 0.04, 0.95);
    headGroup.add(leftEye, rightEye);

    // Antenna / Halo ring
    const glowRingMat = new THREE.MeshBasicMaterial({
      color: MODE_COLORS[modeRef.current],
      transparent: true,
      opacity: 0.85,
    });
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.022, 16, 80), glowRingMat);
    haloRing.rotation.x = Math.PI * 0.42;
    botGroup.add(haloRing);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.014, 12, 90),
      new THREE.MeshBasicMaterial({ color: 0xa3a3a3, transparent: true, opacity: 0.35 })
    );
    outerRing.rotation.x = Math.PI * 0.58;
    outerRing.rotation.y = 0.35;
    botGroup.add(outerRing);

    // Torso core
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.95, 32), shellMat);
    torso.position.y = -0.78;
    botGroup.add(torso);

    const coreOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 24),
      new THREE.MeshBasicMaterial({ color: MODE_COLORS[modeRef.current] })
    );
    coreOrb.position.set(0, -0.72, 0.48);
    botGroup.add(coreOrb);

    // Orbiting floating document cards
    const docGroup = new THREE.Group();
    scene.add(docGroup);
    const docMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.1,
      roughness: 0.35,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    const docGeo = new THREE.PlaneGeometry(0.42, 0.54);
    const docs: { mesh: THREE.Mesh; angle: number; radius: number; yOffset: number; speed: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(docGeo, docMat);
      const angle = (i / 5) * Math.PI * 2;
      const radius = 2.35 + (i % 2) * 0.35;
      docGroup.add(mesh);
      docs.push({ mesh, angle, radius, yOffset: (i - 2) * 0.28, speed: 0.32 + i * 0.04 });
    }

    // Starfield particles
    const particleCount = 160;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xd4d4d4,
      size: 0.045,
      transparent: true,
      opacity: 0.55,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Mouse tracking
    const mouse = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      mouse.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
    };
    window.addEventListener('pointermove', handlePointerMove);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const targetColor = new THREE.Color(MODE_COLORS[modeRef.current]);
    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Smoothly transition accent color by auth mode
      targetColor.setHex(MODE_COLORS[modeRef.current]);
      accentLight.color.lerp(targetColor, 0.08);
      glowRingMat.color.lerp(targetColor, 0.08);
      (coreOrb.material as THREE.MeshBasicMaterial).color.lerp(targetColor, 0.08);

      // Gentle floating bob
      botGroup.position.y = Math.sin(t * 1.8) * 0.14;

      // Head tracks cursor (or looks away slightly when typing password)
      const targetRotY = typingPasswordRef.current ? -0.45 : mouse.x * 0.35;
      const targetRotX = typingPasswordRef.current ? -0.22 : -mouse.y * 0.2;
      headGroup.rotation.y += (targetRotY - headGroup.rotation.y) * 0.07;
      headGroup.rotation.x += (targetRotX - headGroup.rotation.x) * 0.07;

      // Periodic eye blink + password privacy squint
      const blinkCycle = t % 4.2;
      const isBlinking = blinkCycle > 4.05;
      const targetEyeScaleY = typingPasswordRef.current ? 0.22 : isBlinking ? 0.1 : 1;
      leftEye.scale.y += (targetEyeScaleY - leftEye.scale.y) * 0.25;
      rightEye.scale.y += (targetEyeScaleY - rightEye.scale.y) * 0.25;

      // Rings & core pulse
      haloRing.rotation.z = t * 0.45;
      outerRing.rotation.z = -t * 0.28;
      const pulse = 1 + Math.sin(t * 3) * 0.08;
      coreOrb.scale.setScalar(pulse);

      // Orbiting document cards
      for (const d of docs) {
        const a = d.angle + t * d.speed;
        d.mesh.position.set(
          Math.cos(a) * d.radius,
          d.yOffset + Math.sin(t * 1.5 + d.angle) * 0.18,
          Math.sin(a) * d.radius
        );
        d.mesh.rotation.y = -a + Math.PI / 2;
        d.mesh.rotation.z = Math.sin(t + d.angle) * 0.08;
      }

      particles.rotation.y = t * 0.03;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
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

  return <div ref={containerRef} className="h-full w-full" />;
}
