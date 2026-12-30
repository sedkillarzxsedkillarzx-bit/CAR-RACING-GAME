(function (global) {
  'use strict';

  // Shared lightweight resource caches for mobile GPU / 3 GB RAM efficiency
  const sharedMats = {};
  function getStdMat(key, opts) {
    if (!sharedMats[key]) {
      sharedMats[key] = new THREE.MeshStandardMaterial(opts);
    }
    return sharedMats[key];
  }
  function getBasicMat(key, opts) {
    if (!sharedMats[key]) {
      sharedMats[key] = new THREE.MeshBasicMaterial(opts);
    }
    return sharedMats[key];
  }

  // Atmospheric Scattering Sky Dome (Rayleigh + Mie + Solar Halo + Stars + Lightning)
  function createSkyDome() {
    const uniforms = {
      uTopColor: { value: new THREE.Color(0x09162e) },
      uMidColor: { value: new THREE.Color(0x5a234e) },
      uHorizonColor: { value: new THREE.Color(0xff9a44) },
      uSunDir: { value: new THREE.Vector3(0.0, 0.25, -1.0).normalize() },
      uSunColor: { value: new THREE.Color(0xffe099) },
      uStars: { value: 0.35 },
      uFlash: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'precision mediump float;',
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform vec3 uTopColor;',
        'uniform vec3 uMidColor;',
        'uniform vec3 uHorizonColor;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSunColor;',
        'uniform float uStars;',
        'uniform float uFlash;',
        'uniform float uTime;',
        'varying vec3 vDir;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        '  float zenith = pow(h, 0.65);',
        '  // Rayleigh scattering base gradient',
        '  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));',
        '  col = mix(col, uTopColor, smoothstep(0.24, 0.90, zenith));',
        '  // Warm atmospheric horizon band (optical depth thickening)',
        '  float haze = pow(1.0 - h, 5.2);',
        '  col = mix(col, mix(uHorizonColor, uSunColor, 0.35), haze * 0.55);',
        '  // Mie forward scattering + solar aureole god-ray halo',
        '  vec3 sd = normalize(uSunDir);',
        '  float mu = max(dot(d, sd), 0.0);',
        '  float mie = pow(mu, 6.0) * 0.32 + pow(mu, 28.0) * 0.52;',
        '  float disc = smoothstep(0.9965, 0.9992, mu) * 1.45;',
        '  col += uSunColor * (mie + disc) * (0.45 + 0.55 * (1.0 - h * 0.4));',
        '  // Subtle twinkling night stars',
        '  if (uStars > 0.04 && h > 0.10) {',
        '    vec2 cell = floor(d.xz / max(0.2, h) * 150.0);',
        '    float rnd = hash(cell);',
        '    if (rnd > 0.996) {',
        '      float tw = 0.65 + 0.35 * sin(uTime * 2.5 + rnd * 90.0);',
        '      col += vec3(0.88, 0.95, 1.0) * uStars * smoothstep(0.10, 0.38, h) * tw;',
        '    }',
        '  }',
        '  // Storm lightning sheet flash',
        '  col += vec3(0.75, 0.88, 1.0) * uFlash * (0.35 + 0.65 * (1.0 - h));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n'),
    });

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(340, 28, 18), mat);
    mesh.userData = { uniforms: uniforms };
    return mesh;
  }

  function updateSkyDome(skyMesh, timeOfDay, weather) {
    if (!skyMesh || !skyMesh.userData.uniforms) return;
    const u = skyMesh.userData.uniforms;
    const isRainy = weather === 'rain' || weather === 'storm' || weather === 'fog';

    if (timeOfDay === 'day') {
      u.uTopColor.value.setHex(isRainy ? 0x26384f : 0x0b4b94);
      u.uMidColor.value.setHex(isRainy ? 0x4b5f7a : 0x3b8fd9);
      u.uHorizonColor.value.setHex(isRainy ? 0x6b7f94 : 0xa5d8ff);
      u.uSunColor.value.setHex(isRainy ? 0xb8cce0 : 0xfff8dc);
      u.uSunDir.value.set(0.25, 0.68, -0.68).normalize();
      u.uStars.value = 0.0;
    } else if (timeOfDay === 'golden') {
      u.uTopColor.value.setHex(0x1f3668);
      u.uMidColor.value.setHex(0x8d5259);
      u.uHorizonColor.value.setHex(0xffc163);
      u.uSunColor.value.setHex(0xffd275);
      u.uSunDir.value.set(0.18, 0.30, -0.94).normalize();
      u.uStars.value = 0.0;
    } else if (timeOfDay === 'dawn') {
      u.uTopColor.value.setHex(0x162247);
      u.uMidColor.value.setHex(0x633b6e);
      u.uHorizonColor.value.setHex(0xff9b66);
      u.uSunColor.value.setHex(0xffcf94);
      u.uSunDir.value.set(-0.35, 0.22, -0.91).normalize();
      u.uStars.value = 0.32;
    } else if (timeOfDay === 'sunset') {
      u.uTopColor.value.setHex(0x120d2e);
      u.uMidColor.value.setHex(0x6f1e4f);
      u.uHorizonColor.value.setHex(0xff6b35);
      u.uSunColor.value.setHex(0xffb800);
      u.uSunDir.value.set(0.08, 0.17, -0.98).normalize();
      u.uStars.value = 0.38;
    } else if (timeOfDay === 'cloudy') {
      u.uTopColor.value.setHex(0x2d3b4e);
      u.uMidColor.value.setHex(0x4c5d73);
      u.uHorizonColor.value.setHex(0x7c8ea6);
      u.uSunColor.value.setHex(0xd4e2f2);
      u.uSunDir.value.set(0.15, 0.55, -0.82).normalize();
      u.uStars.value = 0.0;
    } else {
      u.uTopColor.value.setHex(0x02050c);
      u.uMidColor.value.setHex(0x091326);
      u.uHorizonColor.value.setHex(0x152b4f);
      u.uSunColor.value.setHex(0xd9ecff);
      u.uSunDir.value.set(-0.2, 0.40, -0.89).normalize();
      u.uStars.value = isRainy ? 0.1 : 0.98;
    }
  }

  // Volumetric FBM Cloud Shader Dome (smooth drifting clouds tinted by sky/sun/storm)
  function createCloudLayer() {
    const uniforms = {
      uTime: { value: 0 },
      uCoverage: { value: 0.48 },
      uCloudColor: { value: new THREE.Color(0xf0f4ff) },
      uShadowColor: { value: new THREE.Color(0x52647d) },
      uSunColor: { value: new THREE.Color(0xffd275) },
      uSunDir: { value: new THREE.Vector3(0.08, 0.17, -0.98).normalize() },
      uFlash: { value: 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'precision mediump float;',
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform float uTime;',
        'uniform float uCoverage;',
        'uniform vec3 uCloudColor;',
        'uniform vec3 uShadowColor;',
        'uniform vec3 uSunColor;',
        'uniform vec3 uSunDir;',
        'uniform float uFlash;',
        'varying vec3 vDir;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0; float a = 0.52;',
        '  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.08; a *= 0.48; }',
        '  return v;',
        '}',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  if (d.y < 0.04) discard;',
        '  vec2 uv = d.xz / (d.y + 0.19) * 1.45;',
        '  vec2 drift = vec2(uTime * 0.018, uTime * 0.032);',
        '  float base = fbm(uv + drift);',
        '  float detail = fbm(uv * 2.1 - drift * 0.7);',
        '  float density = smoothstep(1.0 - uCoverage, 1.0 - uCoverage + 0.36, base * 0.78 + detail * 0.28);',
        '  if (density < 0.01) discard;',
        '  float shade = clamp(fbm(uv + drift + normalize(uSunDir).xz * 0.18) * 1.25 - base * 0.5, 0.0, 1.0);',
        '  float sunRim = pow(max(dot(d, normalize(uSunDir)), 0.0), 5.0);',
        '  vec3 col = mix(uCloudColor, uShadowColor, shade * 0.65);',
        '  col += uSunColor * sunRim * (1.0 - density * 0.55) * 0.62;',
        '  col += vec3(0.75, 0.88, 1.0) * uFlash * 0.75;',
        '  float horizonFade = smoothstep(0.04, 0.22, d.y);',
        '  gl_FragColor = vec4(col, density * horizonFade * 0.82);',
        '}',
      ].join('\n'),
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(295, 24, 14), mat);
    dome.userData = { uniforms: uniforms };
    return dome;
  }

  function updateCloudLayer(cloudMesh, timeOfDay, weather) {
    if (!cloudMesh || !cloudMesh.userData.uniforms) return;
    const u = cloudMesh.userData.uniforms;
    const storm = weather === 'storm';
    const rainy = weather === 'rain' || storm;
    const cloudy = weather === 'cloudy' || weather === 'fog';
    u.uCoverage.value = storm ? 0.78 : rainy ? 0.68 : cloudy ? 0.62 : 0.44;

    if (timeOfDay === 'night') {
      u.uCloudColor.value.setHex(storm ? 0x263244 : 0x22324f);
      u.uShadowColor.value.setHex(0x0a101d);
      u.uSunColor.value.setHex(0x9bc4f0);
      u.uSunDir.value.set(-0.2, 0.40, -0.89).normalize();
    } else if (timeOfDay === 'sunset') {
      u.uCloudColor.value.setHex(storm ? 0x5c3e4f : 0xffb38a);
      u.uShadowColor.value.setHex(0x45203b);
      u.uSunColor.value.setHex(0xffc966);
      u.uSunDir.value.set(0.08, 0.17, -0.98).normalize();
    } else if (timeOfDay === 'golden' || timeOfDay === 'dawn') {
      u.uCloudColor.value.setHex(0xffe0b8);
      u.uShadowColor.value.setHex(0x6b4b5c);
      u.uSunColor.value.setHex(0xffd275);
      u.uSunDir.value.set(0.18, 0.30, -0.94).normalize();
    } else {
      u.uCloudColor.value.setHex(storm ? 0x5c6878 : rainy ? 0x8ea0b5 : 0xf4f8ff);
      u.uShadowColor.value.setHex(storm ? 0x242c38 : rainy ? 0x45566a : 0x7b98bd);
      u.uSunColor.value.setHex(0xfff4d4);
      u.uSunDir.value.set(0.25, 0.68, -0.68).normalize();
    }
  }

  // GLSL Splat Mapping Terrain Material (Grass / Soil / Rock / Snow by Height + Slope)
  function createTerrainSplatMaterial(loc) {
    const layers = global.WorldNoise.createSplatLayerTextures(loc);
    const isDesert = loc.id === 'desert';
    const snowStart = loc.hasSnow ? 3.2 : loc.id === 'mountain_valley' ? 11.5 : 99.0;

    const uniforms = {
      uGrassTex: { value: layers.grass },
      uSoilTex: { value: layers.soil },
      uRockTex: { value: layers.rock },
      uSnowTex: { value: layers.snow },
      uSnowHeight: { value: snowStart },
      uIsDesert: { value: isDesert ? 1.0 : 0.0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
      uSunColor: { value: new THREE.Color(0xffd9a8) },
      uAmbientColor: { value: new THREE.Color(0x6882a6) },
      uFogColor: { value: new THREE.Color(0x5c2647) },
      uFogDensity: { value: 0.0055 },
      uUvScroll: { value: 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: [
        'precision mediump float;',
        'varying vec2 vUv;',
        'varying vec3 vNormalW;',
        'varying float vHeight;',
        'varying float vFogDepth;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vHeight = wp.y;',
        '  vNormalW = normalize(mat3(modelMatrix) * normal);',
        '  vec4 mv = viewMatrix * wp;',
        '  vFogDepth = -mv.z;',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform sampler2D uGrassTex;',
        'uniform sampler2D uSoilTex;',
        'uniform sampler2D uRockTex;',
        'uniform sampler2D uSnowTex;',
        'uniform float uSnowHeight;',
        'uniform float uIsDesert;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSunColor;',
        'uniform vec3 uAmbientColor;',
        'uniform vec3 uFogColor;',
        'uniform float uFogDensity;',
        'varying vec2 vUv;',
        'varying vec3 vNormalW;',
        'varying float vHeight;',
        'varying float vFogDepth;',
        'void main() {',
        '  vec2 tUv = vUv * vec2(8.0, 5.5);',
        '  vec3 grass = texture2D(uGrassTex, tUv).rgb;',
        '  vec3 soil  = texture2D(uSoilTex, tUv * 1.15).rgb;',
        '  vec3 rock  = texture2D(uRockTex, tUv * 1.35).rgb;',
        '  vec3 snow  = texture2D(uSnowTex, tUv * 0.9).rgb;',
        '  float slope = clamp(1.0 - max(vNormalW.y, 0.0), 0.0, 1.0);',
        '  float soilBand = smoothstep(0.08, 0.34, slope) * (1.0 - smoothstep(0.50, 0.72, slope));',
        '  float rockMask = smoothstep(0.32, 0.62, slope + max(0.0, vHeight - 7.0) * 0.025);',
        '  float lowSoil = 1.0 - smoothstep(-0.3, 1.6, vHeight);',
        '  vec3 albedo = mix(grass, soil, clamp(soilBand * 0.85 + lowSoil * (uIsDesert > 0.5 ? 0.55 : 0.48), 0.0, 1.0));',
        '  albedo = mix(albedo, rock, rockMask);',
        '  float snowMask = smoothstep(uSnowHeight, uSnowHeight + 4.2, vHeight + (1.0 - slope) * 2.2);',
        '  albedo = mix(albedo, snow, snowMask * (1.0 - smoothstep(0.68, 0.9, slope)));',
        '  float ndl = max(dot(normalize(vNormalW), normalize(uSunDir)), 0.0);',
        '  vec3 lit = albedo * (uAmbientColor + uSunColor * ndl * 1.12);',
        '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);',
        '  vec3 finalCol = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));',
        '  gl_FragColor = vec4(finalCol, 1.0);',
        '}',
      ].join('\n'),
    });
    mat.userData = { uniforms: uniforms };
    return mat;
  }

  // Mirror-Like Reflective Water Shader (Fresnel sky reflection + multi-wave + sun sparkle + foam)
  function createWaterPlane(width, length) {
    const uniforms = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x16a2cc) },
      uDeepColor: { value: new THREE.Color(0x062f54) },
      uSkyTop: { value: new THREE.Color(0x0b4b94) },
      uHorizon: { value: new THREE.Color(0xff9a44) },
      uSunDir: { value: new THREE.Vector3(0.08, 0.25, -0.96).normalize() },
      uSunColor: { value: new THREE.Color(0xffe099) },
      uFogColor: { value: new THREE.Color(0x5c2647) },
      uFogDensity: { value: 0.0055 },
      uStorm: { value: 0.0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: [
        'precision mediump float;',
        'uniform float uTime;',
        'uniform float uStorm;',
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vNormalW;',
        'varying float vWave;',
        'varying float vFogDepth;',
        'void main() {',
        '  vUv = uv;',
        '  vec3 p = position;',
        '  float amp = 1.0 + uStorm * 1.4;',
        '  float w1 = sin(p.x * 0.36 + uTime * 2.3) * 0.09 * amp;',
        '  float w2 = cos(p.y * 0.28 - uTime * 1.9) * 0.08 * amp;',
        '  float w3 = sin((p.x + p.y) * 0.52 + uTime * 3.1) * 0.04 * amp;',
        '  p.z += w1 + w2 + w3;',
        '  vWave = w1 + w2 + w3;',
        '  float dwdx = cos(p.x * 0.36 + uTime * 2.3) * 0.36 * 0.09 * amp + cos((p.x + p.y) * 0.52 + uTime * 3.1) * 0.52 * 0.04 * amp;',
        '  float dwdy = -sin(p.y * 0.28 - uTime * 1.9) * 0.28 * 0.08 * amp + cos((p.x + p.y) * 0.52 + uTime * 3.1) * 0.52 * 0.04 * amp;',
        '  vec3 localN = normalize(vec3(-dwdx * 2.2, -dwdy * 2.2, 1.0));',
        '  vNormalW = normalize(mat3(modelMatrix) * localN);',
        '  vec4 wp = modelMatrix * vec4(p, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  vec4 mv = viewMatrix * wp;',
        '  vFogDepth = -mv.z;',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform float uTime;',
        'uniform vec3 uShallowColor;',
        'uniform vec3 uDeepColor;',
        'uniform vec3 uSkyTop;',
        'uniform vec3 uHorizon;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSunColor;',
        'uniform vec3 uFogColor;',
        'uniform float uFogDensity;',
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vNormalW;',
        'varying float vWave;',
        'varying float vFogDepth;',
        'void main() {',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  // Perturb normal with fine animated capillary ripples for realistic mirror shimmer',
        '  float r1 = sin(vWorldPos.x * 1.9 + uTime * 2.8) * cos(vWorldPos.z * 2.4 - uTime * 2.3);',
        '  float r2 = sin(vWorldPos.x * 3.7 - uTime * 3.4 + vWorldPos.z * 2.9);',
        '  vec3 N = normalize(vNormalW + vec3(r1 * 0.08, 0.0, r2 * 0.08));',
        '  vec3 R = reflect(-V, N);',
        '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);',
        '  fresnel = clamp(0.18 + fresnel * 0.78, 0.0, 0.96);',
        '  // Mirror-like sky dome reflection',
        '  vec3 skyRefl = mix(uHorizon, uSkyTop, clamp(R.y * 1.5, 0.0, 1.0));',
        '  // Sun specular reflection glitter path',
        '  vec3 sd = normalize(uSunDir);',
        '  float spec = pow(max(dot(R, sd), 0.0), 42.0) * 1.65;',
        '  float broadSpec = pow(max(dot(R, sd), 0.0), 8.0) * 0.35;',
        '  vec3 bodyCol = mix(uDeepColor, uShallowColor, clamp(0.42 + vWave * 2.6 + r1 * 0.16, 0.0, 1.0));',
        '  vec3 col = mix(bodyCol, skyRefl, fresnel);',
        '  col += uSunColor * (spec + broadSpec);',
        '  // Subtle shoreline foam crests',
        '  float edge = abs(vUv.x - 0.5) * 2.0;',
        '  float foam = smoothstep(0.84, 0.98, edge + sin(vUv.y * 24.0 + uTime * 2.4) * 0.07);',
        '  col = mix(col, vec3(0.88, 0.97, 1.0), foam * 0.52);',
        '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);',
        '  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));',
        '  gl_FragColor = vec4(col, 0.94);',
        '}',
      ].join('\n'),
    });

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length, 22, 32), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.userData = { uniforms: uniforms };
    return mesh;
  }

  let cachedWaterfallTex = null;
  function createWaterfallTexture() {
    if (cachedWaterfallTex) return cachedWaterfallTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, '#1B8EC7');
    g.addColorStop(0.5, '#8AEBFF');
    g.addColorStop(1, '#1B8EC7');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(210,248,255,0.48)';
      ctx.fillRect((i * 19) % 124, (i * 37) % 240, 4 + (i % 6), 24 + (i % 28));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    cachedWaterfallTex = tex;
    return tex;
  }

  // Organic deformed rock/boulder helper (no blocky cubes!)
  function createRockMesh(radius, tint) {
    const geo = new THREE.DodecahedronGeometry(radius || 1.2, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = 0.8 + Math.abs(Math.sin(vx * 2.1 + vz * 1.7 + vy * 2.9)) * 0.36;
      pos.setXYZ(i, vx * n, vy * n * 0.68, vz * n);
    }
    geo.computeVertexNormals();
    const mat = getStdMat('rock_' + (tint || 0x5c6675), {
      color: tint || 0x5c6675,
      roughness: 0.9,
      metalness: 0.06,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function createWaterfall(height, width) {
    const h = height || 15;
    const w = width || 5.5;
    const group = new THREE.Group();

    const cliffMat = getStdMat('cliff_rock', { color: 0x4b5563, roughness: 0.92 });
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.72, w * 0.98, h + 1.5, 9), cliffMat);
    cliff.scale.set(1.15, 1, 0.72);
    cliff.position.set(0, h * 0.5, -2.9);
    cliff.receiveShadow = true;
    group.add(cliff);

    const sideRockL = createRockMesh(2.4, 0x475569);
    sideRockL.position.set(-w * 0.5 - 1.5, 1.4, 0.2);
    group.add(sideRockL);
    const sideRockR = createRockMesh(2.2, 0x475569);
    sideRockR.position.set(w * 0.5 + 1.4, 1.3, 0.4);
    group.add(sideRockR);

    const fallTex = createWaterfallTexture().clone();
    fallTex.needsUpdate = true;
    const fallMat = new THREE.MeshBasicMaterial({
      map: fallTex,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
    });
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fallMat);
    stream.position.set(0, h * 0.5, 0.15);
    group.add(stream);

    const pool = createWaterPlane(w + 5.8, 7.8);
    pool.position.set(0, 0.08, 3.6);
    group.add(pool);

    const foamMat = getBasicMat('wf_foam', { color: 0xe6faff, transparent: true, opacity: 0.68 });
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.52, w * 0.72, 0.45, 14), foamMat);
    foam.position.set(0, 0.22, 1.1);
    group.add(foam);

    group.userData = { fallTex, foam, uniforms: pool.userData.uniforms, poolUniforms: pool.userData.uniforms };
    return group;
  }

  function createRoadsideLake(radiusX, radiusZ) {
    const rx = radiusX || 12;
    const rz = radiusZ || 18;
    const group = new THREE.Group();
    const water = createWaterPlane(rx * 2, rz * 2);
    water.position.y = 0.06;
    group.add(water);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rock = createRockMesh(0.85 + (i % 3) * 0.32, 0x64748b);
      rock.position.set(Math.cos(a) * rx * 0.85, 0.22, Math.sin(a) * rz * 0.85);
      group.add(rock);
    }
    group.userData = { uniforms: water.userData.uniforms };
    return group;
  }

  function createRiverCrossing(roadWidth, span) {
    const group = new THREE.Group();
    const riverLen = span || 16;
    const river = createWaterPlane(116, riverLen);
    river.position.set(0, -0.06, 0);
    group.add(river);

    const stoneMat = getStdMat('bridge_stone', { color: 0x6b7280, roughness: 0.88 });
    const railMat = getStdMat('bridge_rail', { color: 0xcbd5e1, metalness: 0.65, roughness: 0.35 });
    [-roadWidth * 0.5 - 0.85, roadWidth * 0.5 + 0.85].forEach((bx) => {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.1, riverLen + 4), stoneMat);
      parapet.position.set(bx, 0.55, 0);
      parapet.castShadow = true;
      group.add(parapet);
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, riverLen + 4.4, 8), railMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(bx, 1.24, 0);
      group.add(topRail);
    });

    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(roadWidth + 2.4, 0.45, riverLen + 2),
      getStdMat('bridge_apron', { color: 0x334155, roughness: 0.82 })
    );
    apron.position.set(0, -0.24, 0);
    group.add(apron);

    group.userData = { uniforms: river.userData.uniforms };
    return group;
  }

  // Sculpted Trees with tapered trunks & rich organic silhouettes
  function createTreeMesh(variant) {
    const group = new THREE.Group();
    const trunkMat = getStdMat('tree_trunk', { color: 0x4b3321, roughness: 0.92 });

    if (variant === 'cactus') {
      const cMat = getStdMat('cactus_mat', { color: 0x2d6e3a, roughness: 0.82 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 3.2, 10), cMat);
      stem.position.y = 1.6;
      group.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), cMat);
      cap.position.y = 3.2;
      group.add(cap);
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.25, 8), cMat);
      armL.position.set(-0.52, 2.0, 0);
      armL.rotation.z = 0.55;
      group.add(armL);
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.05, 8), cMat);
      armR.position.set(0.48, 2.3, 0);
      armR.rotation.z = -0.5;
      group.add(armR);
    } else if (variant === 'pine') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.30, 2.2, 8), trunkMat);
      trunk.position.y = 1.1;
      group.add(trunk);
      const leafMat = getStdMat('pine_leaf', { color: 0x134e3a, roughness: 0.84 });
      [
        { r: 1.65, h: 2.3, y: 2.4 },
        { r: 1.28, h: 2.05, y: 3.65 },
        { r: 0.92, h: 1.75, y: 4.8 },
        { r: 0.55, h: 1.35, y: 5.75 },
      ].forEach((tier) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), leafMat);
        cone.position.y = tier.y;
        group.add(cone);
      });
    } else if (variant === 'palm') {
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 - i * 0.018, 0.17 - i * 0.018, 1.15, 8), trunkMat);
        seg.position.set(i * 0.11, 0.55 + i * 1.05, 0);
        seg.rotation.z = -0.09 * i;
        group.add(seg);
      }
      const frondMat = getStdMat('palm_frond', { color: 0x1f8249, roughness: 0.78, side: THREE.DoubleSide });
      const crownX = 0.44;
      for (let f = 0; f < 7; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.55, 5), frondMat);
        const angle = (f / 7) * Math.PI * 2;
        frond.scale.set(0.75, 1, 0.18);
        frond.position.set(crownX + Math.sin(angle) * 1.05, 5.15, Math.cos(angle) * 1.05);
        frond.rotation.order = 'YXZ';
        frond.rotation.y = angle;
        frond.rotation.x = Math.PI * 0.5 + 0.32;
        group.add(frond);
      }
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.36, 2.4, 8), trunkMat);
      trunk.position.y = 1.2;
      group.add(trunk);
      const leafMat = getStdMat('oak_leaf', { color: 0x1b6d41, roughness: 0.86 });
      const leafDark = getStdMat('oak_leaf_d', { color: 0x145232, roughness: 0.90 });
      [
        [0, 3.25, 0, 1.48, leafMat],
        [-0.78, 2.8, 0.42, 1.02, leafDark],
        [0.80, 2.9, -0.35, 1.08, leafMat],
        [0.12, 3.85, -0.22, 0.96, leafMat],
      ].forEach((c) => {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(c[3], 1), c[4]);
        puff.scale.set(1.06, 0.88, 1.04);
        puff.position.set(c[0], c[1], c[2]);
        group.add(puff);
      });
    }
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return group;
  }

  // GPU-Instanced Foliage with Custom GLSL Wind Shader + Poisson-Disc Rock Scatter
  function buildInstancedFoliage(segmentLength, roadWidth, loc, worldZBase) {
    const group = new THREE.Group();
    const zBase = worldZBase || 0;
    const seed = Math.abs(Math.floor(zBase * 1.7 + loc.name.length * 913)) + 17;

    const scatterPts = global.WorldNoise.poissonScatter(
      roadWidth * 0.5 + 3.4,
      roadWidth * 0.5 + 26,
      -segmentLength * 0.48,
      segmentLength * 0.48,
      3.1,
      34,
      seed
    );

    const grassUniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 0.24 },
      uBaseColor: { value: new THREE.Color(loc.id === 'desert' ? 0xa38045 : loc.hasSnow ? 0x567385 : 0x1b5e32) },
      uTipColor: { value: new THREE.Color(loc.id === 'desert' ? 0xd9b86c : loc.hasSnow ? 0xcde2f0 : 0x4bbf5f) },
      uFogColor: { value: new THREE.Color(0x5c2647) },
      uFogDensity: { value: 0.0055 },
    };

    const grassMat = new THREE.ShaderMaterial({
      uniforms: grassUniforms,
      side: THREE.DoubleSide,
      vertexShader: [
        'precision mediump float;',
        'uniform float uTime;',
        'uniform float uWindStrength;',
        'varying float vH;',
        'varying float vFogDepth;',
        'void main() {',
        '  vH = clamp((position.y + 0.45) / 0.9, 0.0, 1.0);',
        '  vec3 p = position;',
        '  #ifdef USE_INSTANCING',
        '    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);',
        '  #else',
        '    vec4 wp = modelMatrix * vec4(p, 1.0);',
        '  #endif',
        '  float gust = sin(uTime * 2.6 + wp.z * 0.22 + wp.x * 0.35) + cos(uTime * 1.4 - wp.x * 0.18) * 0.5;',
        '  wp.x += gust * uWindStrength * vH * vH;',
        '  wp.z += gust * uWindStrength * 0.42 * vH * vH;',
        '  vec4 mv = viewMatrix * wp;',
        '  vFogDepth = -mv.z;',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform vec3 uBaseColor;',
        'uniform vec3 uTipColor;',
        'uniform vec3 uFogColor;',
        'uniform float uFogDensity;',
        'varying float vH;',
        'varying float vFogDepth;',
        'void main() {',
        '  vec3 col = mix(uBaseColor, uTipColor, vH);',
        '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);',
        '  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n'),
    });

    const grassGeo = new THREE.ConeGeometry(0.32, 0.92, 4);
    const inst = new THREE.InstancedMesh(grassGeo, grassMat, scatterPts.length * 2);
    const dummy = new THREE.Object3D();
    let idx = 0;

    scatterPts.forEach((pt) => {
      [-1, 1].forEach((side) => {
        const distShoulder = Math.max(0, pt.x - roadWidth * 0.5);
        const h = global.WorldNoise.getTerrainHeight(distShoulder, zBase + pt.z, loc, side);
        dummy.position.set(side * pt.x, h + 0.32, pt.z);
        dummy.rotation.set(0, pt.rot, 0);
        dummy.scale.set(pt.scale * 1.15, pt.scale * 1.25, pt.scale * 1.15);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      });
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);

    // Scattered natural boulders via Poisson-Disk Sampling (InstancedMesh = 1 draw call!)
    const rockPts = global.WorldNoise.poissonScatter(
      roadWidth * 0.5 + 4.8,
      roadWidth * 0.5 + 24,
      -segmentLength * 0.45,
      segmentLength * 0.45,
      6.8,
      7,
      seed + 303
    );
    if (rockPts.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.68, 0);
      const rockMat = getStdMat('scatter_rock_' + loc.id, {
        color: loc.rockColor || 0x5b6472,
        roughness: 0.92,
      });
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPts.length * 2);
      let rIdx = 0;
      rockPts.forEach((pt) => {
        [-1, 1].forEach((side) => {
          const distShoulder = Math.max(0, pt.x - roadWidth * 0.5);
          const h = global.WorldNoise.getTerrainHeight(distShoulder, zBase + pt.z, loc, side);
          dummy.position.set(side * pt.x, h + 0.16, pt.z);
          dummy.rotation.set(pt.rot * 0.3, pt.rot, 0);
          dummy.scale.set(pt.scale * 1.2, pt.scale * 0.65, pt.scale * 1.1);
          dummy.updateMatrix();
          rocks.setMatrixAt(rIdx++, dummy.matrix);
        });
      });
      rocks.instanceMatrix.needsUpdate = true;
      group.add(rocks);
    }

    group.userData = { windInst: inst, uniforms: grassUniforms };
    return group;
  }

  function createBuildingMesh(variant, height, nightGlow) {
    const group = new THREE.Group();
    const tex = global.WorldNoise.createBuildingFacadeTexture(variant, nightGlow);
    const mat = getStdMat('bldg_mat_' + variant, { map: tex, roughness: 0.52, metalness: 0.25 });
    const neonCol =
      variant === 'station' ? 0x00e676 : variant === 'garage' ? 0xffb800 : 0x00e5ff;
    const trimMat = getBasicMat('bldg_trim_' + neonCol, { color: neonCol });

    if (variant === 'skyscraper' || variant === 'commercial') {
      const h = variant === 'commercial' ? Math.max(8, height * 0.7) : height;
      const base = new THREE.Mesh(new THREE.BoxGeometry(8.5, h, 10.5), mat);
      base.position.y = h * 0.5;
      group.add(base);
      const podium = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.8, 11.4), getStdMat('podium_mat', { color: 0x162238, roughness: 0.4, metalness: 0.6 }));
      podium.position.y = 1.4;
      group.add(podium);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.0, 7.2), mat);
      crown.position.y = h + 1.5;
      group.add(crown);
      const ring = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 7.4), trimMat);
      ring.position.y = h + 2.95;
      group.add(ring);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 4.2, 8), trimMat);
      spire.position.y = h + 5.1;
      group.add(spire);
    } else if (variant === 'station') {
      const shop = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.2, 8.2), mat);
      shop.position.set(2.4, 2.1, 0);
      group.add(shop);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 11.4), mat);
      canopy.position.set(-1.4, 4.5, 0);
      group.add(canopy);
      const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.24, 11.5), trimMat);
      neonStrip.position.set(-1.4, 4.5, 0);
      group.add(neonStrip);
      [-3.0, 0.5].forEach((pz) => {
        const pump = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 1.85, 0.55),
          getStdMat('fuel_pump', { color: 0x00e676, emissive: 0x004d26, roughness: 0.3 })
        );
        pump.position.set(-2.2, 0.92, pz);
        group.add(pump);
      });
      group.userData.isGasStation = true;
    } else if (variant === 'garage' || variant === 'shop') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(7.8, 5.2, 9.2), mat);
      body.position.y = 2.6;
      group.add(body);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 8.8), getStdMat('awning_mat', { color: 0x334155, metalness: 0.6 }));
      awning.position.set(4.4, 3.3, 0);
      awning.rotation.z = -0.2;
      group.add(awning);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.85, 6.2), trimMat);
      sign.position.set(4.0, 4.6, 0);
      group.add(sign);
    } else if (variant === 'house' || variant === 'village') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.8, 7.6), mat);
      body.position.y = 1.9;
      group.add(body);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(5.6, 2.5, 4),
        getStdMat('roof_' + variant, { color: variant === 'village' ? 0x8b4513 : 0x334155, roughness: 0.85 })
      );
      roof.position.y = 5.05;
      roof.rotation.y = Math.PI / 4;
      group.add(roof);
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), getStdMat('chimney', { color: 0x475569 }));
      chimney.position.set(-1.6, 5.4, 1.2);
      group.add(chimney);
    } else if (variant === 'luxury') {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.0, 10.2), mat);
      lower.position.y = 2.0;
      group.add(lower);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.4, 8.2), mat);
      upper.position.set(0.6, 5.7, 0);
      group.add(upper);
      const band = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 8.4), getBasicMat('gold_band', { color: 0xffb800 }));
      band.position.set(0.6, 4.1, 0);
      group.add(band);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(10.0, 6.0, 12.0), mat);
      body.position.y = 3.0;
      group.add(body);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.0, 12.0, 12, 1, false, 0, Math.PI), mat);
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI / 2;
      roof.position.y = 6.0;
      group.add(roof);
    }
    group.traverse((obj) => {
      if (obj.isMesh && !obj.material.isMeshBasicMaterial) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return group;
  }

  function createRoadSign(label, accent) {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.4, 7),
      getStdMat('sign_pole', { color: 0x64748b, metalness: 0.7 })
    );
    pole.position.y = 1.7;
    group.add(pole);

    const tex = global.WorldNoise.createRoadSignTexture(label, accent);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.3, 0.14),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.y = 3.4;
    group.add(board);
    return group;
  }

  // Granite Stone Mountain Tunnel Portal (matches Alpine reference image)
  function createTunnelArch(roadWidth) {
    const group = new THREE.Group();
    const stoneDark = getStdMat('tunnel_stone_d', { color: 0x3b4048, roughness: 0.92, side: THREE.DoubleSide });
    const stoneLight = getStdMat('tunnel_stone_l', { color: 0x6b6c6a, roughness: 0.88 });
    const archRadius = roadWidth * 0.60;
    const tunnelLen = 22;

    // Inner dark curved stone barrel
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(archRadius, archRadius, tunnelLen, 20, 1, true, 0, Math.PI),
      stoneDark
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 0.0;
    group.add(arch);

    // Stone masonry front & rear portal headwalls + arch voussoir ring + keystone
    [-tunnelLen * 0.5, tunnelLen * 0.5].forEach((pz) => {
      const leftPier = new THREE.Mesh(new THREE.BoxGeometry(3.8, archRadius + 2.4, 2.0), stoneLight);
      leftPier.position.set(-archRadius - 1.5, (archRadius + 2.4) * 0.5, pz);
      group.add(leftPier);

      const rightPier = new THREE.Mesh(new THREE.BoxGeometry(3.8, archRadius + 2.4, 2.0), stoneLight);
      rightPier.position.set(archRadius + 1.5, (archRadius + 2.4) * 0.5, pz);
      group.add(rightPier);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(archRadius * 2 + 6.8, 3.2, 2.2), stoneLight);
      lintel.position.set(0, archRadius + 1.4, pz);
      group.add(lintel);

      const archRing = new THREE.Mesh(
        new THREE.TorusGeometry(archRadius + 0.25, 0.55, 8, 22, Math.PI),
        stoneLight
      );
      archRing.position.set(0, 0.05, pz + (pz > 0 ? 0.9 : -0.9));
      group.add(archRing);

      const keystone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.2), getStdMat('tunnel_key', { color: 0x87837c, roughness: 0.85 }));
      keystone.position.set(0, archRadius + 0.45, pz + (pz > 0 ? 1.0 : -1.0));
      group.add(keystone);
    });

    // Warm sodium overhead tunnel lights
    const lampMat = getBasicMat('tunnel_warm_led', { color: 0xffd07a });
    [-6, 0, 6].forEach((lz) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 1.6), lampMat);
      lamp.position.set(0, archRadius - 0.35, lz);
      group.add(lamp);
    });

    return group;
  }

  // Yellow/Black Chevron (>) Curve Warning Sign mounted on steel post
  function createChevronSign(dir) {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 2.3, 6),
      getStdMat('chev_pole', { color: 0x94a3b8, metalness: 0.72, roughness: 0.38 })
    );
    pole.position.y = 1.15;
    group.add(pole);

    const tex = global.WorldNoise.createChevronSignTexture(dir || 'r');
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const backMat = getStdMat('chev_back', { color: 0x475569, metalness: 0.65, roughness: 0.4 });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.92, 0.06),
      [backMat, backMat, backMat, backMat, faceMat, faceMat]
    );
    board.position.y = 2.05;
    group.add(board);
    return group;
  }

  // Sculpted Detailed Traffic Vehicles (beveled buses, ribbed trucks, lofted cars/SUVs + hazard flash)
  function createTrafficVehicleMesh(type, colorHex) {
    const group = new THREE.Group();
    const isTruck = type === 'truck';
    const isBus = type === 'bus';
    const isSuv = type === 'suv';
    const w = isTruck || isBus ? 2.22 : isSuv ? 1.98 : 1.88;
    const l = isBus ? 6.9 : isTruck ? 5.45 : isSuv ? 4.48 : 4.26;
    const h = isBus ? 2.15 : isTruck ? 1.56 : isSuv ? 0.96 : 0.72;

    const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.26, metalness: 0.56 });
    const trimMat = getStdMat('tr_trim', { color: 0x1e293b, roughness: 0.4, metalness: 0.75 });
    const glassMat = getStdMat('tr_glass', { color: 0x0b1526, roughness: 0.08, metalness: 0.88 });

    if (isBus) {
      const bShape = new THREE.Shape();
      bShape.moveTo(-l * 0.5, 0.14);
      bShape.lineTo(l * 0.5, 0.14);
      bShape.lineTo(l * 0.5, h);
      bShape.quadraticCurveTo(l * 0.48, h + 0.24, l * 0.42, h + 0.24);
      bShape.lineTo(-l * 0.44, h + 0.24);
      bShape.quadraticCurveTo(-l * 0.5, h + 0.22, -l * 0.5, h - 0.08);
      bShape.closePath();
      const bGeo = new THREE.ExtrudeGeometry(bShape, { depth: w - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
      bGeo.translate(0, 0, -(w - 0.16) * 0.5);
      const busHull = new THREE.Mesh(bGeo, bodyMat);
      busHull.rotation.y = -Math.PI / 2;
      busHull.position.y = 0.28;
      group.add(busHull);
      // Recessed tinted window belt
      const winBelt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.66, l * 0.86), glassMat);
      winBelt.position.set(0, 1.88, 0.05);
      group.add(winBelt);
      // Roof AC pods
      [-1.5, 1.4].forEach((az) => {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 1.35), trimMat);
        ac.position.set(0, h + 0.64, az);
        group.add(ac);
      });
    } else if (isTruck) {
      // Ribbed cargo trailer + rounded aerodynamic cab + chrome grille + twin exhaust stacks
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(w, h + 0.25, l * 0.68), bodyMat);
      cargo.position.set(0, 0.44 + (h + 0.25) * 0.5, l * 0.14);
      group.add(cargo);
      [-1.2, 0.2, 1.6].forEach((rz) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.1, 0.12), trimMat);
        rib.position.set(0, 0.44 + (h + 0.25) * 0.5, rz);
        group.add(rib);
      });
      const cabShape = new THREE.Shape();
      cabShape.moveTo(-l * 0.16, 0);
      cabShape.lineTo(l * 0.14, 0);
      cabShape.lineTo(l * 0.14, 1.25);
      cabShape.lineTo(l * 0.02, 1.42);
      cabShape.lineTo(-l * 0.12, 1.35);
      cabShape.lineTo(-l * 0.16, 0.72);
      cabShape.closePath();
      const cabGeo = new THREE.ExtrudeGeometry(cabShape, { depth: w * 0.86, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
      cabGeo.translate(0, 0, -w * 0.43);
      const cab = new THREE.Mesh(cabGeo, bodyMat);
      cab.rotation.y = -Math.PI / 2;
      cab.position.set(0, 0.42, -l * 0.34);
      group.add(cab);
      const wind = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.46, 0.10), glassMat);
      wind.position.set(0, 1.24, -l * 0.47);
      wind.rotation.x = 0.24;
      group.add(wind);
      const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.44, 0.1), getStdMat('tr_chrome', { color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 }));
      grille.position.set(0, 0.72, -l * 0.52);
      group.add(grille);
      [-w * 0.46, w * 0.46].forEach((ex) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 8), trimMat);
        stack.position.set(ex, 1.45, -l * 0.22);
        group.add(stack);
      });
    } else {
      // Smooth contoured SUV / Sedan profile with bevels + mirrors + roof rails
      const shape = new THREE.Shape();
      const hl = l * 0.5;
      shape.moveTo(-hl, 0.10);
      shape.quadraticCurveTo(-hl + 0.04, 0.44, -hl + 0.26, 0.52);
      shape.lineTo(-hl * 0.42, 0.58);
      shape.quadraticCurveTo(-hl * 0.22, isSuv ? 1.15 : 0.96, -hl * 0.06, isSuv ? 1.14 : 0.95);
      shape.lineTo(hl * (isSuv ? 0.66 : 0.34), isSuv ? 1.14 : 0.95);
      shape.quadraticCurveTo(hl * 0.80, isSuv ? 1.0 : 0.68, hl * 0.90, 0.56);
      shape.lineTo(hl, 0.42);
      shape.lineTo(hl, 0.12);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: w * 0.86, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 2 });
      geo.translate(0, 0, -w * 0.43);
      const hull = new THREE.Mesh(geo, bodyMat);
      hull.rotation.y = -Math.PI / 2;
      hull.position.y = 0.18;
      group.add(hull);

      const cabShape = new THREE.Shape();
      cabShape.moveTo(-hl * 0.38, 0.58);
      cabShape.lineTo(-hl * 0.10, isSuv ? 1.10 : 0.92);
      cabShape.lineTo(hl * (isSuv ? 0.64 : 0.32), isSuv ? 1.10 : 0.92);
      cabShape.lineTo(hl * 0.76, 0.60);
      cabShape.closePath();
      const cabGeo = new THREE.ExtrudeGeometry(cabShape, { depth: w * 0.80, bevelEnabled: false });
      cabGeo.translate(0, 0, -w * 0.40);
      const cabMesh = new THREE.Mesh(cabGeo, glassMat);
      cabMesh.rotation.y = -Math.PI / 2;
      cabMesh.position.y = 0.18;
      group.add(cabMesh);

      // Side mirrors
      [-w * 0.52, w * 0.52].forEach((mx) => {
        const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.12), bodyMat);
        mir.position.set(mx, 0.86, -hl * 0.25);
        group.add(mir);
      });
    }

    const wheelMat = getStdMat('tr_tire', { color: 0x0f1218, roughness: 0.9 });
    const rimMat = getStdMat('tr_rim', { color: 0xb0bccb, metalness: 0.85, roughness: 0.22 });
    const wheels = [];
    [
      [-w * 0.47, -l * 0.32],
      [w * 0.47, -l * 0.32],
      [-w * 0.47, l * 0.32],
      [w * 0.47, l * 0.32],
    ].forEach((pos) => {
      const wg = new THREE.Group();
      wg.position.set(pos[0], 0.35, pos[1]);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 14), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wg.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.255, 10), rimMat);
      hub.rotation.z = Math.PI / 2;
      wg.add(hub);
      group.add(wg);
      wheels.push(wg);
    });

    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2e4d });
    const headMat = getBasicMat('tr_head', { color: 0xe6f8ff });
    [-w * 0.32, w * 0.32].forEach((xL) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.08), tailMat);
      tl.position.set(xL, 0.66, l * 0.5 + 0.03);
      group.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.08), headMat);
      hl.position.set(xL, 0.62, -l * 0.5 - 0.03);
      group.add(hl);
    });

    group.traverse((obj) => {
      if (obj.isMesh && !obj.material.isMeshBasicMaterial) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    group.userData = { wheels, tailMat, bodyMat };
    return { group, width: w, length: l, wheels, tailMat };
  }

  // Procedural painted human face texture (eyes, irises, catchlights, brows, nose, smiling mouth, cheeks)
  const faceTexCache = {};
  function createHumanFaceTexture(skinHex, role) {
    const key = 'face_' + skinHex.toString(16) + '_' + (role || 'walker');
    if (faceTexCache[key]) return faceTexCache[key];

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');

    const baseColor = '#' + skinHex.toString(16).padStart(6, '0');
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 128, 128);

    // Subtle warm cheek blush & jawline shading
    const cheekL = ctx.createRadialGradient(40, 74, 2, 40, 74, 18);
    cheekL.addColorStop(0, 'rgba(210, 95, 85, 0.24)');
    cheekL.addColorStop(1, 'rgba(210, 95, 85, 0)');
    ctx.fillStyle = cheekL;
    ctx.fillRect(20, 56, 40, 36);
    const cheekR = ctx.createRadialGradient(88, 74, 2, 88, 74, 18);
    cheekR.addColorStop(0, 'rgba(210, 95, 85, 0.24)');
    cheekR.addColorStop(1, 'rgba(210, 95, 85, 0)');
    ctx.fillStyle = cheekR;
    ctx.fillRect(68, 56, 40, 36);

    // Expressive arched eyebrows
    ctx.strokeStyle = '#241812';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 44);
    ctx.quadraticCurveTo(44, 37, 56, 43);
    ctx.moveTo(72, 43);
    ctx.quadraticCurveTo(84, 37, 98, 44);
    ctx.stroke();

    // Almond eyes with whites, irises, pupils, and specular catchlight
    const drawEye = (cx, cy) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 11.5, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241812';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = role === 'spectator' ? '#3d634b' : '#3a2a1d';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090c12';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 2.0, cy - 2.0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(44, 56);
    drawEye(84, 56);

    // Subtle nose bridge shadow & nostrils
    ctx.fillStyle = 'rgba(65, 32, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(64, 71, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(42, 20, 10, 0.55)';
    ctx.beginPath();
    ctx.arc(59, 73, 2.2, 0, Math.PI * 2);
    ctx.arc(69, 73, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Natural smiling mouth with soft upper lip shading
    ctx.strokeStyle = '#8b3a3a';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(47, 89);
    ctx.quadraticCurveTo(64, 101, 81, 89);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(52, 91);
    ctx.quadraticCurveTo(64, 96, 76, 91);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    faceTexCache[key] = tex;
    return tex;
  }

  // Realistic Sculpted 3D Human Character (complete face with eyes/brows/nose/mouth, ears, hair/cap/hardhat, tapered capsule limbs)
  function createPedestrianMesh(role) {
    const r = role || 'walker';
    const group = new THREE.Group();
    const shirtColors =
      r === 'mechanic'
        ? [0xff6b00, 0xf59e0b]
        : r === 'attendant'
        ? [0x00e676, 0x10b981]
        : r === 'spectator'
        ? [0x00e5ff, 0xff2e4d, 0xffb800, 0xb347ff, 0x38bdf8]
        : [0x00e5ff, 0xff2e4d, 0xffb800, 0x00e676, 0xe2e8f0, 0xf472b6];
    const skinPalette = [0xd9a074, 0xc68642, 0xe0ac69, 0x8d5524];
    const hairPalette = [0x261c16, 0x4a2f1d, 0x151820, 0x6b4423];
    const shirt = shirtColors[Math.floor(Math.random() * shirtColors.length)];
    const skin = skinPalette[Math.floor(Math.random() * skinPalette.length)];
    const hairCol = r === 'mechanic' ? 0xffb800 : r === 'attendant' ? 0x0f172a : hairPalette[Math.floor(Math.random() * hairPalette.length)];
    const pantCol = r === 'mechanic' ? 0x0f172a : r === 'attendant' ? 0x1e3a5f : 0x1e293b;

    const skinMat = getStdMat('skin_' + skin, { color: skin, roughness: 0.62 });
    const shirtMat = getStdMat('shirt_' + shirt, { color: shirt, roughness: 0.56 });
    const pantMat = getStdMat('pant_' + pantCol, { color: pantCol, roughness: 0.80 });
    const shoeMat = getStdMat('ped_shoe', { color: 0x0f172a, roughness: 0.5 });
    const hairMat = getStdMat('hair_' + r + '_' + hairCol, { color: hairCol, roughness: 0.68 });

    const buildLeg = (xOff) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOff, 0.72, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.36, 10), pantMat);
      thigh.position.y = -0.18;
      pivot.add(thigh);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), pantMat);
      knee.position.y = -0.35;
      pivot.add(knee);
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.32, 10), pantMat);
      calf.position.y = -0.51;
      pivot.add(calf);
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), shoeMat);
      shoe.scale.set(0.85, 0.55, 1.45);
      shoe.position.set(0, -0.67, 0.04);
      pivot.add(shoe);
      return pivot;
    };

    const legL = buildLeg(-0.105);
    const legR = buildLeg(0.105);
    group.add(legL);
    group.add(legR);

    // Pelvis / Belt
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.18, 12), pantMat);
    pelvis.scale.set(1.18, 1, 0.78);
    pelvis.position.y = 0.76;
    group.add(pelvis);

    // Sculpted Rounded Torso + Collar
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.165, 0.48, 12), shirtMat);
    torso.scale.set(1.14, 1, 0.74);
    torso.position.y = 1.06;
    group.add(torso);

    // High-vis vest stripe for mechanics / fuel attendants
    if (r === 'mechanic' || r === 'attendant') {
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.18, 0.06, 12),
        getBasicMat('hi_vis', { color: 0xe6f93f })
      );
      stripe.scale.set(1.15, 1, 0.76);
      stripe.position.y = 1.0;
      group.add(stripe);
    }

    const buildArm = (xOff) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOff, 1.24, 0);
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 8), shirtMat);
      pivot.add(shoulder);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.060, 0.27, 8), shirtMat);
      upper.position.y = -0.14;
      pivot.add(upper);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 8), r === 'walker' ? skinMat : shirtMat);
      fore.position.y = -0.37;
      pivot.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skinMat);
      hand.position.y = -0.50;
      pivot.add(hand);
      return pivot;
    };

    const armL = buildArm(-0.27);
    const armR = buildArm(0.27);
    group.add(armL);
    group.add(armR);

    // Neck + Sculpted Head with Complete Painted Face + 3D Ears & Nose
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.11, 8), skinMat);
    neck.position.y = 1.33;
    group.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.49;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), skinMat);
    head.scale.set(0.92, 1.08, 0.96);
    headGroup.add(head);

    // Front face decal curved seamlessly onto head front (visible eyes, eyebrows, nose, smiling mouth)
    const faceTex = createHumanFaceTexture(skin, r);
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58, metalness: 0.0 });
    const faceCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.157, 14, 12, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.24, Math.PI * 0.54),
      faceMat
    );
    faceCap.rotation.y = Math.PI * 0.5;
    faceCap.scale.set(0.92, 1.08, 0.96);
    headGroup.add(faceCap);

    // 3D Sculpted Nose Bridge
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.068, 6), skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, -0.015, 0.152);
    headGroup.add(nose);

    // 3D Sculpted Ears
    [-0.145, 0.145].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skinMat);
      ear.scale.set(0.55, 1.15, 0.8);
      ear.position.set(ex, 0.005, 0.0);
      headGroup.add(ear);
    });

    // Hair Dome / Hard-hat / Cap with Brim + Back Hair Volume
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.163, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    cap.position.y = 0.032;
    cap.scale.set(0.94, 1.0, 0.99);
    headGroup.add(cap);

    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 10, 8, Math.PI * 0.6, Math.PI * 1.8, Math.PI * 0.3, Math.PI * 0.42), hairMat);
    backHair.position.set(0, 0.01, -0.025);
    backHair.scale.set(0.94, 1.0, 1.02);
    headGroup.add(backHair);

    if (r === 'mechanic' || r === 'attendant') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.024, 14), hairMat);
      brim.position.set(0, 0.06, 0.048);
      headGroup.add(brim);
    }

    group.add(headGroup);

    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    group.userData = { legL, legR, armL, armR, headGroup, role: r, phase: Math.random() * Math.PI * 2 };
    return group;
  }

  // Organic Wildlife Models (no boxy animals!)
  function createDeerMesh() {
    const group = new THREE.Group();
    const coatMat = getStdMat('deer_coat', { color: 0x8d5524, roughness: 0.82 });
    const bellyMat = getStdMat('deer_belly', { color: 0xc9a378, roughness: 0.85 });
    const antlerMat = getStdMat('deer_antler', { color: 0xd6c7b2, roughness: 0.65 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.1, 10), coatMat);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.95, 1.0, 1.12);
    body.position.y = 0.86;
    group.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), bellyMat);
    chest.position.set(0, 0.86, -0.45);
    group.add(chest);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), coatMat);
    rump.position.set(0, 0.86, 0.45);
    group.add(rump);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.14, 0.56, 8), coatMat);
    neck.position.set(0, 1.24, -0.48);
    neck.rotation.x = 0.36;
    group.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), coatMat);
    head.scale.set(0.85, 0.82, 1.35);
    head.position.set(0, 1.52, -0.66);
    group.add(head);

    [-0.09, 0.09].forEach((xA) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.38, 6), antlerMat);
      ant.position.set(xA, 1.76, -0.58);
      ant.rotation.z = xA > 0 ? -0.35 : 0.35;
      group.add(ant);
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.18, 5), antlerMat);
      fork.position.set(xA * 1.9, 1.84, -0.62);
      fork.rotation.z = xA > 0 ? -0.7 : 0.7;
      group.add(fork);
    });
    [
      [-0.16, -0.38],
      [0.16, -0.38],
      [-0.16, 0.38],
      [0.16, 0.38],
    ].forEach((p) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 0.70, 8), coatMat);
      leg.position.set(p[0], 0.35, p[1]);
      group.add(leg);
    });
    return group;
  }

  function createRabbitMesh() {
    const group = new THREE.Group();
    const furMat = getStdMat('rabbit_fur', { color: 0xcbd5e1, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), furMat);
    body.scale.set(0.88, 0.82, 1.32);
    body.position.y = 0.22;
    group.add(body);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), furMat);
    tail.position.set(0, 0.22, 0.28);
    group.add(tail);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), furMat);
    head.position.set(0, 0.34, -0.22);
    group.add(head);
    [-0.055, 0.055].forEach((xE) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.24, 6), furMat);
      ear.position.set(xE, 0.54, -0.20);
      ear.rotation.x = -0.18;
      group.add(ear);
    });
    group.userData = { phase: Math.random() * Math.PI * 2 };
    return group;
  }

  function createBirdMesh() {
    const group = new THREE.Group();
    const birdMat = getStdMat('bird_mat', { color: 0xf1f5f9, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), birdMat);
    body.scale.set(0.7, 0.65, 2.2);
    group.add(body);
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 4), birdMat);
    wingL.rotation.z = Math.PI * 0.5;
    wingL.scale.set(0.22, 1, 1);
    wingL.position.x = -0.32;
    group.add(wingL);
    const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 4), birdMat);
    wingR.rotation.z = -Math.PI * 0.5;
    wingR.scale.set(0.22, 1, 1);
    wingR.position.x = 0.32;
    group.add(wingR);
    group.userData = { wingL, wingR, phase: Math.random() * Math.PI * 2 };
    return group;
  }

  function createCheckpointGate(roadWidth) {
    const group = new THREE.Group();
    const pillarMat = getStdMat('cp_pillar', { color: 0x0f1a30, metalness: 0.8, roughness: 0.25 });
    const glowMat = getBasicMat('cp_glow', { color: 0x00e5ff, transparent: true, opacity: 0.88 });
    const goldMat = getBasicMat('cp_gold', { color: 0xffb800, transparent: true, opacity: 0.92 });
    const halfW = roadWidth * 0.5 + 0.45;
    [-halfW, halfW].forEach((xP) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.2, 8), pillarMat);
      pillar.position.set(xP, 2.6, 0);
      group.add(pillar);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.8, 0.58), glowMat);
      strip.position.set(xP, 2.5, 0);
      group.add(strip);
    });
    const arch = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 1.4, 0.55, 0.65), pillarMat);
    arch.position.set(0, 5.2, 0);
    group.add(arch);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(roadWidth * 0.9, 0.26, 0.72), goldMat);
    banner.position.set(0, 5.2, 0);
    group.add(banner);
    const floorBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(roadWidth, 1.35),
      getBasicMat('cp_floor', { color: 0x00e5ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    floorBeam.rotation.x = -Math.PI / 2;
    floorBeam.position.y = 0.04;
    group.add(floorBeam);
    return group;
  }

  function createRoadPuddle(radiusX, radiusZ) {
    const envMap = global.CarBuilder && global.CarBuilder.getProceduralEnvMap
      ? global.CarBuilder.getProceduralEnvMap()
      : null;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6ba6db,
      roughness: 0.06,
      metalness: 0.76,
      envMap: envMap,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(radiusX || 1.6, radiusZ || 2.8, 1);
    mesh.position.y = 0.026;
    return mesh;
  }

  // Beautiful Luxury 3D Racing Garage Showroom
  function createGarageEnvironment() {
    const group = new THREE.Group();
    const envMap = global.CarBuilder && global.CarBuilder.getProceduralEnvMap
      ? global.CarBuilder.getProceduralEnvMap()
      : null;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0e192c, roughness: 0.55, metalness: 0.35, envMap });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78, envMap });
    const ledCyan = getBasicMat('gar_cyan', { color: 0x00e5ff });
    const ledGold = getBasicMat('gar_gold', { color: 0xffb800 });
    const glassWallMat = new THREE.MeshStandardMaterial({
      color: 0x091628,
      roughness: 0.08,
      metalness: 0.85,
      transparent: true,
      opacity: 0.62,
      envMap,
    });

    // Hexagonal Epoxy Reflective Floor
    const floorTex = global.WorldNoise.createGarageFloorTexture();
    const hexFloor = new THREE.Mesh(
      new THREE.CircleGeometry(19, 48),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.16,
        metalness: 0.65,
        envMap,
        envMapIntensity: 1.4,
      })
    );
    hexFloor.rotation.x = -Math.PI / 2;
    hexFloor.position.y = 0.005;
    hexFloor.receiveShadow = true;
    group.add(hexFloor);

    // Back showroom wall + vertical glowing accent fins
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 8.2, 0.6), wallMat);
    backWall.position.set(0, 4.1, -10.6);
    backWall.receiveShadow = true;
    group.add(backWall);

    [-10, -5, 5, 10].forEach((fx) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.8, 0.85), trimMat);
      fin.position.set(fx, 3.9, -10.2);
      group.add(fin);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.10, 7.2, 0.12), Math.abs(fx) === 5 ? ledGold : ledCyan);
      glow.position.set(fx, 3.9, -9.76);
      group.add(glow);
    });

    // Side structural showroom glass bays + steel columns
    [-12.8, 12.8].forEach((wx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.2, 22), glassWallMat);
      sideWall.position.set(wx, 4.1, -1.5);
      group.add(sideWall);
      [-8, -2, 4].forEach((cz) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 8.2, 0.75), trimMat);
        col.position.set(wx, 4.1, cz);
        group.add(col);
      });
    });

    // Hexagonal Overhead LED Light Rig directly over turntable
    const hexRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.12, 8, 6), ledCyan);
    hexRing.rotation.x = Math.PI / 2;
    hexRing.position.set(0, 5.7, 0);
    group.add(hexRing);
    const hexOuter = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.10, 8, 6), ledGold);
    hexOuter.rotation.x = Math.PI / 2;
    hexOuter.position.set(0, 6.2, 0);
    group.add(hexOuter);

    // Overhead lighting gantry ribs
    [-6.5, -2.5, 1.5].forEach((gz, idx) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 0.30, 0.36), trimMat);
      beam.position.set(0, 6.6, gz);
      group.add(beam);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(18, 0.10, 0.20), idx === 1 ? ledGold : ledCyan);
      strip.position.set(0, 6.42, gz);
      group.add(strip);
    });

    // Rolling Pro Tool Chest + Diagnostic Screen Stand
    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.4, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xe62040, roughness: 0.28, metalness: 0.52, envMap })
    );
    chest.position.set(-6.4, 0.7, -8.8);
    group.add(chest);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.10), trimMat);
    handle.position.set(-6.4, 1.2, -8.28);
    group.add(handle);

    const screenStand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 1.5, 8), trimMat);
    screenStand.position.set(-3.4, 0.75, -7.8);
    group.add(screenStand);
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.92, 0.08),
      new THREE.MeshBasicMaterial({ map: global.WorldNoise.createRoadSignTexture('TELEMETRY OK', '#00E676') })
    );
    monitor.position.set(-3.4, 1.68, -7.75);
    monitor.rotation.y = 0.28;
    group.add(monitor);

    // Stacked Racing Slick Tire Rack on right bay
    const tireMat = getStdMat('gar_tire', { color: 0x111827, roughness: 0.88 });
    const rackPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), trimMat);
    rackPostL.position.set(5.4, 1.4, -8.8);
    group.add(rackPostL);
    const rackPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), trimMat);
    rackPostR.position.set(7.6, 1.4, -8.8);
    group.add(rackPostR);
    for (let t = 0; t < 4; t++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.15, 10, 18), tireMat);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(5.9 + t * 0.40, 1.85, -8.8);
      group.add(tire);
    }

    // Showroom Banner Sign
    const bannerTex = global.WorldNoise.createRoadSignTexture('APEX GARAGE', '#00E5FF');
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 2.4), new THREE.MeshBasicMaterial({ map: bannerTex }));
    banner.position.set(0, 4.45, -10.22);
    group.add(banner);

    return group;
  }

  // Stadium Start/Finish Gantry + Floodlights + Checkered Grid
  function createStadiumStartGantry(roadWidth) {
    const group = new THREE.Group();
    const steelMat = getStdMat('st_steel', { color: 0x1e293b, metalness: 0.82, roughness: 0.25 });
    const whiteMat = getBasicMat('st_white', { color: 0xf8fafc });
    const redMat = getBasicMat('st_red', { color: 0xff2e4d });

    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    const sq = 16;
    for (let y = 0; y < 64; y += sq) {
      for (let x = 0; x < 256; x += sq) {
        ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#FFFFFF' : '#0A0F1A';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    const lineTex = new THREE.CanvasTexture(c);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 2.2), new THREE.MeshBasicMaterial({ map: lineTex }));
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.03;
    group.add(line);

    const halfW = roadWidth * 0.5 + 0.9;
    [-halfW, halfW].forEach((xp) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.4, 1.1), steelMat);
      p.position.set(xp, 3.7, 0);
      p.castShadow = true;
      group.add(p);
      // Tall stadium floodlight head
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 4.5, 8), steelMat);
      mast.position.set(xp, 9.4, 0);
      group.add(mast);
      const flood = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.4), getBasicMat('flood_lamp', { color: 0xfff8dc }));
      flood.position.set(xp, 11.4, 0.35);
      flood.rotation.x = 0.4;
      group.add(flood);
    });

    const beam = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.8, 1.5, 1.15), steelMat);
    beam.position.set(0, 6.8, 0);
    beam.castShadow = true;
    group.add(beam);

    const bTex = global.WorldNoise.createRoadSignTexture('START / FINISH', '#00E5FF');
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth * 0.72, 1.0), new THREE.MeshBasicMaterial({ map: bTex }));
    banner.position.set(0, 6.8, 0.60);
    group.add(banner);

    const lightMats = [];
    [-2.4, -0.8, 0.8, 2.4].forEach((xl) => {
      const lm = new THREE.MeshBasicMaterial({ color: 0x331118 });
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14), lm);
      lamp.position.set(xl, 5.75, 0.60);
      group.add(lamp);
      lightMats.push(lm);
    });

    [-4.15, 0, 4.15].forEach((gx) => {
      [6, 15, 24].forEach((gz) => {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.02, 0.14), whiteMat);
        slot.position.set(gx, 0.03, gz);
        group.add(slot);
      });
    });

    const accent = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.9, 0.16, 1.18), redMat);
    accent.position.set(0, 7.6, 0);
    group.add(accent);

    group.userData = { lightMats };
    return group;
  }

  function createGrandstand(length, side) {
    const group = new THREE.Group();
    const concrete = getStdMat('gs_conc', { color: 0x334155, roughness: 0.75 });
    const canopyMat = getStdMat('gs_canopy', { color: 0x0f1c33, metalness: 0.68, roughness: 0.34 });
    const accentMat = getBasicMat('gs_accent', { color: 0x00e5ff });

    const base = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, length), concrete);
    base.position.y = 3.4;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, length + 0.8), canopyMat);
    roof.position.set(-side * 1.1, 8.3, 0);
    roof.rotation.z = side * 0.14;
    roof.castShadow = true;
    group.add(roof);

    // Sponsor LED Board along front apron
    const ledBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(length, 1.3),
      new THREE.MeshBasicMaterial({ map: global.WorldNoise.createStadiumBannerTexture(), side: THREE.DoubleSide })
    );
    ledBoard.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    ledBoard.position.set(-side * 3.88, 0.9, 0);
    group.add(ledBoard);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, length + 0.8), accentMat);
    strip.position.set(-side * 5.4, 7.6, 0);
    group.add(strip);

    // Rounded seated spectators across tiers
    const specColors = [0x00e5ff, 0xff2e4d, 0xffb800, 0x00e676, 0xe2e8f0];
    for (let tier = 0; tier < 4; tier++) {
      for (let s = -4; s <= 4; s++) {
        const person = new THREE.Mesh(
          new THREE.CylinderGeometry(0.20, 0.24, 0.68, 7),
          getBasicMat('spec_' + (Math.abs(s + tier) % specColors.length), { color: specColors[Math.abs(s + tier) % specColors.length] })
        );
        person.position.set(-side * (2.6 - tier * 0.65), 1.85 + tier * 1.15, s * (length * 0.095));
        group.add(person);
      }
    }
    return group;
  }

  function createControlTower() {
    const group = new THREE.Group();
    const bodyMat = getStdMat('ct_body', { color: 0x1e293b, metalness: 0.58, roughness: 0.34 });
    const glassMat = getStdMat('ct_glass', { color: 0x00e5ff, emissive: 0x003344, roughness: 0.12, metalness: 0.88 });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 13.5, 10), bodyMat);
    shaft.position.y = 6.75;
    shaft.castShadow = true;
    group.add(shaft);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 3.6, 3.2, 12), glassMat);
    deck.position.y = 14.5;
    deck.castShadow = true;
    group.add(deck);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.3, 0.6, 12), bodyMat);
    cap.position.y = 16.4;
    group.add(cap);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 4.5, 8), bodyMat);
    mast.position.y = 18.8;
    group.add(mast);

    const radar = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 12, Math.PI), bodyMat);
    radar.position.set(0, 19.6, 0.3);
    group.add(radar);
    return group;
  }

  function createPitGarage() {
    const group = new THREE.Group();
    const wall = getStdMat('pg_wall', { color: 0x162238, roughness: 0.55, metalness: 0.38 });
    const bayMat = getBasicMat('pg_bay', { color: 0xffb800 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.4, 16), wall);
    body.position.y = 2.2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const sponsor = new THREE.Mesh(
      new THREE.PlaneGeometry(15.6, 1.0),
      new THREE.MeshBasicMaterial({ map: global.WorldNoise.createStadiumBannerTexture() })
    );
    sponsor.rotation.y = Math.PI / 2;
    sponsor.position.set(3.26, 3.9, 0);
    group.add(sponsor);

    [-4.5, 0, 4.5].forEach((bz) => {
      const bay = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.8), getBasicMat('pg_open', { color: 0x0a0f1c }));
      bay.rotation.y = Math.PI / 2;
      bay.position.set(3.25, 1.45, bz);
      group.add(bay);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 3.6), bayMat);
      glow.position.set(3.26, 3.05, bz);
      group.add(glow);
    });
    return group;
  }

  function createRacingFlag(colorHex) {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 6.2, 6),
      getStdMat('flag_pole', { color: 0xcbd5e1, metalness: 0.8 })
    );
    pole.position.y = 3.1;
    group.add(pole);

    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.1),
      new THREE.MeshBasicMaterial({ color: colorHex || 0xff2e4d, side: THREE.DoubleSide })
    );
    flag.position.set(0.95, 5.55, 0);
    group.add(flag);
    group.userData = { flag };
    return group;
  }

  function createBridgeParapet(roadWidth, length) {
    const group = new THREE.Group();
    const stone = getStdMat('bp_stone', { color: 0x6b7280, roughness: 0.9 });
    [-roadWidth * 0.5 - 0.8, roadWidth * 0.5 + 0.8].forEach((bx) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, length), stone);
      wall.position.set(bx, 0.65, 0);
      wall.castShadow = true;
      group.add(wall);
    });
    return group;
  }

  // Towering Snow-Capped Jagged Alpine Hero Peak (horizon centerpiece matching reference image)
  function createHeroMountainPeak() {
    const group = new THREE.Group();
    const buildPeak = (radius, height, segs, x, z, seed) => {
      const geo = new THREE.ConeGeometry(radius, height, segs, 6);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const hNorm = (vy + height * 0.5) / height; // 0 base -> 1 summit
        const ridge = global.WorldNoise.ridgedFbm(vx * 0.032 + seed, vz * 0.032 + seed * 0.6, 3);
        const radialScale = (1 - hNorm * 0.22) * (0.78 + ridge * 0.55);
        vx *= radialScale;
        vz *= radialScale;
        if (hNorm < 0.96 && hNorm > 0.05) {
          vy += (ridge - 0.45) * height * 0.14;
        }
        pos.setXYZ(i, vx, vy, vz);

        // Snow cap on upper slopes & ridges; blue-gray granite rock below
        const snowLine = 0.44 + (ridge - 0.5) * 0.22;
        const snowT = Math.max(0, Math.min(1, (hNorm - snowLine) * 4.5));
        const rBase = 0.34 + ridge * 0.18;
        const gBase = 0.39 + ridge * 0.18;
        const bBase = 0.46 + ridge * 0.20;
        colors[i * 3] = rBase + (0.94 - rBase) * snowT;
        colors[i * 3 + 1] = gBase + (0.97 - gBase) * snowT;
        colors[i * 3 + 2] = bBase + (1.0 - bBase) * snowT;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, height * 0.42, z);
      return mesh;
    };

    group.add(buildPeak(68, 92, 22, -6, 0, 2.3));
    group.add(buildPeak(52, 66, 18, 62, -16, 7.9));
    group.add(buildPeak(48, 58, 16, -68, -22, 13.1));
    group.add(buildPeak(42, 46, 14, 108, -32, 19.4));
    return group;
  }

  // Multi-Arch Masonry Stone Viaduct Bridge spanning across the Alpine lake
  function createViaductBridge() {
    const group = new THREE.Group();
    const stone = getStdMat('viaduct_stone', { color: 0x8b867f, roughness: 0.88 });
    const stoneDark = getStdMat('viaduct_stone_d', { color: 0x625f5a, roughness: 0.92 });
    const deckMat = getStdMat('viaduct_deck', { color: 0x454a52, roughness: 0.82 });
    const spans = 5;
    const spanW = 11;
    const totalW = spans * spanW;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(totalW + 4, 1.35, 6.2), deckMat);
    deck.position.y = 7.4;
    group.add(deck);

    [-2.85, 2.85].forEach((pz) => {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(totalW + 4, 1.0, 0.55), stone);
      parapet.position.set(0, 8.45, pz);
      group.add(parapet);
    });

    for (let i = 0; i <= spans; i++) {
      const px = -totalW * 0.5 + i * spanW;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.3, 9.2, 6.4), stone);
      pier.position.set(px, 2.6, 0);
      group.add(pier);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.8, 7.0), stoneDark);
      base.position.set(px, -0.5, 0);
      group.add(base);

      if (i < spans) {
        const ax = px + spanW * 0.5;
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(spanW * 0.42, 0.72, 6, 16, Math.PI),
          stoneDark
        );
        arch.position.set(ax, 2.5, 2.6);
        group.add(arch);
        const archBack = arch.clone();
        archBack.position.z = -2.6;
        group.add(archBack);

        // Spandrel wall fill above arch
        const spandrelL = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.9, 1.8, 5.4), stone);
        spandrelL.position.set(ax, 6.2, 0);
        group.add(spandrelL);
      }
    }
    return group;
  }

  // Circling Camera Helicopter with sculpted canopy, tail boom, skids, and spinning rotors
  function createHelicopterMesh() {
    const group = new THREE.Group();
    const hullMat = getStdMat('heli_hull', { color: 0x3b424c, roughness: 0.34, metalness: 0.65 });
    const stripeMat = getStdMat('heli_stripe', { color: 0xf5c518, roughness: 0.35, metalness: 0.4 });
    const glassMat = getStdMat('heli_glass', { color: 0x0b1a2e, roughness: 0.08, metalness: 0.92 });
    const metalMat = getStdMat('heli_metal', { color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });

    // Sculpted teardrop fuselage
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), hullMat);
    body.scale.set(0.85, 0.78, 1.65);
    group.add(body);

    // Tinted front cockpit bubble canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), glassMat);
    canopy.scale.set(0.82, 0.72, 1.15);
    canopy.position.set(0, 0.14, 0.86);
    group.add(canopy);

    // Gold race-broadcast fuselage stripe
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.18, 2.2), stripeMat);
    band.position.set(0, -0.05, 0.1);
    group.add(band);

    // Engine cowling hump on top
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 1.8), hullMat);
    cowl.position.set(0, 0.72, -0.15);
    group.add(cowl);

    // Tapered tail boom + vertical fin + stabilizer
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 4.2, 10), hullMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.18, -3.1);
    group.add(boom);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.72), stripeMat);
    fin.position.set(0, 0.62, -5.0);
    fin.rotation.x = -0.3;
    group.add(fin);

    const stab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.42), hullMat);
    stab.position.set(0, 0.25, -4.6);
    group.add(stab);

    // Landing skids + struts
    [-0.92, 0.92].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8), metalMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, -1.15, 0.15);
      group.add(skid);
      [-0.65, 0.75].forEach((sz) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 6), metalMat);
        strut.position.set(sx * 0.78, -0.82, sz);
        strut.rotation.z = sx > 0 ? 0.35 : -0.35;
        group.add(strut);
      });
    });

    // Main Rotor assembly
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.45, 8), metalMat);
    mast.position.set(0, 1.12, 0.0);
    group.add(mast);

    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.32, 0.0);
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x161a22 });
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    });
    const rotorDisc = new THREE.Mesh(new THREE.CircleGeometry(3.8, 24), discMat);
    rotorDisc.rotation.x = -Math.PI / 2;
    mainRotor.add(rotorDisc);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.04, 0.22), bladeMat);
      blade.rotation.y = (b * Math.PI) / 2;
      mainRotor.add(blade);
    }
    group.add(mainRotor);

    // Tail Rotor assembly
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.18, 0.82, -5.08);
    for (let b = 0; b < 2; b++) {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.10), bladeMat);
      tb.rotation.x = (b * Math.PI) / 2;
      tailRotor.add(tb);
    }
    group.add(tailRotor);

    // Aviation beacon light underneath
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2e4d });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), beaconMat);
    beacon.position.set(0, -0.78, -0.6);
    group.add(beacon);

    group.userData = { mainRotor, tailRotor, beaconMat };
    return group;
  }

  global.EnvModels = {
    createSkyDome,
    updateSkyDome,
    createCloudLayer,
    updateCloudLayer,
    createTerrainSplatMaterial,
    createWaterPlane,
    createWaterfall,
    createRoadsideLake,
    createRiverCrossing,
    createRockMesh,
    createTreeMesh,
    buildInstancedFoliage,
    createBuildingMesh,
    createRoadSign,
    createChevronSign,
    createTunnelArch,
    createTrafficVehicleMesh,
    createPedestrianMesh,
    createDeerMesh,
    createRabbitMesh,
    createBirdMesh,
    createCheckpointGate,
    createRoadPuddle,
    createGarageEnvironment,
    createStadiumStartGantry,
    createGrandstand,
    createControlTower,
    createPitGarage,
    createRacingFlag,
    createBridgeParapet,
    createHeroMountainPeak,
    createViaductBridge,
    createHelicopterMesh,
  };
})(window);
