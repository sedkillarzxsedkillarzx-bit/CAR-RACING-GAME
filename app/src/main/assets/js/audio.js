(function (global) {
  'use strict';

  const RADIO_NOTES = [220, 261.63, 293.66, 329.63, 392.0, 329.63, 293.66, 261.63];
  const RACE_MUSIC_BASS = [110, 110, 130.81, 146.83, 110, 110, 98.0, 130.81];
  const RACE_MUSIC_LEAD = [440, 0, 523.25, 587.33, 659.25, 0, 523.25, 440];

  const AudioEngine = {
    ctx: null,
    sfxGain: null,
    musicGain: null,
    engineOsc1: null,
    engineOsc2: null,
    engineOsc3: null,
    engineFilter: null,
    engineGain: null,
    engineRunning: false,
    radioTimer: null,
    musicTimer: null,
    radioStep: 0,
    musicStep: 0,
    lastGear: '1',
    screechCooldown: 0,
    splashCooldown: 0,
    thunderCooldown: 0,

    ensureContext: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(function () {});
        }
        return this.ctx;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.ctx.destination);
        this.musicGain.connect(this.ctx.destination);
        this.syncSettings();
      } catch (_) {
        this.ctx = null;
      }
      return this.ctx;
    },

    syncSettings: function () {
      if (!this.ctx || !this.sfxGain || !this.musicGain || !global.GameStorage.state) return;
      const s = global.GameStorage.state.settings;
      const masterOn = s.masterAudio !== false;
      const sfxVol = masterOn ? (s.sfxVolume !== undefined ? s.sfxVolume : s.volume) : 0;
      const musVol = masterOn ? (s.musicVolume !== undefined ? s.musicVolume : 0.45) : 0;

      this.sfxGain.gain.setTargetAtTime(sfxVol, this.ctx.currentTime, 0.03);
      this.musicGain.gain.setTargetAtTime(musVol, this.ctx.currentTime, 0.05);

      if (this.engineGain) {
        const engVol = masterOn && s.engineAudio && this.engineRunning ? 0.14 : 0.0;
        this.engineGain.gain.setTargetAtTime(engVol, this.ctx.currentTime, 0.05);
      }
      if (!masterOn || !s.radioOn) {
        this.stopRadioLoop();
      }
      if (!masterOn || !s.musicOn) {
        this.stopMusicLoop();
      }
    },

    startEngine: function () {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (!this.engineOsc1) {
        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0.0;

        this.engineFilter = ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 420;

        this.engineOsc1 = ctx.createOscillator();
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc1.frequency.value = 50;

        this.engineOsc2 = ctx.createOscillator();
        this.engineOsc2.type = 'triangle';
        this.engineOsc2.frequency.value = 100;

        this.engineOsc3 = ctx.createOscillator();
        this.engineOsc3.type = 'square';
        this.engineOsc3.frequency.value = 150;

        const osc3Gain = ctx.createGain();
        osc3Gain.gain.value = 0.16;

        this.engineOsc1.connect(this.engineFilter);
        this.engineOsc2.connect(this.engineFilter);
        this.engineOsc3.connect(osc3Gain);
        osc3Gain.connect(this.engineFilter);
        this.engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.sfxGain);

        this.engineOsc1.start();
        this.engineOsc2.start();
        this.engineOsc3.start();
      }
      this.engineRunning = true;
      this.syncSettings();
      const s = global.GameStorage.state && global.GameStorage.state.settings;
      if (s && s.radioOn) this.startRadioLoop();
      if (s && s.musicOn) this.startMusicLoop(true);
    },

    updateEngine: function (rpmNormalized, nitroActive, isDrifting, gear, isBraking, isWet, isStorm, enginePitch) {
      if (!this.ctx || !this.engineRunning || !this.engineOsc1) return;
      const s = global.GameStorage.state.settings;
      if (!s.masterAudio || !s.engineAudio) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
        return;
      }

      if (gear && gear !== this.lastGear) {
        this.lastGear = gear;
        this.playTone(170, 0.08, 'triangle', 0.09, 92); // Gear shift thump
      }

      const pitchMult = enginePitch || 1.0;
      const boostPitch = nitroActive ? 38 : 0;
      const baseFreq = (44 + rpmNormalized * 128 + boostPitch) * pitchMult;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, this.ctx.currentTime, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.0, this.ctx.currentTime, 0.04);
      this.engineOsc3.frequency.setTargetAtTime(baseFreq * 2.98, this.ctx.currentTime, 0.04);
      this.engineFilter.frequency.setTargetAtTime(
        360 + rpmNormalized * 900 + (nitroActive ? 800 : 0),
        this.ctx.currentTime,
        0.05
      );

      const targetVol = 0.08 + rpmNormalized * 0.11 + (nitroActive ? 0.075 : 0);
      this.engineGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.05);

      const now = performance.now();
      if ((isDrifting || (isBraking && rpmNormalized > 0.45)) && now - this.screechCooldown > 175) {
        this.screechCooldown = now;
        this.playTone(960 + Math.random() * 140, 0.13, 'sawtooth', isDrifting ? 0.05 : 0.032, 740);
      }

      if (isWet && rpmNormalized > 0.35 && now - this.splashCooldown > 360) {
        this.splashCooldown = now;
        this.playNoiseBurst(0.09, 0.025, 1600);
      }

      if (isStorm && now - this.thunderCooldown > 9500) {
        this.thunderCooldown = now + Math.random() * 6000;
        this.playNoiseBurst(0.9, 0.18, 180);
      }
    },

    stopEngine: function () {
      this.engineRunning = false;
      this.stopRadioLoop();
      this.stopMusicLoop();
      if (this.ctx && this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    },

    startMusicLoop: function () {
      if (this.musicTimer) return;
      const s = global.GameStorage.state && global.GameStorage.state.settings;
      if (!s || !s.masterAudio || !s.musicOn) return;
      this.ensureContext();
      this.musicTimer = setInterval(() => {
        if (!this.engineRunning) return;
        const st = global.GameStorage.state && global.GameStorage.state.settings;
        if (!st || !st.masterAudio || !st.musicOn) return;
        const b = RACE_MUSIC_BASS[this.musicStep % RACE_MUSIC_BASS.length];
        const l = RACE_MUSIC_LEAD[this.musicStep % RACE_MUSIC_LEAD.length];
        this.playMusicVoice(b, 0.19, 'sawtooth', 0.075);
        if (l > 0) this.playMusicVoice(l, 0.14, 'triangle', 0.05);
        this.musicStep += 1;
      }, 220);
    },

    stopMusicLoop: function () {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    },

    startRadioLoop: function () {
      if (this.radioTimer) return;
      const s = global.GameStorage.state && global.GameStorage.state.settings;
      if (!s || !s.masterAudio || !s.radioOn) return;
      this.ensureContext();
      this.radioTimer = setInterval(() => {
        if (!this.engineRunning) return;
        const st = global.GameStorage.state && global.GameStorage.state.settings;
        if (!st || !st.masterAudio || !st.radioOn) return;
        const note = RADIO_NOTES[this.radioStep % RADIO_NOTES.length];
        this.playMusicVoice(note, 0.16, 'sine', 0.07);
        this.playMusicVoice(note * 0.5, 0.22, 'triangle', 0.05);
        this.radioStep += 1;
      }, 190);
    },

    stopRadioLoop: function () {
      if (this.radioTimer) {
        clearInterval(this.radioTimer);
        this.radioTimer = null;
      }
    },

    toggleRadio: function () {
      const s = global.GameStorage.state.settings;
      s.radioOn = !s.radioOn;
      global.GameStorage.save();
      if (s.radioOn && this.engineRunning) {
        this.startRadioLoop();
      } else {
        this.stopRadioLoop();
      }
      this.playClick();
      return s.radioOn;
    },

    playMusicVoice: function (freq, duration, type, volume) {
      if (!this.ctx || !this.musicGain) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
      } catch (_) {}
    },

    playNoiseBurst: function (duration, volume, filterFreq) {
      const s = global.GameStorage.state && global.GameStorage.state.settings;
      if (s && (!s.masterAudio || !s.sfxAudio)) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxGain) return;
      try {
        const sampleCount = Math.max(100, Math.floor(ctx.sampleRate * duration));
        const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < sampleCount; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
        }
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = filterFreq || 1200;
        const gain = ctx.createGain();
        gain.gain.value = volume || 0.1;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start();
      } catch (_) {}
    },

    playTone: function (freq, duration, type, volume, slideToFreq) {
      const s = global.GameStorage.state && global.GameStorage.state.settings;
      if (s && (!s.masterAudio || !s.sfxAudio)) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxGain) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        if (slideToFreq) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(20, slideToFreq),
            ctx.currentTime + duration
          );
        }
        gain.gain.setValueAtTime(volume || 0.16, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch (_) {}
    },

    playHorn: function () {
      this.playTone(392, 0.25, 'sawtooth', 0.16, 390);
      this.playTone(493.88, 0.25, 'sawtooth', 0.14, 491);
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.triggerHaptic === 'function') {
          global.AndroidBridge.triggerHaptic('tap');
        }
      } catch (_) {}
    },

    playRefuel: function () {
      this.playTone(340, 0.12, 'sine', 0.14, 520);
      setTimeout(() => this.playTone(540, 0.14, 'triangle', 0.14, 780), 90);
    },

    playBoostStart: function () {
      this.playNoiseBurst(0.28, 0.12, 2200);
      this.playTone(180, 0.24, 'sawtooth', 0.14, 480);
    },

    playGate: function () {
      this.playTone(660, 0.09, 'sine', 0.16, 880);
      setTimeout(() => this.playTone(990, 0.14, 'triangle', 0.15, 1320), 65);
    },

    playClick: function () {
      this.playTone(620, 0.055, 'triangle', 0.12, 420);
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.triggerHaptic === 'function') {
          global.AndroidBridge.triggerHaptic('tap');
        }
      } catch (_) {}
    },

    playConfirm: function () {
      this.playTone(520, 0.08, 'triangle', 0.15, 780);
      setTimeout(() => this.playTone(880, 0.11, 'sine', 0.14, 1080), 55);
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.triggerHaptic === 'function') {
          global.AndroidBridge.triggerHaptic('confirm');
        }
      } catch (_) {}
    },

    playCoin: function () {
      this.playTone(980, 0.07, 'sine', 0.16, 1320);
      setTimeout(() => this.playTone(1320, 0.09, 'sine', 0.14, 1560), 45);
    },

    playNearMiss: function () {
      this.playTone(320, 0.14, 'sawtooth', 0.11, 760);
    },

    playCrash: function () {
      this.playTone(130, 0.24, 'sawtooth', 0.26, 38);
      this.playTone(90, 0.28, 'square', 0.18, 28);
      this.playNoiseBurst(0.22, 0.22, 2400); // Metal + glass shatter
      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.triggerHaptic === 'function') {
          global.AndroidBridge.triggerHaptic('heavy');
        }
      } catch (_) {}
    },

    playError: function () {
      this.playTone(220, 0.14, 'sawtooth', 0.14, 150);
    },
  };

  global.AudioEngine = AudioEngine;
})(window);
