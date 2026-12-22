(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  function createBlackholeRenderer(glCanvas, photonCanvas, onPhotonOutcome) {
    var mode = 'webgl2';
    var gl = null;
    var ctx2d = null;
    var photonCtx = photonCanvas.getContext('2d');

    var program = null;
    var vao = null;
    var uniforms = {};

    var width = 1;
    var height = 1;
    var dpr = 1;
    var quality = 1.0;
    var adaptiveScale = 1.0;
    var contextLost = false;
    var contextEventsBound = false;

    // FPS 모니터링 (적응형 DPR)
    var frameCounter = 0;
    var fpsSampleStart = 0;

    // Canvas 2D 폴백용 정적 성단 데이터
    var fallbackStars = [];
    for (var s = 0; s < 260; s++) {
      var angle = (s * 2.399963) % (Math.PI * 2);
      var dist = Math.sqrt((s + 0.5) / 260);
      fallbackStars.push({
        angle: angle,
        dist: dist,
        size: 0.7 + ((s * 37) % 10) * 0.16,
        alpha: 0.35 + ((s * 17) % 10) * 0.06,
        tint: s % 5 === 0 ? '#7FB8FF' : s % 7 === 0 ? '#FFD7A3' : '#F3F5F8'
      });
    }

    // Stage 3 인터랙티브 광자 배열
    var photons = [];

    function compileShader(context, type, source) {
      var shader = context.createShader(type);
      context.shaderSource(shader, source);
      context.compileShader(shader);
      if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
        var info = context.getShaderInfoLog(shader);
        context.deleteShader(shader);
        console.warn('WebGL 2 셰이더 컴파일 실패, Canvas 2D 폴백으로 전환합니다:', info);
        return null;
      }
      return shader;
    }

    function bindContextEvents(canvas) {
      if (contextEventsBound || !canvas || !canvas.addEventListener) return;
      contextEventsBound = true;
      canvas.addEventListener(
        'webglcontextlost',
        function (e) {
          if (e && e.preventDefault) e.preventDefault();
          contextLost = true;
        },
        false
      );
      canvas.addEventListener(
        'webglcontextrestored',
        function () {
          contextLost = false;
          initWebGL2();
          resize();
        },
        false
      );
    }

    function initWebGL2() {
      bindContextEvents(glCanvas);
      program = null;
      vao = null;

      try {
        gl = glCanvas.getContext('webgl2', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance'
        });
      } catch (err) {
        gl = null;
      }

      if (!gl || !BV.shaders) {
        initCanvas2DFallback();
        return;
      }

      if (gl.isContextLost && gl.isContextLost()) {
        contextLost = true;
        mode = 'webgl2';
        return;
      }

      var vs = compileShader(gl, gl.VERTEX_SHADER, BV.shaders.vertex);
      var fs = compileShader(gl, gl.FRAGMENT_SHADER, BV.shaders.fragment);
      if (!vs || !fs) {
        initCanvas2DFallback();
        return;
      }

      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('WebGL 2 프로그램 링크 실패, Canvas 2D 폴백으로 전환합니다:', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        program = null;
        initCanvas2DFallback();
        return;
      }

      gl.deleteShader(vs);
      gl.deleteShader(fs);

      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.useProgram(program);

      uniforms = {
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        time: gl.getUniformLocation(program, 'u_time'),
        progress: gl.getUniformLocation(program, 'u_progress'),
        radius: gl.getUniformLocation(program, 'u_radius'),
        mouse: gl.getUniformLocation(program, 'u_mouse'),
        steer: gl.getUniformLocation(program, 'u_steer'),
        sweepYaw: gl.getUniformLocation(program, 'u_sweepYaw'),
        roll: gl.getUniformLocation(program, 'u_roll'),
        sweep: gl.getUniformLocation(program, 'u_sweep'),
        suck: gl.getUniformLocation(program, 'u_suck'),
        reducedMotion: gl.getUniformLocation(program, 'u_reducedMotion'),
        quality: gl.getUniformLocation(program, 'u_quality')
      };

      contextLost = false;
      mode = 'webgl2';
    }

    function initCanvas2DFallback() {
      mode = 'canvas2d';
      gl = null;
      program = null;
      vao = null;
      contextLost = false;
      ctx2d = glCanvas.getContext('2d');
      // 이미 WebGL 컨텍스트가 바인딩된 캔버스는 getContext('2d')가 null을 반환하므로 새 캔버스로 교체
      if (!ctx2d && glCanvas && glCanvas.parentNode) {
        var freshCanvas = glCanvas.cloneNode(false);
        glCanvas.parentNode.replaceChild(freshCanvas, glCanvas);
        glCanvas = freshCanvas;
        contextEventsBound = false;
        ctx2d = glCanvas.getContext('2d');
      }
    }

    function resize() {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var isSmall = vw < 768;
      quality = isSmall ? 0.35 : 1.0;

      var maxDpr = isSmall ? 1.35 : 1.75;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * adaptiveScale;

      width = Math.max(1, Math.floor(vw * dpr));
      height = Math.max(1, Math.floor(vh * dpr));

      glCanvas.width = width;
      glCanvas.height = height;

      var photonDpr = Math.min(window.devicePixelRatio || 1, 2);
      photonCanvas.width = Math.max(1, Math.floor(vw * photonDpr));
      photonCanvas.height = Math.max(1, Math.floor(vh * photonDpr));
      if (photonCtx) {
        photonCtx.setTransform(photonDpr, 0, 0, photonDpr, 0, 0);
      }

      if (mode === 'webgl2' && gl) {
        gl.viewport(0, 0, width, height);
      }
    }

    function updateAdaptiveQuality(nowMs) {
      if (fpsSampleStart === 0) {
        fpsSampleStart = nowMs;
        return;
      }
      frameCounter += 1;
      var elapsed = nowMs - fpsSampleStart;
      if (elapsed >= 1500) {
        var fps = (frameCounter * 1000) / elapsed;
        if (fps < 34 && adaptiveScale > 0.72) {
          adaptiveScale = 0.72;
          quality = 0.35;
          resize();
        }
        frameCounter = 0;
        fpsSampleStart = nowMs;
      }
    }

    // 셰이더(main)와 같은 카메라 거리·화각 → 조향 최대 회전각 (shaders.js steerMaxAngles 와 동일 공식)
    // 조향 + 휩쓸림 시선 드리프트 (app.js가 계산한 viewDrift)
    function viewSteerX(state) { return (state.steerX || 0) + (state.driftX || 0); }
    function viewSteerY(state) { return (state.steerY || 0) + (state.driftY || 0); }

    function steerCamera(progress, w, h, suck) {
      var sm = BV.physics.smoothstep;
      var pExt = Math.min(Math.max(progress / 0.79, 0), 1);
      var camDist = (21.5 + (2.75 - 21.5) * Math.pow(pExt, 0.76)) * (1 - 0.22 * (suck || 0));
      var blueshift = sm(0.50, 0.76, progress);
      var aspect = w / Math.max(h, 1);
      var portraitAdjust = aspect < 0.85 ? 1.22 + (1.0 - 1.22) * Math.min(Math.max((aspect - 0.45) / 0.40, 0), 1) : 1.0;
      var fovScale = (0.88 + (1.18 - 0.88) * blueshift) * portraitAdjust;
      var minDim = Math.min(w, h) || 1;
      var diskAngX = Math.asin(Math.min(Math.max(7.0 / camDist, 0), 0.97));
      var diskAngY = Math.asin(Math.min(Math.max(3.6 / camDist, 0), 0.97));
      return {
        camDist: camDist,
        fovScale: fovScale,
        maxX: Math.min(Math.atan((0.5 * w / minDim) * fovScale) + diskAngX, 2.0),
        maxY: Math.min(Math.atan((0.5 * h / minDim) * fovScale) + diskAngY, 1.55)
      };
    }

    // 조향 회전 후 블랙홀 중심의 화면 좌표 (w·h 단위 px). 카메라 뒤쪽이면 화면 밖 먼 곳.
    function projectSteeredCenter(steerX, steerY, progress, w, h, roll, suck) {
      var cam = steerCamera(progress, w, h, suck);
      var a = steerX * cam.maxX;
      var b = steerY * cam.maxY;
      var minDim = Math.min(w, h) || 1;
      var depth = Math.cos(a) * Math.cos(b);
      if (depth <= 0.02) return { x: w * 0.5 - Math.sign(steerX || 1) * w * 4, y: h * 0.5 + Math.sign(steerY) * h * 4 };
      var ux = -Math.tan(a) / Math.cos(b) / cam.fovScale;
      var uy = -Math.tan(b) / cam.fovScale;
      // 셰이더는 화면 uv를 roll 만큼 회전해 광선을 만들므로, 월드 점의 화면 위치는 -roll 회전
      var r = roll || 0;
      var rx = Math.cos(r) * ux + Math.sin(r) * uy;
      var ry = -Math.sin(r) * ux + Math.cos(r) * uy;
      return { x: w * 0.5 + rx * minDim, y: h * 0.5 - ry * minDim };
    }

    // Canvas 2D 안전 폴백 렌더링 (WebGL 미지원 환경)
    function renderCanvas2D(state) {
      if (!ctx2d) return;
      var w = width;
      var h = height;
      var minDim = Math.min(w, h);
      var p = state.progress;
      var shadowR0 = minDim * (0.09 + 0.24 * Math.pow(Math.min(p / 0.79, 1), 0.9));
      // 조향 끝(±1)에서 그림자 중심이 화면 가장자리 + 그림자 반지름 1.08배 밖 → 원반 빛만 걸침
      var cx = w * 0.5 + state.mouseX * w * 0.03 - (state.steerX || 0) * (w * 0.5 + shadowR0 * 1.08);
      var cy = h * 0.5 + state.mouseY * h * 0.03 + (state.steerY || 0) * (h * 0.5 + shadowR0 * 1.08);
      var motion = state.reducedMotion ? 0.15 : 1.0;

      ctx2d.fillStyle = '#030407';
      ctx2d.fillRect(0, 0, w, h);

      var insideMix = BV.physics.smoothstep(0.75, 0.85, p);

      if (insideMix < 0.98) {
        ctx2d.save();
        ctx2d.globalAlpha = 1 - insideMix;

        var shadowR = minDim * (0.09 + 0.24 * Math.pow(Math.min(p / 0.79, 1), 0.9));

        // 배경 성단 + 중력 렌즈 변위
        for (var i = 0; i < fallbackStars.length; i++) {
          var st = fallbackStars[i];
          var rawR = st.dist * Math.max(w, h) * (0.65 + 0.9 * Math.max(Math.abs(state.steerX || 0), Math.abs(state.steerY || 0)));
          var deflectedR = rawR + (shadowR * shadowR) / Math.max(rawR, shadowR * 0.75) * 0.65;
          var sx = cx + Math.cos(st.angle + state.time * 0.01 * motion + (state.sweepYaw || 0)) * deflectedR;
          var sy = cy + Math.sin(st.angle + state.time * 0.01 * motion + (state.sweepYaw || 0)) * deflectedR;
          if (Math.hypot(sx - cx, sy - cy) > shadowR * 1.03) {
            ctx2d.fillStyle = p > 0.55 ? '#7FB8FF' : st.tint;
            ctx2d.globalAlpha = st.alpha * (1 - insideMix);
            ctx2d.beginPath();
            ctx2d.arc(sx, sy, st.size * dpr, 0, Math.PI * 2);
            ctx2d.fill();
          }
        }

        // 강착원반 이중 아치
        var tilt = 0.24 + state.mouseY * 0.16;
        var diskRx = shadowR * 3.1;
        var diskRy = shadowR * Math.max(0.28, Math.abs(tilt) * 2.1);

        // 상단/하단 중력 렌즈 아치
        var archGrad = ctx2d.createRadialGradient(cx, cy, shadowR * 1.02, cx, cy, shadowR * 2.25);
        archGrad.addColorStop(0.0, 'rgba(255, 246, 229, 0.92)');
        archGrad.addColorStop(0.25, 'rgba(245, 158, 61, 0.68)');
        archGrad.addColorStop(0.65, 'rgba(200, 68, 43, 0.22)');
        archGrad.addColorStop(1.0, 'rgba(3, 4, 7, 0)');
        ctx2d.fillStyle = archGrad;
        ctx2d.globalAlpha = (1 - insideMix) * 0.95;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, shadowR * 2.25, 0, Math.PI * 2);
        ctx2d.fill();

        // 주 강착원반 (좌측 백열 도플러 비밍, 우측 적색편이)
        var diskGrad = ctx2d.createLinearGradient(cx - diskRx, cy, cx + diskRx, cy);
        diskGrad.addColorStop(0.0, 'rgba(255, 246, 229, 0.92)');
        diskGrad.addColorStop(0.32, 'rgba(245, 158, 61, 0.85)');
        diskGrad.addColorStop(0.68, 'rgba(200, 68, 43, 0.45)');
        diskGrad.addColorStop(1.0, 'rgba(130, 32, 22, 0.15)');

        ctx2d.strokeStyle = diskGrad;
        ctx2d.lineWidth = Math.max(6, shadowR * 0.34);
        ctx2d.beginPath();
        ctx2d.ellipse(cx, cy, diskRx * 0.82, diskRy, 0, 0, Math.PI * 2);
        ctx2d.stroke();

        // 블랙홀 그림자 및 광자 링
        ctx2d.fillStyle = '#000000';
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, shadowR, 0, Math.PI * 2);
        ctx2d.fill();

        ctx2d.strokeStyle = p > 0.45 ? 'rgba(127, 184, 255, 0.88)' : 'rgba(255, 246, 229, 0.85)';
        ctx2d.lineWidth = Math.max(1.5, dpr * 2.2);
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, shadowR * 1.03, 0, Math.PI * 2);
        ctx2d.stroke();

        ctx2d.restore();
      }

      if (insideMix > 0.01) {
        var interiorT = BV.physics.smoothstep(0.76, 1.0, p);
        var spaghetti = BV.physics.smoothstep(0.88, 0.99, p);
        var fadeOut = BV.physics.smoothstep(0.955, 1.0, p);
        var skyR = minDim * (0.34 - 0.29 * interiorT);

        ctx2d.save();
        ctx2d.globalAlpha = insideMix * (1 - fadeOut * 0.9);
        ctx2d.translate(cx, cy);
        ctx2d.scale(1 - spaghetti * 0.55, 1 + spaghetti * 0.9);

        var skyGrad = ctx2d.createRadialGradient(0, 0, skyR * 0.2, 0, 0, skyR * 1.25);
        skyGrad.addColorStop(0.0, 'rgba(127, 184, 255, 0.42)');
        skyGrad.addColorStop(0.78, 'rgba(255, 246, 229, 0.92)');
        skyGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx2d.fillStyle = skyGrad;
        ctx2d.beginPath();
        ctx2d.arc(0, 0, skyR * 1.25, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }
    }

    // 조향(steer)으로 이동한 블랙홀 중심의 화면 좌표 (CSS px)
    var lastSteer = { x: 0, y: 0, progress: 0, roll: 0, suck: 0 };
    function getCenter() {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      if (mode !== 'webgl2') {
        var mDim = Math.min(vw, vh);
        var sR = mDim * (0.09 + 0.24 * Math.pow(Math.min(lastSteer.progress / 0.79, 1), 0.9));
        return {
          x: vw * 0.5 - lastSteer.x * (vw * 0.5 + sR * 1.08),
          y: vh * 0.5 + lastSteer.y * (vh * 0.5 + sR * 1.08)
        };
      }
      return projectSteeredCenter(lastSteer.x, lastSteer.y, lastSteer.progress, vw, vh, lastSteer.roll, lastSteer.suck);
    }

    // 현재 화면에 투영된 블랙홀 그림자 반지름 (CSS px) — 유선 차폐·Stage 3 광자 포획·중앙 전진 공용 기준
    function getShadowRadius() {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var minDim = Math.min(vw, vh) || 1;
      if (mode !== 'webgl2') {
        return minDim * (0.09 + 0.24 * Math.pow(Math.min((lastSteer.progress || 0) / 0.79, 1), 0.9));
      }
      var camInfo = steerCamera(lastSteer.progress || 0, vw, vh, lastSteer.suck || 0);
      return (Math.tan(Math.asin(Math.min(2.6 / camInfo.camDist, 0.97))) / camInfo.fovScale) * minDim;
    }

    // Stage 3 광자 발사: 실제 투영 그림자 반경(shadowPx = 2.60 r_s)에 맞춘 2D 슈바르츠실트 측지선 적분
    function spawnPhoton(startX, startY, targetX, targetY) {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var center0 = getCenter();
      var cx = center0.x;
      var cy = center0.y;
      var minDim = Math.min(vw, vh);

      var shadowPx = getShadowRadius();
      var rsPx = Math.max(shadowPx / 2.6, 1);
      // 2D 측지선 적분에서 광자구(1.5 * simRs)가 시각적 그림자 가장자리(shadowPx)에 일치하도록 스케일 보정
      var simRs = Math.max(shadowPx / 1.55, 1);

      var relX = startX - cx;
      var relY = startY - cy;
      var distToCenter = Math.hypot(relX, relY);
      if (distToCenter < shadowPx * 1.02) {
        return null;
      }

      var dx = targetX - startX;
      var dy = targetY - startY;
      var len = Math.hypot(dx, dy);

      var vx;
      var vy;
      if (len > 14) {
        vx = dx / len;
        vy = dy / len;
      } else {
        // 단일 클릭: 그림자 외곽과의 거리에 따라 포획(b < 2.60 r_s) · 공전(2.60~3.25 r_s) · 굴절 탈출이 고르게 나오도록 조준
        var ux = -relX / distToCenter;
        var uy = -relY / distToCenter;
        var perpX = -uy;
        var perpY = ux;
        var distT = BV.physics.clamp((distToCenter - shadowPx) / Math.max(minDim * 0.32, shadowPx * 0.75), 0, 1);
        var bTarget = simRs * (1.75 + distT * 2.15);
        var sinAng = BV.physics.clamp(bTarget / Math.max(distToCenter, 1), 0, 0.92);
        var cosAng = Math.sqrt(Math.max(0, 1 - sinAng * sinAng));
        var side = startX >= cx ? 1 : -1;
        vx = ux * cosAng + perpX * sinAng * side;
        vy = uy * cosAng + perpY * sinAng * side;
        var vLen = Math.hypot(vx, vy) || 1;
        vx /= vLen;
        vy /= vLen;
      }

      var h = Math.abs(relX * vy - relY * vx);
      // 2D 측지선의 임계 충돌 매개변수 b_c = (3√3/2) * simRs ≈ 2.60 * simRs 와 r_s 표기를 일치시킴
      var impactRatio = h / simRs;

      var photon = {
        x: relX,
        y: relY,
        vx: vx,
        vy: vy,
        h2: h * h,
        rsPx: rsPx,
        simRs: simRs,
        shadowPx: shadowPx,
        impactRatio: impactRatio,
        minR: distToCenter,
        trail: [{ x: startX, y: startY }],
        alive: true,
        age: 0,
        maxAge: 3.4,
        outcome: null,
        color: '#FFF6E5'
      };

      photons.push(photon);
      if (photons.length > 18) {
        photons.shift();
      }
      return photon;
    }

    // 강착원반 휩쓸림 플라즈마 스트릭: 블랙홀 중심을 도는 납작한 타원 궤도를 따라
    // 원반 회전 방향(화면 아래쪽 = 왼→오, 위쪽 = 오→왼)으로 흐르는 호박색·백열 유선 + 우주선 곁을 스치는 고속 유선
    var streaks = [];
    var STREAK_COUNT = 110;
    function seedStreak(st, fresh) {
      st.a = Math.random() * Math.PI * 2;
      st.r = 0.32 + Math.pow(Math.random(), 0.7) * 1.25; // minDim 배수 궤도 반경
      st.flat = 0.26 + Math.random() * 0.16;
      st.len = 0.10 + Math.random() * 0.22; // 꼬리 길이(rad)
      st.w = 0.6 + Math.random() * 1.6;
      st.hot = Math.random();
      st.life = fresh ? Math.random() : 0;
      st.rush = Math.random() < 0.22; // 우주선 곁을 스치는 근접 고속 유선
      if (st.rush) {
        st.y = 0.55 + Math.random() * 0.4; // 화면 높이 비율
        st.x = Math.random() * 1.4 - 0.2;
        st.v = 0.9 + Math.random() * 1.1; // 화면 폭/초
        st.len = 0.06 + Math.random() * 0.12;
      }
    }
    for (var si = 0; si < STREAK_COUNT; si++) { streaks.push({}); seedStreak(streaks[si], true); }

    function drawSweepStreaks(dt, state, vw, vh, cx, cy) {
      var amt = state.reducedMotion ? 0 : (state.sweep || 0);
      if (amt < 0.02) return;
      var minDim = Math.min(vw, vh);
      var roll = state.camRoll || 0;
      // 블랙홀 그림자 화면 반지름: 원반 뒤쪽(화면 위쪽 반원) 유선은 그림자 뒤로 숨김
      var shadowPx = getShadowRadius();
      photonCtx.save();
      photonCtx.globalCompositeOperation = 'lighter';
      photonCtx.lineCap = 'round';
      for (var i = 0; i < streaks.length; i++) {
        var st = streaks[i];
        st.life = Math.min(1, st.life + dt * 0.8);
        var fade = Math.sin(Math.min(st.life, 1) * Math.PI * 0.5);
        var col = st.hot > 0.7 ? '255, 240, 214' : (st.hot > 0.3 ? '255, 178, 92' : '232, 112, 52');
        if (st.rush) {
          st.x += dt * st.v * (0.6 + amt);
          if (st.x > 1.25) { seedStreak(st, false); st.x = -0.25; continue; }
          var x1 = st.x * vw;
          var y1 = st.y * vh + Math.sin(st.x * 6 + st.hot * 9) * 10;
          var x0 = x1 - st.len * vw * (0.6 + amt);
          var g = photonCtx.createLinearGradient(x0, y1, x1, y1);
          g.addColorStop(0, 'rgba(' + col + ', 0)');
          g.addColorStop(1, 'rgba(' + col + ', ' + (0.55 * amt * fade).toFixed(3) + ')');
          photonCtx.strokeStyle = g;
          photonCtx.lineWidth = st.w * 1.2;
          photonCtx.beginPath();
          photonCtx.moveTo(x0, y1 - (x1 - x0) * Math.tan(roll) * 0.3);
          photonCtx.lineTo(x1, y1);
          photonCtx.stroke();
          continue;
        }
        // 케플러식: 안쪽일수록 빠름. 화면상 반시계(아래쪽 왼→오)
        var omega = (0.9 / Math.pow(st.r, 1.3)) * (0.5 + amt);
        st.a += dt * omega;
        var rx = st.r * minDim;
        var ry = rx * st.flat;
        var cosR = Math.cos(roll);
        var sinR = Math.sin(roll);
        photonCtx.beginPath();
        var penUp = true;
        var segs = 6;
        for (var k = 0; k <= segs; k++) {
          var aa = st.a - st.len * (0.7 + amt) + (k / segs) * st.len * (0.7 + amt);
          var ex = Math.cos(aa) * rx;
          var ey = -Math.sin(aa) * ry;
          // 원반 뒤쪽(화면 위쪽 반원) 점이 그림자(렌즈로 커 보이는 영역) 안이면 그리지 않음
          if (Math.sin(aa) > 0 && Math.hypot(ex, ey) < shadowPx * 1.7) { penUp = true; continue; }
          var px = cx + ex * cosR - ey * sinR;
          var py = cy + ex * sinR + ey * cosR;
          if (penUp) { photonCtx.moveTo(px, py); penUp = false; } else photonCtx.lineTo(px, py);
        }
        // 앞쪽(화면 아래쪽 반원)은 밝게, 뒤쪽은 어둡게
        var front = 0.45 + 0.55 * Math.max(0, -Math.sin(st.a));
        photonCtx.strokeStyle = 'rgba(' + col + ', ' + (0.5 * amt * fade * front).toFixed(3) + ')';
        photonCtx.lineWidth = st.w;
        photonCtx.stroke();
        if (st.a > Math.PI * 40) st.a -= Math.PI * 40;
      }
      photonCtx.restore();
    }

    function updateAndRenderPhotons(dt, state) {
      if (!photonCtx) return;
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var center = getCenter();
      var cx = center.x;
      var cy = center.y;
      var maxEscape = Math.hypot(vw, vh) * 0.72;

      photonCtx.clearRect(0, 0, vw, vh);
      drawSweepStreaks(dt, state, vw, vh, cx, cy);

      // Stage 3을 벗어나면 남은 광자만 부드럽게 페이드아웃
      if (photons.length === 0) return;

      var speed = state.reducedMotion ? 260 : 520;
      var subSteps = 6;
      var subDt = (Math.min(dt, 0.05) * speed) / subSteps;

      for (var i = photons.length - 1; i >= 0; i--) {
        var ph = photons[i];
        ph.age += dt;

        if (ph.alive) {
          for (var step = 0; step < subSteps; step++) {
            var r = Math.hypot(ph.x, ph.y);
            if (r < ph.minR) ph.minR = r;

            if (r <= ph.shadowPx * 0.96) {
              ph.alive = false;
              ph.outcome = 'captured';
              ph.color = '#D9553B';
              if (onPhotonOutcome) onPhotonOutcome(ph);
              break;
            }

            if (r > maxEscape) {
              ph.alive = false;
              ph.outcome = ph.minR < ph.shadowPx * 1.38 ? 'orbit' : 'deflected';
              ph.color = ph.outcome === 'orbit' ? '#7FB8FF' : '#F59E3D';
              if (onPhotonOutcome) onPhotonOutcome(ph);
              break;
            }

            // 2D 슈바르츠실트 영측지선 RK2(중간점) 적분
            var rSafe = Math.max(r, ph.simRs * 0.5);
            var r5 = rSafe * rSafe * rSafe * rSafe * rSafe;
            var coeff1 = (-1.5 * ph.simRs * ph.h2) / Math.max(r5, 1e-3);
            var mvx = ph.vx + coeff1 * ph.x * (subDt * 0.5);
            var mvy = ph.vy + coeff1 * ph.y * (subDt * 0.5);
            var mvMag = Math.hypot(mvx, mvy) || 1;
            mvx /= mvMag;
            mvy /= mvMag;
            var mx = ph.x + mvx * (subDt * 0.5);
            var my = ph.y + mvy * (subDt * 0.5);

            var mr = Math.max(Math.hypot(mx, my), ph.simRs * 0.5);
            var mr5 = mr * mr * mr * mr * mr;
            var coeff2 = (-1.5 * ph.simRs * ph.h2) / Math.max(mr5, 1e-3);
            ph.vx += coeff2 * mx * subDt;
            ph.vy += coeff2 * my * subDt;

            var vMag = Math.hypot(ph.vx, ph.vy) || 1;
            ph.vx /= vMag;
            ph.vy /= vMag;

            ph.x += ph.vx * subDt;
            ph.y += ph.vy * subDt;
          }

          if (ph.minR < ph.shadowPx * 1.38 && ph.outcome === null) {
            ph.color = '#7FB8FF';
          }

          ph.trail.push({ x: cx + ph.x, y: cy + ph.y });
          if (ph.trail.length > 120) {
            ph.trail.shift();
          }
        }

        var lifeRatio = 1 - Math.max(0, (ph.age - 1.5) / (ph.maxAge - 1.5));
        if (state.stageIndex !== 2) {
          lifeRatio *= 0.65;
        }

        if (ph.age >= ph.maxAge || lifeRatio <= 0.01) {
          photons.splice(i, 1);
          continue;
        }

        // 광자 궤적 그리기
        if (ph.trail.length > 1) {
          photonCtx.save();
          photonCtx.lineCap = 'round';
          photonCtx.lineJoin = 'round';
          photonCtx.strokeStyle = ph.color;
          photonCtx.shadowColor = ph.color;
          photonCtx.shadowBlur = 10;

          for (var t = 1; t < ph.trail.length; t++) {
            var segAlpha = (t / ph.trail.length) * lifeRatio * 0.92;
            photonCtx.globalAlpha = segAlpha;
            photonCtx.lineWidth = 1.2 + (t / ph.trail.length) * 1.8;
            photonCtx.beginPath();
            photonCtx.moveTo(ph.trail[t - 1].x, ph.trail[t - 1].y);
            photonCtx.lineTo(ph.trail[t].x, ph.trail[t].y);
            photonCtx.stroke();
          }

          // 선두 광자 입자
          if (ph.alive) {
            var head = ph.trail[ph.trail.length - 1];
            photonCtx.globalAlpha = lifeRatio;
            photonCtx.fillStyle = '#FFF6E5';
            photonCtx.beginPath();
            photonCtx.arc(head.x, head.y, 3.2, 0, Math.PI * 2);
            photonCtx.fill();
          }

          photonCtx.restore();
        }
      }
    }

    function render(state, dt, nowMs) {
      updateAdaptiveQuality(nowMs);
      lastSteer.x = viewSteerX(state);
      lastSteer.y = viewSteerY(state);
      lastSteer.progress = state.progress || 0;
      lastSteer.roll = state.camRoll || 0;
      lastSteer.suck = state.suck || 0;

      if (mode === 'webgl2') {
        if (!contextLost && gl && program) {
          gl.useProgram(program);
          gl.bindVertexArray(vao);
          gl.uniform2f(uniforms.resolution, width, height);
          gl.uniform1f(uniforms.time, state.time);
          gl.uniform1f(uniforms.progress, state.progress);
          gl.uniform1f(uniforms.radius, state.rRs);
          gl.uniform2f(uniforms.mouse, state.mouseX, state.mouseY);
          gl.uniform2f(uniforms.steer, viewSteerX(state), viewSteerY(state));
          gl.uniform1f(uniforms.sweepYaw, state.sweepYaw || 0);
          gl.uniform1f(uniforms.roll, state.camRoll || 0);
          gl.uniform1f(uniforms.sweep, state.reducedMotion ? 0 : (state.sweep || 0));
          gl.uniform1f(uniforms.suck, state.suck || 0);
          gl.uniform1f(uniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);
          gl.uniform1f(uniforms.quality, quality);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      } else {
        renderCanvas2D(state);
      }

      updateAndRenderPhotons(dt, state);
    }

    function clearPhotons() {
      photons.length = 0;
      if (photonCtx) {
        photonCtx.clearRect(0, 0, window.innerWidth || 1, window.innerHeight || 1);
      }
    }

    initWebGL2();
    resize();

    return {
      resize: resize,
      render: render,
      spawnPhoton: spawnPhoton,
      getCenter: getCenter,
      getShadowRadius: getShadowRadius,
      clearPhotons: clearPhotons,
      getMode: function () {
        return mode;
      }
    };
  }

  BV.createRenderer = createBlackholeRenderer;
})(window);
