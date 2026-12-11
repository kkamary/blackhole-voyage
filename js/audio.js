(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var lowpass = null;
    var droneOscA = null;
    var droneOscB = null;
    var droneGain = null;
    var noiseGain = null;
    var noiseFilter = null;
    var enabled = false;

    function buildGraph() {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1400;
      lowpass.Q.value = 0.8;

      // 심우주 저주파 드론 (미세 디튠 듀얼 오실레이터)
      droneGain = ctx.createGain();
      droneGain.gain.value = 0.24;

      droneOscA = ctx.createOscillator();
      droneOscA.type = 'sine';
      droneOscA.frequency.value = 46;

      droneOscB = ctx.createOscillator();
      droneOscB.type = 'triangle';
      droneOscB.frequency.value = 69.2;

      var subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.value = 180;

      droneOscA.connect(subFilter);
      droneOscB.connect(subFilter);
      subFilter.connect(droneGain);
      droneGain.connect(lowpass);

      // 강착원반 플라즈마 노이즈 (2초 핑크 노이즈 버퍼)
      var sampleRate = ctx.sampleRate;
      var bufferLen = sampleRate * 2;
      var buffer = ctx.createBuffer(1, bufferLen, sampleRate);
      var data = buffer.getChannelData(0);
      var b0 = 0;
      var b1 = 0;
      var b2 = 0;
      for (var i = 0; i < bufferLen; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.02) * 1.4;
      }

      var noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      noiseSrc.loop = true;

      noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 320;
      noiseFilter.Q.value = 1.4;

      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.03;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(lowpass);

      lowpass.connect(masterGain);
      masterGain.connect(ctx.destination);

      droneOscA.start();
      droneOscB.start();
      noiseSrc.start();

      return true;
    }

    function setEnabled(nextState) {
      if (nextState) {
        if (!ctx && !buildGraph()) {
          enabled = false;
          return false;
        }
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        enabled = true;
        var now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.30, now, 0.25);
        return true;
      }

      enabled = false;
      if (ctx && masterGain) {
        var stopTime = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(stopTime);
        masterGain.gain.setTargetAtTime(0.0001, stopTime, 0.18);
      }
      return false;
    }

    function update(progress, insideHorizon) {
      if (!enabled || !ctx) return;
      var now = ctx.currentTime;

      // Stage 2~3 강착원반 구간에서 플라즈마 노이즈 고조
      var diskPresence =
        BV.physics.smoothstep(0.12, 0.30, progress) *
        (1.0 - BV.physics.smoothstep(0.62, 0.80, progress));

      // 사건의 지평선 통과 시 로우패스 컷오프 급강하 (외부 음향 차단 침잠 연출)
      var targetCutoff = insideHorizon
        ? 130 + (1.0 - progress) * 120
        : 1350 - progress * 450 + diskPresence * 320;
      lowpass.frequency.setTargetAtTime(Math.max(95, targetCutoff), now, 0.18);

      // 중력 깊이에 따른 드론 저음 하강
      var baseFreq = insideHorizon ? 36 : 48 - progress * 10;
      droneOscA.frequency.setTargetAtTime(baseFreq, now, 0.22);
      droneOscB.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.22);

      // 플라즈마 노이즈 레벨 및 공명 주파수
      var targetNoiseGain = insideHorizon ? 0.015 : 0.025 + diskPresence * 0.14;
      noiseGain.gain.setTargetAtTime(targetNoiseGain, now, 0.20);
      noiseFilter.frequency.setTargetAtTime(240 + diskPresence * 380, now, 0.20);
    }

    function playPhotonPulse(outcome) {
      if (!enabled || !ctx) return;
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';

      var startFreq = outcome === 'captured' ? 280 : outcome === 'orbit' ? 660 : 520;
      var endFreq = outcome === 'captured' ? 110 : outcome === 'orbit' ? 780 : 420;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.24);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.30);
    }

    return {
      setEnabled: setEnabled,
      isEnabled: function () {
        return enabled;
      },
      update: update,
      playPhotonPulse: playPhotonPulse
    };
  }

  BV.createAudioEngine = createAudioEngine;
})(window);
