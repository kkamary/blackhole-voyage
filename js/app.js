(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  function init() {
    var physics = BV.physics;
    var stages = BV.stages;

    var glCanvas = document.getElementById('gl-canvas');
    var photonCanvas = document.getElementById('photon-canvas');
    var horizonFlash = document.getElementById('horizon-flash');

    var topbar = document.getElementById('topbar');
    var brandLink = document.getElementById('brand-link');
    var heroOverlay = document.getElementById('hero-overlay');
    var startBtn = document.getElementById('start-voyage');

    var toggleSoundBtn = document.getElementById('toggle-sound');
    var toggleNotesBtn = document.getElementById('toggle-notes');
    var toggleMotionBtn = document.getElementById('toggle-motion');
    var toggleHudBtn = document.getElementById('toggle-hud');

    var hudRadius = document.getElementById('hud-radius');
    var hudDistanceSub = document.getElementById('hud-distance-sub');
    var hudVelocity = document.getElementById('hud-velocity');
    var hudVelocitySub = document.getElementById('hud-velocity-sub');
    var hudDilation = document.getElementById('hud-dilation');
    var hudDilationSub = document.getElementById('hud-dilation-sub');
    var hudShipTime = document.getElementById('hud-ship-time');
    var hudEarthTime = document.getElementById('hud-earth-time');

    var fieldNotes = document.getElementById('field-notes');
    var fieldNotesBody = document.getElementById('field-notes-body');
    var mobileNotesToggle = document.getElementById('mobile-notes-toggle');
    var stageTitle = document.getElementById('stage-title');
    var stageDesc1 = document.getElementById('stage-desc-1');
    var stageDesc2 = document.getElementById('stage-desc-2');
    var stageFormula = document.getElementById('stage-formula');
    var photonStatus = document.getElementById('photon-status');

    var stageRailList = document.getElementById('stage-rail-list');
    var stageAnnouncer = document.getElementById('stage-announcer');

    var singularityOverlay = document.getElementById('singularity-overlay');
    var summaryShipTime = document.getElementById('summary-ship-time');
    var summaryEarthTime = document.getElementById('summary-earth-time');
    var summaryMaxDilation = document.getElementById('summary-max-dilation');
    var returnOrbitBtn = document.getElementById('return-orbit');

    var reducedMediaQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : { matches: false };

    var state = {
      targetProgress: 0,
      progress: 0,
      stageIndex: -1,
      rRs: 50,
      insideHorizon: false,
      wasInsideHorizon: false,
      targetMouseX: 0,
      targetMouseY: 0,
      mouseX: 0,
      mouseY: 0,
      // 클릭·터치 조향: 우주선은 고정, 카메라 시점(배경)이 클릭 방향으로 돈다
      targetSteerX: 0,
      targetSteerY: 0,
      steerX: 0,
      steerY: 0,
      time: 0,
      shipSeconds: 0,
      earthSeconds: 0,
      maxDilation: 1.01,
      voyageStarted: false,
      returningToOrbit: false,
      notesVisible: true,
      hudVisible: true,
      reducedMotion: Boolean(reducedMediaQuery.matches),
      singularityVisible: false,
      paused: false
    };

    var audio = BV.createAudioEngine();

    function handlePhotonOutcome(photon) {
      if (!photonStatus) return;
      var ratioText = photon.impactRatio.toFixed(2);
      var msgHtml = '';
      if (photon.outcome === 'captured') {
        msgHtml = '광자 포획 (b ≈ ' + ratioText + ' r<sub>s</sub>): 사건의 지평선 안으로 흡수되었습니다.';
      } else if (photon.outcome === 'orbit') {
        msgHtml = '광자구 근접 공전 (b ≈ ' + ratioText + ' r<sub>s</sub>): 빛이 블랙홀 둘레를 강하게 휘감았습니다.';
      } else {
        msgHtml = '중력 굴절 탈출 (b ≈ ' + ratioText + ' r<sub>s</sub>): 경로가 크게 휘어진 뒤 우주로 벗어났습니다.';
      }
      photonStatus.innerHTML = msgHtml;
      audio.playPhotonPulse(photon.outcome);
    }

    var renderer = BV.createRenderer(glCanvas, photonCanvas, handlePhotonOutcome);
    var ship = BV.createShip ? BV.createShip(document.getElementById('ship-layer')) : null;

    // 우측 Stage Rail 동적 구성
    var railButtons = [];
    function buildStageRail() {
      stageRailList.innerHTML = '';
      for (var i = 0; i < stages.length; i++) {
        (function (idx) {
          var st = stages[idx];
          var li = document.createElement('li');
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'stage-rail-btn';
          btn.setAttribute('aria-label', st.title + ' 구간으로 이동');

          var label = document.createElement('span');
          label.className = 'stage-rail-label';
          label.textContent = st.title;

          var mark = document.createElement('span');
          mark.className = 'stage-rail-mark';
          mark.setAttribute('aria-hidden', 'true');

          btn.appendChild(label);
          btn.appendChild(mark);
          btn.addEventListener('click', function () {
            scrollToStage(idx);
          });

          li.appendChild(btn);
          stageRailList.appendChild(li);
          railButtons.push(btn);
        })(i);
      }
    }

    function getMaxScroll() {
      var doc = document.documentElement;
      return Math.max(1, doc.scrollHeight - window.innerHeight);
    }

    function readScrollProgress() {
      var y = window.scrollY || window.pageYOffset || 0;
      return physics.clamp(y / getMaxScroll(), 0, 1);
    }

    function scrollToProgress(targetP) {
      var clamped = physics.clamp(targetP, 0, 1);
      var y = clamped * getMaxScroll();
      window.scrollTo({
        top: y,
        behavior: state.reducedMotion ? 'auto' : 'smooth'
      });
    }

    function scrollToStage(index) {
      var idx = physics.clamp(index, 0, stages.length - 1);
      var anchor = stages[idx].anchorProgress;
      // Stage 1 버튼 클릭 시 오프닝으로 복귀, 그 외에는 항해 활성 상태로 진입
      if (idx > 0) {
        activateVoyage();
      }
      scrollToProgress(anchor);
    }

    function activateVoyage() {
      state.returningToOrbit = false;
      if (!state.voyageStarted) {
        state.voyageStarted = true;
        document.body.classList.add('voyage-active');
      }
    }

    function setSwitchState(btn, checked) {
      btn.setAttribute('aria-checked', checked ? 'true' : 'false');
    }

    function syncMotionSwitch() {
      setSwitchState(toggleMotionBtn, state.reducedMotion);
    }

    function triggerHorizonFlash() {
      if (!horizonFlash || state.reducedMotion) return;
      horizonFlash.style.opacity = '0.78';
      window.setTimeout(function () {
        horizonFlash.style.opacity = '0';
      }, 220);
    }

    function applyStageContent(idx, announce) {
      var stage = stages[idx];
      if (!stage) return;

      fieldNotesBody.classList.add('is-swapping');
      window.setTimeout(function () {
        stageTitle.textContent = stage.title;
        stageDesc1.innerHTML = stage.description1;
        stageDesc2.innerHTML = stage.description2;
        stageFormula.innerHTML = stage.formulaHtml;

        if (stage.photonHint) {
          photonStatus.hidden = false;
          photonStatus.textContent = stage.photonHint;
        } else {
          photonStatus.hidden = true;
        }

        fieldNotesBody.classList.remove('is-swapping');
      }, state.reducedMotion ? 0 : 90);

      for (var i = 0; i < railButtons.length; i++) {
        if (i === idx) {
          railButtons[i].setAttribute('aria-current', 'step');
        } else {
          railButtons[i].removeAttribute('aria-current');
        }
      }

      document.body.classList.toggle('photon-interactive', idx === 2);

      if (announce && stageAnnouncer) {
        stageAnnouncer.textContent = stage.title + ' 구간에 진입했습니다. ' + stage.statusLabel;
      }
    }

    function updateTelemetryUI(telemetry) {
      var stage = stages[telemetry.stageIndex];

      // 중심 거리
      if (telemetry.rRs <= 0.01) {
        hudRadius.innerHTML = '0.00 r<sub>s</sub>';
      } else {
        hudRadius.innerHTML = telemetry.rRs.toFixed(2) + ' r<sub>s</sub>';
      }
      hudDistanceSub.textContent = physics.formatDistanceKm(telemetry.distanceKm);

      // 탈출 속도
      var velParent = hudVelocity.parentElement;
      velParent.classList.remove('is-warning', 'is-danger');
      if (telemetry.insideHorizon) {
        hudVelocity.textContent = '≥ 1.000 c';
        hudVelocitySub.textContent = '탈출 불가';
        velParent.classList.add('is-danger');
      } else {
        hudVelocity.textContent = telemetry.escapeVelocityC.toFixed(3) + ' c';
        hudVelocitySub.textContent = stage ? stage.statusLabel : '';
        if (telemetry.escapeVelocityC >= 0.75) {
          velParent.classList.add('is-warning');
        }
      }

      // 시간 지연 배율
      var dilParent = hudDilation.parentElement;
      dilParent.classList.remove('is-warning', 'is-danger', 'is-blueshift');
      hudDilation.textContent = physics.formatDilation(telemetry.dilation, telemetry.insideHorizon);
      if (telemetry.insideHorizon) {
        hudDilationSub.textContent = '외부 동기화 단절';
        dilParent.classList.add('is-danger');
      } else if (telemetry.dilation >= 2.0) {
        hudDilationSub.textContent = '중력 시간 지연 증폭';
        dilParent.classList.add('is-blueshift');
      } else {
        hudDilationSub.textContent = '지구 대비 비율';
      }

      // 듀얼 시계
      hudShipTime.textContent = physics.formatShipClock(state.shipSeconds);
      hudEarthTime.textContent = telemetry.insideHorizon
        ? physics.formatEarthClock(state.earthSeconds) + ' (단절)'
        : physics.formatEarthClock(state.earthSeconds);
    }

    function updateSingularityOverlay(progress) {
      var shouldShow = progress >= 0.968;
      if (shouldShow === state.singularityVisible) return;
      state.singularityVisible = shouldShow;

      if (shouldShow) {
        summaryShipTime.textContent = physics.formatShipClock(state.shipSeconds);
        summaryEarthTime.textContent = physics.formatEarthClock(state.earthSeconds);
        summaryMaxDilation.textContent = physics.formatDilation(state.maxDilation, false);
        singularityOverlay.hidden = false;
        window.requestAnimationFrame(function () {
          singularityOverlay.classList.add('is-visible');
        });
      } else {
        singularityOverlay.classList.remove('is-visible');
        window.setTimeout(function () {
          if (!state.singularityVisible) {
            singularityOverlay.hidden = true;
          }
        }, 240);
      }
    }

    // 이벤트 바인딩
    startBtn.addEventListener('click', function () {
      activateVoyage();
      scrollToProgress(0.20);
    });

    brandLink.addEventListener('click', function (e) {
      e.preventDefault();
      scrollToProgress(0);
    });

    returnOrbitBtn.addEventListener('click', function () {
      state.returningToOrbit = readScrollProgress() > 0.005;
      state.voyageStarted = false;
      state.shipSeconds = 0;
      state.earthSeconds = 0;
      state.maxDilation = 1.01;
      state.wasInsideHorizon = false;
      document.body.classList.remove('voyage-active');
      renderer.clearPhotons();
      state.targetSteerX = 0;
      state.targetSteerY = 0;
      scrollToProgress(0);
    });

    toggleSoundBtn.addEventListener('click', function () {
      var next = !audio.isEnabled();
      var actual = audio.setEnabled(next);
      setSwitchState(toggleSoundBtn, actual);
    });

    toggleNotesBtn.addEventListener('click', function () {
      state.notesVisible = !state.notesVisible;
      document.body.classList.toggle('notes-hidden', !state.notesVisible);
      setSwitchState(toggleNotesBtn, state.notesVisible);
    });

    toggleMotionBtn.addEventListener('click', function () {
      state.reducedMotion = !state.reducedMotion;
      syncMotionSwitch();
    });

    toggleHudBtn.addEventListener('click', function () {
      state.hudVisible = !state.hudVisible;
      document.body.classList.toggle('hud-hidden', !state.hudVisible);
      setSwitchState(toggleHudBtn, state.hudVisible);
    });

    mobileNotesToggle.addEventListener('click', function () {
      var expanded = fieldNotes.classList.toggle('is-expanded');
      mobileNotesToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      mobileNotesToggle.textContent = expanded ? '접기' : '펼치기';
    });

    // 스크롤 추적
    function syncScrollOverlayClasses(p) {
      var heroVisible = p <= 0.045;
      topbar.classList.toggle('is-scrolled', p > 0.02);
      heroOverlay.classList.toggle('is-hidden', !heroVisible);
      document.body.classList.toggle('hero-visible', heroVisible);
    }

    window.addEventListener(
      'scroll',
      function () {
        state.targetProgress = readScrollProgress();
        if (state.returningToOrbit) {
          if (state.targetProgress <= 0.005) {
            state.returningToOrbit = false;
          }
        } else if (state.targetProgress > 0.025) {
          activateVoyage();
        }
        syncScrollOverlayClasses(state.targetProgress);
      },
      { passive: true }
    );

    // 마우스 및 터치 기울기 + Stage 3 광자 발사
    var dragStart = null;

    function isInteractiveUI(target) {
      return Boolean(
        target.closest &&
          target.closest('header, aside, nav, button, a, .hero-content, .singularity-content')
      );
    }

    window.addEventListener(
      'pointermove',
      function (e) {
        var vw = window.innerWidth || 1;
        var vh = window.innerHeight || 1;
        state.targetMouseX = (e.clientX / vw) * 2 - 1;
        state.targetMouseY = -((e.clientY / vh) * 2 - 1);
      },
      { passive: true }
    );

    window.addEventListener('pointerdown', function (e) {
      if (state.stageIndex !== 2) return;
      if (isInteractiveUI(e.target)) return;
      dragStart = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointerup', function (e) {
      if (!dragStart) return;
      if (state.stageIndex === 2 && !isInteractiveUI(e.target)) {
        renderer.spawnPhoton(dragStart.x, dragStart.y, e.clientX, e.clientY);
      }
      dragStart = null;
    });

    // 빈 우주 공간 짧은 클릭·탭 → 카메라 시점을 그 방향으로 조향 (우주선은 중앙 하단 고정)
    // 12px 이상 드래그·스크롤 스와이프는 제외, Stage 3에서는 클릭이 광자 발사 전용
    var tapStart = null;

    window.addEventListener('pointerdown', function (e) {
      if ((e.button !== undefined && e.button > 0) || isInteractiveUI(e.target)) {
        tapStart = null;
        return;
      }
      tapStart = { x: e.clientX, y: e.clientY, scrollY: window.scrollY || window.pageYOffset || 0 };
    });

    window.addEventListener('pointerup', function (e) {
      var start = tapStart;
      tapStart = null;
      if (!start || isInteractiveUI(e.target)) return;
      if (!state.voyageStarted || state.singularityVisible || state.stageIndex === 2) return;
      if (document.body.classList.contains('hero-visible')) return;
      var moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      var scrolled = Math.abs((window.scrollY || window.pageYOffset || 0) - start.scrollY);
      if (moved >= 12 || scrolled >= 4) return;
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var gain = state.reducedMotion ? 0.45 : 0.8;
      var ox = (e.clientX / vw) * 2 - 1;
      var oy = -((e.clientY / vh) * 2 - 1);
      state.targetSteerX = Math.max(-1, Math.min(1, state.targetSteerX + ox * gain));
      state.targetSteerY = Math.max(-1, Math.min(1, state.targetSteerY + oy * gain));
    });

    window.addEventListener('pointercancel', function () {
      dragStart = null;
      tapStart = null;
    });

    // 키보드 전체 접근성 단축키
    window.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      if (e.key >= '1' && e.key <= '6') {
        e.preventDefault();
        scrollToStage(parseInt(e.key, 10) - 1);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        activateVoyage();
        scrollToProgress(state.targetProgress + 0.09);
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToProgress(state.targetProgress - 0.09);
        return;
      }

      var lower = e.key.toLowerCase();
      if (lower === 'm') {
        toggleSoundBtn.click();
      } else if (lower === 'i') {
        toggleNotesBtn.click();
      } else if (lower === 'h') {
        toggleHudBtn.click();
      } else if (lower === 'r') {
        toggleMotionBtn.click();
      }
    });

    window.addEventListener('resize', function () {
      renderer.resize();
    });

    if (reducedMediaQuery.addEventListener) {
      reducedMediaQuery.addEventListener('change', function (e) {
        state.reducedMotion = e.matches;
        syncMotionSwitch();
      });
    }

    // 탭 비활성화 시 렌더링 루프 자동 정지
    var rafId = null;
    var lastFrameMs = 0;

    function tick(nowMs) {
      if (state.paused) return;

      if (lastFrameMs === 0) lastFrameMs = nowMs;
      var dt = Math.min((nowMs - lastFrameMs) / 1000, 0.08);
      lastFrameMs = nowMs;

      state.time += dt;

      var lerpRate = state.reducedMotion ? 1.0 : Math.min(1, dt * 7.5);
      state.progress = physics.lerp(state.progress, state.targetProgress, lerpRate);
      state.mouseX = physics.lerp(state.mouseX, state.targetMouseX, state.reducedMotion ? 0.2 : Math.min(1, dt * 6));
      state.mouseY = physics.lerp(state.mouseY, state.targetMouseY, state.reducedMotion ? 0.2 : Math.min(1, dt * 6));
      if (!state.voyageStarted) {
        state.targetSteerX = 0;
        state.targetSteerY = 0;
      }
      var steerRate = Math.min(1, dt * (state.reducedMotion ? 1.1 : 2.2));
      state.steerX = physics.lerp(state.steerX, state.targetSteerX, steerRate);
      state.steerY = physics.lerp(state.steerY, state.targetSteerY, steerRate);

      var telemetry = physics.computeTelemetry(state.progress);
      state.rRs = telemetry.rRs;
      state.insideHorizon = telemetry.insideHorizon;

      if (state.returningToOrbit && state.targetProgress <= 0.005 && state.progress <= 0.01) {
        state.returningToOrbit = false;
      }

      if (state.voyageStarted && !state.returningToOrbit && telemetry.insideHorizon && !state.wasInsideHorizon) {
        triggerHorizonFlash();
      }
      state.wasInsideHorizon = telemetry.insideHorizon;

      if (state.voyageStarted && !state.returningToOrbit && !telemetry.insideHorizon && isFinite(telemetry.dilation)) {
        if (telemetry.dilation > state.maxDilation) {
          state.maxDilation = telemetry.dilation;
        }
      }

      // 선내 vs 지구 듀얼 시계 적분
      if (state.voyageStarted && !state.singularityVisible) {
        state.shipSeconds += dt;
        if (!telemetry.insideHorizon) {
          state.earthSeconds += dt * telemetry.clockMultiplier;
        }
      }

      if (telemetry.stageIndex !== state.stageIndex) {
        var shouldAnnounce = state.stageIndex !== -1;
        state.stageIndex = telemetry.stageIndex;
        applyStageContent(state.stageIndex, shouldAnnounce);
      }

      updateTelemetryUI(telemetry);
      updateSingularityOverlay(state.progress);
      audio.update(state.progress, telemetry.insideHorizon, telemetry.stageIndex, telemetry.dilation, state.singularityVisible);
      renderer.render(state, dt, nowMs);
      if (ship) ship.update(state, telemetry, dt);

      rafId = window.requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        state.paused = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        state.paused = false;
        lastFrameMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    });

    // 초기화
    buildStageRail();
    syncMotionSwitch();
    state.targetProgress = readScrollProgress();
    state.progress = state.targetProgress;
    if (state.progress > 0.025) {
      activateVoyage();
    }
    syncScrollOverlayClasses(state.progress);

    var initialTelemetry = physics.computeTelemetry(state.progress);
    state.stageIndex = initialTelemetry.stageIndex;
    applyStageContent(state.stageIndex, false);
    updateTelemetryUI(initialTelemetry);

    // 검증 및 진단용 읽기 전용 상태 노출
    BV.getState = function () {
      return {
        renderMode: renderer.getMode(),
        progress: Number(state.progress.toFixed(4)),
        stageIndex: state.stageIndex,
        stageTitle: stages[state.stageIndex] ? stages[state.stageIndex].title : '',
        rRs: Number(state.rRs.toFixed(3)),
        insideHorizon: state.insideHorizon,
        reducedMotion: state.reducedMotion,
        soundEnabled: audio.isEnabled(),
        steer: { x: Number(state.steerX.toFixed(3)), y: Number(state.steerY.toFixed(3)) },
        blackholeCenter: renderer.getCenter ? renderer.getCenter() : null,
        audio: audio.getDiagnostics ? audio.getDiagnostics() : null,
        notesVisible: state.notesVisible,
        hudVisible: state.hudVisible,
        singularityVisible: state.singularityVisible,
        voyageStarted: state.voyageStarted,
        returningToOrbit: state.returningToOrbit,
        shipSeconds: Number(state.shipSeconds.toFixed(2)),
        earthSeconds: Number(state.earthSeconds.toFixed(2)),
        ship: ship ? ship.getDiagnostics() : null
      };
    };

    rafId = window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
