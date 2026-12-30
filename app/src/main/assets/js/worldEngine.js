(function (global) {
  'use strict';

  const ROAD_WIDTH = 13.4;
  const LANES = [-4.15, 0, 4.15];
  const SEGMENT_LENGTH = 44;
  const SEGMENT_COUNT = 8;
  const TERRAIN_WIDTH = 66;
  const TERRAIN_SEGS_X = 14;
  const TERRAIN_SEGS_Z = 6;

  const TIME_LIGHTING = {
    day: { fog: 0x7cb3e3, ambient: 0xd6ecff, ambientInt: 1.42, sun: 0xfff8e6, sunInt: 1.55, sunPos: [26, 46, 18], night: false },
    golden: { fog: 0xc47e56, ambient: 0xffd09b, ambientInt: 1.15, sun: 0xffc163, sunInt: 1.3, sunPos: [28, 22, -18], night: false },
    dawn: { fog: 0x7a4f70, ambient: 0xffb38a, ambientInt: 1.0, sun: 0xff9e5e, sunInt: 1.15, sunPos: [-24, 18, -22], night: false },
    sunset: { fog: 0x5c2647, ambient: 0xff9d76, ambientInt: 0.96, sun: 0xff7034, sunInt: 1.2, sunPos: [14, 15, -28], night: true },
    cloudy: { fog: 0x5b6c80, ambient: 0x9cb0c7, ambientInt: 1.05, sun: 0xd0dced, sunInt: 0.85, sunPos: [18, 36, 10], night: false },
    night: { fog: 0x090f1b, ambient: 0x526fa6, ambientInt: 0.92, sun: 0x9acaff, sunInt: 0.82, sunPos: [-16, 26, -18], night: true },
  };

  // Bend a BoxGeometry (oriented along Z) to follow exact deterministic road spline relative to chunk center
  function bendBoxAlongSpline(geo, worldZCenter, loc, baseXOffset) {
    if (!geo.userData.basePositions) {
      geo.userData.basePositions = new Float32Array(geo.attributes.position.array);
    }
    const base = geo.userData.basePositions;
    const pos = geo.attributes.position;
    const refX = global.WorldNoise.getRoadCenterX(worldZCenter, loc);
    const refY = global.WorldNoise.getRoadElevationY(worldZCenter, loc);
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const bz = base[i * 3 + 2];
      const wz = worldZCenter + bz;
      const dx = global.WorldNoise.getRoadCenterX(wz, loc) - refX;
      const dy = global.WorldNoise.getRoadElevationY(wz, loc) - refY;
      pos.setXYZ(i, bx + (baseXOffset || 0) + dx, by + dy, bz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  // Bend a PlaneGeometry rotated -PI/2 around X (local +Y maps to world -Z, local +Z maps to world +Y)
  function bendPlaneAlongSpline(geo, worldZCenter, loc) {
    if (!geo.userData.basePositions) {
      geo.userData.basePositions = new Float32Array(geo.attributes.position.array);
    }
    const base = geo.userData.basePositions;
    const pos = geo.attributes.position;
    const refX = global.WorldNoise.getRoadCenterX(worldZCenter, loc);
    const refY = global.WorldNoise.getRoadElevationY(worldZCenter, loc);
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const wz = worldZCenter - by;
      const dx = global.WorldNoise.getRoadCenterX(wz, loc) - refX;
      const dy = global.WorldNoise.getRoadElevationY(wz, loc) - refY;
      pos.setXYZ(i, bx + dx, by, dy);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  // Continuous Perlin + Ridged Mountain terrain chunk mesh (stitched tightly to spline road shoulder!)
  function updateTerrainGeometryForWorldZ(geo, worldZCenter, loc, side) {
    if (!geo.userData.basePositions) {
      geo.userData.basePositions = new Float32Array(geo.attributes.position.array);
    }
    const base = geo.userData.basePositions;
    const pos = geo.attributes.position;
    const halfW = TERRAIN_WIDTH * 0.5;
    const refX = global.WorldNoise.getRoadCenterX(worldZCenter, loc);
    const refY = global.WorldNoise.getRoadElevationY(worldZCenter, loc);
    for (let i = 0; i < pos.count; i++) {
      const lx = base[i * 3];
      const ly = base[i * 3 + 1];
      // After rotation.x = -PI/2, local +Y becomes world -Z
      const worldZ = worldZCenter - ly;
      const distFromShoulder = side < 0 ? Math.max(0, halfW - lx) : Math.max(0, halfW + lx);
      const curveDx = global.WorldNoise.getRoadCenterX(worldZ, loc) - refX;
      const curveDy = global.WorldNoise.getRoadElevationY(worldZ, loc) - refY;
      const h = global.WorldNoise.getTerrainHeight(distFromShoulder, worldZ, loc, side);
      pos.setXYZ(i, lx + curveDx, ly, h + curveDy);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  function createTerrainChunkGeo(worldZCenter, loc, side) {
    const geo = new THREE.PlaneGeometry(TERRAIN_WIDTH, SEGMENT_LENGTH + 0.8, TERRAIN_SEGS_X, TERRAIN_SEGS_Z);
    updateTerrainGeometryForWorldZ(geo, worldZCenter, loc, side);
    return geo;
  }

  // Re-bend an entire road segment chunk (road, sidewalks, W-beam guardrails, terrain, spline-attached props)
  function updateChunkSplineShape(seg, loc) {
    const wz = seg.userData.worldZ;
    const refX = global.WorldNoise.getRoadCenterX(wz, loc);
    const refY = global.WorldNoise.getRoadElevationY(wz, loc);

    if (seg.userData.roadMesh) {
      bendPlaneAlongSpline(seg.userData.roadMesh.geometry, wz, loc);
    }
    if (seg.userData.splineBoxes) {
      seg.userData.splineBoxes.forEach((b) => bendBoxAlongSpline(b.geometry, wz, loc, 0));
    }
    if (seg.userData.terrainL) {
      updateTerrainGeometryForWorldZ(seg.userData.terrainL.geometry, wz, loc, -1);
    }
    if (seg.userData.terrainR) {
      updateTerrainGeometryForWorldZ(seg.userData.terrainR.geometry, wz, loc, 1);
    }
    if (seg.userData.splineProps) {
      seg.userData.splineProps.forEach((sp) => {
        const pwz = wz + sp.lz;
        const dx = global.WorldNoise.getRoadCenterX(pwz, loc) - refX;
        const dy = global.WorldNoise.getRoadElevationY(pwz, loc) - refY;
        const slope = global.WorldNoise.getRoadSlopeX(pwz, loc);
        sp.obj.position.set(sp.lx + dx, sp.ly + dy, sp.lz);
        if (sp.alignYaw) {
          sp.obj.rotation.y = (sp.baseRotY || 0) - Math.atan(slope) * sp.alignYaw;
        }
      });
    }
  }

  // Safely dispose per-chunk geometries without killing shared textures/cached materials
  function disposeObjectGeometries(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.isMesh && obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
    });
  }

  const WorldEngine = {
    canvas: null,
    minimapCanvas: null,
    minimapCtx: null,
    renderer: null,
    scene: null,
    camera: null,
    ambientLight: null,
    dirLight: null,
    skyDome: null,
    cloudLayer: null,
    waterMesh: null,
    roadMaterial: null,
    terrainMaterial: null,

    mode: 'menu',
    animFrameId: null,
    lastTime: 0,
    accumulator: 0,
    boostActivePrev: false,
    thunderFlash: 0,
    camSmoothPos: new THREE.Vector3(0, 3.2, 6.4),
    camSmoothLook: new THREE.Vector3(0, 1.0, -14),

    // Showroom / Menu
    garageGroup: null,
    playerCarMesh: null,
    turntableMesh: null,
    garageYaw: 0.68,
    garagePitch: 0.20,
    garageZoom: 6.2,
    isDraggingGarage: false,
    lastPointerX: 0,
    lastPointerY: 0,

    // Open World Chunks & Entities
    raceGroup: null,
    roadSegments: [],
    windGroups: [],
    gasStationSegs: [],
    puddleMeshes: [],
    waterMeshes: [],
    waterfalls: [],
    garageMechanics: [],
    stadiumFlags: [],
    stadiumGantry: null,
    finishGantry: null,
    heroPeak: null,
    helicopter: null,
    viaductBridge: null,
    countdownTimer: 0,
    lastCountdownTick: 0,
    trafficList: [],
    coinList: [],
    aiRacers: [],
    checkpointGate: null,
    pedestrians: [],
    rabbits: [],
    birds: [],
    activeLocation: null,
    spawnTimer: 0,
    coinSpawnTimer: 0,
    chunkCountSpawned: 0,
    isRefuelling: false,
    lastSpeedKmh: 0,

    raceState: {
      activeMode: null,
      activeLocationName: 'Mountain Valley',
      speedKmh: 0,
      rpm: 900,
      gear: '1',
      distanceM: 0,
      topSpeedKmh: 0,
      damage: 0,
      damageState: null,
      fuel: 100,
      nearGasStation: false,
      nitro: 100,
      isBoosting: false,
      coinsCollected: 0,
      nearMisses: 0,
      gatesCleared: 0,
      nextGateDist: 250,
      driftPoints: 0,
      currentDriftCombo: 0,
      driftAngle: 0,
      aiPosition: 1,
      totalRacers: 1,
      lap: 1,
      totalLaps: 0,
      lapStartSec: 0,
      lapTimeSec: 0,
      bestLapSec: 0,
      elapsedSec: 0,
      timeLeftSec: 0,
      playerX: 0,
      latVel: 0,
      yawAngle: 0,
      yawVel: 0,
      pitchAngle: 0,
      pitchVel: 0,
      rollAngle: 0,
      rollVel: 0,
      bounceY: 0,
      bounceVel: 0,
      shakeIntensity: 0,
      roadPitch: 0,
      cameraMode: 0,
      countdownSec: 0,
      invulnerableTimer: 0,
      finished: false,
    },

    input: {
      left: false,
      right: false,
      gas: false,
      brake: false,
      handbrake: false,
      nitro: false,
      wheelSteer: 0,
    },

    onHudUpdate: null,
    onRaceEnd: null,
    onEventToast: null,

    init: function (canvas, minimapCanvas) {
      this.canvas = canvas;
      this.minimapCanvas = minimapCanvas;
      this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

      try {
        const testCanvas = document.createElement('canvas');
        const gl =
          testCanvas.getContext('webgl2') ||
          testCanvas.getContext('webgl') ||
          testCanvas.getContext('experimental-webgl');
        if (!gl || typeof THREE === 'undefined') {
          return { ok: false, reason: 'WebGL graphics context is not supported on this device.' };
        }
        this.renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: true,
          powerPreference: 'high-performance',
        });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      } catch (err) {
        return { ok: false, reason: (err && err.message) || 'Failed to create WebGLRenderer.' };
      }

      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (global.GameApp && global.GameApp.showWebGLFallback) {
          global.GameApp.showWebGLFallback('WebGL graphics context was lost.');
        }
      });

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(
        60,
        Math.max(1, global.innerWidth) / Math.max(1, global.innerHeight),
        0.1,
        480
      );

      this.ambientLight = new THREE.AmbientLight(0x88aadd, 1.0);
      this.scene.add(this.ambientLight);

      this.dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
      this.dirLight.position.set(18, 32, 12);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.width = 1024;
      this.dirLight.shadow.mapSize.height = 1024;
      this.dirLight.shadow.bias = -0.0006;
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 115;
      const d = 32;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.scene.add(this.dirLight);

      this.skyDome = global.EnvModels.createSkyDome();
      this.scene.add(this.skyDome);

      this.cloudLayer = global.EnvModels.createCloudLayer();
      this.scene.add(this.cloudLayer);

      this.activeLocation = global.GameData.getLocationById(
        global.GameStorage.state.selectedLocationId
      );

      this.buildGarageScene();
      this.buildRaceScene(this.activeLocation);
      global.ParticleSystem.init(this.raceGroup);
      this.applySettings();
      this.resize();
      this.bindGarageDrag();

      global.addEventListener('resize', () => this.resize());
      this.lastTime = performance.now();
      this.startLoop();

      return { ok: true, reason: 'WebGL initialized' };
    },

    setRotationMode: function (mode) {
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.setOrientationMode === 'function') {
          global.AndroidBridge.setOrientationMode(mode || 'auto');
        }
      } catch (_) {}
    },

    syncShaderLighting: function (tod, weather, flashAmt) {
      const lightCfg = TIME_LIGHTING[tod] || TIME_LIGHTING.sunset;
      const isRainy = weather === 'rain' || weather === 'storm';
      const storm = weather === 'storm' ? 1.0 : 0.0;
      const fogDensity = this.scene && this.scene.fog ? this.scene.fog.density : 0.0055;
      const fogCol = this.scene && this.scene.fog ? this.scene.fog.color : new THREE.Color(lightCfg.fog);
      const skyU = this.skyDome && this.skyDome.userData ? this.skyDome.userData.uniforms : null;

      if (skyU) {
        skyU.uFlash.value = flashAmt || 0;
      }
      if (this.cloudLayer && this.cloudLayer.userData && this.cloudLayer.userData.uniforms) {
        this.cloudLayer.userData.uniforms.uFlash.value = flashAmt || 0;
      }

      if (this.terrainMaterial && this.terrainMaterial.userData && this.terrainMaterial.userData.uniforms) {
        const tu = this.terrainMaterial.userData.uniforms;
        tu.uFogColor.value.copy(fogCol);
        tu.uFogDensity.value = fogDensity;
        tu.uSunColor.value.setHex(lightCfg.sun).multiplyScalar((lightCfg.sunInt * (isRainy ? 0.65 : 1.0)) + (flashAmt || 0) * 1.4);
        tu.uAmbientColor.value.setHex(lightCfg.ambient).multiplyScalar(0.58 * lightCfg.ambientInt * (isRainy ? 0.8 : 1.0) + (flashAmt || 0) * 0.9);
        if (skyU) tu.uSunDir.value.copy(skyU.uSunDir.value);
      }

      this.waterMeshes.forEach((wm) => {
        const wu = wm.userData && wm.userData.uniforms;
        if (!wu) return;
        if (wu.uFogColor) wu.uFogColor.value.copy(fogCol);
        if (wu.uFogDensity) wu.uFogDensity.value = fogDensity;
        if (wu.uStorm) wu.uStorm.value = storm;
        if (skyU) {
          if (wu.uSkyTop) wu.uSkyTop.value.copy(skyU.uTopColor.value);
          if (wu.uHorizon) wu.uHorizon.value.copy(skyU.uHorizonColor.value);
          if (wu.uSunDir) wu.uSunDir.value.copy(skyU.uSunDir.value);
          if (wu.uSunColor) wu.uSunColor.value.copy(skyU.uSunColor.value);
        }
      });

      this.windGroups.forEach((g) => {
        const gu = g.userData && g.userData.uniforms;
        if (!gu) return;
        gu.uFogColor.value.copy(fogCol);
        gu.uFogDensity.value = fogDensity;
        gu.uWindStrength.value = weather === 'storm' ? 0.48 : weather === 'rain' ? 0.34 : 0.22;
      });
    },

    applySettings: function (weatherOverride, timeOverride) {
      if (!this.renderer || !global.GameStorage.state) return;
      const s = global.GameStorage.state.settings;
      const maxDpr = s.graphics === 'high' ? 1.75 : s.graphics === 'medium' ? 1.35 : 1.0;
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, maxDpr));
      this.renderer.shadowMap.enabled = s.graphics !== 'low';
      this.dirLight.castShadow = s.graphics !== 'low';
      const targetShadowSize = s.graphics === 'high' ? 1024 : 512;
      if (this.dirLight.shadow.mapSize.width !== targetShadowSize) {
        this.dirLight.shadow.mapSize.width = targetShadowSize;
        this.dirLight.shadow.mapSize.height = targetShadowSize;
        if (this.dirLight.shadow.map) {
          this.dirLight.shadow.map.dispose();
          this.dirLight.shadow.map = null;
        }
      }
      this.resize();

      const tod = timeOverride || s.timeOfDay || 'sunset';
      const weather = weatherOverride || s.weather || 'clear';
      const lightCfg = TIME_LIGHTING[tod] || TIME_LIGHTING.sunset;
      const isRainy = weather === 'rain' || weather === 'storm';

      if (this.skyDome) {
        global.EnvModels.updateSkyDome(this.skyDome, tod, weather);
      }
      if (this.cloudLayer) {
        this.cloudLayer.visible = this.mode === 'race' || this.mode === 'paused' || this.mode === 'result';
        if (global.EnvModels.updateCloudLayer) {
          global.EnvModels.updateCloudLayer(this.cloudLayer, tod, weather);
        }
      }

      const locFog = this.activeLocation ? this.activeLocation.fogDensity : 0.0055;
      const fogDensity =
        weather === 'storm'
          ? 0.015
          : weather === 'fog'
          ? 0.018
          : weather === 'rain'
          ? 0.011
          : weather === 'cloudy'
          ? 0.0082
          : locFog;
      this.scene.fog = new THREE.FogExp2(lightCfg.fog, fogDensity);
      this.ambientLight.color.setHex(lightCfg.ambient);
      this.ambientLight.intensity = lightCfg.ambientInt * (isRainy ? 0.8 : 1.0);
      this.dirLight.color.setHex(lightCfg.sun);
      this.dirLight.intensity = lightCfg.sunInt * (isRainy ? 0.68 : 1.0);
      this.dirLight.position.set(lightCfg.sunPos[0], lightCfg.sunPos[1], lightCfg.sunPos[2]);

      this.syncShaderLighting(tod, weather, 0);

      if (this.roadMaterial) {
        const isDampLoc = this.activeLocation && (this.activeLocation.id === 'mountain_valley' || this.activeLocation.id === 'lakeside');
        const useDamp = isRainy || isDampLoc;
        const puddleTex = global.WorldNoise.createWetPuddleMap();
        const envMap = global.CarBuilder && global.CarBuilder.getProceduralEnvMap
          ? global.CarBuilder.getProceduralEnvMap()
          : null;
        this.roadMaterial.roughnessMap = isRainy ? puddleTex : null;
        this.roadMaterial.envMap = useDamp ? envMap : null;
        this.roadMaterial.envMapIntensity = isRainy ? 1.65 : isDampLoc ? 0.92 : 0.28;
        this.roadMaterial.roughness = isRainy ? 0.20 : isDampLoc ? 0.44 : 0.78;
        this.roadMaterial.metalness = isRainy ? 0.46 : isDampLoc ? 0.24 : 0.12;
        this.roadMaterial.needsUpdate = true;
      }

      if (this.puddleMeshes && this.puddleMeshes.length > 0) {
        this.puddleMeshes.forEach((pm) => { pm.visible = isRainy; });
      }

      if (this.playerCarMesh && this.playerCarMesh.userData.headBeams) {
        const beamsOn = lightCfg.night || isRainy || weather === 'fog';
        this.playerCarMesh.userData.headBeams.forEach((b) => {
          b.visible = beamsOn && this.mode === 'race';
        });
      }
    },

    resize: function () {
      if (!this.renderer || !this.camera) return;
      const w = Math.max(1, global.innerWidth);
      const h = Math.max(1, global.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    },

    buildGarageScene: function () {
      this.garageGroup = new THREE.Group();
      const envMap = global.CarBuilder && global.CarBuilder.getProceduralEnvMap
        ? global.CarBuilder.getProceduralEnvMap()
        : null;

      const ringOuter = new THREE.Mesh(
        new THREE.RingGeometry(3.25, 3.44, 64),
        new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide })
      );
      ringOuter.rotation.x = -Math.PI / 2;
      ringOuter.position.y = 0.018;
      this.garageGroup.add(ringOuter);

      const ringInner = new THREE.Mesh(
        new THREE.RingGeometry(2.86, 2.94, 64),
        new THREE.MeshBasicMaterial({ color: 0xffb800, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      ringInner.rotation.x = -Math.PI / 2;
      ringInner.position.y = 0.018;
      this.garageGroup.add(ringInner);

      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.86, 2.96, 0.04, 48),
        new THREE.MeshStandardMaterial({ color: 0x101c30, roughness: 0.14, metalness: 0.85, envMap })
      );
      plinth.position.y = 0.002;
      plinth.receiveShadow = true;
      this.garageGroup.add(plinth);

      this.turntableMesh = new THREE.Group();
      this.garageGroup.add(this.turntableMesh);

      const spot = new THREE.PointLight(0x00e5ff, 2.0, 24);
      spot.position.set(0, 5.4, 0);
      this.garageGroup.add(spot);

      const warmRim = new THREE.PointLight(0xffb800, 1.15, 18);
      warmRim.position.set(-5.5, 3.5, 4.2);
      this.garageGroup.add(warmRim);

      if (global.EnvModels.createGarageEnvironment) {
        this.garageGroup.add(global.EnvModels.createGarageEnvironment());
      }

      this.garageMechanics = [];
      [-4.2, 4.4].forEach((mx, idx) => {
        const mech = global.EnvModels.createPedestrianMesh('mechanic');
        mech.position.set(mx, 0, idx === 0 ? -4.8 : -3.6);
        mech.rotation.y = idx === 0 ? 0.65 : -0.75;
        this.garageGroup.add(mech);
        this.garageMechanics.push(mech);
      });

      if (global.EnvModels.createTrafficVehicleMesh) {
        [
          { x: -7.6, z: -5.4, type: 'sedan', color: '#FF2E4D' },
          { x: 7.6, z: -5.8, type: 'suv', color: '#FFB800' },
        ].forEach((pk) => {
          const p = global.EnvModels.createTrafficVehicleMesh(pk.type, pk.color);
          p.group.position.set(pk.x, 0, pk.z);
          p.group.rotation.y = pk.x < 0 ? 0.42 : -0.42;
          this.garageGroup.add(p.group);
        });
      }

      this.scene.add(this.garageGroup);
    },

    buildRaceScene: function (loc, isStadium) {
      if (this.raceGroup) {
        this.roadSegments.forEach((s) => {
          disposeObjectGeometries(s);
          this.raceGroup.remove(s);
        });
        this.roadSegments = [];
        this.windGroups = [];
        this.gasStationSegs = [];
        this.puddleMeshes = [];
        this.waterMeshes = [];
        this.waterfalls = [];
        this.stadiumFlags = [];
        this.pedestrians = [];
        this.rabbits = [];
        this.birds = [];
        if (this.waterMesh) {
          disposeObjectGeometries(this.waterMesh);
          this.raceGroup.remove(this.waterMesh);
        }
        if (this.checkpointGate) this.raceGroup.remove(this.checkpointGate);
        if (this.stadiumGantry) this.raceGroup.remove(this.stadiumGantry);
        if (this.finishGantry) this.raceGroup.remove(this.finishGantry);
        if (this.heroPeak) {
          disposeObjectGeometries(this.heroPeak);
          this.raceGroup.remove(this.heroPeak);
        }
        if (this.helicopter) {
          disposeObjectGeometries(this.helicopter);
          this.raceGroup.remove(this.helicopter);
        }
        if (this.viaductBridge) {
          disposeObjectGeometries(this.viaductBridge);
          this.raceGroup.remove(this.viaductBridge);
        }
        this.stadiumGantry = null;
        this.finishGantry = null;
        this.heroPeak = null;
        this.helicopter = null;
        this.viaductBridge = null;
      } else {
        this.raceGroup = new THREE.Group();
        this.raceGroup.visible = false;
        this.scene.add(this.raceGroup);
      }

      if (this.terrainMaterial && typeof this.terrainMaterial.dispose === 'function') {
        this.terrainMaterial.dispose();
      }

      this.activeLocation = loc || global.GameData.getLocationById('mountain_valley');
      const roadTex = global.WorldNoise.createDetailedRoadTexture(this.activeLocation.roadTint);
      this.roadMaterial = new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.76,
        metalness: 0.12,
      });

      this.terrainMaterial = global.EnvModels.createTerrainSplatMaterial(this.activeLocation);
      const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x3f464e, roughness: 0.88 });
      const galvRailMat = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.78, roughness: 0.28 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, metalness: 0.65, roughness: 0.48 });
      const railNeonMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
      const isAlpineLoc = this.activeLocation.id === 'mountain_valley' || this.activeLocation.id === 'snow_mountains';
      const useGalvanizedRail = isAlpineLoc || this.activeLocation.id === 'green_forest' || this.activeLocation.id === 'lakeside' || this.activeLocation.id === 'desert';
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffea9f });

      // Wide mirror-reflective Alpine lake / river along open bank
      const wSide = this.activeLocation.waterSide || 0;
      if (wSide !== 0) {
        this.waterMesh = global.EnvModels.createWaterPlane(76, SEGMENT_LENGTH * SEGMENT_COUNT + 110);
        this.waterMesh.position.set(wSide * 51, -0.28, -SEGMENT_LENGTH * (SEGMENT_COUNT * 0.42));
        this.raceGroup.add(this.waterMesh);
        this.waterMeshes.push(this.waterMesh);
      } else {
        this.waterMesh = null;
      }

      const parkedPalette = ['#00E5FF', '#CBD5E1', '#FF2E4D', '#FFB800', '#10B981'];
      const chunkLenOverlap = SEGMENT_LENGTH + 1.2;

      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const seg = new THREE.Group();
        const worldZ = -i * SEGMENT_LENGTH;
        seg.position.z = worldZ;
        const splineBoxes = [];
        const splineProps = [];
        const addSplineProp = (obj, lx, ly, lz, alignYaw, baseRotY) => {
          obj.position.set(lx, ly, lz);
          if (baseRotY !== undefined) obj.rotation.y = baseRotY;
          seg.add(obj);
          splineProps.push({ obj, lx, ly, lz, alignYaw: alignYaw || 0, baseRotY: baseRotY || 0 });
        };

        seg.userData = {
          worldZ: worldZ,
          roadMesh: null,
          terrainL: null,
          terrainR: null,
          splineBoxes: splineBoxes,
          splineProps: splineProps,
          chunkIdx: i,
        };

        // Subdivided curved spline asphalt road ribbon (zero gaps across curves/hills!)
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(ROAD_WIDTH, chunkLenOverlap, 1, 8),
          this.roadMaterial
        );
        road.rotation.x = -Math.PI / 2;
        road.receiveShadow = true;
        seg.add(road);
        seg.userData.roadMesh = road;

        // Curved shoulder aprons following exact spline
        [-ROAD_WIDTH * 0.5 - 1.35, ROAD_WIDTH * 0.5 + 1.35].forEach((xSw) => {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, chunkLenOverlap, 1, 1, 8), sidewalkMat);
          sw.position.set(xSw, 0.03, 0);
          sw.receiveShadow = true;
          seg.add(sw);
          splineBoxes.push(sw);
        });

        // Continuous Perlin + Ridged Mountain Terrain with GLSL Splat Mapping hugging road shoulder
        const leftGeo = createTerrainChunkGeo(worldZ, this.activeLocation, -1);
        const terrainL = new THREE.Mesh(leftGeo, this.terrainMaterial);
        terrainL.rotation.x = -Math.PI / 2;
        terrainL.position.set(-ROAD_WIDTH * 0.5 - TERRAIN_WIDTH * 0.5 - 2.3, -0.04, 0);
        seg.add(terrainL);
        seg.userData.terrainL = terrainL;

        const rightGeo = createTerrainChunkGeo(worldZ, this.activeLocation, 1);
        const terrainR = new THREE.Mesh(rightGeo, this.terrainMaterial);
        terrainR.rotation.x = -Math.PI / 2;
        terrainR.position.set(ROAD_WIDTH * 0.5 + TERRAIN_WIDTH * 0.5 + 2.3, -0.04, 0);
        seg.add(terrainR);
        seg.userData.terrainR = terrainR;

        // Galvanized Steel Double-Rail W-Beam Guardrails (matches reference image) + Anchored Vertical Posts
        [-ROAD_WIDTH * 0.5 - 0.36, ROAD_WIDTH * 0.5 + 0.36].forEach((xR) => {
          if (useGalvanizedRail) {
            const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, chunkLenOverlap, 1, 1, 8), galvRailMat);
            railTop.position.set(xR, 0.72, 0);
            seg.add(railTop);
            splineBoxes.push(railTop);

            const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, chunkLenOverlap, 1, 1, 8), galvRailMat);
            railBot.position.set(xR, 0.40, 0);
            seg.add(railBot);
            splineBoxes.push(railBot);

            for (let p = 0; p < 6; p++) {
              const pz = -SEGMENT_LENGTH * 0.45 + p * (SEGMENT_LENGTH / 5.5);
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.11), postMat);
              addSplineProp(post, xR + (xR < 0 ? -0.10 : 0.10), 0.44, pz, 0.8, 0);
            }
          } else {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, chunkLenOverlap, 1, 1, 8), postMat);
            rail.position.set(xR, 0.36, 0);
            seg.add(rail);
            splineBoxes.push(rail);
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, chunkLenOverlap, 1, 1, 8), railNeonMat);
            strip.position.set(xR + (xR < 0 ? 0.20 : -0.20), 0.54, 0);
            seg.add(strip);
            splineBoxes.push(strip);
          }
        });

        // Yellow/Black Chevron (>) Curve Warning Signs along curves on Alpine/natural roads
        if (useGalvanizedRail && !isStadium && global.EnvModels.createChevronSign) {
          [-16, 6].forEach((cz) => {
            const slope = global.WorldNoise.getRoadSlopeX(worldZ + cz, this.activeLocation);
            const dir = slope >= 0 ? 'r' : 'l';
            const chev = global.EnvModels.createChevronSign(dir);
            addSplineProp(chev, -ROAD_WIDTH * 0.5 - 1.55, 0.04, cz, 0.4, 0.12);
          });
        }

        // Streetlights on urban/stadium maps (fewer natural timber poles on Alpine mountains)
        if (!isAlpineLoc) {
          [-1, 1].forEach((side) => {
            const lGrp = new THREE.Group();
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 5.8, 7), postMat);
            pole.position.y = 2.9;
            lGrp.add(pole);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.14), postMat);
            arm.position.set(-side * 0.65, 5.75, 0);
            lGrp.add(arm);
            const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.10, 0.26), lampMat);
            bulb.position.set(-side * 1.15, 5.66, 0);
            lGrp.add(bulb);
            addSplineProp(lGrp, side * (ROAD_WIDTH * 0.5 + 1.8), 0, -10, 0.5, 0);
          });
        }

        // GPU-Instanced Wind-Shader Foliage + Poisson-Disc Boulders
        const foliage = global.EnvModels.buildInstancedFoliage(SEGMENT_LENGTH, ROAD_WIDTH, this.activeLocation, worldZ);
        seg.add(foliage);
        this.windGroups.push(foliage);

        if (global.EnvModels.createRoadPuddle) {
          const pud = global.EnvModels.createRoadPuddle(1.5 + (i % 3) * 0.45, 2.8 + (i % 2) * 1.4);
          pud.position.set((i % 3 - 1) * 3.1, 0.026, -6 + (i % 2) * 14);
          pud.visible = false;
          seg.add(pud);
          this.puddleMeshes.push(pud);
        }

        if (isStadium) {
          if (i % 2 === 0 && global.EnvModels.createGrandstand) {
            const standR = global.EnvModels.createGrandstand(26, 1);
            standR.position.set(ROAD_WIDTH * 0.5 + 8.6, 0, -10);
            seg.add(standR);
          } else if (global.EnvModels.createPitGarage) {
            const pit = global.EnvModels.createPitGarage();
            pit.position.set(-ROAD_WIDTH * 0.5 - 7.8, 0, -10);
            seg.add(pit);
          }
          if (i === 1 && global.EnvModels.createControlTower) {
            const tower = global.EnvModels.createControlTower();
            tower.position.set(-ROAD_WIDTH * 0.5 - 12.2, 0, -18);
            seg.add(tower);
          }
          if (global.EnvModels.createRacingFlag) {
            const fl = global.EnvModels.createRacingFlag(i % 2 === 0 ? 0x00e5ff : 0xff2e4d);
            fl.position.set(ROAD_WIDTH * 0.5 + 4.4, 0, 10);
            seg.add(fl);
            this.stadiumFlags.push(fl);
          }
        } else {
          const bList = this.activeLocation.bldgTypes;
          const bVarL = i === 3 || i === 7 ? 'station' : bList[i % bList.length];
          const bH = 11 + ((i * 5) % 15);
          const bldgL = global.EnvModels.createBuildingMesh(bVarL, bH, true);
          bldgL.position.set(-ROAD_WIDTH * 0.5 - (bVarL === 'station' ? 7.8 : 12.8), 0, -14);
          seg.add(bldgL);
          if (bldgL.userData.isGasStation) {
            this.gasStationSegs.push(seg);
          }

          if (i % 2 === 0) {
            const bVarR = bList[(i + 1) % bList.length];
            const bldgR = global.EnvModels.createBuildingMesh(bVarR, 9 + ((i * 3) % 12), true);
            bldgR.position.set(ROAD_WIDTH * 0.5 + 11.8, 0, -8);
            seg.add(bldgR);
          }
        }

        if (!isStadium && (i === 2 || i === 6) && this.activeLocation.id !== 'desert' && global.EnvModels.createRiverCrossing) {
          const bridge = global.EnvModels.createRiverCrossing(ROAD_WIDTH, 16);
          bridge.position.set(0, 0, -4);
          seg.add(bridge);
          this.waterMeshes.push(bridge);
        } else if (this.activeLocation.id === 'mountain_valley' && i === 4 && global.EnvModels.createBridgeParapet) {
          seg.add(global.EnvModels.createBridgeParapet(ROAD_WIDTH, SEGMENT_LENGTH * 0.72));
        }

        if (!isStadium && (i === 1 || i === 5) && global.EnvModels.createRoadsideLake) {
          const lakeSide = wSide !== 0 ? wSide : 1;
          const lake = global.EnvModels.createRoadsideLake(11, 16);
          lake.position.set(lakeSide * (ROAD_WIDTH * 0.5 + 17.5), 0.02, -8);
          seg.add(lake);
          this.waterMeshes.push(lake);
        }

        if (
          !isStadium &&
          (i === 1 || i === 4) &&
          ['mountain_valley', 'green_forest', 'snow_mountains', 'lakeside'].includes(this.activeLocation.id) &&
          global.EnvModels.createWaterfall
        ) {
          const cliffSide = wSide === -1 ? 1 : -1;
          const wf = global.EnvModels.createWaterfall(15, 5.8);
          wf.position.set(cliffSide * (ROAD_WIDTH * 0.5 + 14.5), 0, -18);
          wf.rotation.y = cliffSide < 0 ? Math.PI * 0.36 : -Math.PI * 0.36;
          seg.add(wf);
          this.waterfalls.push(wf);
          this.waterMeshes.push(wf);
        }

        if (!isStadium && (i === 3 || i === 7)) {
          const sign = global.EnvModels.createRoadSign('FUEL 50M', '#00E676');
          sign.position.set(-ROAD_WIDTH * 0.5 - 2.6, 0, 12);
          seg.add(sign);
          const attendant = global.EnvModels.createPedestrianMesh('attendant');
          attendant.position.set(-ROAD_WIDTH * 0.5 - 3.6, 0.11, -10);
          attendant.rotation.y = Math.PI * 0.5;
          seg.add(attendant);
          this.pedestrians.push(attendant);
        } else if (i === 1) {
          const sign = global.EnvModels.createRoadSign(
            isStadium ? 'RACE CIRCUIT' : this.activeLocation.name.toUpperCase().slice(0, 10),
            '#00E5FF'
          );
          sign.position.set(ROAD_WIDTH * 0.5 + 2.8, 0, 0);
          seg.add(sign);
        }

        if (!isStadium && this.activeLocation.hasTunnel && i === 5) {
          const tunnel = global.EnvModels.createTunnelArch(ROAD_WIDTH);
          addSplineProp(tunnel, 0, 0, 0, 1.0, 0);
        }

        // Poisson-scattered natural roadside trees
        const tTypes = this.activeLocation.treeTypes;
        const treePts = global.WorldNoise.poissonScatter(
          ROAD_WIDTH * 0.5 + 5.0,
          ROAD_WIDTH * 0.5 + 14.0,
          -SEGMENT_LENGTH * 0.42,
          SEGMENT_LENGTH * 0.42,
          8.0,
          isAlpineLoc ? 5 : 3,
          1000 + i * 173 + this.activeLocation.id.length * 41
        );
        treePts.forEach((pt, tIdx) => {
          const side = tIdx % 2 === 0 ? -1 : 1;
          // On Alpine lake side, place fewer closer pines so lake & viaduct view stays wide open!
          if (wSide !== 0 && side === wSide && tIdx > 1) return;
          const tree = global.EnvModels.createTreeMesh(tTypes[(i + tIdx) % tTypes.length]);
          const distS = Math.max(0, pt.x - ROAD_WIDTH * 0.5 - 2.3);
          const ty = global.WorldNoise.getTerrainHeight(distS, worldZ + pt.z, this.activeLocation, side);
          tree.scale.setScalar(0.86 + (pt.variant % 4) * 0.12);
          addSplineProp(tree, side * pt.x, Math.max(-0.08, ty - 0.15), pt.z, 0, pt.rot);
        });

        if (i % 2 === 1 && !isAlpineLoc) {
          const parked = global.EnvModels.createTrafficVehicleMesh(
            i % 4 === 1 ? 'sedan' : 'suv',
            parkedPalette[i % parkedPalette.length]
          );
          parked.group.scale.setScalar(0.92);
          addSplineProp(parked.group, -ROAD_WIDTH * 0.5 - 5.6, 0, 6, 0.8, 0);
        }

        // Detailed Realistic Animated Humans (with full sculpted faces!)
        [-1, 1].forEach((side, sIdx) => {
          const role = isStadium || (i % 3 === 0 && side === 1) ? 'spectator' : 'walker';
          const ped = global.EnvModels.createPedestrianMesh(role);
          const pz = sIdx === 0 ? 8 - (i % 2) * 6 : -6 + (i % 3) * 5;
          const baseRY = role === 'spectator' ? (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : 0;
          ped.userData.baseZ = pz;
          addSplineProp(ped, side * (ROAD_WIDTH * 0.5 + 1.85), 0.10, pz, 0.5, baseRY);
          this.pedestrians.push(ped);
        });
        if (i % 2 === 0) {
          const fan = global.EnvModels.createPedestrianMesh('spectator');
          fan.userData.baseZ = -13;
          addSplineProp(fan, ROAD_WIDTH * 0.5 + 2.15, 0.10, -13, 0.5, -Math.PI * 0.5);
          this.pedestrians.push(fan);
        }

        if (i % 3 === 0) {
          const deer = global.EnvModels.createDeerMesh();
          addSplineProp(deer, -ROAD_WIDTH * 0.5 - 8.5, 0.1, -28, 0, 0.7);
        }
        if (i % 2 === 1) {
          const rabbit = global.EnvModels.createRabbitMesh();
          addSplineProp(rabbit, ROAD_WIDTH * 0.5 + 3.2, 0.1, -24, 0, 0);
          this.rabbits.push(rabbit);
        }
        if (i % 2 === 0) {
          const bird = global.EnvModels.createBirdMesh();
          bird.position.set((i % 4 === 0 ? -1 : 1) * 9, 13 + (i % 3) * 2, -12);
          seg.add(bird);
          this.birds.push(bird);
        }

        // Initial spline bend so chunk 0..N join seamlessly from frame 1!
        updateChunkSplineShape(seg, this.activeLocation);

        this.raceGroup.add(seg);
        this.roadSegments.push(seg);
      }

      // Towering snow-capped jagged Alpine hero peak on horizon
      if (isAlpineLoc && global.EnvModels.createHeroMountainPeak) {
        this.heroPeak = global.EnvModels.createHeroMountainPeak();
        this.heroPeak.position.set(-12, -2, -265);
        this.raceGroup.add(this.heroPeak);
      }

      // Multi-arch stone viaduct bridge across the reflective Alpine lake on right side
      if (this.activeLocation.id === 'mountain_valley' && global.EnvModels.createViaductBridge) {
        this.viaductBridge = global.EnvModels.createViaductBridge();
        this.viaductBridge.position.set(42, -0.5, -132);
        this.viaductBridge.rotation.y = -0.35;
        this.raceGroup.add(this.viaductBridge);
      }

      // Circling animated broadcast camera helicopter overhead
      if (global.EnvModels.createHelicopterMesh) {
        this.helicopter = global.EnvModels.createHelicopterMesh();
        this.helicopter.position.set(16, 22, -62);
        this.raceGroup.add(this.helicopter);
      }

      this.checkpointGate = global.EnvModels.createCheckpointGate(ROAD_WIDTH);
      this.checkpointGate.visible = false;
      this.raceGroup.add(this.checkpointGate);

      if (global.EnvModels.createStadiumStartGantry) {
        if (isStadium) {
          this.stadiumGantry = global.EnvModels.createStadiumStartGantry(ROAD_WIDTH);
          this.stadiumGantry.position.set(0, 0, -14);
          this.raceGroup.add(this.stadiumGantry);
        }
        this.finishGantry = global.EnvModels.createStadiumStartGantry(ROAD_WIDTH);
        this.finishGantry.visible = false;
        this.raceGroup.add(this.finishGantry);
      }
    },

    // Helper: compute spline curve & elevation offset relative to player's current position
    getRoadOffsetAtRelZ: function (relZ) {
      if (!this.activeLocation) return { dx: 0, dy: 0, slope: 0 };
      const playerWorldZ = -this.raceState.distanceM;
      const targetWorldZ = playerWorldZ + relZ;
      const pX = global.WorldNoise.getRoadCenterX(playerWorldZ, this.activeLocation);
      const pY = global.WorldNoise.getRoadElevationY(playerWorldZ, this.activeLocation);
      return {
        dx: global.WorldNoise.getRoadCenterX(targetWorldZ, this.activeLocation) - pX,
        dy: global.WorldNoise.getRoadElevationY(targetWorldZ, this.activeLocation) - pY,
        slope: global.WorldNoise.getRoadSlopeX(targetWorldZ, this.activeLocation),
      };
    },

    switchLocation: function (locId) {
      const loc = global.GameData.getLocationById(locId);
      global.GameStorage.state.selectedLocationId = loc.id;
      global.GameStorage.save();
      this.buildRaceScene(loc);
      this.raceState.activeLocationName = loc.name;
      this.applySettings();
      if (this.playerCarMesh && this.mode === 'race') {
        this.raceGroup.add(this.playerCarMesh);
      }
      if (this.onEventToast) {
        this.onEventToast('ZONE: ' + loc.name.toUpperCase(), '#00E5FF');
      }
    },

    refreshPlayerCar: function (carIdOverride, configOverride) {
      const storage = global.GameStorage;
      const carId = carIdOverride || storage.state.selectedCarId;
      const carDef = global.GameData.getCarById(carId);
      const config = configOverride || storage.getCarConfig(carId);
      const dmg = storage.getCarDamage(carId);

      if (this.playerCarMesh && this.playerCarMesh.parent) {
        this.playerCarMesh.parent.remove(this.playerCarMesh);
      }
      this.playerCarMesh = global.CarBuilder.buildCarMesh(carDef, config, dmg);

      if (this.mode === 'race' || this.mode === 'paused' || this.mode === 'result') {
        this.playerCarMesh.position.set(this.raceState.playerX, 0, 0);
        this.raceGroup.add(this.playerCarMesh);
      } else {
        this.playerCarMesh.position.set(0, 0, 0);
        this.turntableMesh.add(this.playerCarMesh);
      }
    },

    setGaragePresetView: function (preset) {
      if (preset === 'front') { this.garageYaw = 0.45; this.garagePitch = 0.18; }
      else if (preset === 'side') { this.garageYaw = Math.PI * 0.5; this.garagePitch = 0.14; }
      else if (preset === 'rear') { this.garageYaw = Math.PI - 0.35; this.garagePitch = 0.22; }
      else if (preset === 'top') { this.garageYaw = 0.5; this.garagePitch = 0.62; }
    },

    bindGarageDrag: function () {
      const onDown = (x, y) => {
        if (this.mode !== 'garage') return;
        this.isDraggingGarage = true;
        this.lastPointerX = x;
        this.lastPointerY = y;
      };
      const onMove = (x, y) => {
        if (!this.isDraggingGarage || this.mode !== 'garage') return;
        const dx = x - this.lastPointerX;
        const dy = y - this.lastPointerY;
        this.lastPointerX = x;
        this.lastPointerY = y;
        this.garageYaw -= dx * 0.0085;
        this.garagePitch = Math.max(0.08, Math.min(0.65, this.garagePitch + dy * 0.0045));
      };
      const onUp = () => { this.isDraggingGarage = false; };

      this.canvas.addEventListener('mousedown', (e) => onDown(e.clientX, e.clientY));
      global.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
      global.addEventListener('mouseup', onUp);
      this.canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) onDown(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      this.canvas.addEventListener('touchmove', (e) => {
        if (e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      this.canvas.addEventListener('touchend', onUp, { passive: true });
    },

    enterMenu: function () {
      this.mode = 'menu';
      this.clearRaceEntities();
      this.garageGroup.visible = true;
      this.raceGroup.visible = false;
      this.applySettings();
      this.refreshPlayerCar();
      global.AudioEngine.stopEngine();
    },

    enterGarage: function () {
      this.mode = 'garage';
      this.clearRaceEntities();
      this.garageGroup.visible = true;
      this.raceGroup.visible = false;
      this.garageYaw = 0.72;
      this.garagePitch = 0.20;
      this.applySettings();
      this.refreshPlayerCar();
      global.AudioEngine.stopEngine();
    },

    spawnAiRacers: function (count) {
      const n = Math.min(7, Math.max(0, count || 7));
      const carIds = ['viper_70', 'volt_r8', 'majesty_s', 'apex_gt', 'ridge_x9', 'formula_x', 'atlas_4x4'];
      const paintIds = ['crimson_fury', 'solar_gold', 'nitro_green', 'electric_violet', 'sunset_orange', 'cyan_pulse', 'cobalt_pro'];

      for (let i = 0; i < n; i++) {
        const carDef = global.GameData.getCarById(carIds[i % carIds.length]);
        const cfg = {
          paintId: paintIds[i % paintIds.length],
          rimId: i % 2 === 0 ? 'rim_gold_mesh' : 'rim_cyan_aero',
          tireId: 'tire_redline',
          spoilerId: i % 2 === 0 ? 'spoiler_gt' : 'spoiler_swan',
          neonId: 'neon_none',
          tintId: 'tint_smoke',
          decalId: i % 3 === 0 ? 'decal_stripes' : 'decal_number',
        };
        const dmg = global.GameStorage.createEmptyDamage();
        const mesh = global.CarBuilder.buildCarMesh(carDef, cfg, dmg);
        const startLane = LANES[i % LANES.length];
        const startDist = 14 + i * 16;
        mesh.position.set(startLane, 0, -startDist);
        this.raceGroup.add(mesh);

        this.aiRacers.push({
          mesh,
          carDef,
          dmg,
          laneX: startLane,
          targetLaneX: startLane,
          latVel: 0,
          yawAngle: 0,
          yawVel: 0,
          speedKmh: 120,
          distanceM: startDist,
          skill: 0.76 + (i / Math.max(1, n)) * 0.20,
          laneTimer: 1.5 + Math.random() * 2.5,
          hitCooldown: 0,
        });
      }
    },

    startRace: function (modeId) {
      const storage = global.GameStorage;
      const modeDef = global.GameData.getModeById(modeId || storage.state.selectedModeId);
      storage.state.selectedModeId = modeDef.id;
      storage.save();

      this.clearRaceEntities();
      global.ParticleSystem.clearAll();

      const targetLoc = modeDef.forcedLocation || storage.state.selectedLocationId;
      this.buildRaceScene(global.GameData.getLocationById(targetLoc), !!modeDef.isStadium);

      this.mode = 'race';
      this.garageGroup.visible = false;
      this.raceGroup.visible = true;

      this.roadSegments.forEach((seg, idx) => {
        const wz = -idx * SEGMENT_LENGTH;
        seg.userData.worldZ = wz;
        seg.position.set(0, 0, wz);
        seg.rotation.y = 0;
      });

      const dmg = storage.getCarDamage(storage.state.selectedCarId);
      const savedCam = Math.max(0, Math.min(4, storage.state.settings.cameraMode || 0));
      this.countdownTimer = modeDef.hasCountdown ? 3.2 : 0;
      this.lastCountdownTick = 4;
      this.lastSpeedKmh = modeDef.hasCountdown ? 0 : 45;

      this.raceState = {
        activeMode: modeDef,
        activeLocationName: modeDef.isStadium ? 'Grand Circuit' : this.activeLocation.name,
        speedKmh: modeDef.hasCountdown ? 0 : 45,
        rpm: 1600,
        gear: '1',
        distanceM: 0,
        topSpeedKmh: 0,
        damage: dmg.total || 0,
        damageState: dmg,
        fuel: Math.max(20, storage.state.fuel || 100),
        nearGasStation: false,
        nitro: 100,
        isBoosting: false,
        coinsCollected: 0,
        nearMisses: 0,
        gatesCleared: 0,
        nextGateDist: 250,
        driftPoints: 0,
        currentDriftCombo: 0,
        driftAngle: 0,
        aiPosition: (modeDef.aiCount || 0) + 1,
        totalRacers: (modeDef.aiCount || 0) + 1,
        lap: 1,
        totalLaps: modeDef.totalLaps || 0,
        lapStartSec: 0,
        lapTimeSec: 0,
        bestLapSec: storage.state.stats.bestLapSec || 0,
        elapsedSec: 0,
        timeLeftSec: modeDef.timeLimit || 0,
        playerX: 0,
        latVel: 0,
        yawAngle: 0,
        yawVel: 0,
        pitchAngle: 0,
        pitchVel: 0,
        rollAngle: 0,
        rollVel: 0,
        bounceY: 0,
        bounceVel: 0,
        shakeIntensity: 0,
        roadPitch: 0,
        cameraMode: savedCam,
        countdownSec: modeDef.hasCountdown ? 3 : 0,
        invulnerableTimer: 0,
        finished: false,
      };

      if (modeDef.aiCount > 0) {
        this.spawnAiRacers(modeDef.aiCount);
      }
      if (this.checkpointGate) {
        this.checkpointGate.visible = modeDef.id === 'checkpoint_race';
        this.checkpointGate.position.set(0, 0, -250);
      }

      if ((modeDef.trafficFactor || 0) > 0 && storage.state.settings.traffic !== 'off') {
        const initialTypes = ['sedan', 'suv', 'bus', 'truck', 'sedan', 'suv'];
        const initialPalette = ['#EF4444', '#3B82F6', '#F59E0B', '#10B981', '#CBD5E1', '#8B5CF6'];
        for (let k = 0; k < 6; k++) {
          const built = global.EnvModels.createTrafficVehicleMesh(initialTypes[k], initialPalette[k]);
          const lx = LANES[(k + 1) % LANES.length];
          const lz = -34 - k * 26;
          built.group.position.set(lx, 0, lz);
          this.raceGroup.add(built.group);
          this.trafficList.push({
            group: built.group,
            wheels: built.wheels,
            tailMat: built.tailMat,
            laneX: lx,
            relZ: lz,
            width: built.width,
            length: built.length,
            speedKmh: 58 + (k % 3) * 18,
            latVel: 0,
            yawAngle: 0,
            yawVel: 0,
            nearMissed: false,
            hitCooldown: 0,
            hazardOn: false,
          });
        }
      }

      this.resetInputs();
      this.spawnTimer = 0.6;
      this.coinSpawnTimer = 1.0;
      this.boostActivePrev = false;

      this.applySettings(modeDef.forcedWeather, modeDef.forcedTime);
      this.refreshPlayerCar();
      global.AudioEngine.startEngine();
    },

    triggerRefuel: function () {
      const storage = global.GameStorage;
      const rs = this.raceState;
      if (this.mode !== 'race') return false;
      if (!rs.nearGasStation) {
        if (this.onEventToast) this.onEventToast('DRIVE BY A GAS STATION TO REFUEL', '#FFB800');
        return false;
      }
      const need = 100 - rs.fuel;
      if (need < 3) {
        if (this.onEventToast) this.onEventToast('TANK ALREADY FULL', '#00E676');
        return false;
      }
      const cost = Math.max(15, Math.round(need * 0.8));
      if (storage.state.coins < cost) {
        global.AudioEngine.playError();
        if (this.onEventToast) this.onEventToast('NEED MORE FUNDS FOR FUEL', '#FF2E4D');
        return false;
      }
      storage.state.coins -= cost;
      rs.fuel = 100;
      storage.state.fuel = 100;
      storage.state.stats.refuelsDone += 1;
      storage.save();
      global.AudioEngine.playRefuel();
      if (this.onEventToast) this.onEventToast('TANK REFUELED!', '#00E676');
      return true;
    },

    resetCar: function () {
      if (this.mode !== 'race') return;
      const rs = this.raceState;
      rs.playerX = 0;
      rs.latVel = 0;
      rs.yawAngle = 0;
      rs.yawVel = 0;
      rs.rollAngle = 0;
      rs.rollVel = 0;
      rs.driftAngle = 0;
      rs.invulnerableTimer = 0.8;
      rs.speedKmh = Math.max(55, rs.speedKmh * 0.78);
      global.AudioEngine.playConfirm();
      if (this.onEventToast) this.onEventToast('CAR CENTERED', '#00E5FF');
    },

    pauseRace: function () {
      if (this.mode === 'race') {
        this.mode = 'paused';
        this.resetInputs();
        global.AudioEngine.stopEngine();
      }
    },

    resumeRace: function () {
      if (this.mode === 'paused') {
        this.mode = 'race';
        this.lastTime = performance.now();
        global.AudioEngine.startEngine();
      }
    },

    toggleCamera: function () {
      this.raceState.cameraMode = (this.raceState.cameraMode + 1) % 5;
      global.GameStorage.state.settings.cameraMode = this.raceState.cameraMode;
      global.GameStorage.save();
      const camDef = global.GameData.CAMERA_MODES[this.raceState.cameraMode];
      if (this.onEventToast) {
        this.onEventToast('CAM: ' + camDef.label + ' (' + (this.raceState.cameraMode + 1) + '/5)', '#00E5FF');
      }
    },

    resetInputs: function () {
      this.input.left = false;
      this.input.right = false;
      this.input.gas = false;
      this.input.brake = false;
      this.input.handbrake = false;
      this.input.nitro = false;
      this.input.wheelSteer = 0;
    },

    clearRaceEntities: function () {
      this.trafficList.forEach((t) => this.raceGroup.remove(t.group));
      this.trafficList = [];
      this.coinList.forEach((c) => this.raceGroup.remove(c.mesh));
      this.coinList = [];
      this.aiRacers.forEach((a) => this.raceGroup.remove(a.mesh));
      this.aiRacers = [];
      if (this.checkpointGate) this.checkpointGate.visible = false;
    },

    spawnTraffic: function () {
      const settings = global.GameStorage.state.settings;
      if (settings.traffic === 'off' || this.trafficList.length >= 10) return;
      const laneX = LANES[Math.floor(Math.random() * LANES.length)];
      for (let i = 0; i < this.trafficList.length; i++) {
        const ex = this.trafficList[i];
        if (Math.abs(ex.laneX - laneX) < 1.8 && ex.relZ < -125) return;
      }

      const palette = ['#CBD5E1', '#EF4444', '#3B82F6', '#F59E0B', '#10B981', '#8B5CF6'];
      const color = palette[Math.floor(Math.random() * palette.length)];
      const r = Math.random();
      const type = r < 0.14 ? 'bus' : r < 0.30 ? 'truck' : r < 0.60 ? 'suv' : 'sedan';
      const built = global.EnvModels.createTrafficVehicleMesh(type, color);
      const relZ = -195;
      const off = this.getRoadOffsetAtRelZ(relZ);
      built.group.position.set(laneX + off.dx, off.dy, relZ);
      this.raceGroup.add(built.group);

      this.trafficList.push({
        group: built.group,
        wheels: built.wheels,
        tailMat: built.tailMat,
        laneX: laneX,
        relZ: relZ,
        width: built.width,
        length: built.length,
        speedKmh: 58 + Math.random() * 52,
        latVel: 0,
        yawAngle: 0,
        yawVel: 0,
        nearMissed: false,
        hitCooldown: 0,
        hazardOn: false,
      });
    },

    spawnCoin: function () {
      const laneX = LANES[Math.floor(Math.random() * LANES.length)];
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16),
        new THREE.MeshBasicMaterial({ color: 0xffb800 })
      );
      mesh.rotation.x = Math.PI / 2;
      const relZ = -172;
      const off = this.getRoadOffsetAtRelZ(relZ);
      mesh.position.set(laneX + off.dx, off.dy + 0.78, relZ);
      this.raceGroup.add(mesh);
      this.coinList.push({ mesh, laneX, relZ });
    },

    startLoop: function () {
      const tick = (now) => {
        this.animFrameId = global.requestAnimationFrame(tick);
        const dtRaw = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;

        const targetFps = (global.GameStorage.state && global.GameStorage.state.settings.fps) || 60;
        if (targetFps === 30) {
          this.accumulator += dtRaw;
          if (this.accumulator < 1 / 32) return;
          const dt = Math.min(0.05, this.accumulator);
          this.accumulator = 0;
          this.update(dt);
        } else {
          this.update(dtRaw);
        }
        this.renderer.render(this.scene, this.camera);
      };
      this.animFrameId = global.requestAnimationFrame(tick);
    },

    update: function (dt) {
      if (this.mode === 'menu' || this.mode === 'garage') {
        this.updateShowroom(dt);
      } else if (this.mode === 'race') {
        this.updateRace(dt);
      }
    },

    updateShowroom: function (dt) {
      const nowT = performance.now() * 0.001;
      if (this.skyDome) {
        this.skyDome.position.set(0, 0, 0);
        if (this.skyDome.userData && this.skyDome.userData.uniforms) {
          this.skyDome.userData.uniforms.uTime.value = nowT;
        }
      }
      if (this.cloudLayer) this.cloudLayer.visible = false;
      if (this.garageMechanics && this.garageMechanics.length > 0) {
        this.garageMechanics.forEach((m) => {
          const ph = m.userData.phase + nowT * 2.4;
          if (m.userData.armR) m.userData.armR.rotation.x = -0.35 + Math.sin(ph) * 0.35;
          if (m.userData.armL) m.userData.armL.rotation.x = Math.cos(ph) * 0.2;
        });
      }
      if (this.mode === 'menu') {
        this.garageYaw += dt * 0.34;
        this.garagePitch = 0.20;
        this.camera.position.set(Math.sin(this.garageYaw) * 6.8 + 1.2, 1.85, Math.cos(this.garageYaw) * 6.8);
        this.camera.lookAt(0.75, 0.72, 0);
      } else {
        if (!this.isDraggingGarage) this.garageYaw += dt * 0.22;
        const dist = this.garageZoom;
        this.camera.position.set(
          Math.sin(this.garageYaw) * Math.cos(this.garagePitch) * dist,
          0.88 + Math.sin(this.garagePitch) * dist,
          Math.cos(this.garageYaw) * Math.cos(this.garagePitch) * dist
        );
        this.camera.lookAt(0, 0.68, 0);
      }
    },

    applyLocalizedDamage: function (impactSide, amount) {
      const rs = this.raceState;
      const dmg = rs.damageState;
      if (!dmg) return;
      if (impactSide === 'front') {
        dmg.front = Math.min(100, dmg.front + amount);
        dmg.engine = Math.min(100, dmg.engine + amount * 0.55);
      } else if (impactSide === 'rear') {
        dmg.rear = Math.min(100, dmg.rear + amount);
      } else if (impactSide === 'left') {
        dmg.left = Math.min(100, dmg.left + amount);
        dmg.wheels = Math.min(100, dmg.wheels + amount * 0.40);
      } else if (impactSide === 'right') {
        dmg.right = Math.min(100, dmg.right + amount);
        dmg.wheels = Math.min(100, dmg.wheels + amount * 0.40);
      }
      dmg.total = Math.min(100, (dmg.front * 0.38 + dmg.rear * 0.20 + dmg.left * 0.21 + dmg.right * 0.21));
      rs.damage = dmg.total;
      global.CarBuilder.applyDamageVisuals(this.playerCarMesh, dmg);
      global.GameStorage.save();
    },

    updateRace: function (dt) {
      const rs = this.raceState;
      if (rs.finished) return;

      const settings = global.GameStorage.state.settings;
      const tod = rs.activeMode.forcedTime || settings.timeOfDay || 'sunset';
      const weather = rs.activeMode.forcedWeather || settings.weather || 'clear';
      const isRainy = weather === 'rain' || weather === 'storm';
      const carDef = global.GameData.getCarById(global.GameStorage.state.selectedCarId);
      const config = global.GameStorage.getCarConfig(carDef.id);
      const tireDef = global.GameData.getItem(global.GameData.TIRES, config.tireId);
      const spoilerDef = global.GameData.getItem(global.GameData.SPOILERS, config.spoilerId);

      // Engine & Wheel Damage physics impact
      const dmgEngine = rs.damageState ? rs.damageState.engine : 0;
      const dmgWheels = rs.damageState ? rs.damageState.wheels : 0;
      const dmgImbalance = rs.damageState ? (rs.damageState.right - rs.damageState.left) : 0;
      const enginePenalty = 1 - dmgEngine / 260;
      const wheelGripPenalty = 1 - dmgWheels / 310;
      const effectiveMaxSpeed = (carDef.topSpeed + (spoilerDef.aeroBonus || 0) * 1.4) * enginePenalty;
      const effectiveAccel = (carDef.accel / 100) * 84 * enginePenalty;
      const sens = settings.touchSensitivity || 1.0;
      const wetGrip = isRainy ? 0.85 : 1.0;
      const effectiveHandling =
        ((carDef.handling + (tireDef.gripBonus || 0) + (spoilerDef.aeroBonus || 0) * 0.5) / 100) *
        11.2 *
        sens *
        wetGrip *
        wheelGripPenalty;

      // Nitro Boost
      const wantNitro = this.input.nitro && rs.nitro > 1.5 && rs.speedKmh > 25 && rs.fuel > 0.5;
      if (wantNitro) {
        rs.nitro = Math.max(0, rs.nitro - dt * 26);
        rs.isBoosting = true;
        if (!this.boostActivePrev) global.AudioEngine.playBoostStart();
      } else {
        rs.isBoosting = false;
        rs.nitro = Math.min(100, rs.nitro + dt * 8.2);
      }
      this.boostActivePrev = rs.isBoosting;

      // 3-2-1-GO Starting Countdown
      if (this.countdownTimer > 0) {
        this.countdownTimer = Math.max(0, this.countdownTimer - dt);
        const secLeft = Math.ceil(this.countdownTimer);
        rs.countdownSec = secLeft;
        if (secLeft !== this.lastCountdownTick && secLeft > 0) {
          this.lastCountdownTick = secLeft;
          global.AudioEngine.playClick();
        }
        if (this.stadiumGantry && this.stadiumGantry.userData.lightMats) {
          const lm = this.stadiumGantry.userData.lightMats;
          lm.forEach((m, idx) => {
            if (secLeft === 3) m.color.setHex(idx === 0 ? 0xff2e4d : 0x331118);
            else if (secLeft === 2) m.color.setHex(idx <= 1 ? 0xff2e4d : 0x331118);
            else if (secLeft === 1) m.color.setHex(idx <= 2 ? 0xffb800 : 0x331118);
            else m.color.setHex(0x00e676);
          });
        }
        if (this.countdownTimer <= 0) {
          rs.countdownSec = 0;
          rs.speedKmh = 36;
          global.AudioEngine.playConfirm();
          if (this.onEventToast) this.onEventToast('GO! GO! GO!', '#00E676');
        } else {
          if (this.onHudUpdate) this.onHudUpdate(rs);
          if (this.skyDome) this.skyDome.position.copy(this.camera.position);
          if (this.cloudLayer) this.cloudLayer.position.copy(this.camera.position);
          return;
        }
      }

      // Fuel Consumption
      const fuelMult = rs.activeMode.fuelDrainMult || 0.65;
      if (this.input.gas || rs.isBoosting) {
        const burn = (rs.isBoosting ? 2.2 : 0.72) * (carDef.fuelRate || 1.0) * fuelMult;
        rs.fuel = Math.max(0, rs.fuel - burn * dt);
        global.GameStorage.state.fuel = rs.fuel;
      }

      const prevSpeed = rs.speedKmh;
      if (rs.fuel <= 0.1) {
        if (rs.activeMode.id === 'fuel_challenge') {
          this.finishRace(false, 'OUT OF FUEL!');
          return;
        }
        rs.speedKmh = Math.max(0, rs.speedKmh - 55 * dt);
      } else {
        const maxNow = rs.isBoosting ? effectiveMaxSpeed * 1.24 : effectiveMaxSpeed;
        if (this.input.handbrake) {
          rs.speedKmh = Math.max(38, rs.speedKmh - 42 * dt);
        } else if (this.input.gas || rs.isBoosting) {
          const boostMult = rs.isBoosting ? 1.85 : 1.0;
          rs.speedKmh = Math.min(maxNow, rs.speedKmh + effectiveAccel * boostMult * dt);
        } else if (this.input.brake) {
          rs.speedKmh = Math.max(12, rs.speedKmh - 148 * dt);
        } else {
          rs.speedKmh = Math.max(36, rs.speedKmh - 22 * dt);
        }
      }
      if (rs.speedKmh > rs.topSpeedKmh) rs.topSpeedKmh = rs.speedKmh;

      const longAccel = (rs.speedKmh - prevSpeed) / Math.max(0.008, dt);

      // Steering + Damage Handling Imbalance (pull + wheel wobble)
      let steerDir = 0;
      if (Math.abs(this.input.wheelSteer) > 0.04) {
        steerDir = Math.max(-1, Math.min(1, this.input.wheelSteer * sens));
      } else {
        if (this.input.left) steerDir -= 1;
        if (this.input.right) steerDir += 1;
      }

      const wobble = dmgWheels > 15 ? Math.sin(rs.elapsedSec * 14.0) * (dmgWheels / 260) : 0;
      const dmgPull = dmgImbalance * 0.0028 + wobble;
      const isDrifting =
        (this.input.handbrake && Math.abs(steerDir) > 0.15 && rs.speedKmh > 65) ||
        (Math.abs(steerDir) > 0.65 && rs.speedKmh > 195);

      if (isDrifting) {
        const targetAngle = -steerDir * 0.34 * (carDef.driftFactor || 1.0);
        rs.driftAngle += (targetAngle - rs.driftAngle) * 0.18;
        const ptsGain = Math.round(dt * rs.speedKmh * 1.6 * (carDef.driftFactor || 1));
        rs.driftPoints += ptsGain;
        rs.currentDriftCombo += ptsGain;
        rs.nitro = Math.min(100, rs.nitro + dt * 11);
        global.ParticleSystem.emitDriftSmoke(rs.playerX, carDef.width, 0);
      } else {
        rs.driftAngle += (0 - rs.driftAngle) * 0.22;
        if (rs.currentDriftCombo > 60 && this.onEventToast) {
          this.onEventToast('DRIFT +' + rs.currentDriftCombo + ' PTS', '#B347FF');
        }
        rs.currentDriftCombo = 0;
      }

      // Physical lateral velocity + spring-damper chassis physics (suspension, roll, pitch, yaw)
      const speedFactor = Math.min(1.18, Math.max(0.48, rs.speedKmh / 145));
      const driftLateralBoost = this.input.handbrake ? 1.28 : 1.0;
      const targetLatVel = (steerDir + dmgPull) * effectiveHandling * speedFactor * driftLateralBoost;
      rs.latVel += (targetLatVel - rs.latVel) * Math.min(1, dt * (isRainy ? 6.5 : 10.5));
      rs.playerX += rs.latVel * dt;

      // Guardrail Solid Elastic Bounce + continuous grinding sparks & debris shards (never clips through!)
      const roadLimit = ROAD_WIDTH * 0.5 - carDef.width * 0.55 - 0.35;
      if (rs.playerX < -roadLimit) {
        rs.playerX = -roadLimit;
        if (rs.latVel < -1.2) {
          rs.latVel = -rs.latVel * 0.42;
          rs.yawVel += 1.2;
          rs.rollVel -= 1.4;
          rs.shakeIntensity = Math.min(0.45, rs.shakeIntensity + 0.14);
          rs.speedKmh = Math.max(30, rs.speedKmh * 0.90);
          this.applyLocalizedDamage('left', 4.5);
          global.ParticleSystem.emitCollision(rs.playerX - 0.95, 0.55, 0.2, 0.72);
        } else {
          rs.latVel = Math.max(0, rs.latVel);
        }
        rs.speedKmh = Math.max(35, rs.speedKmh - 24 * dt);
        if (global.ParticleSystem.emitGuardrailScrape) {
          global.ParticleSystem.emitGuardrailScrape(rs.playerX - 0.98, 0.55, 0.4, -1);
        }
      } else if (rs.playerX > roadLimit) {
        rs.playerX = roadLimit;
        if (rs.latVel > 1.2) {
          rs.latVel = -rs.latVel * 0.42;
          rs.yawVel -= 1.2;
          rs.rollVel += 1.4;
          rs.shakeIntensity = Math.min(0.45, rs.shakeIntensity + 0.14);
          rs.speedKmh = Math.max(30, rs.speedKmh * 0.90);
          this.applyLocalizedDamage('right', 4.5);
          global.ParticleSystem.emitCollision(rs.playerX + 0.95, 0.55, 0.2, 0.72);
        } else {
          rs.latVel = Math.min(0, rs.latVel);
        }
        rs.speedKmh = Math.max(35, rs.speedKmh - 24 * dt);
        if (global.ParticleSystem.emitGuardrailScrape) {
          global.ParticleSystem.emitGuardrailScrape(rs.playerX + 0.98, 0.55, 0.4, 1);
        }
      }

      // Spring-damper suspension simulation (Roll / Pitch / Yaw / Vertical Bounce)
      const targetRoll = -steerDir * 0.055 * speedFactor - rs.latVel * 0.004;
      const targetPitch = Math.max(-0.045, Math.min(0.055, longAccel * 0.00048));
      rs.roadPitch = global.WorldNoise.getRoadPitch(-rs.distanceM, this.activeLocation) * 0.42;
      rs.rollVel += ((targetRoll - rs.rollAngle) * 58 - rs.rollVel * 8.5) * dt;
      rs.rollAngle += rs.rollVel * dt;
      rs.pitchVel += ((targetPitch + rs.roadPitch - rs.pitchAngle) * 52 - rs.pitchVel * 8.0) * dt;
      rs.pitchAngle += rs.pitchVel * dt;
      rs.yawVel += ((0 - rs.yawAngle) * 34 - rs.yawVel * 6.8) * dt;
      rs.yawAngle = Math.max(-0.48, Math.min(0.48, rs.yawAngle + rs.yawVel * dt));
      rs.bounceVel += (-rs.bounceY * 95 - rs.bounceVel * 11.0) * dt;
      rs.bounceY = Math.max(-0.10, Math.min(0.24, rs.bounceY + rs.bounceVel * dt));
      rs.shakeIntensity = Math.max(0, rs.shakeIntensity - dt * 1.45);
      if (rs.invulnerableTimer > 0) rs.invulnerableTimer = Math.max(0, rs.invulnerableTimer - dt);

      const metersPerSec = rs.speedKmh / 3.6;
      rs.distanceM += metersPerSec * dt;
      rs.elapsedSec += dt;

      // Lap tracking
      if (rs.activeMode.lapLength && rs.activeMode.totalLaps > 0) {
        rs.lapTimeSec = rs.elapsedSec - rs.lapStartSec;
        const expectedLap = Math.min(
          rs.activeMode.totalLaps,
          Math.floor(rs.distanceM / rs.activeMode.lapLength) + 1
        );
        if (expectedLap > rs.lap) {
          if (rs.bestLapSec <= 0 || rs.lapTimeSec < rs.bestLapSec) {
            rs.bestLapSec = rs.lapTimeSec;
            global.GameStorage.state.stats.bestLapSec = rs.bestLapSec;
          }
          rs.lap = expectedLap;
          rs.lapStartSec = rs.elapsedSec;
          global.AudioEngine.playGate();
          if (this.onEventToast) this.onEventToast('LAP ' + rs.lap + '/' + rs.activeMode.totalLaps, '#00E5FF');
        }
      }

      // Check proximity to roadside Gas Stations
      rs.nearGasStation = false;
      for (let g = 0; g < this.gasStationSegs.length; g++) {
        const z = this.gasStationSegs[g].position.z;
        if (z > -22 && z < 8 && rs.playerX < -1.0) {
          rs.nearGasStation = true;
          break;
        }
      }

      // Timed / Objective Mode checks
      if (rs.activeMode.timeLimit > 0) {
        rs.timeLeftSec = Math.max(0, rs.timeLeftSec - dt);
        if (rs.activeMode.targetDistance && rs.distanceM >= rs.activeMode.targetDistance) {
          this.finishRace(true, 'TARGET REACHED!');
          return;
        }
        if (rs.activeMode.targetDrift && rs.driftPoints >= rs.activeMode.targetDrift) {
          this.finishRace(true, 'DRIFT MASTERED!');
          return;
        }
        if (rs.activeMode.targetNearMisses && rs.nearMisses >= rs.activeMode.targetNearMisses) {
          this.finishRace(true, 'BLITZ COMPLETE!');
          return;
        }
        if (rs.timeLeftSec <= 0) {
          const passed = rs.activeMode.id === 'drift_challenge' && rs.driftPoints >= 1200;
          this.finishRace(passed, passed ? 'DRIFT COMPLETE!' : 'TIME EXPIRED');
          return;
        }
      } else if (rs.activeMode.targetDistance && rs.distanceM >= rs.activeMode.targetDistance && rs.activeMode.id !== 'ai_race') {
        this.finishRace(true, 'CHALLENGE COMPLETE!');
        return;
      }

      // Checkpoint Gate Logic (follows Spline Road curve & elevation!)
      if (rs.activeMode.id === 'checkpoint_race' && this.checkpointGate) {
        const dzGate = rs.nextGateDist - rs.distanceM;
        const gOff = this.getRoadOffsetAtRelZ(-dzGate);
        this.checkpointGate.position.set(gOff.dx, gOff.dy, -dzGate);
        if (dzGate <= 1.2) {
          rs.gatesCleared += 1;
          rs.timeLeftSec += 8;
          rs.nextGateDist += 250 + rs.gatesCleared * 18;
          global.AudioEngine.playGate();
          if (this.onEventToast) this.onEventToast('GATE ' + rs.gatesCleared + ' CLEARED! +8s', '#FFB800');
          if (rs.gatesCleared >= rs.activeMode.targetGates) {
            this.finishRace(true, 'ALL GATES CLEARED!');
            return;
          }
        }
      }

      // Racing Line AI Opponents + Solid AI↔AI + AI↔Traffic + Player↔AI Collision Physics!
      const aiRoadLimit = ROAD_WIDTH * 0.5 - 1.35;
      if (this.aiRacers.length > 0) {
        let rank = 1;
        this.aiRacers.forEach((ai, idx) => {
          if (ai.hitCooldown > 0) ai.hitCooldown -= dt;
          ai.laneTimer -= dt;
          if (ai.laneTimer <= 0) {
            ai.laneTimer = 2.0 + Math.random() * 2.5;
            ai.targetLaneX = LANES[Math.floor(Math.random() * LANES.length)];
          }
          let speedCap = 325;
          const aiRelZ = rs.distanceM - ai.distanceM;

          for (let t = 0; t < this.trafficList.length; t++) {
            const tr = this.trafficList[t];
            const distAhead = aiRelZ - tr.relZ;
            if (Math.abs(tr.laneX - ai.laneX) < 2.2 && distAhead > -2 && distAhead < 24) {
              ai.targetLaneX = ai.laneX > 0 ? (ai.laneX > 2 ? 0 : -4.15) : (ai.laneX < -2 ? 0 : 4.15);
              if (distAhead < 10) speedCap = Math.min(speedCap, tr.speedKmh + 4);
              // Solid AI ↔ Traffic separation (no pass-through!)
              if (Math.abs(aiRelZ - tr.relZ) < (tr.length + ai.carDef.length) * 0.48 && Math.abs(ai.laneX - tr.laneX) < (tr.width + ai.carDef.width) * 0.48) {
                const pushSign = ai.laneX >= tr.laneX ? 1 : -1;
                ai.latVel += pushSign * 4.2;
                tr.latVel -= pushSign * 2.5;
                ai.speedKmh = Math.max(60, Math.min(ai.speedKmh, tr.speedKmh));
              }
            }
          }

          for (let j = 0; j < this.aiRacers.length; j++) {
            if (j === idx) continue;
            const other = this.aiRacers[j];
            const gap = other.distanceM - ai.distanceM;
            if (Math.abs(other.laneX - ai.laneX) < 2.1 && gap > 0 && gap < 14) {
              ai.targetLaneX = ai.laneX > 0 ? 0 : 4.15;
              if (gap < 8) speedCap = Math.min(speedCap, 130);
            }
            // Solid AI ↔ AI separation
            if (Math.abs(gap) < 4.1 && Math.abs(ai.laneX - other.laneX) < 1.95) {
              const sepSign = ai.laneX >= other.laneX ? 1 : -1;
              const overlap = (1.95 - Math.abs(ai.laneX - other.laneX)) * 0.5;
              ai.laneX += sepSign * overlap;
              other.laneX -= sepSign * overlap;
              ai.latVel += sepSign * 1.4;
              other.latVel -= sepSign * 1.4;
            }
          }

          ai.targetLaneX = Math.max(-aiRoadLimit, Math.min(aiRoadLimit, ai.targetLaneX));
          ai.latVel += ((ai.targetLaneX - ai.laneX) * 2.6 - ai.latVel) * Math.min(1, dt * 6.0);
          ai.laneX = ai.laneX + ai.latVel * dt;
          if (ai.laneX <= -aiRoadLimit) {
            ai.laneX = -aiRoadLimit;
            if (global.ParticleSystem.emitGuardrailScrape && ai.mesh.position.z > -65 && ai.mesh.position.z < 12) {
              global.ParticleSystem.emitGuardrailScrape(ai.mesh.position.x - 1.0, ai.mesh.position.y + 0.52, ai.mesh.position.z, -1);
            }
          } else if (ai.laneX >= aiRoadLimit) {
            ai.laneX = aiRoadLimit;
            if (global.ParticleSystem.emitGuardrailScrape && ai.mesh.position.z > -65 && ai.mesh.position.z < 12) {
              global.ParticleSystem.emitGuardrailScrape(ai.mesh.position.x + 1.0, ai.mesh.position.y + 0.52, ai.mesh.position.z, 1);
            }
          }
          ai.yawVel += ((-ai.latVel * 0.045 - ai.yawAngle) * 28 - ai.yawVel * 6.5) * dt;
          ai.yawAngle = Math.max(-0.42, Math.min(0.42, ai.yawAngle + ai.yawVel * dt));

          const isFreeRoam = rs.activeMode.id === 'free_drive';
          const rubberBand = (rs.distanceM - ai.distanceM) * (isFreeRoam ? 0.16 : 0.22);
          const targetAiSpd = Math.max(85, Math.min(speedCap, ai.carDef.topSpeed * ai.skill + rubberBand));
          ai.speedKmh += (targetAiSpd - ai.speedKmh) * Math.min(1, dt * 3.0);
          ai.distanceM += (ai.speedKmh / 3.6) * dt;
          if (isFreeRoam && ai.distanceM - rs.distanceM > 140) ai.distanceM = rs.distanceM - 45;
          if (isFreeRoam && rs.distanceM - ai.distanceM > 70) ai.distanceM = rs.distanceM + 95;

          const relZ = rs.distanceM - ai.distanceM;
          const off = this.getRoadOffsetAtRelZ(relZ);
          // Keep AI wheels firmly planted on asphalt (y = off.dy), roll only the sprung chassisGroup!
          ai.mesh.position.set(ai.laneX + off.dx, off.dy, relZ);
          ai.mesh.rotation.set(0, ai.yawAngle - Math.atan(off.slope) * 0.4, 0);
          if (ai.mesh.userData.chassisGroup) {
            ai.mesh.userData.chassisGroup.rotation.z = Math.max(-0.075, Math.min(0.075, -ai.latVel * 0.013));
            ai.mesh.userData.chassisGroup.rotation.x = global.WorldNoise.getRoadPitch(-ai.distanceM, this.activeLocation) * 0.45;
          }
          if (ai.distanceM > rs.distanceM) rank += 1;

          if (ai.mesh.userData.wheels) {
            ai.mesh.userData.wheels.forEach((w) => { w.rotation.x -= (ai.speedKmh / 3.6) * dt * 1.6; });
          }

          // Solid Player ↔ AI Car-to-Car Collision (NO teleport! Physical bounce, yaw, roll, suspension, dual damage!)
          const dz = ai.mesh.position.z;
          const dx = ai.laneX - rs.playerX;
          const hitW = (carDef.width + ai.carDef.width) * 0.48;
          const hitL = (carDef.length + ai.carDef.length) * 0.46;
          if (Math.abs(dz) < hitL && Math.abs(dx) < hitW) {
            const penX = hitW - Math.abs(dx);
            const penZ = hitL - Math.abs(dz);
            const sepSign = dx >= 0 ? -1 : 1;

            // Physical non-penetrating separation (never teleporting!)
            if (penX < penZ) {
              rs.playerX += sepSign * penX * 0.55;
              ai.laneX -= sepSign * penX * 0.45;
              rs.latVel += sepSign * 5.8;
              ai.latVel -= sepSign * 5.2;
              rs.yawVel += sepSign * 1.9;
              ai.yawVel -= sepSign * 2.1;
              rs.rollVel -= sepSign * 2.2;
            } else {
              const pushZ = (dz < 0 ? -1 : 1) * penZ * 0.55;
              ai.distanceM -= pushZ * 0.9;
              if (dz < 0) {
                rs.speedKmh = Math.max(32, rs.speedKmh * 0.72);
                ai.speedKmh = Math.min(290, ai.speedKmh + 22);
                rs.pitchVel += 1.65;
              } else {
                rs.speedKmh = Math.min(effectiveMaxSpeed * 1.15, rs.speedKmh + 14);
                ai.speedKmh = Math.max(45, ai.speedKmh * 0.76);
                rs.pitchVel -= 1.25;
              }
              rs.yawVel += (Math.random() - 0.5) * 1.8;
            }

            rs.bounceVel += 0.95;
            rs.shakeIntensity = Math.min(0.62, rs.shakeIntensity + 0.34);

            if (ai.hitCooldown <= 0 && rs.invulnerableTimer <= 0) {
              const side = penX < penZ ? (dx >= 0 ? 'right' : 'left') : (dz < 0 ? 'front' : 'rear');
              this.applyLocalizedDamage(side, 16 * (rs.activeMode.damageMult !== undefined ? rs.activeMode.damageMult : 0.8));
              const aiSide = side === 'right' ? 'left' : side === 'left' ? 'right' : (side === 'front' ? 'rear' : 'front');
              ai.dmg[aiSide] = Math.min(100, (ai.dmg[aiSide] || 0) + 20);
              global.CarBuilder.applyDamageVisuals(ai.mesh, ai.dmg);
              ai.hitCooldown = 0.55;
              rs.invulnerableTimer = 0.35;
              global.ParticleSystem.emitCollision((rs.playerX + ai.mesh.position.x) * 0.5, 0.7, dz * 0.5, 1.0);
              global.AudioEngine.playCrash();
              if (this.onEventToast) this.onEventToast('CAR-TO-CAR IMPACT!', '#FF2E4D');
            }
          }
        });
        rs.aiPosition = rank;

        if (this.finishGantry && rs.activeMode.targetDistance) {
          const distToFinish = rs.activeMode.targetDistance - rs.distanceM;
          this.finishGantry.visible = distToFinish < 220 && distToFinish > -20;
          const fOff = this.getRoadOffsetAtRelZ(-distToFinish);
          this.finishGantry.position.set(fOff.dx, fOff.dy, -distToFinish);
        }

        if (rs.activeMode.targetDistance && rs.distanceM >= rs.activeMode.targetDistance) {
          this.finishRace(rank <= 3, rank === 1 ? '1ST PLACE VICTORY!' : 'FINISHED #' + rank + '/' + rs.totalRacers);
          return;
        }
      }

      // RPM & Gear
      const gearCount = 6;
      const gearSpan = Math.max(10, effectiveMaxSpeed / gearCount);
      const gearIdx = Math.min(gearCount, Math.max(1, Math.ceil(rs.speedKmh / gearSpan)));
      rs.gear = String(gearIdx);
      const gearFloor = (gearIdx - 1) * gearSpan;
      const gearProgress = Math.min(1, Math.max(0.12, (rs.speedKmh - gearFloor) / gearSpan));
      rs.rpm = Math.round(1400 + gearProgress * 6400 + (rs.isBoosting ? 850 : 0));
      global.AudioEngine.updateEngine(
        Math.min(1, rs.rpm / 8500),
        rs.isBoosting,
        isDrifting,
        rs.gear,
        this.input.brake,
        isRainy,
        weather === 'storm',
        carDef.enginePitch || 1.0
      );

      // Update player mesh: ROOT stays planted flush on asphalt (exact 4-wheel contact!),
      // while sprung chassisGroup handles bounce, suspension roll, and acceleration/brake pitch!
      const isDampRoad = isRainy || (this.activeLocation && (this.activeLocation.id === 'mountain_valley' || this.activeLocation.id === 'lakeside'));
      if (this.playerCarMesh) {
        this.playerCarMesh.position.set(rs.playerX, 0, 0);
        this.playerCarMesh.rotation.set(0, -steerDir * 0.055 + rs.driftAngle + rs.yawAngle, 0);
        // Keep interior dashboard, hood & steering wheel visible in Cockpit camera (mode 4)!
        this.playerCarMesh.visible = true;

        const uData = this.playerCarMesh.userData;
        if (uData.chassisGroup) {
          uData.chassisGroup.position.y = rs.bounceY;
          uData.chassisGroup.rotation.z = rs.rollAngle;
          uData.chassisGroup.rotation.x = rs.pitchAngle;
        }
        if (uData.tailRefl && uData.tailRefl.material) {
          const braking = this.input.brake || this.input.handbrake;
          uData.tailRefl.material.opacity = isDampRoad ? (braking ? 0.56 : 0.34) : (braking ? 0.22 : 0.08);
        }
        if (uData.frontWheels) {
          uData.frontWheels.forEach((fw) => { fw.rotation.y = -steerDir * 0.34; });
        }
        if (uData.steeringWheelMesh) {
          uData.steeringWheelMesh.rotation.z = -steerDir * 1.15;
        }
        if (uData.driverGroup) {
          uData.driverGroup.visible = rs.cameraMode !== 4;
          if (uData.driverGroup.userData.headGroup) {
            uData.driverGroup.userData.headGroup.rotation.y = -steerDir * 0.25 + rs.yawAngle * 0.5;
          }
        }
        if (uData.brakeLights) {
          const brakeCol = this.input.brake || this.input.handbrake ? 0xff7088 : 0xff2e4d;
          uData.brakeLights.forEach((m) => m.color.setHex(brakeCol));
        }
        if (uData.reverseLights) {
          const revCol = this.input.brake && rs.speedKmh < 25 ? 0xffffff : 0x334155;
          uData.reverseLights.forEach((m) => m.color.setHex(revCol));
        }
        const blinkOn = Math.floor(rs.elapsedSec * 5) % 2 === 0;
        if (uData.indicatorsL) {
          uData.indicatorsL.forEach((m) => m.color.setHex(this.input.left && blinkOn ? 0xffb800 : 0x473812));
        }
        if (uData.indicatorsR) {
          uData.indicatorsR.forEach((m) => m.color.setHex(this.input.right && blinkOn ? 0xffb800 : 0x473812));
        }
        if (uData.flameGroup) {
          uData.flameGroup.visible = rs.isBoosting;
          if (rs.isBoosting) {
            uData.flameGroup.scale.set(1, 1, 0.9 + Math.random() * 0.55);
            global.ParticleSystem.emitBoostTrail(rs.playerX, 0);
          }
        }
        if (uData.wheels) {
          uData.wheels.forEach((w) => { w.rotation.x -= metersPerSec * dt * 1.8; });
        }
      }

      if (rs.damageState && rs.damageState.engine > 30) {
        global.ParticleSystem.emitEngineSmoke(rs.playerX, 0, Math.min(0.65, rs.damageState.engine / 120));
      }
      if (isDampRoad && rs.speedKmh > (isRainy ? 55 : 105)) {
        global.ParticleSystem.emitWaterSplash(rs.playerX, carDef.width, rs.speedKmh / (isRainy ? 210 : 340));
      }

      // Seamless Chunk Streaming along Exact Vertex-Bent Spline Road (rotation.y === 0 -> zero gaps/twists!)
      const totalSpan = SEGMENT_LENGTH * SEGMENT_COUNT;
      this.roadSegments.forEach((seg) => {
        seg.position.z += metersPerSec * dt;
        seg.userData.worldZ = seg.position.z - rs.distanceM;
        if (seg.position.z > SEGMENT_LENGTH) {
          seg.position.z -= totalSpan;
          seg.userData.worldZ = seg.position.z - rs.distanceM;
          // Re-bend recycled chunk road, sidewalks, W-beam rails, terrain & props to exact new spline curve!
          updateChunkSplineShape(seg, this.activeLocation);
        }
        const sOff = this.getRoadOffsetAtRelZ(seg.position.z);
        seg.position.x = sOff.dx;
        seg.position.y = sOff.dy;
        seg.rotation.y = 0;
      });

      // Keep main mirror lake aligned strictly outside road shoulder & guardrail
      if (this.waterMesh) {
        const wOff = this.getRoadOffsetAtRelZ(-SEGMENT_LENGTH * 2.5);
        const wSide = this.activeLocation.waterSide || 1;
        this.waterMesh.position.x = wSide * 51 + wOff.dx * 0.45;
        this.waterMesh.position.y = -0.28 + wOff.dy * 0.4;
      }

      // Parallax horizon snow-capped Alpine peak + viaduct bridge + circling helicopter
      if (this.heroPeak) {
        const pOff = this.getRoadOffsetAtRelZ(-220);
        this.heroPeak.position.set(-12 + pOff.dx * 0.25, -4 + pOff.dy * 0.2, -265);
      }
      if (this.viaductBridge) {
        this.viaductBridge.position.z += metersPerSec * dt * 0.22;
        if (this.viaductBridge.position.z > 40) this.viaductBridge.position.z = -180;
        const vOff = this.getRoadOffsetAtRelZ(this.viaductBridge.position.z);
        this.viaductBridge.position.x = 42 + vOff.dx * 0.55;
        this.viaductBridge.position.y = -0.5 + vOff.dy * 0.4;
      }
      if (this.helicopter) {
        const ht = rs.elapsedSec * 0.42;
        const hX = 14 + Math.sin(ht) * 14;
        const hY = 20.5 + Math.sin(ht * 1.7) * 2.2;
        const hZ = -62 + Math.cos(ht * 0.8) * 16;
        this.helicopter.position.set(hX, hY, hZ);
        this.helicopter.rotation.set(0.08, -0.55 + Math.cos(ht) * 0.45, Math.sin(ht) * 0.14);
        if (this.helicopter.userData.mainRotor) this.helicopter.userData.mainRotor.rotation.y += dt * 28.0;
        if (this.helicopter.userData.tailRotor) this.helicopter.userData.tailRotor.rotation.x += dt * 38.0;
        if (this.helicopter.userData.beaconMat) {
          this.helicopter.userData.beaconMat.color.setHex(Math.floor(rs.elapsedSec * 4) % 2 === 0 ? 0xff2e4d : 0x33050a);
        }
      }

      // Update Shaders: Water Mirror, Volumetric Clouds, Sky Dome, Wind Foliage
      const t = rs.elapsedSec;
      if (this.skyDome && this.skyDome.userData && this.skyDome.userData.uniforms) {
        this.skyDome.userData.uniforms.uTime.value = t;
      }
      if (this.cloudLayer && this.cloudLayer.userData && this.cloudLayer.userData.uniforms) {
        this.cloudLayer.userData.uniforms.uTime.value = t;
      }
      this.waterMeshes.forEach((wm) => {
        if (wm.userData && wm.userData.uniforms) wm.userData.uniforms.uTime.value = t;
      });
      this.waterfalls.forEach((wf) => {
        if (wf.userData.fallTex) wf.userData.fallTex.offset.y -= dt * 1.8;
        if (wf.userData.poolUniforms) wf.userData.poolUniforms.uTime.value = t;
        if (wf.userData.foam) {
          const pulse = 0.94 + Math.sin(t * 7.0) * 0.08;
          wf.userData.foam.scale.set(pulse, 1, pulse);
        }
      });
      this.windGroups.forEach((g) => {
        if (g.userData && g.userData.uniforms) {
          g.userData.uniforms.uTime.value = t;
        }
      });

      // Animate Humans, Wildlife & Flags
      this.pedestrians.forEach((p) => {
        const ph = p.userData.phase + t * 5.0;
        if (p.userData.role === 'spectator') {
          if (p.userData.armL) p.userData.armL.rotation.x = -2.2 + Math.sin(ph * 1.4) * 0.55;
          if (p.userData.armR) p.userData.armR.rotation.x = -2.2 - Math.sin(ph * 1.4) * 0.55;
          p.position.y = 0.11 + Math.abs(Math.sin(ph)) * 0.09;
        } else if (p.userData.role === 'attendant') {
          if (p.userData.armR) p.userData.armR.rotation.x = -1.1 + Math.sin(ph * 0.9) * 0.45;
        } else {
          if (p.userData.legL) p.userData.legL.rotation.x = Math.sin(ph) * 0.5;
          if (p.userData.legR) p.userData.legR.rotation.x = -Math.sin(ph) * 0.5;
          if (p.userData.armL) p.userData.armL.rotation.x = -Math.sin(ph) * 0.42;
          if (p.userData.armR) p.userData.armR.rotation.x = Math.sin(ph) * 0.42;
          p.position.z = p.userData.baseZ + Math.sin(t * 0.8 + p.userData.phase) * 4.0;
        }
      });
      this.rabbits.forEach((r) => {
        r.position.y = 0.1 + Math.abs(Math.sin(t * 5.2 + r.userData.phase)) * 0.35;
      });
      this.birds.forEach((b) => {
        const flap = Math.sin(t * 10 + b.userData.phase) * 0.55;
        b.userData.wingL.rotation.z = flap;
        b.userData.wingR.rotation.z = -flap;
      });
      this.stadiumFlags.forEach((fl) => {
        if (fl.userData.flag) fl.userData.flag.rotation.y = Math.sin(t * 5.2) * 0.25;
      });

      if (this.stadiumGantry) {
        this.stadiumGantry.position.z += metersPerSec * dt;
        const sgOff = this.getRoadOffsetAtRelZ(this.stadiumGantry.position.z);
        this.stadiumGantry.position.x = sgOff.dx;
        this.stadiumGantry.position.y = sgOff.dy;
        if (this.stadiumGantry.position.z > 28) this.stadiumGantry.visible = false;
      }

      // Storm Lightning flash (synced across ambient light, sky dome, clouds & splat terrain!)
      let flashVal = 0;
      if (weather === 'storm' && Math.random() < 0.004) {
        this.thunderFlash = 0.22;
      }
      if (this.thunderFlash > 0) {
        this.thunderFlash = Math.max(0, this.thunderFlash - dt);
        flashVal = this.thunderFlash / 0.22;
        this.ambientLight.intensity = 2.5;
      } else {
        const lightCfg = TIME_LIGHTING[tod] || TIME_LIGHTING.sunset;
        this.ambientLight.intensity = lightCfg.ambientInt * (isRainy ? 0.8 : 1.0);
      }
      this.syncShaderLighting(tod, weather, flashVal);

      global.ParticleSystem.update(
        dt,
        metersPerSec,
        weather,
        this.activeLocation ? this.activeLocation.hasSnow : false,
        settings.graphics,
        rs.speedKmh
      );

      // Spawn Traffic & Coins
      const densityMap = { off: 0, low: 0.55, medium: 1.0, high: 1.55 };
      const densityMult =
        (densityMap[settings.traffic] !== undefined ? densityMap[settings.traffic] : 1.0) *
        (rs.activeMode.trafficFactor || 1.0);

      if (densityMult > 0) {
        this.spawnTimer -= dt * densityMult;
        if (this.spawnTimer <= 0) {
          this.spawnTraffic();
          this.spawnTimer = 0.78 + Math.random() * 0.72;
        }
      }

      this.coinSpawnTimer -= dt;
      if (this.coinSpawnTimer <= 0) {
        this.spawnCoin();
        this.coinSpawnTimer = rs.activeMode.id === 'traffic_survival' ? 0.7 : 1.15;
      }

      // Solid Traffic Collisions — NEVER delete or teleport vehicles on crash!
      const trRoadLimit = ROAD_WIDTH * 0.5 - 1.15;
      for (let i = this.trafficList.length - 1; i >= 0; i--) {
        const tr = this.trafficList[i];
        if (tr.hitCooldown > 0) tr.hitCooldown -= dt;

        // Traffic physics damping (lateral velocity + yaw spin after impact)
        tr.latVel *= Math.pow(0.08, dt);
        tr.laneX = Math.max(-trRoadLimit, Math.min(trRoadLimit, tr.laneX + tr.latVel * dt));
        tr.yawVel += ((0 - tr.yawAngle) * 18 - tr.yawVel * 5.2) * dt;
        tr.yawAngle = Math.max(-0.55, Math.min(0.55, tr.yawAngle + tr.yawVel * dt));

        // Gently keep spinning wheels rolling
        const relSpeedMps = (rs.speedKmh - tr.speedKmh) / 3.6;
        tr.relZ += relSpeedMps * dt;
        if (tr.wheels) {
          tr.wheels.forEach((w) => { w.rotation.x -= (tr.speedKmh / 3.6) * dt * 1.4; });
        }
        if (tr.hazardOn && tr.tailMat) {
          tr.tailMat.color.setHex(Math.floor(rs.elapsedSec * 7) % 2 === 0 ? 0xffb800 : 0xff2e4d);
        }

        const off = this.getRoadOffsetAtRelZ(tr.relZ);
        tr.group.position.set(tr.laneX + off.dx, off.dy, tr.relZ);
        tr.group.rotation.y = tr.yawAngle - Math.atan(off.slope) * 0.4;

        // Solid Player ↔ Traffic Collision Detection & Momentum Transfer
        const dz = tr.relZ;
        const dx = tr.laneX - rs.playerX;
        const hitW = (carDef.width + tr.width) * 0.47;
        const hitL = (carDef.length + tr.length) * 0.46;

        if (Math.abs(dz) < hitL && Math.abs(dx) < hitW) {
          const penX = hitW - Math.abs(dx);
          const penZ = hitL - Math.abs(dz);
          const sepSign = dx >= 0 ? -1 : 1;
          const relImpact = Math.max(25, Math.abs(rs.speedKmh - tr.speedKmh));

          // Non-penetrating physical separation so neither vehicle passes through the other!
          if (penX < penZ) {
            rs.playerX += sepSign * penX * 0.52;
            tr.laneX -= sepSign * penX * 0.48;
            rs.latVel += sepSign * (4.6 + relImpact * 0.04);
            tr.latVel -= sepSign * (5.2 + relImpact * 0.05);
            rs.yawVel += sepSign * 1.8;
            tr.yawVel -= sepSign * 2.4;
            rs.rollVel -= sepSign * 2.2;
            rs.speedKmh = Math.max(28, rs.speedKmh * 0.84);
          } else {
            // Front-to-rear solid bump: transfer speed, pitch dive, bounce & push traffic forward
            const pushZ = (dz < 0 ? -1 : 1) * penZ * 0.65;
            tr.relZ += pushZ;
            if (dz < 0) {
              const avgSpd = (rs.speedKmh * 0.55 + tr.speedKmh * 0.45);
              rs.speedKmh = Math.max(24, Math.min(rs.speedKmh * 0.62, avgSpd * 0.90));
              tr.speedKmh = Math.min(180, tr.speedKmh + relImpact * 0.42);
              rs.pitchVel += 2.2;
            } else {
              rs.speedKmh = Math.min(effectiveMaxSpeed, rs.speedKmh + 16);
              tr.speedKmh = Math.max(20, tr.speedKmh * 0.72);
              rs.pitchVel -= 1.6;
            }
            rs.yawVel += (dx >= 0 ? -1 : 1) * 1.5;
            tr.yawVel += (dx >= 0 ? 1 : -1) * 2.2;
          }

          rs.bounceVel += 1.05;
          rs.shakeIntensity = Math.min(0.68, rs.shakeIntensity + 0.36);
          tr.hazardOn = true;

          // Update transformed visual position immediately after separation
          const postOff = this.getRoadOffsetAtRelZ(tr.relZ);
          tr.group.position.set(tr.laneX + postOff.dx, postOff.dy, tr.relZ);

          if (tr.hitCooldown <= 0 && rs.invulnerableTimer <= 0) {
            const armorMitigation = 1 - carDef.armor / 220;
            const impactScale = Math.min(1.4, Math.max(0.55, relImpact / 95));
            const dmgAmt =
              26 * impactScale * armorMitigation * (rs.activeMode.damageMult !== undefined ? rs.activeMode.damageMult : 1);

            const side = penX < penZ ? (dx >= 0 ? 'right' : 'left') : (dz < 0 ? 'front' : 'rear');
            if (dmgAmt > 0) this.applyLocalizedDamage(side, dmgAmt);
            global.ParticleSystem.emitCollision((rs.playerX + tr.group.position.x) * 0.5, 0.7, tr.relZ * 0.4, 1.35);
            tr.hitCooldown = 0.65;
            rs.invulnerableTimer = 0.32;
            global.AudioEngine.playCrash();

            if (this.onEventToast) {
              this.onEventToast(side.toUpperCase() + ' IMPACT!', '#FF2E4D');
            }

            if (rs.damage >= 98) {
              this.finishRace(false, 'VEHICLE WRECKED');
              return;
            }
          }
        } else if (!tr.nearMissed && tr.relZ > 0.5 && tr.relZ < 5.0 && Math.abs(dx) < hitW + 1.2) {
          tr.nearMissed = true;
          rs.nearMisses += 1;
          rs.nitro = Math.min(100, rs.nitro + 14);
          global.AudioEngine.playNearMiss();
          if (this.onEventToast) this.onEventToast('CLOSE PASS!', '#00E676');
        }

        // Solid Traffic ↔ Traffic Collision Detection & Separation (cars never pass through each other!)
        for (let j = i - 1; j >= 0; j--) {
          const other = this.trafficList[j];
          const tdx = tr.laneX - other.laneX;
          const tdz = tr.relZ - other.relZ;
          const tHitW = (tr.width + other.width) * 0.48;
          const tHitL = (tr.length + other.length) * 0.48;
          if (Math.abs(tdz) < tHitL && Math.abs(tdx) < tHitW) {
            const tPenX = tHitW - Math.abs(tdx);
            const tPenZ = tHitL - Math.abs(tdz);
            if (tPenX < tPenZ) {
              const s = tdx >= 0 ? 1 : -1;
              tr.laneX += s * tPenX * 0.52;
              other.laneX -= s * tPenX * 0.52;
              tr.latVel += s * 3.4;
              other.latVel -= s * 3.4;
            } else {
              const sz = tdz >= 0 ? 1 : -1;
              tr.relZ += sz * tPenZ * 0.52;
              other.relZ -= sz * tPenZ * 0.52;
              const avgS = (tr.speedKmh + other.speedKmh) * 0.5;
              tr.speedKmh = avgS;
              other.speedKmh = avgS;
            }
            tr.hazardOn = true;
            other.hazardOn = true;
          }
        }

        // Only remove traffic when far behind or far ahead off-screen
        if (tr.relZ > 28 || tr.relZ < -260) {
          this.raceGroup.remove(tr.group);
          this.trafficList.splice(i, 1);
        }
      }

      // Coins (follow winding road curve & elevation)
      for (let i = this.coinList.length - 1; i >= 0; i--) {
        const coin = this.coinList[i];
        coin.relZ += metersPerSec * dt;
        const cOff = this.getRoadOffsetAtRelZ(coin.relZ);
        coin.mesh.position.set(coin.laneX + cOff.dx, cOff.dy + 0.78, coin.relZ);
        coin.mesh.rotation.z += dt * 4.5;
        if (Math.abs(coin.relZ) < 2.2 && Math.abs(coin.laneX - rs.playerX) < 1.35) {
          rs.coinsCollected += 1;
          global.AudioEngine.playCoin();
          this.raceGroup.remove(coin.mesh);
          this.coinList.splice(i, 1);
          continue;
        }
        if (coin.relZ > 16) {
          this.raceGroup.remove(coin.mesh);
          this.coinList.splice(i, 1);
        }
      }

      // 5 Smooth Camera Angles + Dynamic Impact Screen Shake
      const camMode = rs.cameraMode;
      let targetPos;
      let targetLook;
      const fovBoost = rs.isBoosting ? 11 : 0;
      const targetFov = (camMode === 4 ? 72 : camMode === 3 ? 68 : 60) + Math.min(16, (rs.speedKmh / 340) * 13) + fovBoost;
      this.camera.fov += (targetFov - this.camera.fov) * 0.1;
      this.camera.updateProjectionMatrix();

      const lookAheadOff = this.getRoadOffsetAtRelZ(-22);
      const sx = rs.shakeIntensity > 0.01 ? (Math.random() - 0.5) * rs.shakeIntensity : 0;
      const sy = rs.shakeIntensity > 0.01 ? (Math.random() - 0.5) * rs.shakeIntensity * 0.7 : 0;

      if (camMode === 0) {
        targetPos = new THREE.Vector3(rs.playerX * 0.72 + sx, carDef.camHeight + 2.05 + sy, 6.45);
        targetLook = new THREE.Vector3(rs.playerX * 0.85 + lookAheadOff.dx * 0.35, carDef.camHeight * 0.85 + lookAheadOff.dy * 0.4, -14);
      } else if (camMode === 1) {
        targetPos = new THREE.Vector3(rs.playerX * 0.86 + sx, carDef.camHeight + 1.18 + sy, 4.35);
        targetLook = new THREE.Vector3(rs.playerX * 0.92 + lookAheadOff.dx * 0.35, carDef.camHeight * 0.82 + lookAheadOff.dy * 0.4, -16);
      } else if (camMode === 2) {
        targetPos = new THREE.Vector3(rs.playerX * 0.56 + sx, carDef.camHeight + 3.85 + sy, 9.8);
        targetLook = new THREE.Vector3(rs.playerX * 0.75 + lookAheadOff.dx * 0.4, carDef.camHeight * 0.8 + lookAheadOff.dy * 0.45, -18);
      } else if (camMode === 3) {
        targetPos = new THREE.Vector3(rs.playerX + sx * 0.4, carDef.bonnetY + 0.12 + rs.bounceY + sy * 0.3, carDef.bonnetZ);
        targetLook = new THREE.Vector3(rs.playerX * 0.95 + lookAheadOff.dx * 0.45, carDef.bonnetY + lookAheadOff.dy * 0.5, -34);
      } else {
        targetPos = new THREE.Vector3(rs.playerX + sx * 0.3, carDef.cockpitY + 0.04 + rs.bounceY + sy * 0.25, carDef.cockpitZ + 0.25);
        targetLook = new THREE.Vector3(rs.playerX * 0.95 + lookAheadOff.dx * 0.45, carDef.cockpitY - 0.06 + lookAheadOff.dy * 0.5, -32);
      }

      if (camMode >= 3) {
        this.camera.position.copy(targetPos);
        this.camera.lookAt(targetLook);
      } else {
        this.camSmoothPos.lerp(targetPos, Math.min(1, dt * 11.0));
        this.camSmoothLook.lerp(targetLook, Math.min(1, dt * 13.0));
        this.camera.position.copy(this.camSmoothPos);
        this.camera.lookAt(this.camSmoothLook);
      }

      if (this.skyDome) this.skyDome.position.copy(this.camera.position);
      if (this.cloudLayer) this.cloudLayer.position.copy(this.camera.position);

      this.drawMinimap();
      if (this.onHudUpdate) this.onHudUpdate(rs);
    },

    drawMinimap: function () {
      const ctx = this.minimapCtx;
      const c = this.minimapCanvas;
      if (!ctx || !c) return;
      const w = c.width;
      const h = c.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(9, 15, 27, 0.88)';
      ctx.fillRect(0, 0, w, h);

      // Draw gentle winding spline centerline on minimap
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let py = 4; py <= h - 4; py += 6) {
        const relZ = ((py - (h - 18)) / (h - 28)) * 160;
        const off = this.getRoadOffsetAtRelZ(relZ);
        const mx = w * 0.5 + off.dx * 1.4;
        if (py === 4) ctx.moveTo(mx, py);
        else ctx.lineTo(mx, py);
      }
      ctx.stroke();

      const mapX = (laneX, relZ) => {
        const off = this.getRoadOffsetAtRelZ(relZ);
        return ((laneX + ROAD_WIDTH * 0.5) / ROAD_WIDTH) * (w - 22) + 11 + off.dx * 1.1;
      };
      const mapY = (worldZ) => h - 18 + (worldZ / 160) * (h - 28);

      ctx.fillStyle = '#FFB800';
      this.coinList.forEach((coin) => {
        const y = mapY(coin.relZ);
        if (y >= 4 && y <= h - 4) {
          ctx.beginPath();
          ctx.arc(mapX(coin.laneX, coin.relZ), y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.fillStyle = '#FF2E4D';
      this.trafficList.forEach((tr) => {
        const y = mapY(tr.relZ);
        if (y >= 4 && y <= h - 4) {
          ctx.fillRect(mapX(tr.laneX, tr.relZ) - 3, y - 5, 6, 10);
        }
      });

      ctx.fillStyle = '#00E676';
      this.aiRacers.forEach((ai) => {
        const y = mapY(ai.mesh.position.z);
        if (y >= 4 && y <= h - 4) {
          ctx.beginPath();
          ctx.arc(mapX(ai.laneX, ai.mesh.position.z), y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      const px = mapX(this.raceState.playerX, 0);
      const py = h - 16;
      ctx.fillStyle = '#00E5FF';
      ctx.beginPath();
      ctx.moveTo(px, py - 7);
      ctx.lineTo(px - 5, py + 5);
      ctx.lineTo(px + 5, py + 5);
      ctx.closePath();
      ctx.fill();
    },

    finishRace: function (victory, headline) {
      const rs = this.raceState;
      rs.finished = true;
      this.mode = 'result';
      this.resetInputs();
      global.AudioEngine.stopEngine();
      if (this.onRaceEnd) {
        this.onRaceEnd({
          victory,
          headline,
          mode: rs.activeMode,
          distanceM: Math.round(rs.distanceM),
          topSpeedKmh: Math.round(rs.topSpeedKmh),
          nearMisses: rs.nearMisses,
          gatesCleared: rs.gatesCleared,
          driftPoints: rs.driftPoints,
          aiPosition: rs.aiPosition,
          totalRacers: rs.totalRacers,
          coinsCollected: rs.coinsCollected,
          elapsedSec: Math.round(rs.elapsedSec),
        });
      }
    },
  };

  global.WorldEngine = WorldEngine;
})(window);
