(function (global) {
  'use strict';

  function ParticlePool(scene, maxCount, size, colorHex, blending) {
    this.maxCount = maxCount;
    this.positions = new Float32Array(maxCount * 3);
    this.velocities = new Float32Array(maxCount * 3);
    this.lives = new Float32Array(maxCount);
    this.maxLives = new Float32Array(maxCount);
    this.cursor = 0;

    for (let i = 0; i < maxCount; i++) {
      this.positions[i * 3 + 1] = -999;
      this.lives[i] = 0;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.PointsMaterial({
      color: colorHex,
      size: size,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: blending || THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  ParticlePool.prototype.emit = function (x, y, z, vx, vy, vz, life) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxCount;
    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;
    this.lives[i] = life;
    this.maxLives[i] = life;
  };

  ParticlePool.prototype.update = function (dt, gravity, roadScrollMps) {
    let dirty = false;
    const drag = 0.96;
    for (let i = 0; i < this.maxCount; i++) {
      if (this.lives[i] > 0) {
        dirty = true;
        this.lives[i] -= dt;
        const i3 = i * 3;
        if (this.lives[i] <= 0) {
          this.positions[i3 + 1] = -999;
        } else {
          this.velocities[i3] *= drag;
          this.velocities[i3 + 1] += gravity * dt;
          this.velocities[i3 + 2] *= drag;
          this.positions[i3] += this.velocities[i3] * dt;
          this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
          this.positions[i3 + 2] += (this.velocities[i3 + 2] + roadScrollMps) * dt;
        }
      }
    }
    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
    }
  };

  ParticlePool.prototype.clear = function () {
    for (let i = 0; i < this.maxCount; i++) {
      this.lives[i] = 0;
      this.positions[i * 3 + 1] = -999;
    }
    this.geometry.attributes.position.needsUpdate = true;
  };

  const ParticleSystem = {
    sparks: null,
    smoke: null,
    splash: null,
    glass: null,
    boostTrail: null,
    engineSmoke: null,
    dust: null,
    rainPoints: null,
    snowPoints: null,
    windPoints: null,
    debrisInst: null,
    debrisData: [],
    debrisCursor: 0,
    debrisDummy: null,
    initialized: false,

    init: function (parentGroup) {
      if (this.initialized) return;
      this.sparks = new ParticlePool(parentGroup, 140, 0.34, 0xffaa22, THREE.AdditiveBlending);
      this.smoke = new ParticlePool(parentGroup, 140, 0.62, 0xe2e8f0, THREE.NormalBlending);
      this.splash = new ParticlePool(parentGroup, 140, 0.42, 0xeef6ff, THREE.NormalBlending);
      this.glass = new ParticlePool(parentGroup, 64, 0.22, 0xe0f7fa, THREE.AdditiveBlending);
      this.boostTrail = new ParticlePool(parentGroup, 120, 0.38, 0x00e5ff, THREE.AdditiveBlending);
      this.engineSmoke = new ParticlePool(parentGroup, 80, 0.62, 0x334155, THREE.NormalBlending);
      this.dust = new ParticlePool(parentGroup, 90, 0.42, 0xb89b72, THREE.NormalBlending);

      // 3D tumbling broken carbon/metallic debris shards (single InstancedMesh draw call!)
      const shardCount = 32;
      const shardGeo = new THREE.BoxGeometry(0.28, 0.045, 0.22);
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0x1b2029,
        roughness: 0.42,
        metalness: 0.55,
      });
      this.debrisInst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
      this.debrisInst.frustumCulled = false;
      this.debrisDummy = new THREE.Object3D();
      this.debrisData = [];
      for (let i = 0; i < shardCount; i++) {
        this.debrisDummy.position.set(0, -999, 0);
        this.debrisDummy.scale.set(0, 0, 0);
        this.debrisDummy.updateMatrix();
        this.debrisInst.setMatrixAt(i, this.debrisDummy.matrix);
        this.debrisData.push({
          x: 0, y: -999, z: 0,
          vx: 0, vy: 0, vz: 0,
          rx: 0, ry: 0, rz: 0,
          vrx: 0, vry: 0, vrz: 0,
          sx: 1, sy: 1, sz: 1,
          life: 0,
        });
      }
      this.debrisInst.instanceMatrix.needsUpdate = true;
      parentGroup.add(this.debrisInst);

      // Rain sheet
      const rainCount = 520;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = (Math.random() - 0.5) * 38;
        rainPos[i * 3 + 1] = Math.random() * 18;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 60 - 15;
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      this.rainPoints = new THREE.Points(
        rGeo,
        new THREE.PointsMaterial({ color: 0xa5e4ff, size: 0.16, transparent: true, opacity: 0.7 })
      );
      this.rainPoints.visible = false;
      parentGroup.add(this.rainPoints);

      // Snow particles
      const snowCount = 280;
      const snowPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        snowPos[i * 3] = (Math.random() - 0.5) * 44;
        snowPos[i * 3 + 1] = Math.random() * 18;
        snowPos[i * 3 + 2] = (Math.random() - 0.5) * 62 - 14;
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      this.snowPoints = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({ color: 0xf1f5f9, size: 0.22, transparent: true, opacity: 0.85 })
      );
      this.snowPoints.visible = false;
      parentGroup.add(this.snowPoints);

      // Wind streaks
      const windCount = 100;
      const windPos = new Float32Array(windCount * 3);
      for (let i = 0; i < windCount; i++) {
        windPos[i * 3] = (Math.random() - 0.5) * 26;
        windPos[i * 3 + 1] = 0.5 + Math.random() * 5.8;
        windPos[i * 3 + 2] = -Math.random() * 58;
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
      this.windPoints = new THREE.Points(
        wGeo,
        new THREE.PointsMaterial({
          color: 0xd8f8ff,
          size: 0.14,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
        })
      );
      parentGroup.add(this.windPoints);

      this.initialized = true;
    },

    emitDebris: function (x, y, z, count, dirX) {
      if (!this.initialized || !this.debrisInst) return;
      const n = Math.min(8, Math.max(1, count || 3));
      const baseDir = dirX || 0;
      for (let i = 0; i < n; i++) {
        const idx = this.debrisCursor;
        this.debrisCursor = (this.debrisCursor + 1) % this.debrisData.length;
        const d = this.debrisData[idx];
        d.x = x + (Math.random() - 0.5) * 0.45;
        d.y = y + Math.random() * 0.28;
        d.z = z + (Math.random() - 0.5) * 0.55;
        d.vx = baseDir * (2.5 + Math.random() * 3.8) + (Math.random() - 0.5) * 5.2;
        d.vy = 2.6 + Math.random() * 4.2;
        d.vz = 1.5 + Math.random() * 5.5;
        d.rx = Math.random() * Math.PI;
        d.ry = Math.random() * Math.PI;
        d.rz = Math.random() * Math.PI;
        d.vrx = (Math.random() - 0.5) * 14;
        d.vry = (Math.random() - 0.5) * 14;
        d.vrz = (Math.random() - 0.5) * 14;
        d.sx = 0.65 + Math.random() * 0.95;
        d.sy = 0.6 + Math.random() * 0.8;
        d.sz = 0.65 + Math.random() * 1.1;
        d.life = 1.1 + Math.random() * 0.7;
      }
    },

    emitCollision: function (x, y, z, intensity) {
      if (!this.initialized) return;
      const sparkCount = Math.min(34, Math.round(16 * intensity));
      for (let i = 0; i < sparkCount; i++) {
        this.sparks.emit(
          x + (Math.random() - 0.5) * 0.8,
          y + Math.random() * 0.4,
          z + (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 12,
          2.6 + Math.random() * 6.5,
          (Math.random() - 0.5) * 9 + 2.5,
          0.38 + Math.random() * 0.36
        );
      }
      for (let i = 0; i < 12; i++) {
        this.glass.emit(
          x + (Math.random() - 0.5) * 0.7,
          y + 0.5 + Math.random() * 0.3,
          z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 8,
          2 + Math.random() * 5,
          (Math.random() - 0.5) * 7,
          0.45 + Math.random() * 0.3
        );
      }
      this.emitDebris(x, y, z, Math.round(4 * intensity), 0);
    },

    emitGuardrailScrape: function (x, y, z, sideSign) {
      if (!this.initialized) return;
      const pushX = -(sideSign || -1);
      for (let i = 0; i < 4; i++) {
        this.sparks.emit(
          x + (Math.random() - 0.5) * 0.25,
          y + Math.random() * 0.35,
          z + (Math.random() - 0.5) * 0.45,
          pushX * (2.5 + Math.random() * 5.8),
          1.2 + Math.random() * 4.4,
          3.8 + Math.random() * 6.2,
          0.26 + Math.random() * 0.26
        );
      }
      if (Math.random() < 0.22) {
        this.emitDebris(x, y, z, 1, pushX * 0.8);
      }
    },

    emitDriftSmoke: function (playerX, width, z) {
      if (!this.initialized) return;
      [-width * 0.44, width * 0.44].forEach((offsetX) => {
        this.smoke.emit(
          playerX + offsetX + (Math.random() - 0.5) * 0.25,
          0.18,
          z + 1.35,
          (Math.random() - 0.5) * 1.4,
          0.8 + Math.random() * 1.2,
          1.2,
          0.55 + Math.random() * 0.35
        );
      });
    },

    emitWaterSplash: function (playerX, width, speedFactor) {
      if (!this.initialized) return;
      const count = 4;
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        this.splash.emit(
          playerX + side * width * (0.40 + Math.random() * 0.14),
          0.16 + Math.random() * 0.18,
          1.6 + Math.random() * 0.8,
          side * (1.2 + Math.random() * 2.8),
          0.9 + Math.random() * 2.1 * speedFactor,
          2.6 + Math.random() * 2.4,
          0.32 + Math.random() * 0.26
        );
      }
    },

    emitBoostTrail: function (playerX, z) {
      if (!this.initialized) return;
      [-0.36, 0.36].forEach((ox) => {
        this.boostTrail.emit(
          playerX + ox + (Math.random() - 0.5) * 0.12,
          0.28 + Math.random() * 0.1,
          z + 2.35,
          (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 0.4,
          4.5,
          0.24 + Math.random() * 0.16
        );
      });
    },

    emitEngineSmoke: function (playerX, z, severity) {
      if (!this.initialized || Math.random() > severity) return;
      this.engineSmoke.emit(
        playerX + (Math.random() - 0.5) * 0.4,
        0.78,
        z - 1.4,
        (Math.random() - 0.5) * 0.8,
        1.4 + Math.random() * 1.2,
        1.0,
        0.75 + Math.random() * 0.4
      );
    },

    emitDust: function (playerX, width, z) {
      if (!this.initialized) return;
      this.dust.emit(
        playerX + (Math.random() - 0.5) * width,
        0.2,
        z + 1.8,
        (Math.random() - 0.5) * 1.5,
        0.5 + Math.random() * 0.9,
        1.5,
        0.45 + Math.random() * 0.3
      );
    },

    update: function (dt, metersPerSec, weather, hasSnow, graphics, speedKmh) {
      if (!this.initialized) return;
      const isLow = graphics === 'low';
      const isRainy = weather === 'rain' || weather === 'storm';

      this.sparks.update(dt, -14, metersPerSec * 0.45);
      this.glass.update(dt, -12, metersPerSec * 0.5);
      this.smoke.update(dt, 0.4, metersPerSec * 0.65);
      this.splash.update(dt, -9, metersPerSec * 0.55);
      this.boostTrail.update(dt, 0.0, metersPerSec * 0.8);
      this.engineSmoke.update(dt, 1.2, metersPerSec * 0.35);
      this.dust.update(dt, 0.3, metersPerSec * 0.72);

      // Update tumbling 3D debris shards with ground bounce
      if (this.debrisInst && this.debrisDummy) {
        let debrisDirty = false;
        for (let i = 0; i < this.debrisData.length; i++) {
          const d = this.debrisData[i];
          if (d.life > 0) {
            debrisDirty = true;
            d.life -= dt;
            if (d.life <= 0) {
              this.debrisDummy.position.set(0, -999, 0);
              this.debrisDummy.scale.set(0, 0, 0);
            } else {
              d.vy -= 14.5 * dt;
              d.x += d.vx * dt;
              d.y += d.vy * dt;
              d.z += (d.vz + metersPerSec * 0.48) * dt;
              if (d.y < 0.04) {
                d.y = 0.04;
                d.vy = Math.abs(d.vy) * 0.42;
                d.vx *= 0.78;
                d.vz *= 0.78;
              }
              d.rx += d.vrx * dt;
              d.ry += d.vry * dt;
              d.rz += d.vrz * dt;
              const fadeScale = Math.min(1, d.life * 2.5);
              this.debrisDummy.position.set(d.x, d.y, d.z);
              this.debrisDummy.rotation.set(d.rx, d.ry, d.rz);
              this.debrisDummy.scale.set(d.sx * fadeScale, d.sy * fadeScale, d.sz * fadeScale);
            }
            this.debrisDummy.updateMatrix();
            this.debrisInst.setMatrixAt(i, this.debrisDummy.matrix);
          }
        }
        if (debrisDirty) this.debrisInst.instanceMatrix.needsUpdate = true;
      }

      // Rain
      this.rainPoints.visible = isRainy && !isLow;
      if (this.rainPoints.visible) {
        const pos = this.rainPoints.geometry.attributes.position;
        const stormTilt = weather === 'storm' ? -4.5 : -0.8;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i) + stormTilt * dt;
          let y = pos.getY(i) - (weather === 'storm' ? 32 : 24) * dt;
          let z = pos.getZ(i) + metersPerSec * dt * 0.7;
          if (y < 0) y = 17;
          if (x < -19) x = 19;
          if (z > 12) z = -46;
          pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
      }

      // Snow
      this.snowPoints.visible = hasSnow && !isLow;
      if (this.snowPoints.visible) {
        const sPos = this.snowPoints.geometry.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
          let x = sPos.getX(i) + Math.sin(performance.now() * 0.001 + i) * dt * 0.9;
          let y = sPos.getY(i) - 3.2 * dt;
          let z = sPos.getZ(i) + metersPerSec * dt * 0.6;
          if (y < 0) y = 17;
          if (z > 12) z = -48;
          sPos.setXYZ(i, x, y, z);
        }
        sPos.needsUpdate = true;
      }

      // Wind streaks
      this.windPoints.visible = !isLow;
      if (this.windPoints.visible) {
        const alpha = Math.max(0, Math.min(0.68, (speedKmh - 120) / 180));
        this.windPoints.material.opacity = alpha;
        if (alpha > 0.02) {
          const wPos = this.windPoints.geometry.attributes.position;
          for (let i = 0; i < wPos.count; i++) {
            let z = wPos.getZ(i) + metersPerSec * dt * 1.5;
            if (z > 10) z = -54;
            wPos.setZ(i, z);
          }
          wPos.needsUpdate = true;
        }
      }
    },

    clearAll: function () {
      if (!this.initialized) return;
      this.sparks.clear();
      this.smoke.clear();
      this.splash.clear();
      this.glass.clear();
      this.boostTrail.clear();
      this.engineSmoke.clear();
      this.dust.clear();
      if (this.debrisInst && this.debrisDummy) {
        for (let i = 0; i < this.debrisData.length; i++) {
          this.debrisData[i].life = 0;
          this.debrisDummy.position.set(0, -999, 0);
          this.debrisDummy.scale.set(0, 0, 0);
          this.debrisDummy.updateMatrix();
          this.debrisInst.setMatrixAt(i, this.debrisDummy.matrix);
        }
        this.debrisInst.instanceMatrix.needsUpdate = true;
      }
    },
  };

  global.ParticleSystem = ParticleSystem;
})(window);
