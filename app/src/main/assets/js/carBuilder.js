(function (global) {
  'use strict';

  let cachedEnvMap = null;
  let cachedScratchTex = null;
  let cachedCrackTex = null;
  const decalTexCache = {};

  function getProceduralEnvMap() {
    if (cachedEnvMap) return cachedEnvMap;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#184A8C');
    grad.addColorStop(0.28, '#4F9EE8');
    grad.addColorStop(0.46, '#FFE8B6');
    grad.addColorStop(0.51, '#FFFFFF');
    grad.addColorStop(0.56, '#2E4562');
    grad.addColorStop(1.0, '#0E1729');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Studio & cloud specular strips for glossy automotive paint highlights
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(16, 14, 110, 10);
    ctx.fillRect(142, 20, 96, 9);
    ctx.fillStyle = 'rgba(0,229,255,0.32)';
    ctx.fillRect(0, 62, 256, 6);

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    cachedEnvMap = tex;
    return tex;
  }

  function createDecalOverlayTexture(decalDef) {
    const key = decalDef.id || decalDef.pattern;
    if (decalTexCache[key]) return decalTexCache[key];

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const accent = decalDef.accent || '#FFFFFF';
    if (decalDef.pattern === 'stripes') {
      ctx.fillStyle = accent;
      ctx.fillRect(202, 0, 38, 512);
      ctx.fillRect(272, 0, 38, 512);
    } else if (decalDef.pattern === 'slash') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(40, 440);
      ctx.lineTo(470, 80);
      ctx.lineTo(470, 165);
      ctx.lineTo(40, 505);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(9,15,27,0.85)';
      ctx.fillRect(236, 0, 40, 512);
    } else if (decalDef.pattern === 'number') {
      ctx.fillStyle = accent;
      ctx.fillRect(190, 0, 132, 512);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(256, 200, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090F1B';
      ctx.font = 'bold 78px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('07', 256, 203);
    } else if (decalDef.pattern === 'gold_aero') {
      ctx.fillStyle = accent;
      ctx.fillRect(184, 0, 22, 512);
      ctx.fillRect(306, 0, 22, 512);
      ctx.fillRect(64, 90, 384, 22);
      ctx.fillRect(64, 410, 384, 22);
    } else if (decalDef.pattern === 'grid') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      for (let i = 40; i <= 472; i += 48) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    decalTexCache[key] = tex;
    return tex;
  }

  function getCrackedGlassTexture() {
    if (cachedCrackTex) return cachedCrackTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(235, 250, 255, 0.90)';
    ctx.lineWidth = 2;
    const cx = 128;
    const cy = 62;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.14;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 26);
      ctx.lineTo(cx + Math.cos(a + 0.16) * 86, cy + Math.sin(a + 0.16) * 56);
      ctx.stroke();
    }
    [16, 32, 52].forEach((rad, idx) => {
      ctx.strokeStyle = idx === 0 ? 'rgba(255,255,255,0.75)' : 'rgba(220,242,255,0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    });
    cachedCrackTex = new THREE.CanvasTexture(c);
    cachedCrackTex.needsUpdate = true;
    return cachedCrackTex;
  }

  function getScratchTexture() {
    if (cachedScratchTex) return cachedScratchTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    // Dark primer / crumpled shadow smudge
    const g = ctx.createRadialGradient(128, 64, 6, 128, 64, 98);
    g.addColorStop(0, 'rgba(14, 18, 26, 0.92)');
    g.addColorStop(0.5, 'rgba(38, 42, 52, 0.62)');
    g.addColorStop(1, 'rgba(14, 18, 26, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    // Bare metallic silver scrape streaks + jagged cracked paint/carbon fracture lines
    for (let i = 0; i < 34; i++) {
      const y = 12 + (i * 3.1) + Math.sin(i * 2.3) * 7;
      const x1 = 10 + ((i * 23) % 76);
      const len = 48 + ((i * 37) % 140);
      ctx.strokeStyle =
        i % 4 === 0
          ? 'rgba(240, 248, 255, 0.94)'
          : i % 3 === 0
          ? 'rgba(10, 12, 18, 0.94)'
          : 'rgba(162, 174, 190, 0.80)';
      ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.0 + (i % 3) * 0.85;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.quadraticCurveTo(x1 + len * 0.5, y + (i % 2 === 0 ? 8 : -8), x1 + len, y + 2);
      ctx.stroke();
    }
    // Deep corner impact fracture fissures exposing dark carbon/underbody
    ctx.strokeStyle = 'rgba(5, 7, 12, 0.96)';
    ctx.lineWidth = 3.2;
    for (let k = 0; k < 5; k++) {
      let fx = 68 + k * 28;
      let fy = 18 + (k % 2) * 14;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let s = 0; s < 5; s++) {
        fx += (s % 2 === 0 ? 1 : -1) * (10 + (k * 3) % 12);
        fy += 18;
        ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }
    cachedScratchTex = new THREE.CanvasTexture(c);
    cachedScratchTex.needsUpdate = true;
    return cachedScratchTex;
  }

  // Smooth 14-point rounded cross-section loft builder with subtle wheel-arch flares
  function buildLoftedBodyGeometry(sections, halfL, wheelArchStrength) {
    const ringPts = 14;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let s = 0; s < sections.length; s++) {
      const sec = sections[s];
      const v = s / (sections.length - 1);
      // Add smooth muscular wheel-arch bulge near front & rear axles
      const archFront = Math.exp(-Math.pow((sec.z + halfL * 0.62) / (halfL * 0.19), 2));
      const archRear = Math.exp(-Math.pow((sec.z - halfL * 0.62) / (halfL * 0.19), 2));
      const flare = (archFront + archRear) * (wheelArchStrength || 0.09);

      const wb = sec.wBot + flare * 0.35;
      const wm = sec.wMid + flare;
      const wt = sec.wTop + flare * 0.12;
      const ws = (wm + wt) * 0.52;
      const yLow = sec.yBot + 0.035;
      const yMidLow = sec.yBot + (sec.yMid - sec.yBot) * 0.52;
      const yShld = sec.yMid + (sec.yTop - sec.yMid) * 0.58;
      const cr = sec.crown || 0.04;

      const pts = [
        [0, sec.yBot],                       // 0: bottom center
        [wb * 0.72, sec.yBot + 0.01],        // 1: right floor pan
        [wb, yLow + 0.04],                   // 2: right rocker edge
        [wm, yMidLow],                       // 3: right lower bulge
        [wm * 1.01, sec.yMid],               // 4: right fender crest
        [ws, yShld],                         // 5: right tumblehome shoulder
        [wt, sec.yTop],                      // 6: right roof/hood edge
        [0, sec.yTop + cr],                  // 7: top center crown
        [-wt, sec.yTop],                     // 8: left roof/hood edge
        [-ws, yShld],                        // 9: left tumblehome shoulder
        [-wm * 1.01, sec.yMid],              // 10: left fender crest
        [-wm, yMidLow],                      // 11: left lower bulge
        [-wb, yLow + 0.04],                  // 12: left rocker edge
        [-wb * 0.72, sec.yBot + 0.01],       // 13: left floor pan
      ];

      for (let i = 0; i < ringPts; i++) {
        positions.push(pts[i][0], pts[i][1], sec.z);
        uvs.push(i / ringPts, v);
      }
    }

    for (let s = 0; s < sections.length - 1; s++) {
      const baseA = s * ringPts;
      const baseB = (s + 1) * ringPts;
      for (let i = 0; i < ringPts; i++) {
        const next = (i + 1) % ringPts;
        // Outward CCW winding order (verified for +Z front-to-rear stations)
        indices.push(baseA + i, baseA + next, baseB + i);
        indices.push(baseA + next, baseB + next, baseB + i);
      }
    }

    // Smooth front cap
    const fCenterIdx = positions.length / 3;
    positions.push(0, (sections[0].yBot + sections[0].yTop) * 0.48, sections[0].z - 0.05);
    uvs.push(0.5, 0);
    for (let i = 0; i < ringPts; i++) {
      const next = (i + 1) % ringPts;
      indices.push(fCenterIdx, next, i);
    }

    // Smooth rear cap
    const last = sections.length - 1;
    const rCenterIdx = positions.length / 3;
    const rBase = last * ringPts;
    positions.push(0, (sections[last].yBot + sections[last].yTop) * 0.50, sections[last].z + 0.04);
    uvs.push(0.5, 1);
    for (let i = 0; i < ringPts; i++) {
      const next = (i + 1) % ringPts;
      indices.push(rCenterIdx, rBase + i, rBase + next);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function getLoftSections(style, halfW, halfL) {
    if (style === 'suv' || style === 'suv4x4') {
      const rh = style === 'suv4x4' ? 1.28 : 1.18;
      return [
        { z: -halfL, wBot: halfW * 0.72, wMid: halfW * 0.80, wTop: halfW * 0.68, yBot: 0.16, yMid: 0.42, yTop: 0.56, crown: 0.02 },
        { z: -halfL * 0.88, wBot: halfW * 0.90, wMid: halfW * 0.96, wTop: halfW * 0.82, yBot: 0.14, yMid: 0.50, yTop: 0.69, crown: 0.03 },
        { z: -halfL * 0.64, wBot: halfW * 0.95, wMid: halfW * 1.00, wTop: halfW * 0.87, yBot: 0.14, yMid: 0.55, yTop: 0.75, crown: 0.04 },
        { z: -halfL * 0.34, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.88, yBot: 0.14, yMid: 0.59, yTop: 0.78, crown: 0.03 },
        { z: -halfL * 0.14, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.80, yBot: 0.14, yMid: 0.62, yTop: rh, crown: 0.04 },
        { z: halfL * 0.25, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.80, yBot: 0.14, yMid: 0.62, yTop: rh + 0.02, crown: 0.04 },
        { z: halfL * 0.64, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.78, yBot: 0.14, yMid: 0.60, yTop: rh - 0.02, crown: 0.03 },
        { z: halfL * 0.86, wBot: halfW * 0.91, wMid: halfW * 0.95, wTop: halfW * 0.74, yBot: 0.16, yMid: 0.55, yTop: 0.84, crown: 0.03 },
        { z: halfL, wBot: halfW * 0.78, wMid: halfW * 0.82, wTop: halfW * 0.68, yBot: 0.20, yMid: 0.46, yTop: 0.64, crown: 0.02 },
      ];
    }
    if (style === 'sedan' || style === 'luxury') {
      const k = style === 'luxury' ? 1.02 : 1.0;
      return [
        { z: -halfL * k, wBot: halfW * 0.70, wMid: halfW * 0.78, wTop: halfW * 0.64, yBot: 0.10, yMid: 0.32, yTop: 0.44, crown: 0.02 },
        { z: -halfL * 0.86, wBot: halfW * 0.90, wMid: halfW * 0.95, wTop: halfW * 0.82, yBot: 0.08, yMid: 0.40, yTop: 0.55, crown: 0.03 },
        { z: -halfL * 0.60, wBot: halfW * 0.95, wMid: halfW * 0.99, wTop: halfW * 0.86, yBot: 0.08, yMid: 0.46, yTop: 0.61, crown: 0.04 },
        { z: -halfL * 0.32, wBot: halfW * 0.96, wMid: halfW * 0.99, wTop: halfW * 0.86, yBot: 0.08, yMid: 0.48, yTop: 0.64, crown: 0.03 },
        { z: -halfL * 0.08, wBot: halfW * 0.96, wMid: halfW * 0.99, wTop: halfW * 0.74, yBot: 0.08, yMid: 0.50, yTop: 0.98, crown: 0.05 },
        { z: halfL * 0.22, wBot: halfW * 0.96, wMid: halfW * 0.99, wTop: halfW * 0.74, yBot: 0.08, yMid: 0.50, yTop: 1.00, crown: 0.05 },
        { z: halfL * 0.44, wBot: halfW * 0.95, wMid: halfW * 0.99, wTop: halfW * 0.72, yBot: 0.08, yMid: 0.49, yTop: 0.90, crown: 0.03 },
        { z: halfL * 0.74, wBot: halfW * 0.91, wMid: halfW * 0.95, wTop: halfW * 0.80, yBot: 0.10, yMid: 0.46, yTop: 0.66, crown: 0.03 },
        { z: halfL, wBot: halfW * 0.76, wMid: halfW * 0.81, wTop: halfW * 0.70, yBot: 0.13, yMid: 0.38, yTop: 0.54, crown: 0.02 },
      ];
    }
    if (style === 'muscle') {
      return [
        { z: -halfL, wBot: halfW * 0.80, wMid: halfW * 0.85, wTop: halfW * 0.72, yBot: 0.08, yMid: 0.34, yTop: 0.48, crown: 0.03 },
        { z: -halfL * 0.82, wBot: halfW * 0.95, wMid: halfW * 1.01, wTop: halfW * 0.86, yBot: 0.08, yMid: 0.42, yTop: 0.59, crown: 0.06 },
        { z: -halfL * 0.48, wBot: halfW * 0.97, wMid: halfW * 1.01, wTop: halfW * 0.88, yBot: 0.08, yMid: 0.46, yTop: 0.63, crown: 0.07 },
        { z: -halfL * 0.18, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.86, yBot: 0.08, yMid: 0.47, yTop: 0.63, crown: 0.04 },
        { z: halfL * 0.06, wBot: halfW * 0.96, wMid: halfW * 1.00, wTop: halfW * 0.74, yBot: 0.08, yMid: 0.48, yTop: 0.94, crown: 0.04 },
        { z: halfL * 0.38, wBot: halfW * 0.97, wMid: halfW * 1.03, wTop: halfW * 0.74, yBot: 0.08, yMid: 0.49, yTop: 0.90, crown: 0.03 },
        { z: halfL * 0.72, wBot: halfW * 0.96, wMid: halfW * 1.02, wTop: halfW * 0.84, yBot: 0.10, yMid: 0.48, yTop: 0.65, crown: 0.03 },
        { z: halfL * 0.90, wBot: halfW * 0.90, wMid: halfW * 0.95, wTop: halfW * 0.81, yBot: 0.11, yMid: 0.44, yTop: 0.62, crown: 0.02 },
        { z: halfL, wBot: halfW * 0.80, wMid: halfW * 0.85, wTop: halfW * 0.74, yBot: 0.13, yMid: 0.38, yTop: 0.56, crown: 0.02 },
      ];
    }
    if (style === 'supercar') {
      return [
        { z: -halfL, wBot: halfW * 0.64, wMid: halfW * 0.74, wTop: halfW * 0.54, yBot: 0.05, yMid: 0.21, yTop: 0.31, crown: 0.02 },
        { z: -halfL * 0.84, wBot: halfW * 0.88, wMid: halfW * 0.96, wTop: halfW * 0.76, yBot: 0.05, yMid: 0.30, yTop: 0.44, crown: 0.02 },
        { z: -halfL * 0.58, wBot: halfW * 0.95, wMid: halfW * 1.03, wTop: halfW * 0.82, yBot: 0.05, yMid: 0.36, yTop: 0.50, crown: 0.02 },
        { z: -halfL * 0.34, wBot: halfW * 0.92, wMid: halfW * 0.98, wTop: halfW * 0.78, yBot: 0.05, yMid: 0.38, yTop: 0.53, crown: 0.02 },
        { z: -halfL * 0.10, wBot: halfW * 0.94, wMid: halfW * 1.00, wTop: halfW * 0.66, yBot: 0.06, yMid: 0.42, yTop: 0.82, crown: 0.05 },
        { z: halfL * 0.18, wBot: halfW * 0.97, wMid: halfW * 1.05, wTop: halfW * 0.66, yBot: 0.06, yMid: 0.44, yTop: 0.83, crown: 0.05 },
        { z: halfL * 0.44, wBot: halfW * 0.99, wMid: halfW * 1.08, wTop: halfW * 0.72, yBot: 0.06, yMid: 0.46, yTop: 0.72, crown: 0.03 },
        { z: halfL * 0.78, wBot: halfW * 0.95, wMid: halfW * 1.02, wTop: halfW * 0.82, yBot: 0.08, yMid: 0.44, yTop: 0.58, crown: 0.02 },
        { z: halfL, wBot: halfW * 0.80, wMid: halfW * 0.86, wTop: halfW * 0.72, yBot: 0.11, yMid: 0.36, yTop: 0.52, crown: 0.02 },
      ];
    }
    // sports coupe (Apex GT)
    return [
      { z: -halfL, wBot: halfW * 0.70, wMid: halfW * 0.78, wTop: halfW * 0.58, yBot: 0.06, yMid: 0.26, yTop: 0.38, crown: 0.02 },
      { z: -halfL * 0.84, wBot: halfW * 0.90, wMid: halfW * 0.98, wTop: halfW * 0.78, yBot: 0.06, yMid: 0.35, yTop: 0.49, crown: 0.03 },
      { z: -halfL * 0.56, wBot: halfW * 0.95, wMid: halfW * 1.02, wTop: halfW * 0.84, yBot: 0.06, yMid: 0.41, yTop: 0.55, crown: 0.04 },
      { z: -halfL * 0.32, wBot: halfW * 0.94, wMid: halfW * 0.98, wTop: halfW * 0.82, yBot: 0.06, yMid: 0.42, yTop: 0.57, crown: 0.03 },
      { z: -halfL * 0.06, wBot: halfW * 0.95, wMid: halfW * 0.99, wTop: halfW * 0.71, yBot: 0.06, yMid: 0.46, yTop: 0.90, crown: 0.05 },
      { z: halfL * 0.24, wBot: halfW * 0.96, wMid: halfW * 1.02, wTop: halfW * 0.70, yBot: 0.06, yMid: 0.47, yTop: 0.88, crown: 0.04 },
      { z: halfL * 0.50, wBot: halfW * 0.97, wMid: halfW * 1.03, wTop: halfW * 0.76, yBot: 0.07, yMid: 0.46, yTop: 0.72, crown: 0.03 },
      { z: halfL * 0.78, wBot: halfW * 0.93, wMid: halfW * 0.98, wTop: halfW * 0.82, yBot: 0.09, yMid: 0.44, yTop: 0.62, crown: 0.03 },
      { z: halfL, wBot: halfW * 0.78, wMid: halfW * 0.84, wTop: halfW * 0.72, yBot: 0.11, yMid: 0.36, yTop: 0.54, crown: 0.02 },
    ];
  }

  function buildRimGroup(rimDef, wheelRadius) {
    const group = new THREE.Group();
    const rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(rimDef.color),
      metalness: 0.92,
      roughness: 0.15,
      envMap: getProceduralEnvMap(),
    });

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(wheelRadius * 0.65, 0.036, 10, 24),
      rimMat
    );
    outerRing.rotation.y = Math.PI / 2;
    group.add(outerRing);

    const innerLip = new THREE.Mesh(
      new THREE.TorusGeometry(wheelRadius * 0.56, 0.018, 6, 20),
      rimMat
    );
    innerLip.rotation.y = Math.PI / 2;
    innerLip.position.x = -0.02;
    group.add(innerLip);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.10, 14), rimMat);
    hub.rotation.z = Math.PI / 2;
    group.add(hub);

    const spokeCount =
      rimDef.style === 'mesh'
        ? 10
        : rimDef.style === 'split'
        ? 8
        : rimDef.style === 'aero'
        ? 6
        : rimDef.style === 'forged'
        ? 7
        : 5;

    for (let i = 0; i < spokeCount; i++) {
      const angle = (i / spokeCount) * Math.PI * 2;
      const spokeW = rimDef.style === 'aero' ? 0.072 : 0.030;
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(spokeW * 0.5, spokeW * 0.65, wheelRadius * 1.18, 6),
        rimMat
      );
      spoke.rotation.x = angle;
      group.add(spoke);
    }

    if (rimDef.style === 'deep') {
      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.44, 0.08, 18),
        rimMat
      );
      dish.rotation.z = Math.PI / 2;
      group.add(dish);
    }
    return group;
  }

  function buildSpoilerGroup(spoilerDef, carDef, paintHex) {
    const group = new THREE.Group();
    if (!spoilerDef || spoilerDef.style === 'none' || carDef.bodyStyle === 'formula') {
      return group;
    }

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x111824,
      metalness: 0.58,
      roughness: 0.24,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.72,
      roughness: 0.18,
      envMap: getProceduralEnvMap(),
    });

    const rearZ = carDef.length * 0.42;
    const isSuv = carDef.bodyStyle === 'suv' || carDef.bodyStyle === 'suv4x4';
    const deckY = carDef.rideHeight + (isSuv ? 1.16 : 0.59);

    if (spoilerDef.style === 'lip') {
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, carDef.width * 0.86, 10), accentMat);
      lip.rotation.z = Math.PI / 2;
      lip.position.set(0, deckY + 0.04, rearZ);
      group.add(lip);
      return group;
    }

    const wingHeight =
      spoilerDef.style === 'hyper' ? 0.36 : spoilerDef.style === 'swan' ? 0.29 : 0.23;
    const wingWidth =
      spoilerDef.style === 'hyper' ? carDef.width * 1.06 : carDef.width * 0.94;

    [-carDef.width * 0.26, carDef.width * 0.26].forEach((xPos) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, wingHeight, 0.18), carbonMat);
      strut.position.set(xPos, deckY + wingHeight * 0.5, rearZ - 0.04);
      strut.rotation.x = spoilerDef.style === 'swan' ? -0.22 : 0.14;
      group.add(strut);
    });

    // Airfoil contoured blade
    const airfoil = new THREE.Shape();
    airfoil.moveTo(-0.18, 0.0);
    airfoil.quadraticCurveTo(0, 0.048, 0.16, 0.015);
    airfoil.quadraticCurveTo(0, -0.012, -0.18, 0.0);
    const bladeGeo = new THREE.ExtrudeGeometry(airfoil, {
      depth: wingWidth,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.01,
      bevelSegments: 1,
    });
    bladeGeo.translate(0, 0, -wingWidth * 0.5);
    const mainBlade = new THREE.Mesh(bladeGeo, carbonMat);
    mainBlade.rotation.y = Math.PI / 2;
    mainBlade.position.set(0, deckY + wingHeight, rearZ + 0.02);
    mainBlade.rotation.x = 0.08;
    group.add(mainBlade);

    if (spoilerDef.style === 'gt' || spoilerDef.style === 'hyper') {
      const upperBlade = new THREE.Mesh(
        new THREE.BoxGeometry(wingWidth * 0.96, 0.036, 0.16),
        accentMat
      );
      upperBlade.position.set(0, deckY + wingHeight + 0.095, rearZ + 0.08);
      upperBlade.rotation.x = 0.18;
      group.add(upperBlade);
    }

    [-wingWidth * 0.5, wingWidth * 0.5].forEach((xSide) => {
      const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.36), accentMat);
      endPlate.position.set(xSide, deckY + wingHeight + 0.02, rearZ + 0.03);
      group.add(endPlate);
    });

    return group;
  }

  function buildInteriorCockpit(root, carDef, trimMat) {
    const cockpit = new THREE.Group();
    const dash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, carDef.width * 0.72, 10),
      trimMat
    );
    dash.rotation.z = Math.PI / 2;
    dash.position.set(0, carDef.cockpitY - 0.18, carDef.cockpitZ - 0.50);
    cockpit.add(dash);

    const screenMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.09), screenMat);
    cluster.position.set(-carDef.width * 0.16, carDef.cockpitY - 0.11, carDef.cockpitZ - 0.35);
    cockpit.add(cluster);

    // Steering Wheel
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(-carDef.width * 0.16, carDef.cockpitY - 0.14, carDef.cockpitZ - 0.24);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.019, 8, 22), trimMat);
    wheelGroup.add(rim);
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.024, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    wheelGroup.add(spoke);
    const topMark = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.032, 0.024),
      new THREE.MeshBasicMaterial({ color: 0xff2e4d })
    );
    topMark.position.y = 0.135;
    wheelGroup.add(topMark);
    cockpit.add(wheelGroup);

    // Bucket racing seat shell
    const seatBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.22, 0.54, 10),
      trimMat
    );
    seatBack.scale.set(1.0, 1.0, 0.45);
    seatBack.rotation.x = -0.18;
    seatBack.position.set(-carDef.width * 0.16, carDef.cockpitY - 0.22, carDef.cockpitZ + 0.28);
    cockpit.add(seatBack);

    // Sculpted A-pillars
    [-carDef.width * 0.36, carDef.width * 0.36].forEach((xp) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.54, 6), trimMat);
      pillar.position.set(xp, carDef.cockpitY + 0.02, carDef.cockpitZ - 0.42);
      pillar.rotation.x = 0.52;
      pillar.rotation.z = xp > 0 ? 0.16 : -0.16;
      cockpit.add(pillar);
    });

    root.add(cockpit);
    return wheelGroup;
  }

  // Sculpted Realistic Racing Driver (rounded torso, shoulders, articulated arms, gloves, helmet + visor)
  function buildDriverMesh(carDef, suitColorHex) {
    const driver = new THREE.Group();
    const isFormula = carDef.bodyStyle === 'formula';
    const suitMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(suitColorHex || '#E2E8F0'),
      roughness: 0.62,
      metalness: 0.15,
    });
    const harnessMat = new THREE.MeshStandardMaterial({
      color: 0xff2e4d,
      roughness: 0.45,
      metalness: 0.2,
    });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: isFormula ? 0xffb800 : 0xf8fafc,
      roughness: 0.14,
      metalness: 0.65,
      envMap: getProceduralEnvMap(),
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x050b16,
      roughness: 0.05,
      metalness: 0.95,
      envMap: getProceduralEnvMap(),
    });

    // Rounded sculpted torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.40, 12), suitMat);
    torso.scale.set(1.18, 1.0, 0.72);
    torso.position.set(0, 0.15, 0);
    driver.add(torso);

    // Shoulder pads
    [-0.17, 0.17].forEach((sx) => {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), suitMat);
      sh.position.set(sx, 0.30, 0);
      driver.add(sh);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.24), harnessMat);
      strap.position.set(sx * 0.52, 0.16, -0.01);
      driver.add(strap);
    });

    // Neck collar & HANS device
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.032, 6, 14), gloveMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.34, 0);
    driver.add(collar);

    // Sculpted Aero Racing Helmet
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.47, -0.02);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), helmetMat);
    helmet.scale.set(0.94, 1.02, 1.12);
    headGroup.add(helmet);
    // Chin bar curve + reflective visor
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.128, 0.075, 12, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      visorMat
    );
    visor.position.set(0, 0.015, -0.042);
    visor.rotation.y = Math.PI;
    headGroup.add(visor);
    // Helmet aero wing ridge
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.026, 0.14), harnessMat);
    ridge.position.set(0, 0.13, 0.06);
    headGroup.add(ridge);
    driver.add(headGroup);

    // Articulated curved arms with elbow bend & gloved hands
    [-0.18, 0.18].forEach((ax) => {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.24, 8), suitMat);
      upperArm.position.set(ax * 0.94, 0.25, -0.10);
      upperArm.rotation.x = 0.78;
      upperArm.rotation.z = ax > 0 ? 0.16 : -0.16;
      driver.add(upperArm);

      const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.22, 8), suitMat);
      foreArm.position.set(ax * 0.76, 0.22, -0.25);
      foreArm.rotation.x = 1.38;
      foreArm.rotation.y = ax < 0 ? -0.24 : 0.24;
      driver.add(foreArm);

      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), gloveMat);
      glove.position.set(ax * 0.68, 0.24, -0.35);
      driver.add(glove);
    });

    const seatX = isFormula ? 0 : -carDef.width * 0.16;
    const seatY = carDef.cockpitY - (isFormula ? 0.34 : 0.45);
    const seatZ = carDef.cockpitZ + (isFormula ? 0.04 : 0.14);
    driver.position.set(seatX, seatY, seatZ);
    driver.userData = { headGroup };
    return driver;
  }

  function buildFormulaBody(root, carDef, bodyMat, trimMat, glassMat, decalMat) {
    const halfL = carDef.length * 0.5;
    // Smooth tapered nose cone
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.38, 2.55, 16), bodyMat);
    nose.scale.set(1.0, 1.0, 0.68);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.36, -halfL * 0.44);
    nose.castShadow = true;
    root.add(nose);

    // Sculpted monocoque tub
    const sections = [
      { z: -halfL * 0.25, wBot: 0.32, wMid: 0.38, wTop: 0.28, yBot: 0.08, yMid: 0.32, yTop: 0.56, crown: 0.04 },
      { z: 0.15, wBot: 0.42, wMid: 0.46, wTop: 0.32, yBot: 0.08, yMid: 0.34, yTop: 0.54, crown: 0.02 },
      { z: 0.62, wBot: 0.40, wMid: 0.44, wTop: 0.26, yBot: 0.08, yMid: 0.36, yTop: 0.78, crown: 0.05 },
      { z: halfL * 0.72, wBot: 0.24, wMid: 0.28, wTop: 0.12, yBot: 0.12, yMid: 0.38, yTop: 0.68, crown: 0.02 },
      { z: halfL - 0.16, wBot: 0.16, wMid: 0.18, wTop: 0.10, yBot: 0.16, yMid: 0.32, yTop: 0.44, crown: 0.01 },
    ];
    const tubMesh = new THREE.Mesh(buildLoftedBodyGeometry(sections, halfL, 0.0), bodyMat);
    tubMesh.position.y = 0.06;
    tubMesh.castShadow = true;
    root.add(tubMesh);

    // Rounded aerodynamic sidepods
    [-0.60, 0.60].forEach((xS) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.85, 12), bodyMat);
      pod.scale.set(1.35, 1.0, 0.85);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(xS, 0.34, 0.42);
      pod.castShadow = true;
      root.add(pod);
    });

    // Halo safety hoop
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.036, 10, 20, Math.PI), trimMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.76, -0.06);
    root.add(halo);
    const haloPost = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.26, 8), trimMat);
    haloPost.position.set(0, 0.66, -0.37);
    haloPost.rotation.x = 0.45;
    root.add(haloPost);

    // Multi-element front wing
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(carDef.width * 1.04, 0.045, 0.42), trimMat);
    frontWing.position.set(0, 0.15, -halfL + 0.20);
    root.add(frontWing);

    const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(carDef.width * 0.96, 0.04, 0.22), bodyMat);
    frontFlap.position.set(0, 0.21, -halfL + 0.32);
    frontFlap.rotation.x = 0.22;
    root.add(frontFlap);

    [-carDef.width * 0.51, carDef.width * 0.51].forEach((xe) => {
      const fEnd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.48), bodyMat);
      fEnd.position.set(xe, 0.22, -halfL + 0.22);
      root.add(fEnd);
    });

    // Rear Wing
    const rearStrut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.30), trimMat);
    rearStrut.position.set(0, 0.66, halfL - 0.26);
    root.add(rearStrut);

    const rearWing = new THREE.Mesh(new THREE.BoxGeometry(carDef.width * 0.88, 0.06, 0.36), bodyMat);
    rearWing.position.set(0, 0.96, halfL - 0.22);
    root.add(rearWing);

    [-carDef.width * 0.44, carDef.width * 0.44].forEach((xE) => {
      const endP = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.46), trimMat);
      endP.position.set(xE, 0.84, halfL - 0.22);
      root.add(endP);
    });

    // Exposed suspension wishbones
    [-1, 1].forEach((side) => {
      [-halfL * 0.58, halfL * 0.58].forEach((zW) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 6), trimMat);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(side * 0.58, 0.32, zW);
        root.add(arm);
      });
    });

    if (decalMat) {
      const decalStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 2.7), decalMat);
      decalStrip.rotation.x = -Math.PI / 2;
      decalStrip.position.set(0, 0.66, 0.12);
      root.add(decalStrip);
    }

    return tubMesh;
  }

  // Real localized surface dent deformation on the sculpted body mesh vertices!
  function deformBodyMeshVertices(bodyMesh, dmgState, halfW, halfL) {
    if (!bodyMesh || !bodyMesh.geometry || !bodyMesh.userData.basePositions) return;
    const base = bodyMesh.userData.basePositions;
    const pos = bodyMesh.geometry.attributes.position;
    const arr = pos.array;

    const fAmt = (dmgState.front || 0) / 100;
    const rAmt = (dmgState.rear || 0) / 100;
    const lAmt = (dmgState.left || 0) / 100;
    const riAmt = (dmgState.right || 0) / 100;

    for (let i = 0; i < arr.length; i += 3) {
      let x = base[i];
      let y = base[i + 1];
      let z = base[i + 2];

      // Subtle deterministic crumple wrinkle wave (clamped so body never inverts or exposes gaps)
      const wrinkle = Math.sin(x * 11.3 + y * 9.7 + z * 8.1) * 0.032;

      // Front bumper & hood crumple inward and slightly up
      if (fAmt > 0.06 && z < -halfL * 0.54) {
        const t = Math.max(0, Math.min(1, (-z - halfL * 0.54) / (halfL * 0.46)));
        const k = t * t * Math.min(0.85, fAmt);
        z += Math.min(0.22, k * (0.20 + wrinkle * 0.5));
        y += Math.max(0, (y - 0.35)) * k * 0.18;
        x *= 1 - k * 0.05;
      }

      // Rear bumper/quarter panel crumple forward (matching reference red supercar corner crush)
      if (rAmt > 0.06 && z > halfL * 0.56) {
        const t = Math.max(0, Math.min(1, (z - halfL * 0.56) / (halfL * 0.44)));
        const k = t * t * Math.min(0.85, rAmt);
        z -= Math.min(0.20, k * (0.18 + wrinkle * 0.5));
        y += k * 0.04;
      }

      // Left door/fender dent inward (never deeper than 0.16m so wheels stay clear)
      if (lAmt > 0.06 && x < -halfW * 0.48 && z > -halfL * 0.58 && z < halfL * 0.65) {
        const t = Math.max(0, Math.min(1, (-x - halfW * 0.48) / (halfW * 0.52)));
        const k = t * Math.min(0.85, lAmt) * Math.max(0, Math.cos((z / (halfL * 0.65)) * Math.PI * 0.5));
        x += Math.min(0.16, k * (0.16 + wrinkle * 0.45));
      }

      // Right door/fender dent inward
      if (riAmt > 0.06 && x > halfW * 0.48 && z > -halfL * 0.58 && z < halfL * 0.65) {
        const t = Math.max(0, Math.min(1, (x - halfW * 0.48) / (halfW * 0.52)));
        const k = t * Math.min(0.85, riAmt) * Math.max(0, Math.cos((z / (halfL * 0.65)) * Math.PI * 0.5));
        x -= Math.min(0.16, k * (0.16 + wrinkle * 0.45));
      }

      arr[i] = x;
      arr[i + 1] = y;
      arr[i + 2] = z;
    }
    pos.needsUpdate = true;
    bodyMesh.geometry.computeVertexNormals();
  }

  // Thin conforming scratch/scrape overlay planes (NO chunky floating boxes!)
  function buildDamagePanels(root, carDef, halfL) {
    const scratchTex = getScratchTexture();
    const makeScratchMat = () =>
      new THREE.MeshStandardMaterial({
        map: scratchTex,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.52,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });

    const isSuv = carDef.bodyStyle === 'suv' || carDef.bodyStyle === 'suv4x4';

    const frontScratch = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.width * 0.80, 0.30),
      makeScratchMat()
    );
    frontScratch.rotation.y = Math.PI;
    frontScratch.position.set(0, carDef.rideHeight + 0.32, -halfL - 0.015);
    frontScratch.visible = false;
    root.add(frontScratch);

    const hoodScratch = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.width * 0.78, carDef.length * 0.28),
      makeScratchMat()
    );
    hoodScratch.rotation.x = -Math.PI / 2 + 0.14;
    hoodScratch.position.set(0, carDef.rideHeight + (isSuv ? 0.74 : 0.58), -halfL * 0.58);
    hoodScratch.visible = false;
    root.add(hoodScratch);

    const rearScratch = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.width * 0.80, 0.32),
      makeScratchMat()
    );
    rearScratch.position.set(0, carDef.rideHeight + 0.36, halfL + 0.015);
    rearScratch.visible = false;
    root.add(rearScratch);

    const leftScratch = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.length * 0.54, 0.36),
      makeScratchMat()
    );
    leftScratch.rotation.y = -Math.PI / 2;
    leftScratch.position.set(-carDef.width * 0.505, carDef.rideHeight + 0.38, 0);
    leftScratch.visible = false;
    root.add(leftScratch);

    const rightScratch = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.length * 0.54, 0.36),
      makeScratchMat()
    );
    rightScratch.rotation.y = Math.PI / 2;
    rightScratch.position.set(carDef.width * 0.505, carDef.rideHeight + 0.38, 0);
    rightScratch.visible = false;
    root.add(rightScratch);

    const crackMat = new THREE.MeshBasicMaterial({
      map: getCrackedGlassTexture(),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crackPlane = new THREE.Mesh(new THREE.PlaneGeometry(carDef.width * 0.72, 0.42), crackMat);
    crackPlane.position.set(0, carDef.rideHeight + (isSuv ? 0.96 : 0.77), -halfL * 0.24);
    crackPlane.rotation.x = isSuv ? -0.46 : -0.78;
    root.add(crackPlane);

    return { frontScratch, hoodScratch, rearScratch, leftScratch, rightScratch, crackPlane };
  }

  function applyDamageVisuals(carRoot, dmgState) {
    if (!carRoot || !carRoot.userData || !dmgState) return;
    const ud = carRoot.userData;
    const carDef = ud.carDef;

    // 1. Real vertex dent deformation on sculpted body shell!
    if (ud.bodyMesh && carDef) {
      deformBodyMeshVertices(ud.bodyMesh, dmgState, carDef.width * 0.5, carDef.length * 0.5);
    }

    // 2. Scratches, scuff marks & cracked windshield
    const p = ud.damagePanels;
    if (p) {
      const setScratch = (mesh, val) => {
        if (!mesh) return;
        const show = val > 6;
        mesh.visible = show;
        if (show) {
          const t = Math.min(1, val / 100);
          mesh.material.opacity = Math.min(0.95, 0.30 + t * 0.68);
        }
      };
      setScratch(p.frontScratch, dmgState.front);
      setScratch(p.hoodScratch, dmgState.front > 12 ? dmgState.front : 0);
      setScratch(p.rearScratch, dmgState.rear);
      setScratch(p.leftScratch, dmgState.left);
      setScratch(p.rightScratch, dmgState.right);
      p.crackPlane.material.opacity =
        dmgState.front > 22 ? Math.min(0.96, (dmgState.front - 20) / 60) : 0;
    }

    // 3. Skewed spoiler on heavy rear impact
    if (ud.spoilerGroup) {
      const rearT = Math.max(0, (dmgState.rear - 25) / 75);
      ud.spoilerGroup.rotation.z = rearT * 0.11;
      ud.spoilerGroup.rotation.x = rearT * 0.07;
    }

    // 4. Damaged front headlights dim / shatter instead of disappearing
    if (ud.headLights && ud.headLights[0]) {
      ud.headLights[0].visible = true;
      if (ud.headLights[0].material && ud.headLights[0].material.color) {
        ud.headLights[0].material.color.setHex(dmgState.front >= 58 ? 0x3f362d : 0xe6fbff);
      }
    }
    if (ud.headBeams && ud.headBeams[0] && dmgState.front >= 58) {
      ud.headBeams[0].visible = false;
    }
  }

  function buildCarMesh(carDef, config, initialDamage) {
    const data = global.GameData;
    const paint = data.getItem(data.PAINTS, config.paintId);
    const rim = data.getItem(data.RIMS, config.rimId);
    const tire = data.getItem(data.TIRES, config.tireId);
    const spoiler = data.getItem(data.SPOILERS, config.spoilerId);
    const neon = data.getItem(data.NEONS, config.neonId);
    const tint = data.getItem(data.TINTS, config.tintId);
    const decal = data.getItem(data.DECALS, config.decalId);
    const headlight = data.HEADLIGHTS
      ? data.getItem(data.HEADLIGHTS, config.headlightId)
      : { bulb: '#E6FBFF', beam: '#CDF6FF', intensity: 1.0 };

    const root = new THREE.Group();
    const wheels = [];
    const frontWheels = [];
    const brakeLights = [];
    const reverseLights = [];
    const headLights = [];
    const headBeams = [];
    const indicatorsL = [];
    const indicatorsR = [];
    const envMap = getProceduralEnvMap();

    const roughness =
      paint.finish === 'matte' ? 0.72 : paint.finish === 'metallic' ? 0.14 : 0.08;
    const metalness =
      paint.finish === 'matte' ? 0.22 : paint.finish === 'metallic' ? 0.84 : 0.55;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paint.hex),
      roughness: roughness,
      metalness: metalness,
      envMap: envMap,
      envMapIntensity: paint.finish === 'matte' ? 0.4 : 1.45,
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0c121e,
      roughness: 0.38,
      metalness: 0.60,
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.12,
      metalness: 0.96,
      envMap: envMap,
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tint.hex),
      transparent: true,
      opacity: tint.opacity,
      roughness: 0.04,
      metalness: 0.90,
      envMap: envMap,
      envMapIntensity: 1.65,
      side: THREE.DoubleSide,
    });

    const decalTex = decal.pattern !== 'none' ? createDecalOverlayTexture(decal) : null;
    const decalMat = decalTex
      ? new THREE.MeshStandardMaterial({
          map: decalTex,
          transparent: true,
          roughness: roughness,
          metalness: metalness * 0.5,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      : null;

    const halfL = carDef.length * 0.5;
    const halfW = carDef.width * 0.5;
    const isSuv = carDef.bodyStyle === 'suv' || carDef.bodyStyle === 'suv4x4';
    const isFormula = carDef.bodyStyle === 'formula';

    // Sprung chassisGroup moves with suspension (pitch/roll/bounce) while wheels stay planted on the asphalt!
    const chassisGroup = new THREE.Group();
    root.add(chassisGroup);

    // Crisp dark soft road contact shadow anchored to ground under every car (never floats!)
    const shadowTex = (function () {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
      g.addColorStop(0.68, 'rgba(0, 0, 0, 0.42)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(carDef.width * 1.24, carDef.length * 1.16),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.88, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.016;
    root.add(contactShadow);

    // Subtle red wet-road taillight reflection streak behind the rear bumper
    const tailReflMat = new THREE.MeshBasicMaterial({
      color: 0xff2442,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tailRefl = new THREE.Mesh(new THREE.PlaneGeometry(carDef.width * 0.92, 3.2), tailReflMat);
    tailRefl.rotation.x = -Math.PI / 2;
    tailRefl.position.set(0, 0.020, halfL + 1.55);
    root.add(tailRefl);

    let steeringWheelMesh = null;
    let bodyMesh = null;

    if (isFormula) {
      bodyMesh = buildFormulaBody(chassisGroup, carDef, bodyMat, trimMat, glassMat, decalMat);
    } else {
      const sections = getLoftSections(carDef.bodyStyle, halfW, halfL);
      const loftGeo = buildLoftedBodyGeometry(sections, halfL, isSuv ? 0.10 : 0.085);
      bodyMesh = new THREE.Mesh(loftGeo, bodyMat);
      bodyMesh.position.y = carDef.rideHeight;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.userData.basePositions = new Float32Array(loftGeo.attributes.position.array);
      chassisGroup.add(bodyMesh);

      // Curved panoramic windshield & rear window
      const winH = isSuv ? 0.40 : 0.30;
      const winW = carDef.width * 0.78;
      const windShield = new THREE.Mesh(
        new THREE.CylinderGeometry(winW * 0.96, winW * 1.04, winH, 12, 1, true, -0.46, 0.92),
        glassMat
      );
      windShield.scale.set(1.0, 1.0, 0.24);
      windShield.position.set(0, carDef.rideHeight + (isSuv ? 0.96 : 0.75), -halfL * 0.23);
      windShield.rotation.x = isSuv ? -0.48 : -0.78;
      windShield.rotation.y = Math.PI;
      chassisGroup.add(windShield);

      const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW * 0.92, winH * 0.94), glassMat);
      rearGlass.position.set(0, carDef.rideHeight + (isSuv ? 0.95 : 0.74), halfL * (isSuv ? 0.80 : 0.56));
      rearGlass.rotation.x = isSuv ? -0.32 : -0.74;
      chassisGroup.add(rearGlass);

      // Sculpted side windows, aero skirts & recessed side intakes
      [-carDef.width * 0.43, carDef.width * 0.43].forEach((xWin) => {
        const sWin = new THREE.Mesh(
          new THREE.PlaneGeometry(carDef.length * (isSuv ? 0.48 : 0.37), winH * 0.82),
          glassMat
        );
        sWin.rotation.y = xWin > 0 ? Math.PI / 2 : -Math.PI / 2;
        sWin.position.set(xWin, carDef.rideHeight + (isSuv ? 0.95 : 0.74), isSuv ? 0.24 : 0.14);
        chassisGroup.add(sWin);

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, carDef.length * 0.56), trimMat);
        skirt.position.set(xWin * 1.15, carDef.rideHeight + 0.08, 0);
        chassisGroup.add(skirt);

        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.42), trimMat);
        intake.position.set(xWin * 1.13, carDef.rideHeight + 0.36, 0.42);
        chassisGroup.add(intake);
      });

      // Front mesh grille with horizontal chrome slat + sculpted front splitter & rear diffuser fins
      const grille = new THREE.Mesh(
        new THREE.BoxGeometry(carDef.width * 0.56, isSuv ? 0.24 : 0.15, 0.09),
        trimMat
      );
      grille.position.set(0, carDef.rideHeight + 0.23, -halfL - 0.03);
      chassisGroup.add(grille);

      const gBar = new THREE.Mesh(
        new THREE.BoxGeometry(carDef.width * 0.52, 0.025, 0.10),
        chromeMat
      );
      gBar.position.set(0, carDef.rideHeight + 0.24, -halfL - 0.035);
      chassisGroup.add(gBar);

      const splitter = new THREE.Mesh(
        new THREE.BoxGeometry(carDef.width * 1.01, 0.06, 0.28),
        carDef.bodyStyle === 'suv4x4' ? chromeMat : trimMat
      );
      splitter.position.set(0, carDef.rideHeight + 0.05, -halfL + 0.05);
      chassisGroup.add(splitter);

      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(carDef.width * 0.90, 0.13, 0.22), trimMat);
      diffuser.position.set(0, carDef.rideHeight + 0.10, halfL - 0.02);
      chassisGroup.add(diffuser);
      [-0.36, -0.18, 0, 0.18, 0.36].forEach((fx) => {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.20), trimMat);
        fin.position.set(fx * carDef.width * 0.72, carDef.rideHeight + 0.08, halfL + 0.03);
        chassisGroup.add(fin);
      });

      // SUV Roof Rails
      if (isSuv) {
        [-carDef.width * 0.32, carDef.width * 0.32].forEach((xR) => {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, carDef.length * 0.46, 8), chromeMat);
          rail.rotation.x = Math.PI / 2;
          rail.position.set(xR, carDef.rideHeight + 1.29, 0.42);
          chassisGroup.add(rail);
        });
      }

      // Sculpted aerodynamic side mirrors on stalks
      [-1, 1].forEach((side) => {
        const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.06), trimMat);
        stalk.position.set(side * (carDef.width * 0.48), carDef.rideHeight + (isSuv ? 0.76 : 0.62), -halfL * 0.24);
        chassisGroup.add(stalk);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bodyMat);
        cap.scale.set(1.25, 0.65, 1.0);
        cap.position.set(side * (carDef.width * 0.54), carDef.rideHeight + (isSuv ? 0.78 : 0.64), -halfL * 0.24);
        chassisGroup.add(cap);
      });

      // Decal wrap over hood & roof
      if (decalMat) {
        const hoodDecal = new THREE.Mesh(
          new THREE.PlaneGeometry(carDef.width * 0.70, carDef.length * 0.32),
          decalMat
        );
        hoodDecal.rotation.x = -Math.PI / 2 + 0.14;
        hoodDecal.position.set(0, carDef.rideHeight + (isSuv ? 0.76 : 0.59), -halfL * 0.56);
        chassisGroup.add(hoodDecal);

        const roofDecal = new THREE.Mesh(
          new THREE.PlaneGeometry(carDef.width * 0.60, carDef.length * 0.25),
          decalMat
        );
        roofDecal.rotation.x = -Math.PI / 2;
        roofDecal.position.set(0, carDef.rideHeight + (carDef.bodyStyle === 'suv4x4' ? 1.33 : isSuv ? 1.23 : 0.96), 0.18);
        chassisGroup.add(roofDecal);
      }

      steeringWheelMesh = buildInteriorCockpit(chassisGroup, carDef, trimMat);
    }

    if (bodyMesh && !bodyMesh.userData.basePositions) {
      bodyMesh.userData.basePositions = new Float32Array(bodyMesh.geometry.attributes.position.array);
    }

    // Headlights + LED DRLs + Beams + Indicators
    const lightY = carDef.rideHeight + (isSuv ? 0.46 : isFormula ? 0.24 : 0.34);
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(headlight.beam || '#CDF6FF'),
      transparent: true,
      opacity: Math.min(0.30, 0.18 * (headlight.intensity || 1.0)),
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bulbColor = new THREE.Color(headlight.bulb || '#E6FBFF');

    [-carDef.width * 0.33, carDef.width * 0.33].forEach((xL, idx) => {
      const hl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.32, 8),
        new THREE.MeshBasicMaterial({ color: bulbColor })
      );
      hl.rotation.z = Math.PI / 2;
      hl.scale.set(1, 1, 0.65);
      hl.position.set(xL, lightY, -halfL - 0.02);
      chassisGroup.add(hl);
      headLights.push(hl);

      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 10.5), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(xL, 0.08, -halfL - 5.2);
      beam.visible = false;
      chassisGroup.add(beam);
      headBeams.push(beam);

      const indMat = new THREE.MeshBasicMaterial({ color: 0xffb800 });
      const indF = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.06), indMat);
      indF.position.set(xL + (xL > 0 ? 0.20 : -0.20), lightY - 0.03, -halfL);
      chassisGroup.add(indF);
      if (idx === 0) indicatorsL.push(indMat);
      else indicatorsR.push(indMat);
    });

    // Sleek LED Taillight bar + Brake Lights + Reverse Lights + Rear Indicators
    const tailStrip = new THREE.Mesh(
      new THREE.BoxGeometry(carDef.width * 0.66, 0.032, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x881122 })
    );
    tailStrip.position.set(0, lightY + 0.07, halfL + 0.02);
    chassisGroup.add(tailStrip);

    [-carDef.width * 0.33, carDef.width * 0.33].forEach((xT, idx) => {
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2e4d });
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.095, 0.075), tlMat);
      tl.position.set(xT, lightY + 0.07, halfL + 0.02);
      chassisGroup.add(tl);
      brakeLights.push(tlMat);

      const revMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.08), revMat);
      rev.position.set(xT * 0.55, lightY + 0.04, halfL + 0.025);
      chassisGroup.add(rev);
      reverseLights.push(revMat);

      const indMat = new THREE.MeshBasicMaterial({ color: 0xffb800 });
      const indR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.08), indMat);
      indR.position.set(xT + (xT > 0 ? 0.21 : -0.21), lightY + 0.04, halfL + 0.01);
      chassisGroup.add(indR);
      if (idx === 0) indicatorsL.push(indMat);
      else indicatorsR.push(indMat);
    });

    // Recessed dark rear license plate pocket & central F1 rain/brake light
    const plateFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.06),
      trimMat
    );
    plateFrame.position.set(0, carDef.rideHeight + 0.25, halfL + 0.015);
    chassisGroup.add(plateFrame);
    const plateInner = new THREE.Mesh(
      new THREE.BoxGeometry(0.49, 0.115, 0.065),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.45, metalness: 0.35 })
    );
    plateInner.position.set(0, carDef.rideHeight + 0.25, halfL + 0.02);
    chassisGroup.add(plateInner);

    const f1LightMat = new THREE.MeshBasicMaterial({ color: 0xff1e3c });
    const f1Light = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.06), f1LightMat);
    f1Light.position.set(0, carDef.rideHeight + 0.085, halfL + 0.055);
    chassisGroup.add(f1Light);
    brakeLights.push(f1LightMat);

    // Gloss black rear taillight fascia band connecting taillights
    const rearFascia = new THREE.Mesh(
      new THREE.BoxGeometry(carDef.width * 0.78, 0.145, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.25, metalness: 0.65 })
    );
    rearFascia.position.set(0, lightY + 0.065, halfL + 0.005);
    chassisGroup.add(rearFascia);

    // Quad chrome exhaust tips (2 per side) with hollow dark inner bore + Nitro Afterburner Flames
    const boreMat = new THREE.MeshBasicMaterial({ color: 0x05070b });
    const tipOffsets = [-0.46, -0.32, 0.32, 0.46];
    tipOffsets.forEach((xE) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.20, 12), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(xE * (carDef.width / 2.02), carDef.rideHeight + 0.085, halfL + 0.035);
      chassisGroup.add(pipe);
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.21, 10), boreMat);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(xE * (carDef.width / 2.02), carDef.rideHeight + 0.085, halfL + 0.042);
      chassisGroup.add(bore);
    });

    const flameGroup = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const flameInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    [-0.39, 0.39].forEach((xF) => {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.94, 10), flameMat);
      outer.rotation.x = Math.PI / 2;
      outer.position.set(xF * (carDef.width / 2.02), carDef.rideHeight + 0.085, halfL + 0.48);
      flameGroup.add(outer);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.52, 8), flameInnerMat);
      inner.rotation.x = Math.PI / 2;
      inner.position.set(xF * (carDef.width / 2.02), carDef.rideHeight + 0.085, halfL + 0.31);
      flameGroup.add(inner);
    });
    flameGroup.visible = false;
    chassisGroup.add(flameGroup);

    // Detailed Wheels (Tire Tread, Alloy Rims, Ventilated Brake Discs, Red Calipers, Coilover Struts)
    const wheelRadius = isSuv ? 0.42 : isFormula ? 0.37 : 0.36;
    const tireWidth = (isFormula ? 0.36 : 0.29) * tire.widthScale;
    const treadTex = global.WorldNoise ? global.WorldNoise.createTireTreadTexture(tire.tread || 'street') : null;
    const tireMat = new THREE.MeshStandardMaterial({
      color: tire.tread === 'offroad' ? 0x202630 : 0xffffff,
      map: treadTex,
      roughness: 0.86,
      metalness: 0.08,
    });
    const stripeMat = tire.stripe
      ? new THREE.MeshBasicMaterial({ color: new THREE.Color(tire.stripe) })
      : null;
    const discMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.22 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xff2e4d, roughness: 0.28, metalness: 0.55 });
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xffb800, metalness: 0.72, roughness: 0.28 });

    const wheelX = isFormula ? carDef.width * 0.46 : carDef.width * 0.49;
    [
      { x: -wheelX, z: -carDef.length * 0.31, side: -1, front: true },
      { x: wheelX, z: -carDef.length * 0.31, side: 1, front: true },
      { x: -wheelX, z: carDef.length * 0.31, side: -1, front: false },
      { x: wheelX, z: carDef.length * 0.31, side: 1, front: false },
    ].forEach((wp) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wp.x, wheelRadius, wp.z);

      const spinGroup = new THREE.Group();
      const tireMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, tireWidth, 24),
        tireMat
      );
      tireMesh.rotation.z = Math.PI / 2;
      tireMesh.castShadow = true;
      spinGroup.add(tireMesh);

      if (stripeMat) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.78, 0.018, 6, 22), stripeMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = wp.side * (tireWidth * 0.505);
        spinGroup.add(ring);
      }

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.54, wheelRadius * 0.54, 0.04, 16), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = wp.side * (tireWidth * 0.25);
      spinGroup.add(disc);

      const rimGroup = buildRimGroup(rim, wheelRadius);
      rimGroup.position.x = wp.side * (tireWidth * 0.46);
      spinGroup.add(rimGroup);

      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.13), caliperMat);
      caliper.position.set(wp.side * (tireWidth * 0.28), 0.04, 0.12);
      steerPivot.add(caliper);

      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 6), coilMat);
      strut.position.set(-wp.side * 0.16, 0.22, 0);
      steerPivot.add(strut);

      steerPivot.add(spinGroup);
      root.add(steerPivot);
      wheels.push(spinGroup);
      if (wp.front) frontWheels.push(steerPivot);
    });

    const spoilerGroup = buildSpoilerGroup(spoiler, carDef, paint.hex);
    chassisGroup.add(spoilerGroup);

    // Neon Underglow
    let neonMesh = null;
    if (neon && neon.hex) {
      const neonMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(neon.hex),
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      neonMesh = new THREE.Mesh(new THREE.PlaneGeometry(carDef.width * 1.24, carDef.length * 1.08), neonMat);
      neonMesh.rotation.x = -Math.PI / 2;
      neonMesh.position.y = 0.025;
      root.add(neonMesh);
    }

    const driverGroup = buildDriverMesh(carDef, paint.hex === '#0D131F' ? '#00E5FF' : '#F1F5F9');
    chassisGroup.add(driverGroup);

    const damagePanels = buildDamagePanels(chassisGroup, carDef, halfL);

    root.userData = {
      chassisGroup,
      bodyMesh,
      spoilerGroup,
      wheels,
      frontWheels,
      brakeLights,
      reverseLights,
      headLights,
      headBeams,
      tailRefl,
      indicatorsL,
      indicatorsR,
      flameGroup,
      neonMesh,
      steeringWheelMesh,
      driverGroup,
      damagePanels,
      carDef,
    };

    if (initialDamage) applyDamageVisuals(root, initialDamage);
    return root;
  }

  global.CarBuilder = {
    buildCarMesh: buildCarMesh,
    applyDamageVisuals: applyDamageVisuals,
    getProceduralEnvMap: getProceduralEnvMap,
  };
})(window);
