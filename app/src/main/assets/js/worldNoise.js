(function (global) {
  'use strict';

  // Seeded Perlin Noise (2D) + Fractal Brownian Motion (fBm) + Ridged Multifractal
  const PERM = new Uint8Array(512);
  (function initPerm() {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let seed = 133742;
    for (let i = 255; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a, b, t) {
    return a + t * (b - a);
  }
  function grad2(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }

  function perlin2(x, y) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = PERM[PERM[xi] + yi];
    const ab = PERM[PERM[xi] + yi + 1];
    const ba = PERM[PERM[xi + 1] + yi];
    const bb = PERM[PERM[xi + 1] + yi + 1];
    return lerp(
      lerp(grad2(aa, xf, yf), grad2(ba, xf - 1, yf), u),
      lerp(grad2(ab, xf, yf - 1), grad2(bb, xf - 1, yf - 1), u),
      v
    ) * 0.5;
  }

  function fbm(x, y, octaves) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let max = 0;
    const oct = octaves || 4;
    for (let i = 0; i < oct; i++) {
      val += perlin2(x * freq, y * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return val / max;
  }

  // Ridged multifractal for sharp Alpine mountain peaks and natural cliff ridges
  function ridgedFbm(x, y, octaves) {
    let val = 0;
    let amp = 0.55;
    let freq = 1.0;
    let max = 0;
    const oct = octaves || 4;
    for (let i = 0; i < oct; i++) {
      const n = perlin2(x * freq, y * freq);
      const ridge = 1.0 - Math.min(1.0, Math.abs(n) * 2.1);
      val += ridge * ridge * amp;
      max += amp;
      amp *= 0.48;
      freq *= 2.15;
    }
    return val / max;
  }

  // Deterministic Spline Road Curve & Elevation keyed by continuous worldZ
  // Keeps seamless curvature across streamed chunks while remaining effortless to drive
  function getRoadCenterX(worldZ, loc) {
    if (!loc) return 0;
    const amp = Math.min(9.5, (loc.curveAmp || 1.5) * 1.45);
    return (
      Math.sin(worldZ * 0.0085) * amp +
      Math.sin(worldZ * 0.019 + 1.35) * (amp * 0.36) +
      Math.cos(worldZ * 0.0042 - 0.6) * (amp * 0.28)
    );
  }

  function getRoadSlopeX(worldZ, loc) {
    const eps = 0.5;
    return (getRoadCenterX(worldZ - eps, loc) - getRoadCenterX(worldZ + eps, loc)) / (eps * 2);
  }

  function getRoadElevationY(worldZ, loc) {
    if (!loc) return 0;
    const elev = Math.min(4.2, (loc.elevAmp || 0.6) * 1.15);
    if (elev < 0.25) return 0;
    return (
      Math.sin(worldZ * 0.0072) * elev * 0.68 +
      Math.sin(worldZ * 0.016 + 0.9) * elev * 0.22 +
      Math.cos(worldZ * 0.0038 + 2.1) * elev * 0.16
    );
  }

  function getRoadPitch(worldZ, loc) {
    const eps = 0.75;
    return Math.atan2(
      getRoadElevationY(worldZ - eps, loc) - getRoadElevationY(worldZ + eps, loc),
      eps * 2
    );
  }

  // Continuous Perlin + Ridged Mountain height relative to road shoulder edge
  function getTerrainHeight(distFromShoulder, worldZ, loc, side) {
    const wSide = (loc && loc.waterSide) || 0;
    const isWaterBank = wSide !== 0 && side === wSide;
    const elevAmp = (loc && loc.elevAmp) || 1.0;
    const edgeT = Math.max(0, Math.min(1, distFromShoulder / 26));
    const smoothEdge = edgeT * edgeT * (3 - 2 * edgeT);

    if (isWaterBank) {
      // Gently sloping shoreline dipping below water level (-0.55) then rising far bank
      const bankDip = distFromShoulder < 28 ? -0.58 * Math.sin(Math.min(1, distFromShoulder / 14) * Math.PI * 0.5) : 0;
      const farRise = Math.max(0, (distFromShoulder - 28) / 28);
      const ridge = ridgedFbm(distFromShoulder * 0.038 + 9.2, worldZ * 0.018, 3);
      return bankDip + farRise * farRise * (4.0 + ridge * 15.0 * elevAmp);
    }

    const baseRoll = fbm((distFromShoulder + side * 40) * 0.032, worldZ * 0.022, 4) + 0.5;
    const ridge = ridgedFbm((distFromShoulder + side * 22) * 0.028, worldZ * 0.016, 4);
    const isDesert = loc && loc.id === 'desert';
    const isCity = loc && loc.id === 'modern_city';

    if (isCity) {
      return smoothEdge * (0.15 + baseRoll * 1.4);
    }
    if (isDesert) {
      // Rolling wind-carved sand dunes + occasional rocky mesa
      const dune = Math.abs(Math.sin(worldZ * 0.035 + distFromShoulder * 0.06)) * 4.5;
      const mesa = Math.max(0, ridge - 0.58) * 32.0;
      return smoothEdge * (dune + baseRoll * 3.8 + mesa);
    }

    return smoothEdge * (1.2 + baseRoll * 6.5 * elevAmp + ridge * 18.5 * Math.max(0.75, elevAmp));
  }

  // Deterministic fast Poisson-Disk Scatter within a 2D band
  function poissonScatter(minX, maxX, minZ, maxZ, minDist, maxCount, seedVal) {
    let s = Math.max(1, seedVal | 0);
    const rand = function () {
      s = (s * 48271) % 2147483647;
      return (s - 1) / 2147483646;
    };
    const pts = [];
    const cellSize = Math.max(0.5, minDist / Math.SQRT2);
    const gridW = Math.max(1, Math.ceil((maxX - minX) / cellSize));
    const gridH = Math.max(1, Math.ceil((maxZ - minZ) / cellSize));
    const grid = new Int32Array(gridW * gridH);
    grid.fill(-1);

    const minDistSq = minDist * minDist;
    const maxAttempts = maxCount * 14;
    let attempts = 0;

    while (pts.length < maxCount && attempts < maxAttempts) {
      attempts++;
      const x = minX + rand() * (maxX - minX);
      const z = minZ + rand() * (maxZ - minZ);
      const gx = Math.min(gridW - 1, Math.max(0, Math.floor((x - minX) / cellSize)));
      const gz = Math.min(gridH - 1, Math.max(0, Math.floor((z - minZ) / cellSize)));

      let ok = true;
      for (let oz = -2; oz <= 2 && ok; oz++) {
        const nz = gz + oz;
        if (nz < 0 || nz >= gridH) continue;
        for (let ox = -2; ox <= 2; ox++) {
          const nx = gx + ox;
          if (nx < 0 || nx >= gridW) continue;
          const idx = grid[nz * gridW + nx];
          if (idx >= 0) {
            const dx = pts[idx].x - x;
            const dz = pts[idx].z - z;
            if (dx * dx + dz * dz < minDistSq) {
              ok = false;
              break;
            }
          }
        }
      }

      if (ok) {
        const newIdx = pts.length;
        grid[gz * gridW + gx] = newIdx;
        pts.push({
          x: x,
          z: z,
          scale: 0.72 + rand() * 0.68,
          rot: rand() * Math.PI * 2,
          variant: Math.floor(rand() * 10),
        });
      }
    }
    return pts;
  }

  const textureCache = {};

  function parseHex(h) {
    const s = h || '#244A2C';
    return [
      parseInt(s.slice(1, 3), 16),
      parseInt(s.slice(3, 5), 16),
      parseInt(s.slice(5, 7), 16),
    ];
  }

  function createDetailedRoadTexture(roadTint) {
    const key = 'road_v4_alpine_' + (roadTint || '#1e242e');
    if (textureCache[key]) return textureCache[key];

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = roadTint || '#1f2630';
    ctx.fillRect(0, 0, 512, 512);

    // Rich asphalt aggregate & stone grit
    for (let i = 0; i < 7200; i++) {
      const x = (i * 97) % 512;
      const y = (i * 211 + Math.floor(i / 512) * 19) % 512;
      const v = 24 + ((i * 37) % 44);
      ctx.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 8) + ',0.68)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Damp glossy tire wear polish grooves across lanes
    [96, 256, 416].forEach((cx) => {
      const g = ctx.createLinearGradient(cx - 52, 0, cx + 52, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.22, 'rgba(12,16,24,0.34)');
      g.addColorStop(0.5, 'rgba(180,200,225,0.08)');
      g.addColorStop(0.78, 'rgba(12,16,24,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 52, 0, 104, 512);
    });

    // Subtle patched tarmac seams & weathered cracks
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 7; k++) {
      let cx = 44 + ((k * 83) % 420);
      let cy = (k * 97) % 420;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += Math.sin(k * 7 + s * 3.1) * 18;
        cy += 10 + ((s * 13) % 14);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Subtle wet sky-glint longitudinal streaks for damp mountain road realism
    for (let s = 0; s < 10; s++) {
      const sx = 32 + ((s * 51) % 440);
      const wg = ctx.createLinearGradient(sx, 0, sx + 22, 0);
      wg.addColorStop(0, 'rgba(200,225,255,0)');
      wg.addColorStop(0.5, 'rgba(195,220,250,0.08)');
      wg.addColorStop(1, 'rgba(200,225,255,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(sx, 0, 22, 512);
    }

    // Shoulder weathered white edge lines (clean, realistic Alpine highway — no neon strips)
    ctx.fillStyle = 'rgba(232,238,245,0.9)';
    ctx.fillRect(14, 0, 7, 512);
    ctx.fillRect(491, 0, 7, 512);

    // Subtle shoulder grit darkening
    ctx.fillStyle = 'rgba(14,18,24,0.45)';
    ctx.fillRect(0, 0, 14, 512);
    ctx.fillRect(498, 0, 14, 512);

    // Double yellow Alpine highway center lines (matches reference image)
    ctx.fillStyle = '#F5C518';
    ctx.fillRect(247, 0, 6, 512);
    ctx.fillRect(259, 0, 6, 512);

    // Crisp subtle dashed outer lane guides for 3-lane clarity
    ctx.fillStyle = 'rgba(238,243,250,0.62)';
    for (let y = 18; y < 512; y += 104) {
      ctx.fillRect(132, y, 5, 48);
      ctx.fillRect(375, y, 5, 48);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    textureCache[key] = tex;
    return tex;
  }

  function createWetPuddleMap() {
    if (textureCache['wet_puddle_v2']) return textureCache['wet_puddle_v2'];
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#585858';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 24; i++) {
      const px = (i * 73) % 256;
      const py = (i * 119) % 256;
      const r = 14 + ((i * 23) % 34);
      const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
      grad.addColorStop(0, '#040404');
      grad.addColorStop(0.65, '#141414');
      grad.addColorStop(1, 'rgba(88,88,88,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    textureCache['wet_puddle_v2'] = tex;
    return tex;
  }

  // Dedicated 256x256 tiled splat-layer textures for GLSL Terrain Splat Mapping
  function createNoiseDetailTexture(cacheKey, colorA, colorB, grainAmt, strata) {
    if (textureCache[cacheKey]) return textureCache[cacheKey];
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const a = parseHex(colorA);
    const b = parseHex(colorB);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = strata
          ? fbm(x * 0.025, y * 0.11, 4) + 0.5
          : fbm(x * 0.045, y * 0.045, 3) + 0.5;
        const crack = strata ? Math.max(0, 0.25 - Math.abs(perlin2(x * 0.06, y * 0.04))) * 3.0 : 0;
        const t = Math.max(0, Math.min(1, n));
        const g = (perlin2(x * 0.22 + 11, y * 0.22 + 7)) * grainAmt - crack * 26;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, lerp(a[0], b[0], t) + g));
        img.data[idx + 1] = Math.max(0, Math.min(255, lerp(a[1], b[1], t) + g));
        img.data[idx + 2] = Math.max(0, Math.min(255, lerp(a[2], b[2], t) + g));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    textureCache[cacheKey] = tex;
    return tex;
  }

  function createSplatLayerTextures(loc) {
    const isDesert = loc.id === 'desert';
    const isCity = loc.id === 'modern_city';
    const isAlpine = loc.id === 'mountain_valley' || loc.id === 'snow_mountains';
    return {
      grass: createNoiseDetailTexture(
        'splat_grass_v2_' + loc.id,
        isAlpine ? '#3c6e34' : loc.groundBase,
        isDesert ? '#d7b377' : isCity ? '#223047' : isAlpine ? '#5e8240' : '#356f3e',
        28,
        false
      ),
      soil: createNoiseDetailTexture(
        'splat_soil_v2_' + loc.id,
        isAlpine ? '#6c5a44' : loc.groundAlt,
        isDesert ? '#a96f3a' : '#4a3726',
        30,
        false
      ),
      rock: createNoiseDetailTexture(
        'splat_rock_v2_' + loc.id,
        isAlpine ? '#90887e' : loc.rockColor,
        isAlpine ? '#48494c' : '#38414e',
        40,
        true
      ),
      snow: createNoiseDetailTexture(
        'splat_snow_shared_v2',
        '#dbe9f8',
        '#ffffff',
        18,
        false
      ),
    };
  }

  // Legacy fallback texture kept for compatibility
  function createSplatTerrainTexture(loc) {
    return createSplatLayerTextures(loc).grass;
  }

  // Hexagonal Reflective Showroom Garage Floor Texture
  function createGarageFloorTexture() {
    if (textureCache['garage_floor_hex']) return textureCache['garage_floor_hex'];
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0c1526';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
    ctx.lineWidth = 2;
    const r = 32;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let row = -1; row < 12; row++) {
      for (let col = -1; col < 12; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const vx = cx + Math.cos(a) * r;
          const vy = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fillStyle = (row + col) % 3 === 0 ? 'rgba(20, 34, 58, 0.55)' : 'rgba(12, 21, 38, 0.55)';
        ctx.fill();
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    textureCache['garage_floor_hex'] = tex;
    return tex;
  }

  function createTireTreadTexture(treadType) {
    const key = 'tread_' + treadType;
    if (textureCache[key]) return textureCache[key];

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#151921';
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = '#06080c';
    if (treadType === 'offroad') {
      for (let y = 0; y < 128; y += 16) {
        ctx.fillRect(6, y, 48, 10);
        ctx.fillRect(74, y + 6, 48, 10);
      }
    } else if (treadType === 'drift') {
      for (let y = 0; y < 128; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(64, y + 10);
        ctx.lineTo(128, y);
        ctx.lineTo(128, y + 6);
        ctx.lineTo(64, y + 16);
        ctx.lineTo(0, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    } else if (treadType === 'slick') {
      ctx.fillRect(30, 0, 4, 128);
      ctx.fillRect(94, 0, 4, 128);
    } else {
      ctx.fillRect(28, 0, 6, 128);
      ctx.fillRect(61, 0, 6, 128);
      ctx.fillRect(94, 0, 6, 128);
      for (let y = 0; y < 128; y += 16) {
        ctx.fillRect(0, y, 24, 3);
        ctx.fillRect(104, y + 8, 24, 3);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    textureCache[key] = tex;
    return tex;
  }

  function createBuildingFacadeTexture(variant, nightGlow) {
    const key = 'bldg_v2_' + variant + '_' + (nightGlow ? '1' : '0');
    if (textureCache[key]) return textureCache[key];

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    const basePalette = {
      skyscraper: '#0e1a30',
      commercial: '#18253d',
      luxury: '#2b3446',
      house: '#7a6456',
      village: '#968068',
      warehouse: '#253042',
      station: '#16243a',
      garage: '#1a2436',
      shop: '#2a374c',
    };
    ctx.fillStyle = basePalette[variant] || '#182235';
    ctx.fillRect(0, 0, 256, 512);

    // Architectural panel lines / masonry
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 512; y += 24) {
      ctx.fillRect(0, y, 256, 2);
    }

    const cols = variant === 'house' || variant === 'village' ? 3 : variant === 'warehouse' ? 4 : 6;
    const rows = variant === 'house' || variant === 'village' ? 4 : variant === 'warehouse' ? 5 : 15;
    const padX = 14;
    const padY = 18;
    const cellW = (256 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;

    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const hash = (r * 31 + col * 17) % 100;
        const lit = hash < (nightGlow ? 62 : 24);
        const wx = padX + col * cellW + 4;
        const wy = padY + r * cellH + 4;
        const ww = cellW - 8;
        const wh = cellH - 8;

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        if (lit) {
          ctx.fillStyle =
            variant === 'station' || variant === 'garage'
              ? '#00E5FF'
              : hash < 18
              ? '#4FE8FF'
              : hash < 42
              ? '#FFC95E'
              : '#DCEBFF';
        } else {
          ctx.fillStyle = '#09111f';
        }
        ctx.fillRect(wx, wy, ww, wh);
        // Subtle window mullion bar
        ctx.fillStyle = 'rgba(10,16,28,0.45)';
        ctx.fillRect(wx + ww * 0.48, wy, 2, wh);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    textureCache[key] = tex;
    return tex;
  }

  function createRoadSignTexture(label, accentColor) {
    const key = 'sign_' + label + '_' + (accentColor || '');
    if (textureCache[key]) return textureCache[key];
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0d1a2e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = accentColor || '#00E5FF';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#F3F7FF';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    textureCache[key] = tex;
    return tex;
  }

  function createStadiumBannerTexture() {
    if (textureCache['stadium_banner']) return textureCache['stadium_banner'];
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0a1224';
    ctx.fillRect(0, 0, 512, 64);
    const cols = ['#00E5FF', '#FF2E4D', '#FFB800', '#00E676'];
    const labels = ['APEX GP', 'TURBO PRO', 'NITRO X', 'REAL RACING'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = cols[i];
      ctx.fillRect(i * 128, 0, 128, 8);
      ctx.fillRect(i * 128, 56, 128, 8);
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[i], i * 128 + 64, 33);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    textureCache['stadium_banner'] = tex;
    return tex;
  }

  // Crisp yellow/black chevron (>) curve warning sign texture
  function createChevronSignTexture(dir) {
    const key = 'chevron_sign_' + (dir || 'r');
    if (textureCache[key]) return textureCache[key];
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFD000';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    if (dir === 'l') {
      ctx.moveTo(96, 16);
      ctx.lineTo(54, 16);
      ctx.lineTo(20, 64);
      ctx.lineTo(54, 112);
      ctx.lineTo(96, 112);
      ctx.lineTo(62, 64);
    } else {
      ctx.moveTo(32, 16);
      ctx.lineTo(74, 16);
      ctx.lineTo(108, 64);
      ctx.lineTo(74, 112);
      ctx.lineTo(32, 112);
      ctx.lineTo(66, 64);
    }
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    textureCache[key] = tex;
    return tex;
  }

  global.WorldNoise = {
    perlin2,
    fbm,
    ridgedFbm,
    getRoadCenterX,
    getRoadSlopeX,
    getRoadElevationY,
    getRoadPitch,
    getTerrainHeight,
    poissonScatter,
    createDetailedRoadTexture,
    createWetPuddleMap,
    createSplatLayerTextures,
    createSplatTerrainTexture,
    createGarageFloorTexture,
    createTireTreadTexture,
    createBuildingFacadeTexture,
    createRoadSignTexture,
    createChevronSignTexture,
    createStadiumBannerTexture,
  };
})(window);
