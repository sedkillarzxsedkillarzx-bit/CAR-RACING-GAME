(function (global) {
  'use strict';

  const SCREENS = {
    loading: 'screen-loading',
    fallback: 'screen-fallback',
    menu: 'screen-menu',
    garage: 'screen-garage',
    maps: 'screen-maps',
    missions: 'screen-missions',
    modes: 'screen-modes',
    profile: 'screen-profile',
    settings: 'screen-settings',
    hud: 'screen-hud',
    pause: 'screen-pause',
    result: 'screen-result',
  };

  const GameApp = {
    currentScreen: 'loading',
    garageCategory: 'cars',
    toastTimer: null,
    resetConfirmArmed: false,
    resetConfirmTimer: null,

    init: function () {
      global.GameStorage.load();
      this.bindNavigation();
      this.bindGarageTabs();
      this.renderLocationChips();
      this.bindSettings();
      this.bindHudControls();
      this.bindKeyboard();
      this.runBootSequence();
    },

    setSafeInsets: function (top, right, bottom, left) {
      const root = document.documentElement.style;
      root.setProperty('--safe-top', Math.max(4, top) + 'px');
      root.setProperty('--safe-right', Math.max(8, right) + 'px');
      root.setProperty('--safe-bottom', Math.max(4, bottom) + 'px');
      root.setProperty('--safe-left', Math.max(8, left) + 'px');
    },

    showScreen: function (name) {
      Object.keys(SCREENS).forEach((key) => {
        const el = document.getElementById(SCREENS[key]);
        if (el) el.classList.toggle('active', key === name);
      });
      this.currentScreen = name;
      if (name !== 'hud') {
        const blur = document.getElementById('speed-blur-overlay');
        const glow = document.getElementById('boost-edge-glow');
        const cd = document.getElementById('hud-countdown');
        if (blur) blur.style.opacity = '0';
        if (glow) glow.style.opacity = '0';
        if (cd) cd.classList.add('hidden');
      }
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.onScreenChanged === 'function') {
          global.AndroidBridge.onScreenChanged(name);
        }
      } catch (_) {}
    },

    runBootSequence: function () {
      const bar = document.getElementById('loading-bar-fill');
      const pct = document.getElementById('loading-percent');
      const status = document.getElementById('loading-status');

      const setProgress = (p, text) => {
        bar.style.width = p + '%';
        pct.textContent = p + '%';
        status.textContent = text;
      };

      setProgress(15, 'Loading saved profile (real_car_racing_v2_save)...');
      if (!global.GameStorage.state) {
        global.GameStorage.load();
      }

      setTimeout(() => {
        setProgress(48, 'Preparing 3D Open World, Terrain, Sky Dome & Stadium...');
        const canvas = document.getElementById('game-canvas');
        const minimap = document.getElementById('minimap-canvas');
        let res;
        try {
          res = global.WorldEngine.init(canvas, minimap);
        } catch (err) {
          res = { ok: false, reason: (err && err.message) ? err.message : 'Unable to initialize 3D WebGL engine.' };
        }

        try {
          if (global.AndroidBridge && typeof global.AndroidBridge.reportWebGLStatus === 'function') {
            global.AndroidBridge.reportWebGLStatus(res.ok, res.reason);
          }
        } catch (_) {}

        if (!res.ok) {
          this.showWebGLFallback(res.reason);
          return;
        }

        global.WorldEngine.onHudUpdate = (rs) => this.updateHud(rs);
        global.WorldEngine.onRaceEnd = (summary) => this.handleRaceEnd(summary);
        global.WorldEngine.onEventToast = (msg, color) => this.showToast(msg, color);

        setProgress(85, 'Loading 8 sculpted cars & 8 open-world maps...');
        try {
          if (global.WorldEngine.setRotationMode && global.GameStorage.state && global.GameStorage.state.settings) {
            global.WorldEngine.setRotationMode(global.GameStorage.state.settings.rotationMode || 'auto');
          }
          global.WorldEngine.enterMenu();
        } catch (err) {
          this.showWebGLFallback((err && err.message) ? err.message : 'Unable to prepare 3D lobby.');
          return;
        }

        setTimeout(() => {
          setProgress(100, 'Ready to enter Lobby!');
          this.refreshAllUi();
          this.showScreen('menu');
        }, 240);
      }, 200);
    },

    showWebGLFallback: function (reason) {
      const el = document.getElementById('fallback-reason');
      if (el && reason) el.textContent = reason;
      this.showScreen('fallback');
    },

    refreshAllUi: function () {
      const state = global.GameStorage.state;
      const car = global.GameData.getCarById(state.selectedCarId);
      const mode = global.GameData.getModeById(state.selectedModeId);
      const loc = global.GameData.getLocationById(state.selectedLocationId);

      // Coins displayed ONLY in Lobby, Garage & Shop/Unlock overlays (NEVER in Driving HUD!)
      const coinStr = state.coins.toLocaleString();
      ['menu-coins', 'garage-coins', 'maps-coins', 'missions-coins', 'modes-coins', 'profile-coins'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = coinStr;
      });

      document.getElementById('menu-car-name').textContent = car.name;
      document.getElementById('menu-mode-name').textContent = mode.name;
      const locEl = document.getElementById('menu-location-name');
      if (locEl && loc) locEl.textContent = loc.name;
      const playSub = document.getElementById('menu-play-sub');
      if (playSub && mode && loc) {
        playSub.textContent = 'Launch ' + mode.name + ' · ' + (mode.isStadium ? 'Grand Circuit' : loc.name);
      }

      const modesBadge = document.getElementById('menu-modes-badge');
      if (modesBadge) modesBadge.textContent = global.GameData.MODES.length + ' race modes';

      const unlockedMapCount = global.GameData.LOCATIONS.filter((l) =>
        global.GameStorage.isMapUnlocked(l.id)
      ).length;
      const mapsBadge = document.getElementById('menu-maps-badge');
      if (mapsBadge) mapsBadge.textContent = unlockedMapCount + '/' + global.GameData.LOCATIONS.length + ' unlocked';

      const claimable = this.countClaimableMissions();
      const badge = document.getElementById('menu-mission-badge');
      badge.textContent = claimable > 0 ? claimable + ' Claim!' : '6 goals';
      badge.style.color = claimable > 0 ? '#00E676' : '';
    },

    countClaimableMissions: function () {
      const state = global.GameStorage.state;
      return global.GameData.MISSIONS.filter((m) => {
        const val = state.stats[m.statKey] || 0;
        return val >= m.target && !state.claimedMissions.includes(m.id);
      }).length;
    },

    bindNavigation: function () {
      document.getElementById('btn-fallback-retry').addEventListener('click', () => {
        global.location.reload();
      });

      document.getElementById('btn-menu-play').addEventListener('click', () => {
        global.AudioEngine.playConfirm();
        this.launchRace();
      });

      document.getElementById('btn-menu-maps').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.renderMaps();
        this.showScreen('maps');
      });

      document.getElementById('btn-menu-garage').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.openGarage(this.garageCategory === 'cars' ? 'paint' : this.garageCategory);
      });

      document.getElementById('btn-menu-cars').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.openGarage('cars');
      });

      document.getElementById('btn-menu-missions').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.renderMissions();
        this.showScreen('missions');
      });

      document.getElementById('btn-menu-modes').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.renderModes();
        this.showScreen('modes');
      });

      document.getElementById('btn-menu-profile').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.renderProfile();
        this.showScreen('profile');
      });

      document.getElementById('btn-menu-settings').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.renderLocationChips();
        this.syncSettingsUi();
        this.showScreen('settings');
      });

      document.getElementById('btn-garage-back').addEventListener('click', () => this.goMenu());
      document.getElementById('btn-maps-back').addEventListener('click', () => this.goMenu());
      document.getElementById('btn-missions-back').addEventListener('click', () => this.goMenu());
      document.getElementById('btn-modes-back').addEventListener('click', () => this.goMenu());
      document.getElementById('btn-profile-back').addEventListener('click', () => this.goMenu());
      document.getElementById('btn-settings-back').addEventListener('click', () => this.goMenu());

      document.getElementById('btn-garage-race').addEventListener('click', () => {
        global.AudioEngine.playConfirm();
        this.launchRace();
      });

      document.getElementById('btn-garage-repair').addEventListener('click', () => {
        this.handleGarageRepair();
      });

      // HUD utility buttons (Refuel, Horn, Radio, Reset, Camera, Pause)
      document.getElementById('btn-hud-refuel').addEventListener('click', () => {
        if (global.WorldEngine && typeof global.WorldEngine.triggerRefuel === 'function') {
          global.WorldEngine.triggerRefuel();
        }
      });

      document.getElementById('btn-hud-horn').addEventListener('click', () => {
        global.AudioEngine.playHorn();
      });

      document.getElementById('btn-hud-radio').addEventListener('click', () => {
        const on = global.AudioEngine.toggleRadio();
        const btn = document.getElementById('btn-hud-radio');
        btn.classList.toggle('active', on);
        this.showToast(on ? 'RADIO: SYNTH FM ON' : 'RADIO: OFF', on ? '#00E676' : '#93A8CA');
      });

      document.getElementById('btn-hud-reset').addEventListener('click', () => {
        global.WorldEngine.resetCar();
      });

      document.getElementById('btn-hud-camera').addEventListener('click', () => {
        global.AudioEngine.playClick();
        global.WorldEngine.toggleCamera();
        this.syncCameraBadge();
      });

      document.getElementById('btn-hud-pause').addEventListener('click', () => this.pauseGame());

      // Pause & Result
      document.getElementById('btn-pause-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-pause-restart').addEventListener('click', () => {
        global.AudioEngine.playConfirm();
        this.launchRace();
      });
      document.getElementById('btn-pause-garage').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.openGarage('paint');
      });
      document.getElementById('btn-pause-menu').addEventListener('click', () => this.goMenu());

      document.getElementById('btn-result-retry').addEventListener('click', () => {
        global.AudioEngine.playConfirm();
        this.launchRace();
      });
      document.getElementById('btn-result-garage').addEventListener('click', () => {
        global.AudioEngine.playClick();
        this.openGarage('paint');
      });
      document.getElementById('btn-result-menu').addEventListener('click', () => this.goMenu());

      // Garage Camera Preset Pills
      document.querySelectorAll('.cam-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          global.AudioEngine.playClick();
          document.querySelectorAll('.cam-pill').forEach((p) => p.classList.remove('active'));
          btn.classList.add('active');
          global.WorldEngine.setGaragePresetView(btn.getAttribute('data-cam'));
        });
      });
    },

    syncCameraBadge: function () {
      const idx =
        global.WorldEngine && global.WorldEngine.raceState
          ? global.WorldEngine.raceState.cameraMode
          : global.GameStorage.state.settings.cameraMode || 0;
      const el = document.getElementById('hud-cam-label');
      if (el) el.textContent = (idx + 1) + '/5';
    },

    handleGarageRepair: function () {
      const state = global.GameStorage.state;
      const carId = state.selectedCarId;
      const cost = global.GameStorage.getRepairCost(carId);
      const feedback = document.getElementById('garage-feedback');
      if (cost <= 0) {
        global.AudioEngine.playClick();
        feedback.textContent = 'Chassis is already in 100% mint condition!';
        return;
      }
      if (global.GameStorage.repairCar(carId, cost)) {
        global.AudioEngine.playConfirm();
        feedback.textContent = 'Repaired all scratches, dents, glass & engine (-' + cost + ' CR)!';
        global.WorldEngine.refreshPlayerCar();
        this.refreshAllUi();
        this.updateGarageSpecs();
      } else {
        global.AudioEngine.playError();
        feedback.textContent = 'Need ' + (cost - state.coins) + ' more CR to repair this car.';
      }
    },

    goMenu: function () {
      global.AudioEngine.playClick();
      global.WorldEngine.enterMenu();
      this.refreshAllUi();
      this.showScreen('menu');
    },

    navigateBack: function () {
      if (this.currentScreen === 'hud') {
        this.pauseGame();
      } else if (this.currentScreen === 'pause') {
        this.resumeGame();
      } else if (
        ['garage', 'maps', 'missions', 'modes', 'profile', 'settings', 'result'].includes(this.currentScreen)
      ) {
        this.goMenu();
      }
    },

    onAppBackground: function () {
      if (this.currentScreen === 'hud') {
        this.pauseGame();
      }
    },

    openGarage: function (category) {
      this.garageCategory = category || 'cars';
      global.WorldEngine.enterGarage();
      this.refreshAllUi();
      this.updateGarageSpecs();
      this.updateGarageTabsUi();
      this.renderGarageOptions();
      this.showScreen('garage');
    },

    bindGarageTabs: function () {
      document.querySelectorAll('#garage-tabs .tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          global.AudioEngine.playClick();
          this.garageCategory = btn.getAttribute('data-cat');
          this.updateGarageTabsUi();
          this.renderGarageOptions();
        });
      });
    },

    updateGarageTabsUi: function () {
      document.querySelectorAll('#garage-tabs .tab-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-cat') === this.garageCategory);
      });
    },

    updateGarageSpecs: function () {
      const state = global.GameStorage.state;
      const car = global.GameData.getCarById(state.selectedCarId);
      const cfg = global.GameStorage.getCarConfig(car.id);
      const tire = global.GameData.getItem(global.GameData.TIRES, cfg.tireId);
      const spoiler = global.GameData.getItem(global.GameData.SPOILERS, cfg.spoilerId);

      const speed = Math.round(car.topSpeed + (spoiler.aeroBonus || 0) * 1.4);
      const handling = Math.min(
        100,
        Math.round(car.handling + (tire.gripBonus || 0) + (spoiler.aeroBonus || 0) * 0.5)
      );

      document.getElementById('garage-car-class').textContent = car.classLabel;
      document.getElementById('garage-car-name').textContent = car.name;
      document.getElementById('spec-speed-val').textContent = speed + ' KM/H';
      document.getElementById('spec-accel-val').textContent = car.accel;
      document.getElementById('spec-handling-val').textContent = handling;
      document.getElementById('spec-armor-val').textContent = car.armor;

      document.getElementById('spec-speed-bar').style.width = Math.min(100, (speed / 360) * 100) + '%';
      document.getElementById('spec-accel-bar').style.width = car.accel + '%';
      document.getElementById('spec-handling-bar').style.width = handling + '%';
      document.getElementById('spec-armor-bar').style.width = car.armor + '%';

      const dmg = global.GameStorage.getCarDamage(car.id);
      const health = Math.max(0, Math.round(100 - (dmg.total || 0)));
      const repairCost = global.GameStorage.getRepairCost(car.id);
      document.getElementById('spec-health-val').textContent = health + '%';
      const healthBar = document.getElementById('spec-health-bar');
      healthBar.style.width = health + '%';
      healthBar.className = 'bar-fill ' + (health > 60 ? 'green' : health > 25 ? 'gold' : 'red');

      const repairBtn = document.getElementById('btn-garage-repair');
      const repairLbl = document.getElementById('garage-repair-label');
      if (repairCost > 0) {
        repairBtn.classList.add('damaged');
        repairLbl.textContent = 'REPAIR (' + repairCost + ' CR)';
      } else {
        repairBtn.classList.remove('damaged');
        repairLbl.textContent = 'NO DAMAGE';
      }
    },

    renderGarageOptions: function () {
      const container = document.getElementById('garage-options-list');
      const feedback = document.getElementById('garage-feedback');
      const state = global.GameStorage.state;
      const data = global.GameData;
      const config = global.GameStorage.getCarConfig(state.selectedCarId);
      container.innerHTML = '';

      const cat = this.garageCategory;
      if (cat === 'cars') {
        data.CARS.forEach((car) => {
          const owned = state.unlockedCars.includes(car.id);
          const equipped = state.selectedCarId === car.id;
          const card = document.createElement('button');
          card.className = 'opt-card' + (equipped ? ' equipped' : '');
          card.innerHTML = `
            <div class="opt-left">
              <div class="swatch" style="background:${car.defaultPaint}"></div>
              <div>
                <div class="opt-title">${car.name}</div>
                <div class="opt-sub">${car.classLabel} · ${car.topSpeed} KM/H</div>
              </div>
            </div>
            <span class="opt-badge ${equipped ? 'active' : owned ? 'owned' : 'price'}">
              ${equipped ? 'ACTIVE' : owned ? 'SELECT' : car.price + ' CR'}
            </span>`;
          card.addEventListener('click', () => {
            if (owned) {
              state.selectedCarId = car.id;
              global.GameStorage.save();
              global.AudioEngine.playConfirm();
              feedback.textContent = car.name + ' selected!';
            } else if (state.coins >= car.price) {
              state.coins -= car.price;
              state.unlockedCars.push(car.id);
              state.selectedCarId = car.id;
              global.GameStorage.save();
              global.AudioEngine.playConfirm();
              feedback.textContent = 'Unlocked ' + car.name + '!';
            } else {
              global.AudioEngine.playError();
              feedback.textContent =
                'Need ' + (car.price - state.coins) + ' more CR to unlock ' + car.name;
            }
            global.WorldEngine.refreshPlayerCar();
            this.refreshAllUi();
            this.updateGarageSpecs();
            this.renderGarageOptions();
          });
          container.appendChild(card);
        });
        return;
      }

      const map = {
        paint: { list: data.PAINTS, field: 'paintId', label: (i) => i.finish.toUpperCase(), color: (i) => i.hex },
        rim: { list: data.RIMS, field: 'rimId', label: (i) => i.style.replace('_', ' ').toUpperCase(), color: (i) => i.color },
        tire: { list: data.TIRES, field: 'tireId', label: (i) => '+' + i.gripBonus + ' GRIP', color: (i) => i.stripe || '#263238' },
        spoiler: { list: data.SPOILERS, field: 'spoilerId', label: (i) => '+' + i.aeroBonus + ' AERO', color: () => '#00E5FF' },
        neon: { list: data.NEONS, field: 'neonId', label: (i) => (i.hex ? 'UNDERGLOW' : 'DISABLED'), color: (i) => i.hex || '#162033' },
        tint: { list: data.TINTS, field: 'tintId', label: (i) => Math.round(i.opacity * 100) + '% SHADE', color: (i) => i.hex },
        decal: { list: data.DECALS, field: 'decalId', label: (i) => i.pattern.toUpperCase(), color: (i) => i.accent },
        headlight: { list: data.HEADLIGHTS, field: 'headlightId', label: (i) => 'BEAM ' + Math.round(i.intensity * 100) + '%', color: (i) => i.bulb },
      };

      const meta = map[cat];
      meta.list.forEach((item) => {
        const owned = global.GameStorage.isPartOwned(cat, item.id);
        const equipped = config[meta.field] === item.id;
        const card = document.createElement('button');
        card.className = 'opt-card' + (equipped ? ' equipped' : '');
        card.innerHTML = `
          <div class="opt-left">
            <div class="swatch" style="background:${meta.color(item)}"></div>
            <div>
              <div class="opt-title">${item.name}</div>
              <div class="opt-sub">${meta.label(item)}</div>
            </div>
          </div>
          <span class="opt-badge ${equipped ? 'active' : owned ? 'owned' : 'price'}">
            ${equipped ? 'EQUIPPED' : owned ? 'EQUIP' : item.price + ' CR'}
          </span>`;
        card.addEventListener('click', () => {
          if (owned || global.GameStorage.unlockPart(cat, item.id, item.price)) {
            config[meta.field] = item.id;
            global.GameStorage.save();
            global.AudioEngine.playConfirm();
            feedback.textContent = item.name + ' equipped on 3D car!';
            global.WorldEngine.refreshPlayerCar();
            this.refreshAllUi();
            this.updateGarageSpecs();
            this.renderGarageOptions();
          } else {
            global.AudioEngine.playError();
            feedback.textContent = 'Need ' + (item.price - state.coins) + ' more CR for ' + item.name;
          }
        });
        container.appendChild(card);
      });
    },

    renderMaps: function () {
      const list = document.getElementById('maps-list');
      const state = global.GameStorage.state;
      list.innerHTML = '';

      global.GameData.LOCATIONS.forEach((loc) => {
        const unlocked = global.GameStorage.isMapUnlocked(loc.id);
        const selected = state.selectedLocationId === loc.id;
        const card = document.createElement('div');
        card.className = 'map-card' + (selected ? ' selected' : '');

        const artClass = loc.hasSnow ? 'snow' : loc.id === 'lakeside' ? 'lakeside' : 'highway';
        const thumbHtml = loc.previewImg
          ? `<img src="${loc.previewImg}" alt="${loc.name} preview" loading="lazy" />`
          : `<div class="map-thumb-art ${artClass}"><span class="status-pill cyan">${loc.name.toUpperCase()}</span></div>`;

        card.innerHTML = `
          <div class="map-thumb">
            ${thumbHtml}
            <span class="map-lock-chip ${selected ? 'selected' : unlocked ? 'unlocked' : 'locked'}">
              ${selected ? 'SELECTED' : unlocked ? 'UNLOCKED' : loc.price + ' CR'}
            </span>
          </div>
          <div class="map-body">
            <h3>${loc.name}</h3>
            <p>${loc.tagline || 'Open-world driving map.'}</p>
            <button class="btn full-w ${selected ? 'btn-cyan' : unlocked ? 'btn-glass' : 'btn-gold'}">
              ${selected ? 'ACTIVE MAP' : unlocked ? 'SELECT MAP' : 'UNLOCK (' + loc.price + ' CR)'}
            </button>
          </div>`;

        card.querySelector('button').addEventListener('click', () => {
          if (unlocked) {
            state.selectedLocationId = loc.id;
            global.GameStorage.save();
            global.WorldEngine.switchLocation(loc.id);
            global.AudioEngine.playConfirm();
          } else if (global.GameStorage.unlockMap(loc.id, loc.price)) {
            state.selectedLocationId = loc.id;
            global.GameStorage.save();
            global.WorldEngine.switchLocation(loc.id);
            global.AudioEngine.playConfirm();
          } else {
            global.AudioEngine.playError();
            return;
          }
          this.refreshAllUi();
          this.renderMaps();
        });
        list.appendChild(card);
      });
    },

    renderProfile: function () {
      const state = global.GameStorage.state;
      const st = state.stats;
      const races = st.racesPlayed || 0;
      const rank =
        races >= 20 ? 'LEGEND' : races >= 10 ? 'PRO CHAMPION' : races >= 4 ? 'STREET PRO' : 'ROOKIE RACER';

      document.getElementById('profile-name').textContent = state.playerName || 'APEX DRIVER';
      document.getElementById('profile-rank').textContent = rank;
      document.getElementById('prof-cars').textContent =
        state.unlockedCars.length + '/' + global.GameData.CARS.length;
      const unlockedMaps = global.GameData.LOCATIONS.filter((l) =>
        global.GameStorage.isMapUnlocked(l.id)
      ).length;
      document.getElementById('prof-maps').textContent =
        unlockedMaps + '/' + global.GameData.LOCATIONS.length;
      document.getElementById('prof-races').textContent = races;
      document.getElementById('prof-dist').textContent = Math.round(st.totalDistance || 0).toLocaleString() + ' m';
      document.getElementById('prof-speed').textContent = Math.round(st.bestTopSpeed || 0) + ' KM/H';
      document.getElementById('prof-bestlap').textContent =
        st.bestLapSec > 0 ? st.bestLapSec.toFixed(1) + 's' : '--';
      document.getElementById('prof-nearmiss').textContent = st.totalNearMisses || 0;
      document.getElementById('prof-podiums').textContent = st.aiPodiums || 0;
      document.getElementById('prof-drift').textContent = Math.round(st.totalDriftPoints || 0).toLocaleString();
      document.getElementById('prof-refuels').textContent = st.refuelsDone || 0;
    },

    renderMissions: function () {
      const list = document.getElementById('missions-list');
      const state = global.GameStorage.state;
      list.innerHTML = '';

      global.GameData.MISSIONS.forEach((m) => {
        const current = Math.min(m.target, state.stats[m.statKey] || 0);
        const pct = Math.min(100, Math.round((current / m.target) * 100));
        const claimed = state.claimedMissions.includes(m.id);
        const ready = current >= m.target && !claimed;

        const card = document.createElement('div');
        card.className = 'mission-card';
        card.innerHTML = `
          <div class="mission-top">
            <div>
              <div class="opt-title" style="font-size:15px">${m.title}</div>
              <p>${m.description}</p>
            </div>
            <span class="status-pill ${claimed ? 'green' : ready ? 'cyan' : 'gold'}">
              ${claimed ? 'CLAIMED' : '+' + m.reward + ' CR'}
            </span>
          </div>
          <div>
            <div class="spec-label">
              <span>PROGRESS</span>
              <strong>${Math.round(current)} / ${m.target} ${m.unit}</strong>
            </div>
            <div class="bar-bg"><div class="bar-fill ${ready || claimed ? 'green' : 'cyan'}" style="width:${pct}%"></div></div>
          </div>
          <div class="mission-foot">
            <span class="opt-sub">${pct}% Complete</span>
            ${
              ready
                ? '<button class="btn btn-green">CLAIM REWARD</button>'
                : claimed
                ? '<span class="opt-badge owned">COMPLETED</span>'
                : '<span class="opt-badge price">IN PROGRESS</span>'
            }
          </div>`;

        if (ready) {
          card.querySelector('button').addEventListener('click', () => {
            state.coins += m.reward;
            state.claimedMissions.push(m.id);
            global.GameStorage.save();
            global.AudioEngine.playConfirm();
            this.refreshAllUi();
            this.renderMissions();
          });
        }
        list.appendChild(card);
      });
    },

    renderModes: function () {
      const list = document.getElementById('modes-list');
      const state = global.GameStorage.state;
      list.innerHTML = '';

      global.GameData.MODES.forEach((mode) => {
        const selected = state.selectedModeId === mode.id;
        const card = document.createElement('div');
        card.className = 'mode-card' + (selected ? ' selected' : '');
        card.innerHTML = `
          <div class="mode-top">
            <div>
              <span class="status-pill" style="color:${mode.color};border:1px solid ${mode.color};background:rgba(255,255,255,0.06)">${mode.badge}</span>
              <h3 style="margin-top:6px">${mode.name}</h3>
            </div>
            <span class="opt-badge price">${mode.rewardMult}x CR</span>
          </div>
          <p>${mode.description}</p>
          <div class="mission-foot">
            <span class="opt-sub">${mode.objective}</span>
            <button class="btn ${selected ? 'btn-cyan' : 'btn-glass'}">
              ${selected ? 'PLAY NOW' : 'SELECT & PLAY'}
            </button>
          </div>`;

        card.querySelector('button').addEventListener('click', () => {
          state.selectedModeId = mode.id;
          global.GameStorage.save();
          global.AudioEngine.playConfirm();
          this.refreshAllUi();
          this.launchRace(mode.id);
        });
        list.appendChild(card);
      });
    },

    renderLocationChips: function () {
      const wrap = document.getElementById('settings-location-group');
      if (!wrap) return;
      wrap.innerHTML = '';
      global.GameData.LOCATIONS.forEach((loc) => {
        if (!global.GameStorage.isMapUnlocked(loc.id)) return;
        const btn = document.createElement('button');
        btn.className = 'seg-btn loc-chip-btn';
        btn.setAttribute('data-loc-id', loc.id);
        btn.textContent = loc.name.toUpperCase();
        btn.addEventListener('click', () => {
          global.AudioEngine.playClick();
          global.GameStorage.state.selectedLocationId = loc.id;
          global.GameStorage.save();
          if (global.WorldEngine && typeof global.WorldEngine.switchLocation === 'function') {
            global.WorldEngine.switchLocation(loc.id);
          }
          this.refreshAllUi();
          this.syncSettingsUi();
        });
        wrap.appendChild(btn);
      });
    },

    bindSettings: function () {
      document.querySelectorAll('.seg-group[data-setting]').forEach((group) => {
        const key = group.getAttribute('data-setting');
        group.querySelectorAll('.seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            global.AudioEngine.playClick();
            let val = btn.getAttribute('data-val');
            if (key === 'fps') val = parseInt(val, 10);
            global.GameStorage.state.settings[key] = val;
            global.GameStorage.save();
            if (key === 'rotationMode' && global.WorldEngine.setRotationMode) {
              global.WorldEngine.setRotationMode(val);
            }
            global.WorldEngine.applySettings();
            this.syncSettingsUi();
          });
        });
      });

      const bindToggle = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', () => {
          const s = global.GameStorage.state.settings;
          s[key] = !s[key];
          global.GameStorage.save();
          global.AudioEngine.syncSettings();
          global.AudioEngine.playClick();
          this.syncSettingsUi();
        });
      };

      bindToggle('toggle-audio-master', 'masterAudio');
      bindToggle('toggle-audio-engine', 'engineAudio');
      bindToggle('toggle-audio-sfx', 'sfxAudio');
      bindToggle('toggle-audio-music', 'musicOn');
      bindToggle('toggle-audio-radio', 'radioOn');

      document.getElementById('slider-music-vol').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        global.GameStorage.state.settings.musicVolume = val / 100;
        document.getElementById('val-music-vol').textContent = val + '%';
        global.GameStorage.save();
        global.AudioEngine.syncSettings();
      });

      document.getElementById('slider-sfx-vol').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        global.GameStorage.state.settings.sfxVolume = val / 100;
        document.getElementById('val-sfx-vol').textContent = val + '%';
        global.GameStorage.save();
        global.AudioEngine.syncSettings();
      });

      document.getElementById('slider-touch-sens').addEventListener('input', (e) => {
        global.GameStorage.state.settings.touchSensitivity = parseInt(e.target.value, 10) / 100;
        global.GameStorage.save();
      });

      const resetBtn = document.getElementById('btn-reset-progress');
      resetBtn.addEventListener('click', () => {
        if (!this.resetConfirmArmed) {
          this.resetConfirmArmed = true;
          resetBtn.textContent = 'TAP AGAIN TO CONFIRM';
          clearTimeout(this.resetConfirmTimer);
          this.resetConfirmTimer = setTimeout(() => {
            this.resetConfirmArmed = false;
            resetBtn.textContent = 'RESET PROGRESS';
          }, 3000);
          return;
        }
        this.resetConfirmArmed = false;
        resetBtn.textContent = 'RESET PROGRESS';
        global.GameStorage.reset();
        global.WorldEngine.applySettings();
        if (typeof global.WorldEngine.switchLocation === 'function') {
          global.WorldEngine.switchLocation(global.GameStorage.state.selectedLocationId);
        }
        global.WorldEngine.refreshPlayerCar();
        this.renderLocationChips();
        this.syncSettingsUi();
        this.refreshAllUi();
        global.AudioEngine.playConfirm();
      });
    },

    syncSettingsUi: function () {
      const state = global.GameStorage.state;
      const s = state.settings;
      document.querySelectorAll('.seg-group[data-setting]').forEach((group) => {
        const key = group.getAttribute('data-setting');
        const activeVal = String(s[key]);
        group.querySelectorAll('.seg-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-val') === activeVal);
        });
      });

      document.querySelectorAll('.loc-chip-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-loc-id') === state.selectedLocationId);
      });

      const setChip = (id, label, on) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = label + ': ' + (on ? 'ON' : 'OFF');
        el.classList.toggle('active', !!on);
      };
      setChip('toggle-audio-master', 'MASTER', s.masterAudio);
      setChip('toggle-audio-engine', 'ENGINE', s.engineAudio);
      setChip('toggle-audio-sfx', 'SFX', s.sfxAudio);
      setChip('toggle-audio-music', 'MUSIC', s.musicOn);
      setChip('toggle-audio-radio', 'RADIO', s.radioOn);

      const mVol = Math.round((s.musicVolume != null ? s.musicVolume : 0.45) * 100);
      const sVol = Math.round((s.sfxVolume != null ? s.sfxVolume : 0.8) * 100);
      document.getElementById('slider-music-vol').value = mVol;
      document.getElementById('val-music-vol').textContent = mVol + '%';
      document.getElementById('slider-sfx-vol').value = sVol;
      document.getElementById('val-sfx-vol').textContent = sVol + '%';
      document.getElementById('slider-touch-sens').value = Math.round((s.touchSensitivity || 1) * 100);
    },

    launchRace: function (modeId) {
      const s = global.GameStorage.state.settings;
      const useWheel = s.controls === 'wheel';
      document.getElementById('steer-buttons-group').classList.toggle('hidden', useWheel);
      document.getElementById('steer-wheel-group').classList.toggle('hidden', !useWheel);
      document.getElementById('btn-hud-radio').classList.toggle('active', !!s.radioOn);

      this.showScreen('hud');
      global.WorldEngine.startRace(modeId || global.GameStorage.state.selectedModeId);
      this.syncCameraBadge();
    },

    pauseGame: function () {
      if (this.currentScreen !== 'hud') return;
      global.AudioEngine.playClick();
      global.WorldEngine.pauseRace();
      const rs = global.WorldEngine.raceState;
      document.getElementById('pause-dist').textContent = Math.round(rs.distanceM) + ' m';
      document.getElementById('pause-speed').textContent = Math.round(rs.topSpeedKmh) + ' KM/H';
      document.getElementById('pause-hp').textContent = Math.max(0, Math.round(100 - rs.damage)) + '%';
      this.showScreen('pause');
    },

    resumeGame: function () {
      if (this.currentScreen !== 'pause') return;
      global.AudioEngine.playConfirm();
      this.showScreen('hud');
      global.WorldEngine.resumeRace();
    },

    setDamageSegClass: function (id, val) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('warn', 'crit');
      if (val >= 55) el.classList.add('crit');
      else if (val >= 18) el.classList.add('warn');
    },

    updateHud: function (rs) {
      document.getElementById('hud-speed').textContent = Math.round(rs.speedKmh);
      document.getElementById('hud-gear').textContent = rs.gear;
      document.getElementById('hud-distance').textContent = Math.round(rs.distanceM) + ' m';
      document.getElementById('hud-rpm-val').textContent = rs.rpm;
      document.getElementById('hud-rpm-bar').style.width = Math.min(100, (rs.rpm / 8500) * 100) + '%';

      const locEl = document.getElementById('hud-location-name');
      if (locEl && rs.activeLocationName) locEl.textContent = rs.activeLocationName;

      // Countdown display (3-2-1)
      const cdEl = document.getElementById('hud-countdown');
      if (rs.countdownSec > 0) {
        cdEl.classList.remove('hidden');
        cdEl.textContent = rs.countdownSec;
        cdEl.style.color = rs.countdownSec === 1 ? '#FFB800' : '#FF2E4D';
      } else {
        cdEl.classList.add('hidden');
      }

      // Boost / Nitro gauge + full glow + active edge glow + motion blur overlay
      const nitroPct = Math.round(rs.nitro);
      const isFull = nitroPct >= 99;
      const isBoost = !!rs.isBoosting;
      document.getElementById('hud-nitro-val').textContent = nitroPct + '%';
      const nitroBar = document.getElementById('hud-nitro-bar');
      nitroBar.style.width = nitroPct + '%';
      nitroBar.classList.toggle('full', isFull || isBoost);
      document.getElementById('hud-nitro-track').classList.toggle('full', isFull || isBoost);
      const boostLbl = document.getElementById('hud-boost-label');
      boostLbl.textContent = isBoost ? 'BOOST!' : isFull ? 'READY' : 'BOOST';
      boostLbl.classList.toggle('active', isBoost || isFull);
      document.getElementById('hud-telemetry').classList.toggle('boosting', isBoost);
      document.getElementById('ctrl-nitro').classList.toggle('full', isFull && !isBoost);

      const blurOverlay = document.getElementById('speed-blur-overlay');
      const speedNorm = Math.max(0, Math.min(1, (rs.speedKmh - 135) / 180));
      const blurAlpha = isBoost ? Math.min(0.88, speedNorm * 0.72 + 0.36) : speedNorm * 0.45;
      blurOverlay.style.opacity = blurAlpha.toFixed(2);
      document.getElementById('boost-edge-glow').style.opacity = isBoost ? '0.92' : '0';

      // Damage integrity & localized 4-quadrant diagram
      const health = Math.max(0, Math.round(100 - rs.damage));
      document.getElementById('hud-damage-text').textContent = health + '%';
      const healthBar = document.getElementById('hud-health-bar');
      healthBar.style.width = health + '%';
      healthBar.className = 'bar-fill ' + (health > 55 ? 'green' : health > 25 ? 'gold' : 'red');

      if (rs.damageState) {
        this.setDamageSegClass('dmg-front', rs.damageState.front || 0);
        this.setDamageSegClass('dmg-rear', rs.damageState.rear || 0);
        this.setDamageSegClass('dmg-left', rs.damageState.left || 0);
        this.setDamageSegClass('dmg-right', rs.damageState.right || 0);
      }

      // Fuel bar & Refuel button pulse
      const fuelPct = Math.max(0, Math.min(100, Math.round(rs.fuel != null ? rs.fuel : 100)));
      document.getElementById('hud-fuel-text').textContent = fuelPct + '%';
      const fuelBar = document.getElementById('hud-fuel-bar');
      fuelBar.style.width = fuelPct + '%';
      fuelBar.className = 'bar-fill ' + (fuelPct > 40 ? 'cyan' : fuelPct > 18 ? 'gold' : 'red');
      const refuelBtn = document.getElementById('btn-hud-refuel');
      refuelBtn.classList.toggle('ready', !!rs.nearGasStation && fuelPct < 98);
      refuelBtn.classList.toggle('low', fuelPct <= 22 && !rs.nearGasStation);

      // Camera badge
      const camEl = document.getElementById('hud-cam-label');
      if (camEl) camEl.textContent = (rs.cameraMode + 1) + '/5';

      // Mode pill
      const mode = rs.activeMode;
      document.getElementById('hud-mode-label').textContent = mode.name.toUpperCase();
      const modeValEl = document.getElementById('hud-mode-value');
      if (mode.aiCount > 0) {
        modeValEl.textContent = 'POS ' + rs.aiPosition + '/' + (rs.totalRacers || 8);
      } else if (mode.targetGates > 0) {
        modeValEl.textContent =
          'GATES ' + rs.gatesCleared + '/' + mode.targetGates + ' · ' + Math.ceil(rs.timeLeftSec) + 's';
      } else if (mode.id === 'drift_challenge') {
        modeValEl.textContent = rs.driftPoints + ' PTS · ' + Math.ceil(rs.timeLeftSec) + 's';
      } else if (mode.timeLimit > 0) {
        modeValEl.textContent =
          Math.ceil(rs.timeLeftSec) + 's · ' + Math.round(rs.distanceM) + 'm';
      } else {
        const mins = Math.floor(rs.elapsedSec / 60);
        const secs = Math.floor(rs.elapsedSec % 60);
        modeValEl.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      }

      // Racing Strip (hidden in Open World Free Roam)
      const isCompetitive =
        mode.aiCount > 0 ||
        (rs.totalLaps && rs.totalLaps > 0) ||
        mode.targetDistance > 0 ||
        mode.targetGates > 0;
      const strip = document.getElementById('hud-race-strip');
      strip.classList.toggle('hidden', !isCompetitive);
      if (isCompetitive) {
        const showPos = (rs.totalRacers || 1) > 1;
        document.getElementById('hud-pos-box').classList.toggle('hidden', !showPos);
        document.getElementById('hud-position').textContent =
          rs.aiPosition + '/' + (rs.totalRacers || 8);

        const showLap = !!(rs.totalLaps && rs.totalLaps > 0);
        document.getElementById('hud-lap-box').classList.toggle('hidden', !showLap);
        document.getElementById('hud-laptime-box').classList.toggle('hidden', !showLap);
        document.getElementById('hud-bestlap-box').classList.toggle('hidden', !showLap);
        if (showLap) {
          document.getElementById('hud-lap').textContent = rs.lap + '/' + rs.totalLaps;
          document.getElementById('hud-lap-time').textContent =
            (rs.lapTimeSec || 0).toFixed(1) + 's';
          document.getElementById('hud-best-lap').textContent =
            rs.bestLapSec > 0 ? rs.bestLapSec.toFixed(1) + 's' : '--';
        }

        let prog = 0;
        if (mode.targetDistance > 0) {
          prog = Math.min(100, (rs.distanceM / mode.targetDistance) * 100);
        } else if (mode.targetGates > 0) {
          prog = Math.min(100, (rs.gatesCleared / mode.targetGates) * 100);
        }
        document.getElementById('hud-race-prog-bar').style.width = prog + '%';
      }
    },

    showToast: function (msg, color) {
      const el = document.getElementById('hud-toast');
      el.textContent = msg;
      el.style.borderColor = color || '#00E5FF';
      el.style.color = color || '#00E5FF';
      el.classList.add('visible');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.remove('visible'), 1300);
    },

    handleRaceEnd: function (summary) {
      const state = global.GameStorage.state;
      const prevClaimable = this.countClaimableMissions();

      const distReward = Math.floor(summary.distanceM * 0.14);
      const coinPickupReward = summary.coinsCollected * 20;
      const nearMissReward = summary.nearMisses * 25;
      const driftReward = Math.floor((summary.driftPoints || 0) * 0.15);
      const gateReward = (summary.gatesCleared || 0) * 35;
      const winBonus = summary.victory ? 300 : 0;
      const totalEarned = Math.round(
        (distReward + coinPickupReward + nearMissReward + driftReward + gateReward + winBonus) *
          (summary.mode.rewardMult || 1)
      );

      state.coins += totalEarned;
      state.stats.racesPlayed += 1;
      state.stats.totalDistance += summary.distanceM;
      state.stats.bestDistance = Math.max(state.stats.bestDistance, summary.distanceM);
      state.stats.bestTopSpeed = Math.max(state.stats.bestTopSpeed, summary.topSpeedKmh);
      state.stats.totalNearMisses += summary.nearMisses;
      state.stats.totalCoinsPicked += summary.coinsCollected;
      state.stats.totalGatesCleared += summary.gatesCleared || 0;
      state.stats.totalDriftPoints += summary.driftPoints || 0;
      if ((summary.mode.id === 'ai_race' || summary.mode.id === 'street_racing') && summary.aiPosition <= 3) {
        state.stats.aiPodiums += 1;
      }
      if (summary.victory && summary.mode.id === 'time_trial') {
        state.stats.timeTrialsWon += 1;
      }
      global.GameStorage.save();

      const nowClaimable = this.countClaimableMissions();
      const badge = document.getElementById('result-badge');
      badge.textContent = summary.victory ? 'RACE COMPLETE' : 'RUN ENDED';
      badge.className = 'status-pill ' + (summary.victory ? 'green' : 'gold');
      document.getElementById('result-headline').textContent = summary.headline;
      document.getElementById('res-distance').textContent = summary.distanceM + ' m';
      document.getElementById('res-speed').textContent = summary.topSpeedKmh + ' KM/H';
      document.getElementById('res-nearmiss').textContent = summary.nearMisses;
      document.getElementById('res-time').textContent = summary.elapsedSec + 's';
      document.getElementById('res-total-coins').textContent = '+' + totalEarned + ' CR';

      document
        .getElementById('res-mission-note')
        .classList.toggle('hidden', nowClaimable <= prevClaimable && nowClaimable === 0);

      this.refreshAllUi();
      this.showScreen('result');
    },

    bindHudControls: function () {
      const bindHold = (id, inputKey) => {
        const el = document.getElementById(id);
        const setOn = (e) => {
          e.preventDefault();
          global.AudioEngine.ensureContext();
          global.WorldEngine.input[inputKey] = true;
          el.classList.add('active');
        };
        const setOff = (e) => {
          e.preventDefault();
          global.WorldEngine.input[inputKey] = false;
          el.classList.remove('active');
        };
        el.addEventListener('touchstart', setOn, { passive: false });
        el.addEventListener('touchend', setOff, { passive: false });
        el.addEventListener('touchcancel', setOff, { passive: false });
        el.addEventListener('mousedown', setOn);
        el.addEventListener('mouseup', setOff);
        el.addEventListener('mouseleave', setOff);
      };

      bindHold('ctrl-left', 'left');
      bindHold('ctrl-right', 'right');
      bindHold('ctrl-gas', 'gas');
      bindHold('ctrl-brake', 'brake');
      bindHold('ctrl-handbrake', 'handbrake');
      bindHold('ctrl-nitro', 'nitro');

      const wheel = document.getElementById('touch-wheel');
      let wheelActive = false;
      const updateWheel = (clientX) => {
        const rect = wheel.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const norm = Math.max(-1, Math.min(1, (clientX - cx) / (rect.width * 0.5)));
        global.WorldEngine.input.wheelSteer = norm;
        wheel.style.transform = 'rotate(' + norm * 48 + 'deg)';
      };
      const resetWheel = () => {
        wheelActive = false;
        global.WorldEngine.input.wheelSteer = 0;
        wheel.style.transform = 'rotate(0deg)';
      };

      wheel.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          wheelActive = true;
          if (e.touches[0]) updateWheel(e.touches[0].clientX);
        },
        { passive: false }
      );
      wheel.addEventListener(
        'touchmove',
        (e) => {
          if (!wheelActive) return;
          e.preventDefault();
          if (e.touches[0]) updateWheel(e.touches[0].clientX);
        },
        { passive: false }
      );
      wheel.addEventListener('touchend', resetWheel);
      wheel.addEventListener('touchcancel', resetWheel);
    },

    bindKeyboard: function () {
      const mapKey = (code, down) => {
        if (this.currentScreen !== 'hud') return;
        const inp = global.WorldEngine.input;
        if (code === 'ArrowLeft' || code === 'KeyA') inp.left = down;
        if (code === 'ArrowRight' || code === 'KeyD') inp.right = down;
        if (code === 'ArrowUp' || code === 'KeyW') inp.gas = down;
        if (code === 'ArrowDown' || code === 'KeyS') inp.brake = down;
        if (code === 'Space') inp.handbrake = down;
        if (code === 'ShiftLeft' || code === 'KeyN') inp.nitro = down;
        if (code === 'KeyC' && down) {
          global.WorldEngine.toggleCamera();
          this.syncCameraBadge();
        }
        if (code === 'KeyH' && down) global.AudioEngine.playHorn();
        if (code === 'KeyF' && down && global.WorldEngine.triggerRefuel) {
          global.WorldEngine.triggerRefuel();
        }
        if (code === 'KeyR' && down) global.WorldEngine.resetCar();
        if (code === 'Escape' && down) this.pauseGame();
      };
      global.addEventListener('keydown', (e) => mapKey(e.code, true));
      global.addEventListener('keyup', (e) => mapKey(e.code, false));
    },
  };

  global.GameApp = GameApp;
  document.addEventListener('DOMContentLoaded', () => GameApp.init());
})(window);
