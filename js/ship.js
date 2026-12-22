(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  // 인듀어런스(Endurance) 12모듈 회전 링 모선 (인라인 SVG, 외부 리소스 없음)
  var CX = 100;
  var CY = 100;
  var RING_R = 76;
  var MODULE_COUNT = 12;

  function buildModules(layerClass, attrs) {
    var out = '<g class="' + layerClass + '">';
    for (var i = 0; i < MODULE_COUNT; i++) {
      var deg = (360 / MODULE_COUNT) * i;
      out +=
        '<rect x="' + (CX - 12) + '" y="' + (CY - RING_R - 9) + '" width="24" height="18" rx="2"' +
        ' transform="rotate(' + deg + ' ' + CX + ' ' + CY + ')" ' + attrs + '/>';
    }
    return out + '</g>';
  }

  function buildModuleDetails() {
    var out = '<g class="ship-module-detail">';
    for (var i = 0; i < MODULE_COUNT; i++) {
      var deg = (360 / MODULE_COUNT) * i;
      var top = CY - RING_R - 9;
      out +=
        '<g transform="rotate(' + deg + ' ' + CX + ' ' + CY + ')">' +
        // 바깥쪽 밝은 세라믹 면
        '<rect x="' + (CX - 10.5) + '" y="' + (top + 1.5) + '" width="21" height="5" rx="1" fill="#ffffff" opacity="0.85"/>' +
        // 측면 패널(어두운 창 띠)
        '<rect x="' + (CX - 8) + '" y="' + (top + 8.5) + '" width="16" height="6" rx="0.8" fill="#5d6672"/>' +
        '<path d="M' + (CX - 3) + ' ' + (top + 8.5) + ' V' + (top + 14.5) + ' M' + (CX + 3) + ' ' + (top + 8.5) + ' V' + (top + 14.5) + '" stroke="#c7ced6" stroke-width="0.8"/>' +
        '</g>';
    }
    return out + '</g>';
  }

  function buildJoints() {
    var out = '<g class="ship-joints">';
    for (var i = 0; i < MODULE_COUNT; i++) {
      var deg = (360 / MODULE_COUNT) * i + 15;
      out +=
        '<rect x="' + (CX - 3.5) + '" y="' + (CY - RING_R - 3.5) + '" width="7" height="7" rx="1"' +
        ' transform="rotate(' + deg + ' ' + CX + ' ' + CY + ')" fill="#aeb6c0" stroke="#11151b" stroke-width="1.4"/>';
    }
    return out + '</g>';
  }

  var SHIP_SVG =
    '<svg class="ship-svg" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" focusable="false">' +
    '<defs>' +
    '<linearGradient id="bvs-module" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#dfe4ea"/><stop offset="1" stop-color="#9aa3ae"/>' +
    '</linearGradient>' +
    '<radialGradient id="bvs-hub" cx="0.4" cy="0.35" r="0.7">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#c9d0d8"/><stop offset="1" stop-color="#7d8692"/>' +
    '</radialGradient>' +
    '<linearGradient id="bvs-glint" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" class="ship-light-stop" stop-opacity="0.95"/>' +
    '<stop offset="0.6" class="ship-light-stop" stop-opacity="0.15"/>' +
    '<stop offset="1" class="ship-light-stop" stop-opacity="0"/>' +
    '</linearGradient>' +
    '<filter id="bvs-navglow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2"/></filter>' +
    '</defs>' +

    '<g class="ship-spin">' +
    // 연결 튜브 링 (어두운 외곽선 + 밝은 튜브)
    '<circle cx="' + CX + '" cy="' + CY + '" r="' + RING_R + '" fill="none" stroke="#0d1015" stroke-width="7.5"/>' +
    '<circle cx="' + CX + '" cy="' + CY + '" r="' + RING_R + '" fill="none" stroke="#b9c1cb" stroke-width="3.6"/>' +
    // 가로 스트럿 (허브 ↔ 링)
    '<path d="M' + (CX - RING_R + 8) + ' ' + CY + ' H' + (CX - 13) + ' M' + (CX + 13) + ' ' + CY + ' H' + (CX + RING_R - 8) + '" stroke="#0d1015" stroke-width="7" stroke-linecap="round"/>' +
    '<path d="M' + (CX - RING_R + 8) + ' ' + CY + ' H' + (CX - 13) + ' M' + (CX + 13) + ' ' + CY + ' H' + (CX + RING_R - 8) + '" stroke="#c3cad3" stroke-width="3.6" stroke-linecap="round"/>' +
    buildJoints() +
    // 12개 모듈: 어두운 외곽선 → 흰 세라믹 본체 → 디테일 → 반사광 → 림 라이트
    buildModules('ship-module-outline', 'fill="#0d1015" stroke="#0d1015" stroke-width="4.4"') +
    buildModules('ship-module-body', 'fill="url(#bvs-module)"') +
    buildModuleDetails() +
    buildModules('ship-glint', 'fill="url(#bvs-glint)"') +
    buildModules('ship-rim', 'fill="none" stroke-width="1.5"') +
    // 중앙 원통형 도킹 허브 + 도킹한 레인저
    '<circle cx="' + CX + '" cy="' + CY + '" r="15" fill="#0d1015"/>' +
    '<circle cx="' + CX + '" cy="' + CY + '" r="13" fill="url(#bvs-hub)"/>' +
    '<circle cx="' + CX + '" cy="' + CY + '" r="6" fill="#5f6873" stroke="#e6ebf0" stroke-width="1"/>' +
    '<path d="M' + (CX - 9) + ' ' + (CY - 19) + ' L' + (CX + 9) + ' ' + (CY - 19) + ' L' + (CX + 6) + ' ' + (CY - 9) + ' L' + (CX - 6) + ' ' + (CY - 9) + ' Z" fill="#f4f6f8" stroke="#0d1015" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<path d="M' + (CX - 5) + ' ' + (CY - 17) + ' H' + (CX + 5) + '" stroke="#1b2430" stroke-width="2"/>' +
    // 자세제어(RCS) 광원: 스크롤 시 아주 미세하게 점등
    '<g class="ship-rcs">' +
    '<circle cx="' + (CX - 15) + '" cy="' + CY + '" r="3.2" fill="#9fd0ff" filter="url(#bvs-navglow)"/>' +
    '<circle cx="' + (CX + 15) + '" cy="' + CY + '" r="3.2" fill="#9fd0ff" filter="url(#bvs-navglow)"/>' +
    '</g>' +
    // 허브 항법 비컨
    '<g class="nav-strobe"><circle cx="' + CX + '" cy="' + CY + '" r="3.4" fill="#ffffff" filter="url(#bvs-navglow)"/></g>' +
    '</g>' +
    '</svg>';

  // 구간별 반사광 색상 (RGB)
  var COLOR_COOL = [214, 224, 240];
  var COLOR_AMBER = [255, 190, 110];
  var COLOR_WHITEHOT = [255, 246, 229];
  var COLOR_BLUE = [127, 184, 255];
  var COLOR_HORIZON = [217, 85, 59];

  var BASE_TILT_DEG = 34; // 링을 비스듬히 내려다보는 기본 시점
  var SPIN_DEG_PER_SEC = 12; // 약 30초당 1바퀴

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function mixColor(base, target, t) {
    return [lerp(base[0], target[0], t), lerp(base[1], target[1], t), lerp(base[2], target[2], t)];
  }

  function rgbString(c) {
    return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')';
  }

  BV.createShip = function (layer) {
    if (!layer) return null;

    layer.innerHTML = '<div class="ship-body">' + SHIP_SVG + '</div>';
    var body = layer.querySelector('.ship-body');
    var spinGroup = layer.querySelector('.ship-spin');
    var rcs = layer.querySelector('.ship-rcs');

    var hud = document.getElementById('telemetry-hud');
    var notes = document.getElementById('field-notes');
    var rail = document.getElementById('stage-rail');

    var layout = { x: -1, y: -1, targetX: 0, targetY: 0, w: 0, h: 0, mode: 'gap' };
    var relayoutTimer = 0;
    var thrust = 0.35;
    var spin = 0;
    var lastProgress = null;
    var visible = false;
    var faded = false;
    var sheetHidden = false;
    var reduced = null;
    var cache = {};
    var resetDone = true;
    var topbar = document.getElementById('topbar');
    // 실제 표시 위치 (모바일 해설 시트 개폐 등 레이아웃 변화에만 부드럽게 따라감)
    var pos = { x: -1, y: -1, vx: 0, vy: 0 };

    function setVar(name, value) {
      if (cache[name] === value) return;
      cache[name] = value;
      layer.style.setProperty(name, value);
    }

    function setStyle(el, key, prop, value) {
      if (cache[key] === value) return;
      cache[key] = value;
      el.style[prop] = value;
    }

    // HUD·해설 카드·Stage Rail과 겹치지 않는 중앙 하단 위치 계산
    function computeLayout() {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var w = layer.offsetWidth || 64;
      var h = layer.offsetHeight || 64;
      var cls = document.body.classList;
      var hudShown = !cls.contains('hud-hidden');
      var notesShown = !cls.contains('notes-hidden');
      var margin = vw <= 1024 ? 12 : 20;
      var cx = vw / 2;
      var bottomGap;

      if (vw <= 768) {
        // 모바일: 해설 시트가 펼쳐져 중앙 그림자 영역까지 올라오면 우주선을 은은히 숨겨 겹침 방지
        var notesExpanded = notesShown && notes && notes.classList.contains('is-expanded');
        sheetHidden = Boolean(notesExpanded);
        if (notesShown && notes && !notesExpanded) {
          bottomGap = Math.min(vh - notes.getBoundingClientRect().top + 28, Math.round(vh * 0.34));
        } else {
          bottomGap = 122;
        }
        layout.mode = 'mobile';
      } else {
        sheetHidden = false;
        var hudRect = hudShown && hud ? hud.getBoundingClientRect() : null;
        var notesRect = notesShown && notes ? notes.getBoundingClientRect() : null;
        var rightLimit = hudShown && rail ? rail.getBoundingClientRect().left : vw;
        var gapBottom = Math.min(132, Math.round(vh * 0.16));
        var candidates = [];

        function addCandidate(mode, minX, maxX, gap) {
          if (maxX - minX < w) return;
          candidates.push({
            mode: mode,
            cx: clamp(vw / 2, minX + w / 2, maxX - w / 2),
            gap: gap
          });
        }

        // 1순위: HUD와 해설 카드 사이 하단 빈 공간 (작은 모선이 떠 있도록 약간 띄움)
        addCandidate(
          'gap',
          (hudRect ? hudRect.right : 0) + margin,
          (notesRect ? notesRect.left : rightLimit) - margin,
          gapBottom
        );
        // 좁은 화면: 카드 위 후보가 클램핑 때문에 카드와 겹치면(vh - rect.top + 8 미만) 제외
        var maxAboveGap = Math.round(vh * 0.36);
        if (hudRect) {
          var aboveHudMin = vh - hudRect.top + 8;
          var aboveHudGap = Math.min(vh - hudRect.top + 18, maxAboveGap);
          if (aboveHudGap >= aboveHudMin) {
            addCandidate('above-hud', margin, (notesRect ? notesRect.left : rightLimit) - margin, aboveHudGap);
          }
        }
        if (notesRect) {
          var aboveNotesMin = vh - notesRect.top + 8;
          var aboveNotesGap = Math.min(vh - notesRect.top + 18, maxAboveGap);
          if (aboveNotesGap >= aboveNotesMin) {
            addCandidate('above-notes', (hudRect ? hudRect.right : 0) + margin, rightLimit - margin, aboveNotesGap);
          }
        }

        if (candidates.length === 0) {
          // 안전한 비겹침 하단 공간이 없으면(좁은 폭 × 낮은 높이) 모바일 해설 확장과 동일하게 은은히 숨김
          sheetHidden = true;
          cx = vw / 2;
          bottomGap = gapBottom;
          layout.mode = 'hidden';
        } else {
          // 가장 낮은(하단에 가까운) 위치 우선, 같으면 화면 중앙에 가까운 쪽
          var best = candidates[0];
          for (var i = 1; i < candidates.length; i++) {
            var c = candidates[i];
            if (c.gap < best.gap - 0.5 || (Math.abs(c.gap - best.gap) <= 0.5 && Math.abs(c.cx - vw / 2) < Math.abs(best.cx - vw / 2))) {
              best = c;
            }
          }
          cx = best.cx;
          bottomGap = best.gap;
          layout.mode = best.mode;
        }
      }

      layout.w = w;
      layout.h = h;
      layout.targetX = cx - w / 2;
      layout.targetY = vh - bottomGap - h;
      if (layout.x < 0) {
        layout.x = layout.targetX;
        layout.y = layout.targetY;
      }
    }

    function relayout(snap) {
      computeLayout();
      if (snap) {
        layout.x = layout.targetX;
        layout.y = layout.targetY;
        pos.x = layout.targetX;
        pos.y = layout.targetY;
        pos.vx = 0;
        pos.vy = 0;
      }
    }

    // 우주선은 항상 중앙 하단 정위치에 머문다 (움직이는 것은 배경)
    function getGoal() {
      return { x: layout.targetX, y: layout.targetY };
    }

    function resetPose() {
      resetDone = true;
      body.style.transform = '';
      body.style.filter = '';
      body.style.opacity = '';
      rcs.style.opacity = '';
      layer.style.removeProperty('--ship-rim');
      layer.style.removeProperty('--ship-rim-o');
      layer.style.removeProperty('--ship-glint-o');
      cache = {};
    }

    function update(state, telemetry, dt) {
      var cls = document.body.classList;
      var shouldShow = state.voyageStarted && !cls.contains('hero-visible');
      if (shouldShow !== visible) {
        visible = shouldShow;
        layer.classList.toggle('is-visible', visible);
        if (visible) relayout(true);
      }

      var shouldFade = state.singularityVisible;
      if (shouldFade !== faded) {
        faded = shouldFade;
        layer.classList.toggle('is-faded', faded);
      }

      if (reduced !== state.reducedMotion) {
        reduced = state.reducedMotion;
        layer.classList.toggle('is-reduced', reduced);
      }

      // 숨김 상태에서는 위치·연출 계산 생략
      if (!visible) {
        lastProgress = state.progress;
        thrust = 0.35;
        // 외곽 궤도 귀환 시 조석 변형·침잠 효과를 완전히 원복
        if (!state.voyageStarted) {
          if (!resetDone) resetPose();
        }
        return;
      }
      resetDone = false;

      relayoutTimer -= dt;
      if (relayoutTimer <= 0) {
        relayoutTimer = 0.15;
        computeLayout();
      }
      layer.classList.toggle('is-sheet-hidden', sheetHidden);

      var t = state.time;
      var p = state.progress;
      var safeDt = Math.max(dt, 1e-3);

      // 위치: 스프링-댄퍼 관성 이동 (클릭·터치 목표 또는 기본 중앙 하단 자리)
      var goal = getGoal();
      if (pos.x < 0) {
        pos.x = goal.x;
        pos.y = goal.y;
      }
      if (reduced) {
        pos.x = goal.x;
        pos.y = goal.y;
        pos.vx = 0;
        pos.vy = 0;
      } else {
        // 임계 감쇠: 출발 시 가속 → 도착 전 부드럽게 감속 (모션 줄이기 시 더 완만)
        var k = 30;
        var c = 2 * Math.sqrt(k);
        var steps = Math.max(1, Math.ceil(dt / 0.016));
        var hStep = dt / steps;
        for (var s = 0; s < steps; s++) {
          pos.vx += ((goal.x - pos.x) * k - pos.vx * c) * hStep;
          pos.vy += ((goal.y - pos.y) * k - pos.vy * c) * hStep;
          pos.x += pos.vx * hStep;
          pos.y += pos.vy * hStep;
        }
      }
      var speedPx = Math.sqrt(pos.vx * pos.vx + pos.vy * pos.vy);

      // 스크롤 속도 → 자세제어 광원 세기
      if (lastProgress === null) lastProgress = p;
      var speed = Math.abs(p - lastProgress) / safeDt;
      lastProgress = p;
      var thrustTarget = 0.32 + clamp(speed * 2.4, 0, 0.68);
      thrust = lerp(thrust, thrustTarget, Math.min(1, dt * (thrustTarget > thrust ? 9 : 2.5)));

      // 인공 중력 회전 (모션 줄이기 시 정지)
      // 강착원반 휩쓸림 강도 (app.js updateSweep, 모션 줄이기 시 0)
      var sweep = reduced ? 0 : clamp(state.sweep || 0, 0, 1);
      if (!reduced) {
        spin = (spin + dt * SPIN_DEG_PER_SEC * (1 + sweep * 1.8)) % 360;
      }
      var spinStr = 'rotate(' + spin.toFixed(2) + ' 100 100)';
      if (cache.spin !== spinStr) {
        cache.spin = spinStr;
        spinGroup.setAttribute('transform', spinStr);
      }

      // 구간 연출 계수
      var amber = smoothstep(0.12, 0.24, p) * (1 - smoothstep(0.52, 0.62, p));
      var whiteHot = smoothstep(0.36, 0.48, p) * (1 - smoothstep(0.54, 0.62, p));
      var blue = smoothstep(0.54, 0.64, p) * (1 - smoothstep(0.76, 0.8, p));
      var sink = smoothstep(0.77, 0.87, p);
      var spaghetti = smoothstep(0.9, 0.968, p);

      // 화면상 위치는 고정 (부유·진동·침잠 이동 없음, 움직임은 배경이 담당)
      layer.style.transform =
        'translate3d(' + pos.x.toFixed(2) + 'px, ' + pos.y.toFixed(2) + 'px, 0)';

      // 절제된 3D 틸트(마우스) + 조석 변형(화면 기준 세로 신장·가로 압축)
      var tiltScale = reduced ? 0.35 : 1;
      // 이동 중 진행 방향으로 살짝 기울기 (마우스 틸트와 합성)
      var vTilt = reduced ? 0.3 : 1;
      // 조향 중(카메라가 도는 동안) 선체가 회전 방향으로 기울고 자세제어 광원 점등
      var steerDX = (state.targetSteerX || 0) - (state.steerX || 0);
      var steerDY = (state.targetSteerY || 0) - (state.steerY || 0);
      var steerTurn = Math.sqrt(steerDX * steerDX + steerDY * steerDY);
      var pitch = BASE_TILT_DEG - state.mouseY * 10 * tiltScale + (reduced ? 0 : Math.sin(t * 0.6 + 1.1) * 1.5) +
        clamp(pos.vy * 0.035, -10, 10) * vTilt - clamp(steerDY * 18, -12, 12) * vTilt;
      var roll = state.mouseX * 9 * tiltScale + (reduced ? 0 : Math.sin(t * 0.5) * 1.2) +
        clamp(pos.vx * 0.045, -16, 16) * vTilt + clamp(steerDX * 22, -16, 16) * vTilt;
      var yaw = state.mouseX * -10 * tiltScale - clamp(steerDX * 14, -12, 12) * vTilt;
      // 휩쓸림: 흐름 방향(원반 회전, 화면 오른쪽)으로 기울고 플라즈마 난류로 미세하게 흔들림
      if (sweep > 0.001) {
        var turb = Math.sin(t * 7.3) * 0.55 + Math.sin(t * 11.9 + 1.7) * 0.3 + Math.sin(t * 4.1 + 0.6) * 0.45;
        // 버핏팅: 흐름 방향 ±18° 기울기 + 고주파 떨림
        var buffet = Math.sin(t * 17.0) * 0.6 + Math.sin(t * 23.3 + 0.8) * 0.4;
        roll += sweep * (14 + turb * 4.5 + buffet * 2.2);
        yaw += sweep * (9 + turb * 2);
        pitch += sweep * (Math.sin(t * 9.1 + 2.2) * 3.2 + buffet * 1.5);
      }
      var stretch = spaghetti * (reduced ? 0.6 : 1);
      var depth = 1 - 0.25 * sink;
      var sx = depth * (1 - 0.6 * stretch);
      var sy = depth * (1 + 1.1 * stretch);

      body.style.transform =
        'scale(' + sx.toFixed(3) + ', ' + sy.toFixed(3) + ') perspective(420px) rotateX(' + pitch.toFixed(2) +
        'deg) rotateY(' + yaw.toFixed(2) + 'deg) rotateZ(' + roll.toFixed(2) + 'deg)';

      var brightness = 1 - 0.6 * sink;
      setStyle(body, 'filter', 'filter', 'brightness(' + brightness.toFixed(2) + ') drop-shadow(0 0 1px rgba(0, 0, 0, 0.85))');
      setStyle(body, 'opacity', 'opacity', (1 - 0.35 * spaghetti).toFixed(2));

      // 림 라이트 & 반사광 색상
      var rim = COLOR_COOL;
      rim = mixColor(rim, COLOR_AMBER, amber);
      rim = mixColor(rim, COLOR_WHITEHOT, whiteHot * 0.7);
      rim = mixColor(rim, COLOR_BLUE, blue);
      rim = mixColor(rim, COLOR_HORIZON, sink);
      rim = mixColor(rim, COLOR_AMBER, sweep * 0.85);
      var rimStrength = 0.28 + amber * 0.45 + blue * 0.5 - sink * 0.05 + sweep * 0.55;
      var glintStrength = 0.05 + amber * 0.4 + whiteHot * 0.1 + blue * 0.35 + sweep * 0.4;

      setVar('--ship-rim', rgbString(rim));
      setVar('--ship-rim-o', clamp(rimStrength, 0, 1).toFixed(2));
      setVar('--ship-glint-o', clamp(glintStrength, 0, 1).toFixed(2));

      // 자세제어 광원 (평상시 거의 꺼짐, 스크롤 이동 시 미세 점등)
      var rcsLevel = Math.max(clamp((thrust - 0.34) * 1.6, 0, 0.9), clamp(speedPx / 220, 0, 0.9), clamp(steerTurn * 2.2, 0, 0.9), sweep * (Math.sin(t * 21.0) > -0.2 ? 0.9 : 0.25));
      setStyle(rcs, 'rcsO', 'opacity', rcsLevel.toFixed(2));
    }

    window.addEventListener('resize', function () {
      relayout(true);
    });

    return {
      update: update,
      relayout: relayout,
      getDiagnostics: function () {
        var r = body.getBoundingClientRect();
        return {
          visible: visible,
          faded: faded,
          sheetHidden: sheetHidden,
          mode: layout.mode,
          thrust: Number(thrust.toFixed(3)),
          spin: Number(spin.toFixed(1)),
          center: { x: Math.round(pos.x + layout.w / 2), y: Math.round(pos.y + layout.h / 2) },
          rect: {
            left: Math.round(r.left),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            width: Math.round(r.width),
            height: Math.round(r.height)
          }
        };
      }
    };
  };
})(window);
