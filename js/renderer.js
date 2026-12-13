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

    function initWebGL2() {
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
        reducedMotion: gl.getUniformLocation(program, 'u_reducedMotion'),
        quality: gl.getUniformLocation(program, 'u_quality')
      };

      mode = 'webgl2';
    }

    function initCanvas2DFallback() {
      mode = 'canvas2d';
      gl = null;
      ctx2d = glCanvas.getContext('2d');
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

    // Canvas 2D 안전 폴백 렌더링 (WebGL 미지원 환경)
    function renderCanvas2D(state) {
      if (!ctx2d) return;
      var w = width;
      var h = height;
      var cx = w * 0.5 + state.mouseX * w * 0.03 - (state.steerX || 0) * 0.7 * w * 0.5;
      var cy = h * 0.5 + state.mouseY * h * 0.03 + (state.steerY || 0) * 0.55 * h * 0.5;
      var minDim = Math.min(w, h);
      var p = state.progress;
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
          var rawR = st.dist * Math.max(w, h) * 0.65;
          var deflectedR = rawR + (shadowR * shadowR) / Math.max(rawR, shadowR * 0.75) * 0.65;
          var sx = cx + Math.cos(st.angle + state.time * 0.01 * motion) * deflectedR;
          var sy = cy + Math.sin(st.angle + state.time * 0.01 * motion) * deflectedR;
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
    var lastSteer = { x: 0, y: 0 };
    function getCenter() {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      return {
        x: vw * 0.5 - lastSteer.x * 0.7 * vw * 0.5,
        y: vh * 0.5 + lastSteer.y * 0.55 * vh * 0.5
      };
    }

    // Stage 3 광자 발사: 2D 슈바르츠실트 측지선 적분
    function spawnPhoton(startX, startY, targetX, targetY) {
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var center0 = getCenter();
      var cx = center0.x;
      var cy = center0.y;
      var minDim = Math.min(vw, vh);

      // 현재 Stage 3 블랙홀 그림자에 맞춘 시뮬레이션 슈바르츠실트 반지름(px)
      var rsPx = minDim * 0.078;

      var dx = targetX - startX;
      var dy = targetY - startY;
      var len = Math.hypot(dx, dy);

      var vx;
      var vy;
      if (len > 14) {
        vx = dx / len;
        vy = dy / len;
      } else {
        // 단일 클릭: 블랙홀 중심 근처를 향하되 클릭 위치 오프셋에 따라 임계 매개변수 전후가 자연스럽게 나오도록 조준
        var toCenterX = cx - startX;
        var toCenterY = cy - startY;
        var distToCenter = Math.hypot(toCenterX, toCenterY);
        if (distToCenter < rsPx * 1.3) {
          return null;
        }
        var ux = toCenterX / distToCenter;
        var uy = toCenterY / distToCenter;
        var perpX = -uy;
        var perpY = ux;
        // 화면 바깥에서 클릭할수록 약간 더 큰 충돌 매개변수 부여
        var bias = ((startX - cx) / Math.max(minDim * 0.5, 1)) * 0.24 + 0.16;
        vx = ux + perpX * bias;
        vy = uy + perpY * bias;
        var vLen = Math.hypot(vx, vy);
        vx /= vLen;
        vy /= vLen;
      }

      var relX = startX - cx;
      var relY = startY - cy;
      var h = Math.abs(relX * vy - relY * vx);
      var impactRatio = h / Math.max(rsPx, 1);

      var photon = {
        x: relX,
        y: relY,
        vx: vx,
        vy: vy,
        h2: h * h,
        rsPx: rsPx,
        impactRatio: impactRatio,
        minR: Math.hypot(relX, relY),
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

    function updateAndRenderPhotons(dt, state) {
      if (!photonCtx) return;
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var center = getCenter();
      var cx = center.x;
      var cy = center.y;
      var maxEscape = Math.hypot(vw, vh) * 0.72;

      photonCtx.clearRect(0, 0, vw, vh);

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

            if (r <= ph.rsPx * 1.18) {
              ph.alive = false;
              ph.outcome = 'captured';
              ph.color = '#D9553B';
              if (onPhotonOutcome) onPhotonOutcome(ph);
              break;
            }

            if (r > maxEscape) {
              ph.alive = false;
              ph.outcome = ph.minR < ph.rsPx * 2.15 ? 'orbit' : 'deflected';
              ph.color = ph.outcome === 'orbit' ? '#7FB8FF' : '#F59E3D';
              if (onPhotonOutcome) onPhotonOutcome(ph);
              break;
            }

            // 2D 슈바르츠실트 영측지선 가속도
            var r5 = Math.pow(Math.max(r, ph.rsPx * 0.5), 5);
            var coeff = (-1.5 * ph.rsPx * ph.h2) / Math.max(r5, 1e-3);
            ph.vx += coeff * ph.x * subDt;
            ph.vy += coeff * ph.y * subDt;

            var vMag = Math.hypot(ph.vx, ph.vy) || 1;
            ph.vx /= vMag;
            ph.vy /= vMag;

            ph.x += ph.vx * subDt;
            ph.y += ph.vy * subDt;
          }

          if (ph.minR < ph.rsPx * 2.15 && ph.outcome === null) {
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
      lastSteer.x = state.steerX || 0;
      lastSteer.y = state.steerY || 0;

      if (mode === 'webgl2' && gl && program) {
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(uniforms.resolution, width, height);
        gl.uniform1f(uniforms.time, state.time);
        gl.uniform1f(uniforms.progress, state.progress);
        gl.uniform1f(uniforms.radius, state.rRs);
        gl.uniform2f(uniforms.mouse, state.mouseX, state.mouseY);
        gl.uniform2f(uniforms.steer, state.steerX || 0, state.steerY || 0);
        gl.uniform1f(uniforms.reducedMotion, state.reducedMotion ? 1.0 : 0.0);
        gl.uniform1f(uniforms.quality, quality);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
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
      clearPhotons: clearPhotons,
      getMode: function () {
        return mode;
      }
    };
  }

  BV.createRenderer = createBlackholeRenderer;
})(window);
