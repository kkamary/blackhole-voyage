(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  // 기준 천체: 초대질량 블랙홀 SGR-V (10^8 태양질량)
  // 슈바르츠실트 반지름 r_s = 2GM / c^2 ≈ 2.95325e8 km (약 1.974 AU)
  var RS_KM = 295325000;
  var AU_KM = 149597870.7;

  // 6개 구간 앵커: 스크롤 진행률 p [0..1] -> 슈바르츠실트 반지름 배수 r/r_s
  // Stage 1: 50 -> 15 | Stage 2: 15 -> 4 | Stage 3: 4 -> 1.5
  // Stage 4: 1.5 -> 1.03 | Stage 5: 1.03 -> 0.40 (지평선 1.00 통과) | Stage 6: 0.40 -> 0.0
  var ANCHORS = [
    { p: 0.00, r: 50.00, mode: 'exp' },
    { p: 0.17, r: 15.00, mode: 'exp' },
    { p: 0.36, r: 4.00,  mode: 'exp' },
    { p: 0.56, r: 1.50,  mode: 'exp' },
    { p: 0.74, r: 1.03,  mode: 'linear' },
    { p: 0.79, r: 1.00,  mode: 'linear' },
    { p: 0.90, r: 0.40,  mode: 'linear' },
    { p: 1.00, r: 0.00,  mode: 'linear' }
  ];

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function progressToRadius(progress) {
    var p = clamp(progress, 0, 1);
    for (var i = 0; i < ANCHORS.length - 1; i++) {
      var a = ANCHORS[i];
      var b = ANCHORS[i + 1];
      if (p <= b.p) {
        var t = (p - a.p) / Math.max(b.p - a.p, 1e-6);
        if (a.mode === 'exp' && a.r > 0 && b.r > 0) {
          return a.r * Math.pow(b.r / a.r, t);
        }
        return lerp(a.r, b.r, t);
      }
    }
    return 0;
  }

  function progressToStageIndex(progress) {
    var p = clamp(progress, 0, 1);
    if (p < 0.17) return 0;
    if (p < 0.36) return 1;
    if (p < 0.56) return 2;
    if (p < 0.74) return 3;
    if (p < 0.90) return 4;
    return 5;
  }

  function computeTelemetry(progress) {
    var p = clamp(progress, 0, 1);
    var rRs = progressToRadius(p);
    var distanceKm = rRs * RS_KM;
    var insideHorizon = rRs <= 1.0001;

    // 탈출 속도 v_esc / c = sqrt(r_s / r)
    var escapeVelocityC = insideHorizon ? 1.0 : Math.sqrt(1.0 / Math.max(rRs, 1.0001));

    // 중력 시간 지연 배율 gamma_g = 1 / sqrt(1 - r_s / r)
    var dilation = Infinity;
    if (!insideHorizon) {
      var safeR = Math.max(rRs, 1.0002);
      dilation = 1.0 / Math.sqrt(Math.max(1.0 - 1.0 / safeR, 1e-6));
    }

    // 지구 시계 누적용 유효 가속 배율:
    // 실제 물리 배율 gamma_g를 기반으로, 사건의 지평선 직전(Stage 4 끝자락)에서
    // 중력 우물 체감이 직관적으로 드러나도록 지평선 근접 비선형 가속 반영
    var clockMultiplier = 1.0;
    if (!insideHorizon) {
      clockMultiplier = dilation;
      if (rRs < 1.35) {
        var nearFactor = smoothstep(1.35, 1.005, rRs);
        clockMultiplier = dilation * Math.pow(10, nearFactor * 5.2);
      }
    } else {
      clockMultiplier = 0; // 지평선 내부: 외부 좌표 시간과 인과적 동기화 단절
    }

    return {
      progress: p,
      stageIndex: progressToStageIndex(p),
      rRs: rRs,
      distanceKm: distanceKm,
      distanceAu: distanceKm / AU_KM,
      insideHorizon: insideHorizon,
      escapeVelocityC: escapeVelocityC,
      dilation: dilation,
      clockMultiplier: clockMultiplier
    };
  }

  function formatDistanceKm(km) {
    if (km <= 0.5) return '0 km';
    if (km >= 1e8) {
      return (km / 1e8).toFixed(2) + '억 km';
    }
    if (km >= 1e4) {
      return Math.round(km / 1e4).toLocaleString('ko-KR') + '만 km';
    }
    return Math.round(km).toLocaleString('ko-KR') + ' km';
  }

  function formatShipClock(totalSeconds) {
    var sec = Math.max(0, Math.floor(totalSeconds));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (
      String(h).padStart(2, '0') +
      ':' +
      String(m).padStart(2, '0') +
      ':' +
      String(s).padStart(2, '0')
    );
  }

  function formatEarthClock(totalSeconds) {
    var sec = Math.max(0, totalSeconds);
    var MINUTE = 60;
    var HOUR = 3600;
    var DAY = 86400;
    var YEAR = 365.25 * DAY;

    if (sec < DAY) {
      return formatShipClock(sec);
    }
    if (sec < YEAR) {
      var days = Math.floor(sec / DAY);
      var hours = Math.floor((sec % DAY) / HOUR);
      return days + '일 ' + hours + '시간';
    }
    var years = sec / YEAR;
    if (years < 100) {
      var wholeYears = Math.floor(years);
      var months = Math.floor((years - wholeYears) * 12);
      return wholeYears + '년 ' + months + '개월';
    }
    if (years < 10000) {
      return Math.floor(years).toLocaleString('ko-KR') + '년';
    }
    return (years / 10000).toFixed(1) + '만 년';
  }

  function formatDilation(dilation, insideHorizon) {
    if (insideHorizon || !isFinite(dilation)) {
      return '∞';
    }
    if (dilation < 10) {
      return dilation.toFixed(2) + '×';
    }
    if (dilation < 100) {
      return dilation.toFixed(1) + '×';
    }
    return Math.round(dilation).toLocaleString('ko-KR') + '×';
  }

  BV.physics = {
    RS_KM: RS_KM,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    progressToRadius: progressToRadius,
    progressToStageIndex: progressToStageIndex,
    computeTelemetry: computeTelemetry,
    formatDistanceKm: formatDistanceKm,
    formatShipClock: formatShipClock,
    formatEarthClock: formatEarthClock,
    formatDilation: formatDilation
  };
})(window);
