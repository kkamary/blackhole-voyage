(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  // ───────────────────────────────────────────────────────────────
  // 오리지널 시네마틱 우주 음악 (Web Audio 실시간 합성, 외부 음원 0)
  // 화성·아르페지오 패턴은 이 프로젝트를 위해 새로 작곡한 것으로,
  // 특정 영화 OST의 멜로디·모티프·코드 시퀀스를 사용하지 않는다.
  // 조성: E 리디안 색채 (E · C#m · A · B 계열, 2마디 단위 순환)
  // ───────────────────────────────────────────────────────────────

  // 각 화음: [페달 베이스, 패드/아르페지오 구성음 5개] (MIDI 번호)
  var PROG_CALM = [
    [40, 52, 56, 59, 63, 66], // Emaj9
    [37, 49, 52, 56, 59, 66], // C#m11
    [33, 45, 49, 52, 56, 63], // Amaj7(#11)
    [35, 47, 52, 54, 56, 59]  // B6sus4
  ];

  // Stage 4 시간 지연 구간: 같은 음계 안에서 긴장도 높은 화성
  var PROG_TENSION = [
    [36, 48, 52, 55, 59, 66], // Cmaj7(#11)
    [40, 52, 55, 59, 62, 66], // Em9
    [33, 45, 48, 52, 55, 59], // Am9
    [35, 47, 51, 54, 57, 62]  // B7sus 계열
  ];

  // 16스텝(8분음표 × 2마디) 오리지널 아르페지오 순서 (구성음 인덱스)
  var ARP_PATTERN = [0, 2, 4, 6, 5, 3, 1, 3, 0, 4, 6, 5, 2, 4, 3, 1];

  var STEPS_PER_CHORD = 16;
  var LOOKAHEAD_SEC = 0.3;
  var TIMER_MS = 40;

  function mtof(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function smooth(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var horizonLP = null;
    var padBus = null;
    var padFilter = null;
    var pedalBus = null;
    var pianoBus = null;
    var fxBus = null;
    var reverbSend = null;
    var reverbReturn = null;
    var delaySend = null;
    var vibratoLFO = null;
    var vibratoDepth = null;

    var enabled = false;
    var hiddenPaused = false;
    var timer = null;
    var suspendTimer = null;
    var activeVibLinks = 0;

    var step = 0;
    var chordCounter = 0;
    var nextStepTime = 0;
    var currentChord = PROG_CALM[0];

    // update()가 갱신하는 음악 파라미터 (스케줄러가 매 스텝 참조)
    var params = {
      bpm: 66,
      arpDensity: 1,
      tension: 0,
      pedal: 0,
      silentArp: false
    };

    // ── 프로시저럴 대성당형 리버브 IR (스테레오, 약 5초 감쇠) ──
    function buildImpulse(seconds, decay) {
      var rate = ctx.sampleRate;
      var len = Math.floor(rate * seconds);
      var ir = ctx.createBuffer(2, len, rate);
      var preDelay = Math.floor(rate * 0.025);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        var lp = 0;
        for (var i = 0; i < len; i++) {
          if (i < preDelay) {
            d[i] = 0;
            continue;
          }
          var t = (i - preDelay) / (len - preDelay);
          var white = Math.random() * 2 - 1;
          // 고역이 먼저 사라지도록 간단한 1차 로우패스로 어둡게
          lp = lp + (white - lp) * (0.55 - 0.4 * t);
          d[i] = lp * Math.pow(1 - t, decay);
        }
      }
      return ir;
    }

    function makePanner(pan) {
      if (ctx.createStereoPanner) {
        var p = ctx.createStereoPanner();
        p.pan.value = pan;
        return p;
      }
      return ctx.createGain();
    }

    function buildGraph() {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        ctx = new AudioCtx();
      } catch (err) {
        ctx = null;
        return false;
      }

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      // 클리핑 방지 컴프레서
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.02;
      comp.release.value = 0.4;

      // 사건의 지평선 침잠용 마스터 로우패스
      horizonLP = ctx.createBiquadFilter();
      horizonLP.type = 'lowpass';
      horizonLP.frequency.value = 9000;
      horizonLP.Q.value = 0.5;

      // 드라이 버스들
      padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 1100;
      padFilter.Q.value = 0.6;

      padBus = ctx.createGain();
      padBus.gain.value = 0.05;
      padBus.connect(padFilter);

      pedalBus = ctx.createGain();
      pedalBus.gain.value = 0;

      var pianoFelt = ctx.createBiquadFilter();
      pianoFelt.type = 'lowpass';
      pianoFelt.frequency.value = 2600;
      pianoFelt.Q.value = 0.4;

      pianoBus = ctx.createGain();
      pianoBus.gain.value = 0.11;
      pianoBus.connect(pianoFelt);

      fxBus = ctx.createGain();
      fxBus.gain.value = 0.9;

      var dryMix = ctx.createGain();
      dryMix.gain.value = 0.62;
      padFilter.connect(dryMix);
      pedalBus.connect(dryMix);
      pianoFelt.connect(dryMix);
      fxBus.connect(dryMix);

      // 공간 리버브
      var convolver = ctx.createConvolver();
      convolver.buffer = buildImpulse(5.2, 2.4);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;
      reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.55;
      padFilter.connect(reverbSend);
      pedalBus.connect(reverbSend);
      pianoFelt.connect(reverbSend);
      fxBus.connect(reverbSend);
      reverbSend.connect(convolver);
      convolver.connect(reverbReturn);

      // 은은한 피드백 딜레이 (피아노·효과음만)
      var delay = ctx.createDelay(2.0);
      delay.delayTime.value = 0.68;
      var feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      var delayTone = ctx.createBiquadFilter();
      delayTone.type = 'lowpass';
      delayTone.frequency.value = 1800;
      delaySend = ctx.createGain();
      delaySend.gain.value = 0.18;
      pianoFelt.connect(delaySend);
      fxBus.connect(delaySend);
      delaySend.connect(delay);
      delay.connect(delayTone);
      delayTone.connect(feedback);
      feedback.connect(delay);
      delayTone.connect(reverbSend);
      delayTone.connect(dryMix);

      dryMix.connect(horizonLP);
      reverbReturn.connect(horizonLP);
      horizonLP.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 파이프오르간 패드용 공용 비브라토 (아주 느리고 얕게)
      vibratoLFO = ctx.createOscillator();
      vibratoLFO.type = 'sine';
      vibratoLFO.frequency.value = 0.22;
      vibratoDepth = ctx.createGain();
      vibratoDepth.gain.value = 3.5; // cents
      vibratoLFO.connect(vibratoDepth);
      vibratoLFO.start();

      return true;
    }

    // ── 악기: 파이프오르간 / 스트링 패드 (드로바식 배음 합성) ──
    function playPadNote(midi, t, dur, level, pan) {
      var f = mtof(midi);
      var env = ctx.createGain();
      var attack = 1.8;
      var release = 2.6;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(level, t + attack);
      env.gain.setValueAtTime(level, t + Math.max(attack, dur));
      env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack, dur) + release);

      var panner = makePanner(pan);
      env.connect(panner);
      panner.connect(padBus);

      var partials = [
        [1, 1, 'sine', -4],
        [1, 0.55, 'sine', 5],
        [2, 0.32, 'sine', 0],
        [3, 0.12, 'sine', 0],
        [4, 0.05, 'triangle', 0]
      ];
      // 화음 음표 단위 중간 비브라토 노드로 묶어 종료 시 vibratoDepth 팬아웃 누수 방지
      var vibGate = ctx.createGain();
      vibGate.gain.value = 1;
      vibratoDepth.connect(vibGate);
      activeVibLinks += 1;

      var stopAt = t + Math.max(attack, dur) + release + 0.1;
      var cleaned = false;
      function cleanupPadNote() {
        if (cleaned) return;
        cleaned = true;
        activeVibLinks = Math.max(0, activeVibLinks - 1);
        try { vibratoDepth.disconnect(vibGate); } catch (e) {}
        try { vibGate.disconnect(); } catch (e) {}
        try { env.disconnect(); } catch (e) {}
        try { panner.disconnect(); } catch (e) {}
      }

      for (var i = 0; i < partials.length; i++) {
        var o = ctx.createOscillator();
        o.type = partials[i][2];
        o.frequency.value = f * partials[i][0];
        o.detune.value = partials[i][3];
        vibGate.connect(o.detune);
        var g = ctx.createGain();
        g.gain.value = partials[i][1];
        o.connect(g);
        g.connect(env);
        if (i === 0) {
          o.onended = cleanupPadNote;
        }
        o.start(t);
        o.stop(stopAt);
      }
    }

    // 오르간 16' 페달 저음
    function playPedal(midi, t, dur) {
      var f = mtof(midi);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1, t + 1.2);
      env.gain.setValueAtTime(1, t + Math.max(1.2, dur));
      env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(1.2, dur) + 2.2);
      env.connect(pedalBus);
      var stopAt = t + Math.max(1.2, dur) + 2.3;
      [[0.5, 0.9], [1, 0.6], [1.5, 0.12]].forEach(function (p, idx) {
        var o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * p[0];
        var g = ctx.createGain();
        g.gain.value = p[1];
        o.connect(g);
        g.connect(env);
        if (idx === 0) {
          o.onended = function () {
            try { env.disconnect(); } catch (e) {}
          };
        }
        o.start(t);
        o.stop(stopAt);
      });
    }

    // ── 악기: 펠트 피아노 / 벨 (부드러운 어택 + 지수 감쇠) ──
    function playPiano(midi, t, velocity, pan, out) {
      var f = mtof(midi);
      var env = ctx.createGain();
      var decay = 2.2 + (72 - midi) * 0.04;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(velocity, t + 0.014);
      env.gain.exponentialRampToValueAtTime(velocity * 0.35, t + 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(1.2, decay));
      var panner = makePanner(pan);
      env.connect(panner);
      panner.connect(out || pianoBus);

      var stopAt = t + Math.max(1.2, decay) + 0.05;
      var partials = [
        [1, 1, 'triangle'],
        [2, 0.22, 'sine'],
        [3.01, 0.07, 'sine'],
        [4.02, 0.035, 'sine']
      ];
      for (var i = 0; i < partials.length; i++) {
        var o = ctx.createOscillator();
        o.type = partials[i][2];
        o.frequency.value = f * partials[i][0];
        var g = ctx.createGain();
        g.gain.value = partials[i][1];
        o.connect(g);
        g.connect(env);
        if (i === 0) {
          o.onended = function () {
            try { env.disconnect(); } catch (e) {}
            try { panner.disconnect(); } catch (e) {}
          };
        }
        o.start(t);
        o.stop(stopAt);
      }
    }

    // ── 스케줄러 ──
    function stepDuration() {
      return 60 / params.bpm / 2;
    }

    function chordTones(chord) {
      var upper = chord.slice(1).map(function (m) {
        return m + 12;
      });
      return upper.concat([upper[0] + 12, upper[2] + 12]);
    }

    function scheduleStep(s, t) {
      var inChord = s % STEPS_PER_CHORD;
      if (inChord === 0) {
        var prog = params.tension > 0.5 ? PROG_TENSION : PROG_CALM;
        currentChord = prog[chordCounter % prog.length];
        chordCounter++;
        var chordDur = STEPS_PER_CHORD * stepDuration();
        for (var i = 1; i < currentChord.length; i++) {
          var pan = ((i - 1) / (currentChord.length - 2)) * 1.2 - 0.6;
          playPadNote(currentChord[i], t, chordDur, 0.16, pan);
        }
        if (params.pedal > 0.02) playPedal(currentChord[0], t, chordDur);
      }

      if (params.silentArp) return;
      var tones = chordTones(currentChord);
      var idx = ARP_PATTERN[inChord];
      var downbeat = inChord % 4 === 0;
      if (!downbeat && Math.random() > params.arpDensity) return;
      var vel = (downbeat ? 0.85 : 0.6) + Math.random() * 0.12;
      var panArp = Math.sin(s * 0.7) * 0.35;
      // 미세한 타이밍 휴머나이즈
      playPiano(tones[idx], t + Math.random() * 0.012, vel, panArp);
    }

    function pump() {
      if (!ctx || !enabled || hiddenPaused) return;
      var horizon = ctx.currentTime + LOOKAHEAD_SEC;
      if (nextStepTime < ctx.currentTime) nextStepTime = ctx.currentTime + 0.05;
      while (nextStepTime < horizon) {
        scheduleStep(step, nextStepTime);
        nextStepTime += stepDuration();
        step++;
      }
    }

    function startScheduler() {
      if (timer) return;
      nextStepTime = ctx.currentTime + 0.08;
      step = 0;
      timer = global.setInterval(pump, TIMER_MS);
      pump();
    }

    function stopScheduler() {
      if (timer) {
        global.clearInterval(timer);
        timer = null;
      }
    }

    function clearSuspendTimer() {
      if (suspendTimer) {
        global.clearTimeout(suspendTimer);
        suspendTimer = null;
      }
    }

    // ── 공개 API ──
    function setEnabled(nextState) {
      if (nextState) {
        if (!ctx && !buildGraph()) {
          enabled = false;
          return false;
        }
        clearSuspendTimer();
        enabled = true;
        var resumed = ctx.state === 'suspended' && !hiddenPaused ? ctx.resume() : null;
        var now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.setTargetAtTime(0.42, now, 0.6);
        var maybeStart = function () {
          if (enabled && !hiddenPaused) startScheduler();
        };
        if (resumed && resumed.then) {
          resumed.then(maybeStart, maybeStart);
        } else {
          maybeStart();
        }
        return true;
      }

      enabled = false;
      clearSuspendTimer();
      if (ctx && masterGain) {
        var stopTime = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(stopTime);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), stopTime);
        masterGain.gain.setTargetAtTime(0.0001, stopTime, 0.25);
        stopScheduler();
        // 페이드아웃 후 오디오 장치 해제 (CPU 절약, 재활성·탭전환과 경합 방지)
        suspendTimer = global.setTimeout(function () {
          suspendTimer = null;
          if (!enabled && !hiddenPaused && ctx && ctx.state === 'running') ctx.suspend();
        }, 1600);
      }
      return false;
    }

    // 탭 비활성화 시 일시정지 / 복귀 시 재개 (app.js 단일 visibilitychange에서 호출)
    function setPaused(paused) {
      hiddenPaused = !!paused;
      if (!ctx) return;
      if (hiddenPaused) {
        clearSuspendTimer();
        stopScheduler();
        if (ctx.state === 'running') ctx.suspend();
      } else if (enabled) {
        clearSuspendTimer();
        var r = ctx.resume();
        var restart = function () {
          if (!enabled || hiddenPaused) return;
          startScheduler();
        };
        if (r && r.then) r.then(restart, restart);
        else restart();
      }
    }

    // progress 0~1, 지평선 내부 여부, 구간 인덱스(0~5), 시간 지연 배율, 특이점 완주 여부
    function update(progress, insideHorizon, stageIndex, dilation, singularity) {
      if (!enabled || !ctx) return;
      var now = ctx.currentTime;
      var stage = typeof stageIndex === 'number' ? stageIndex : Math.floor(progress * 6);
      var dil = typeof dilation === 'number' && isFinite(dilation) ? dilation : 1;

      // Stage 2~3: 오르간이 열리며 고조
      var swell = smooth(0.1, 0.42, progress);
      // Stage 4: 시간 지연에 맞춰 템포 감속 + 긴장 화성
      var tension = stage === 3 ? 1 : stage >= 4 ? 0.7 : 0;
      var slow = clamp((dil - 1) * 0.35, 0, 0.45);

      params.tension = tension;
      params.bpm = insideHorizon ? 40 : Math.max(46, 66 * (1 - slow) + (stage === 3 ? -6 : 0));
      params.pedal = swell;
      params.arpDensity = insideHorizon ? 0.35 : stage === 3 ? 0.7 : 1;
      params.silentArp = !!singularity;

      padBus.gain.setTargetAtTime(0.05 + swell * 0.09 + (insideHorizon ? 0.03 : 0), now, 0.8);
      padFilter.frequency.setTargetAtTime(900 + swell * 1700, now, 0.8);
      pedalBus.gain.setTargetAtTime(swell * 0.11, now, 0.9);
      pianoBus.gain.setTargetAtTime(insideHorizon ? 0.07 : 0.11 - swell * 0.02, now, 0.6);

      // Stage 5~6: 지평선 돌파 시 먹먹하게 침잠, 특이점에서 긴 잔향 여운
      var cutoff = insideHorizon ? 320 + (1 - progress) * 900 : 9000 - smooth(0.55, 0.8, progress) * 4500;
      if (singularity) cutoff = 420;
      horizonLP.frequency.setTargetAtTime(cutoff, now, insideHorizon ? 0.9 : 0.5);
      reverbReturn.gain.setTargetAtTime(insideHorizon || singularity ? 0.95 : 0.55 + swell * 0.15, now, 1.0);
      delaySend.gain.setTargetAtTime(insideHorizon ? 0.3 : 0.18, now, 0.8);
    }

    // Stage 3 광자 효과음: 곡의 음계(E 리디안)에 맞춘 하모닉 벨
    function playPhotonPulse(outcome) {
      if (!enabled || !ctx || hiddenPaused) return;
      var t = ctx.currentTime + 0.01;
      var root = currentChord[1] + 24;
      var notes;
      if (outcome === 'captured') {
        notes = [root, root - 5, root - 12]; // 아래로 가라앉는 하강 음형
      } else if (outcome === 'orbit') {
        notes = [root + 4, root + 7, root + 4, root + 7]; // 감도는 트레몰로
      } else {
        notes = [root, root + 7, root + 14]; // 위로 벗어나는 상승 음형
      }
      for (var i = 0; i < notes.length; i++) {
        playPiano(notes[i], t + i * 0.09, 0.45 - i * 0.06, (i % 2 ? 0.3 : -0.3), fxBus);
      }
    }

    return {
      setEnabled: setEnabled,
      setPaused: setPaused,
      isEnabled: function () {
        return enabled;
      },
      update: update,
      playPhotonPulse: playPhotonPulse,
      getDiagnostics: function () {
        return {
          state: ctx ? ctx.state : 'none',
          enabled: enabled,
          paused: hiddenPaused,
          scheduling: !!timer,
          bpm: Math.round(params.bpm),
          tension: params.tension,
          step: step,
          chord: chordCounter,
          activeVibLinks: activeVibLinks
        };
      }
    };
  }

  BV.createAudioEngine = createAudioEngine;
})(window);
