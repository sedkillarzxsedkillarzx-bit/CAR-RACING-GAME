(function (global) {
  'use strict';

  const STORAGE_KEY = 'real_car_racing_v2_save';
  const LEGACY_KEY = 'real_car_racing_save_v1';

  function createEmptyDamage() {
    return {
      front: 0,
      rear: 0,
      left: 0,
      right: 0,
      wheels: 0,
      engine: 0,
      total: 0,
    };
  }

  function createDefaultCarConfig(car) {
    const defaultPaint =
      global.GameData.PAINTS.find((p) => p.hex.toLowerCase() === car.defaultPaint.toLowerCase()) ||
      global.GameData.PAINTS[0];
    return {
      paintId: defaultPaint.id,
      rimId: 'rim_stock',
      tireId: 'tire_street',
      spoilerId: 'spoiler_none',
      neonId: 'neon_none',
      tintId: 'tint_clear',
      decalId: 'decal_none',
      headlightId: 'hl_white',
    };
  }

  function createDefaultState() {
    const configs = {};
    const carDamage = {};
    global.GameData.CARS.forEach((car) => {
      configs[car.id] = createDefaultCarConfig(car);
      carDamage[car.id] = createEmptyDamage();
    });

    return {
      version: 2,
      playerName: 'APEX DRIVER',
      coins: 1500,
      selectedCarId: 'apex_gt',
      selectedModeId: 'free_drive',
      selectedLocationId: 'mountain_valley',
      unlockedCars: ['apex_gt'],
      unlockedMaps: ['mountain_valley', 'modern_city', 'green_forest'],
      ownedParts: {
        paint: ['cyan_pulse', 'crimson_fury'],
        rim: ['rim_stock'],
        tire: ['tire_street'],
        spoiler: ['spoiler_none'],
        neon: ['neon_none'],
        tint: ['tint_clear'],
        decal: ['decal_none'],
        headlight: ['hl_white'],
      },
      carConfigs: configs,
      carDamage: carDamage,
      fuel: 100,
      stats: {
        racesPlayed: 0,
        totalDistance: 0,
        bestDistance: 0,
        bestTopSpeed: 0,
        bestLapSec: 0,
        totalNearMisses: 0,
        totalCoinsPicked: 0,
        totalGatesCleared: 0,
        totalDriftPoints: 0,
        aiPodiums: 0,
        partsBought: 0,
        timeTrialsWon: 0,
        refuelsDone: 0,
      },
      claimedMissions: [],
      settings: {
        graphics: 'high', // low | medium | high
        fps: 60, // 30 | 60
        weather: 'clear', // clear | cloudy | rain | storm | fog
        timeOfDay: 'day', // dawn | day | golden | sunset | cloudy | night
        traffic: 'medium', // off | low | medium | high
        masterAudio: true,
        engineAudio: true,
        sfxAudio: true,
        musicOn: true,
        radioOn: false,
        volume: 0.78, // legacy master
        musicVolume: 0.45,
        sfxVolume: 0.80,
        controls: 'buttons', // buttons | wheel
        touchSensitivity: 1.0, // 0.6 .. 1.5
        rotationMode: 'auto', // auto | landscape | reverse_landscape
        cameraMode: 0, // 0..4
      },
    };
  }

  function mergeDeep(defaults, saved) {
    if (!saved || typeof saved !== 'object') return defaults;
    const out = Object.assign({}, defaults);
    Object.keys(saved).forEach((key) => {
      if (
        saved[key] &&
        typeof saved[key] === 'object' &&
        !Array.isArray(saved[key]) &&
        defaults[key] &&
        typeof defaults[key] === 'object' &&
        !Array.isArray(defaults[key])
      ) {
        out[key] = mergeDeep(defaults[key], saved[key]);
      } else if (saved[key] !== undefined) {
        out[key] = saved[key];
      }
    });
    return out;
  }

  const GameStorage = {
    state: null,

    load: function () {
      const defaults = createDefaultState();
      let raw = '';
      try {
        raw = global.localStorage.getItem(STORAGE_KEY) || '';
      } catch (_) {}

      if (!raw) {
        try {
          if (global.AndroidBridge && typeof global.AndroidBridge.loadProgress === 'function') {
            raw = global.AndroidBridge.loadProgress() || '';
          }
        } catch (_) {}
      }

      if (!raw) {
        try {
          raw = global.localStorage.getItem(LEGACY_KEY) || '';
        } catch (_) {}
      }

      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          this.state = mergeDeep(defaults, parsed);
          this.state.version = 2;
        } catch (_) {
          this.state = defaults;
        }
      } else {
        this.state = defaults;
      }

      if (!global.GameData.CARS.some((c) => c.id === this.state.selectedCarId)) {
        this.state.selectedCarId = 'apex_gt';
      }
      if (!global.GameData.MODES.some((m) => m.id === this.state.selectedModeId)) {
        this.state.selectedModeId = 'free_drive';
      }
      if (!global.GameData.LOCATIONS.some((l) => l.id === this.state.selectedLocationId)) {
        this.state.selectedLocationId = 'mountain_valley';
      }
      if (!Array.isArray(this.state.unlockedMaps) || this.state.unlockedMaps.length === 0) {
        this.state.unlockedMaps = ['mountain_valley', 'modern_city', 'green_forest'];
      }
      if (!this.state.ownedParts.headlight) {
        this.state.ownedParts.headlight = ['hl_white'];
      }
      if (typeof this.state.fuel !== 'number' || isNaN(this.state.fuel)) {
        this.state.fuel = 100;
      }

      this.save();
      return this.state;
    },

    save: function () {
      if (!this.state) return;
      try {
        const json = JSON.stringify(this.state);
        try {
          global.localStorage.setItem(STORAGE_KEY, json);
        } catch (_) {}
        if (global.AndroidBridge && typeof global.AndroidBridge.saveProgress === 'function') {
          global.AndroidBridge.saveProgress(json);
        }
      } catch (_) {}
    },

    reset: function () {
      this.state = createDefaultState();
      try {
        global.localStorage.removeItem(STORAGE_KEY);
        global.localStorage.removeItem(LEGACY_KEY);
      } catch (_) {}
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.clearProgress === 'function') {
          global.AndroidBridge.clearProgress();
        }
      } catch (_) {}
      this.save();
      return this.state;
    },

    getCarConfig: function (carId) {
      const id = carId || this.state.selectedCarId;
      if (!this.state.carConfigs[id]) {
        this.state.carConfigs[id] = createDefaultCarConfig(global.GameData.getCarById(id));
      }
      return this.state.carConfigs[id];
    },

    getCarDamage: function (carId) {
      const id = carId || this.state.selectedCarId;
      if (!this.state.carDamage[id]) {
        this.state.carDamage[id] = createEmptyDamage();
      }
      return this.state.carDamage[id];
    },

    repairCar: function (carId, cost) {
      const id = carId || this.state.selectedCarId;
      if (this.state.coins < cost) return false;
      this.state.coins -= cost;
      this.state.carDamage[id] = createEmptyDamage();
      this.save();
      return true;
    },

    getRepairCost: function (carId) {
      const dmg = this.getCarDamage(carId);
      if (dmg.total <= 1) return 0;
      return Math.max(25, Math.round(dmg.total * 2.2));
    },

    isPartOwned: function (categoryKey, partId) {
      const list = this.state.ownedParts[categoryKey] || [];
      return list.includes(partId);
    },

    unlockPart: function (categoryKey, partId, price) {
      if (this.isPartOwned(categoryKey, partId)) return true;
      if (this.state.coins < price) return false;
      this.state.coins -= price;
      if (!this.state.ownedParts[categoryKey]) this.state.ownedParts[categoryKey] = [];
      this.state.ownedParts[categoryKey].push(partId);
      if (price > 0) {
        this.state.stats.partsBought += 1;
      }
      this.save();
      return true;
    },

    isMapUnlocked: function (mapId) {
      const loc = global.GameData.getLocationById(mapId);
      if (loc && loc.price <= 0) return true;
      if (!this.state || !Array.isArray(this.state.unlockedMaps)) return false;
      return this.state.unlockedMaps.includes(mapId);
    },

    unlockMap: function (mapId, price) {
      if (this.isMapUnlocked(mapId)) return true;
      if (this.state.coins < price) return false;
      this.state.coins -= price;
      if (!Array.isArray(this.state.unlockedMaps)) this.state.unlockedMaps = [];
      this.state.unlockedMaps.push(mapId);
      this.save();
      return true;
    },

    createEmptyDamage: createEmptyDamage,
  };

  global.GameStorage = GameStorage;
})(window);
