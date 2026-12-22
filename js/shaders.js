(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  var VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

const vec2 POSITIONS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

out vec2 v_uv;

void main() {
  vec2 pos = POSITIONS[gl_VertexID];
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

  var FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_progress;
uniform float u_radius;
uniform vec2 u_mouse;
uniform vec2 u_steer;
uniform float u_sweepYaw;
uniform float u_roll;
uniform float u_sweep;
uniform float u_suck;
uniform float u_reducedMotion;
uniform float u_quality;

const float PI = 3.14159265359;
const float RS = 1.0;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * noise2D(p);
    p = rot * p * 2.05 + vec2(11.3, 7.7);
    amp *= 0.5;
  }
  return value;
}

// 3D 구면 배경 성단 및 은하수 성운 (중력 렌즈에 의해 자연스럽게 아인슈타인 링 형성)
vec3 sampleStarfield(vec3 dir, float blueshift) {
  vec3 d = normalize(dir);
  vec3 col = vec3(0.0012, 0.0018, 0.0032);

  // 은하수 먼지 띠 (기울어진 적도면)
  vec3 galNormal = normalize(vec3(0.32, 0.88, -0.35));
  float galLat = abs(dot(d, galNormal));
  float band = exp(-galLat * galLat * 16.0);
  vec2 galUv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 2.2;
  float dust = fbm2D(galUv + vec2(1.4, -0.8));
  float rift = smoothstep(0.32, 0.72, fbm2D(galUv * 2.1 + vec2(4.2, 1.9)));
  vec3 milky = mix(vec3(0.032, 0.046, 0.088), vec3(0.11, 0.095, 0.14), dust);
  col += milky * band * (0.35 + 0.65 * (1.0 - rift * 0.55)) * 0.28;

  // 다층 별무리 (큐브 매핑 기반 이음새 없는 격자)
  vec3 absD = abs(d);
  vec2 faceUv;
  float faceId = 0.0;
  if (absD.x >= absD.y && absD.x >= absD.z) {
    faceUv = d.yz / max(absD.x, 1e-4);
    faceId = d.x > 0.0 ? 1.0 : 2.0;
  } else if (absD.y >= absD.x && absD.y >= absD.z) {
    faceUv = d.xz / max(absD.y, 1e-4);
    faceId = d.y > 0.0 ? 3.0 : 4.0;
  } else {
    faceUv = d.xy / max(absD.z, 1e-4);
    faceId = d.z > 0.0 ? 5.0 : 6.0;
  }

  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 42.0 : 88.0;
    vec2 grid = faceUv * scale + vec2(faceId * 17.3 + float(layer) * 31.7);
    vec2 cell = floor(grid);
    vec2 local = fract(grid) - 0.5;
    float rnd = hash12(cell + float(layer) * 19.1);
    float threshold = layer == 0 ? 0.962 : 0.975;
    if (rnd > threshold) {
      vec2 jitter = vec2(hash12(cell + 3.1), hash12(cell + 8.7)) - 0.5;
      float dist = length(local - jitter * 0.62);
      float size = mix(0.045, 0.125, fract(rnd * 97.3));
      float star = exp(-dist * dist / (size * size));
      float temp = hash12(cell + 14.2);
      vec3 starTint = mix(
        vec3(1.0, 0.80, 0.58),
        mix(vec3(0.95, 0.97, 1.0), vec3(0.65, 0.82, 1.0), smoothstep(0.45, 1.0, temp)),
        smoothstep(0.0, 0.55, temp)
      );
      float bright = layer == 0 ? 1.45 : 0.85;
      col += starTint * star * bright * (0.65 + 0.55 * band);
    }
  }

  // Stage 4 중력 청색편이 색온도 이동
  if (blueshift > 0.001) {
    vec3 blueTint = vec3(0.54, 0.78, 1.18);
    col = mix(col, col * blueTint * 1.42, clamp(blueshift, 0.0, 1.0));
  }

  return col;
}

// 강착원반 흑체 복사 + 상대론적 도플러 비밍 샘플링
vec4 sampleAccretionDisk(vec3 hitPos, vec3 rayDir, float rotTime, float diskBoost) {
  float r = length(hitPos.xz);
  float rIn = 1.68;
  float rOut = 9.4;

  if (r < rIn || r > rOut) {
    return vec4(0.0);
  }

  float radialT = clamp((r - rIn) / (rOut - rIn), 0.0, 1.0);
  float innerEdge = smoothstep(rIn, rIn + 0.42, r);
  float outerEdge = 1.0 - smoothstep(rOut - 2.6, rOut, r);
  float radialEnvelope = innerEdge * outerEdge * pow(1.0 - radialT, 1.15);

  // 케플러식 차등 회전 + 나선 필라멘트 노이즈 (전면 왼→오 회전: 시계방향, 내측이 앞서는 후행 나선)
  float angle = atan(hitPos.z, hitPos.x);
  float omega = 1.65 / pow(max(r, 1.0), 1.35);
  float swirlAngle = angle + rotTime * omega - log(max(r, 1.0)) * 2.9;

  vec2 polarA = vec2(cos(swirlAngle), sin(swirlAngle)) * (r * 0.52);
  vec2 polarB = vec2(cos(swirlAngle * 2.0 + 1.3), sin(swirlAngle * 2.0 + 1.3)) * (r * 0.92);
  float streak = fbm2D(polarA + vec2(r * 0.85, -rotTime * 0.14));
  float fine = noise2D(polarB + vec2(rotTime * 0.25, r * 2.4));

  // 동심 플라즈마 링과 필라멘트 대비
  float rings = 0.62 + 0.38 * sin(r * 4.4 - rotTime * 0.7 + streak * 3.8);
  float density = radialEnvelope * (0.38 + 0.82 * streak) * (0.72 + 0.38 * fine) * rings;

  // 접선 회전 속도 벡터 (전면 왼→오 회전: 좌측 접근 -> 밝은 백열 도플러 비밍, 우측 후퇴 -> 적색편이)
  vec3 tangent = normalize(vec3(hitPos.z, 0.0, -hitPos.x));
  float beta = clamp(sqrt(0.75 / max(r, 1.1)), 0.12, 0.62);
  float cosTheta = dot(tangent, normalize(rayDir));
  float gamma = inversesqrt(max(1.0 - beta * beta, 0.15));
  float doppler = 1.0 / max(gamma * (1.0 + beta * cosTheta), 0.35);
  float beaming = pow(clamp(doppler, 0.42, 2.15), 2.35);

  // 물리 색온도 팔레트: 외곽 심홍 -> 중간 태양 호박색 -> 내측 백열 백금 -> 강한 도플러 아이스블루 힌트
  vec3 colRed = vec3(0.74, 0.21, 0.11);
  vec3 colAmber = vec3(0.96, 0.62, 0.24);
  vec3 colWhiteHot = vec3(1.0, 0.96, 0.89);
  vec3 colBlueHot = vec3(0.68, 0.86, 1.0);

  float heat = clamp((1.0 - radialT) * 0.75 + (beaming - 0.8) * 0.42 + fine * 0.18, 0.0, 1.35);
  vec3 baseCol = mix(colRed, colAmber, smoothstep(0.05, 0.48, heat));
  baseCol = mix(baseCol, colWhiteHot, smoothstep(0.45, 0.92, heat));
  baseCol = mix(baseCol, colBlueHot, smoothstep(0.95, 1.35, heat) * 0.38);

  float intensity = density * beaming * diskBoost * 1.65;
  return vec4(baseCol * intensity, clamp(density * 0.92, 0.0, 0.95));
}

// 조향 최대 회전각 (renderer.js steerCamera 와 동일 공식 유지)
// 밝은 강착원반 반경(≈7 r_s, rOut 9.4 중 빛이 대부분 모인 영역)의 각반지름만큼 화면 가장자리 각 너머로
// 블랙홀 중심을 보내 그림자는 화면 밖, 원반 바깥 빛만 끝자락에 보일 듯 말 듯 걸치게 한다.
vec2 steerMaxAngles(vec2 halfExt, float fovScale, float camDist) {
  // 원반은 옆에서 보면 납작해 상하 방향은 얇은 반경(≈3.6 r_s)만 넘기면 충분
  vec2 diskAng = asin(clamp(vec2(7.0, 3.6) * RS / camDist, 0.0, 0.97));
  vec2 edgeAng = atan(halfExt * fovScale);
  return min(edgeAng + diskAng, vec2(2.0, 1.55));
}

// ACES 필름 톤매핑
vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// 사건의 지평선 내부 (Stage 5~6): Sky Circle 수축 + 조석 스파게티화
vec3 renderInterior(vec2 uvCentered, float progress, float rotTime, vec2 mouse, vec2 halfExt) {
  float interiorT = smoothstep(0.76, 1.0, progress);
  float spaghetti = smoothstep(0.88, 0.99, progress);
  float singularityFade = smoothstep(0.955, 1.0, progress);

  // 스파게티화 UV 왜곡: 세로 신장, 가로 압축
  vec2 p = uvCentered;
  p.x *= mix(1.0, 2.35, spaghetti);
  p.y *= mix(1.0, 0.46, spaghetti);

  // 마우스 시점 미세 회전
  // 외부 우주가 좁아지는 Sky Circle 반지름
  float skyRadius = mix(0.62, 0.075, pow(interiorT, 0.85));
  // 조향 끝(±1)에서 Sky Circle 중심이 화면 가장자리 + 반지름 0.85배 밖 → 광륜만 보일 듯 말 듯
  vec2 skyCenter = vec2(mouse.x * 0.22, 0.08 + mouse.y * 0.18) - u_steer * (halfExt + vec2(skyRadius * 0.85));
  vec2 rel = p - skyCenter;
  float dist = length(rel);
  float edge = smoothstep(skyRadius + 0.045, skyRadius - 0.02, dist);

  // 색수차 분리 (조석력 극대화 연출)
  float ca = spaghetti * 0.032;
  vec3 skyCol = vec3(0.0);
  if (dist < skyRadius + 0.18) {
    vec2 dir2 = rel / max(skyRadius, 0.02);
    float z = sqrt(max(1.0 - min(dot(dir2, dir2), 0.98), 0.02));
    vec3 rayR = normalize(vec3(dir2.x * (1.0 + ca), dir2.y * (1.0 + ca), -z));
    vec3 rayG = normalize(vec3(dir2.x, dir2.y, -z));
    vec3 rayB = normalize(vec3(dir2.x * (1.0 - ca), dir2.y * (1.0 - ca), -z));

    // 내부로 쏟아지는 외부 우주의 청색편이 별빛
    float sR = sampleStarfield(rayR, 0.75).r;
    float sG = sampleStarfield(rayG, 0.85).g;
    float sB = sampleStarfield(rayB, 1.0).b;
    skyCol = vec3(sR, sG, sB) * (1.8 + spaghetti * 1.4);

    // Sky Circle 테두리 코어스틱(Caustic) 청백 광륜 (이음새 없는 원형 노이즈)
    float rim = exp(-pow((dist - skyRadius) / max(skyRadius * 0.068, 0.012), 2.0));
    float ang = atan(rel.y, rel.x) + rotTime * 0.35;
    float swirl = noise2D(vec2(cos(ang), sin(ang)) * 3.2 + vec2(dist * 6.0));
    vec3 causticCol = mix(vec3(0.55, 0.80, 1.0), vec3(1.0, 0.96, 0.90), swirl);
    skyCol = skyCol * edge + causticCol * rim * (1.28 - singularityFade * 0.9);
  }

  // Stage 6 종단 세로 조석 광선 (스파게티화 잔광)
  if (spaghetti > 0.01) {
    float verticalStreak = exp(-abs(rel.x) * mix(12.0, 32.0, spaghetti)) * exp(-abs(rel.y) * 1.4);
    float flicker = 0.75 + 0.25 * noise2D(vec2(rel.y * 8.0, rotTime * 1.5));
    skyCol += vec3(0.72, 0.85, 1.0) * verticalStreak * spaghetti * 0.55 * flicker;
  }

  // 특이점 도달 시 고요한 순흑 침잠
  skyCol *= (1.0 - singularityFade * 0.92);
  return skyCol;
}

void main() {
  vec2 res = max(u_resolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  // 휩쓸림 카메라 롤 (화면 기울어짐)
  float cr = cos(u_roll);
  float sr = sin(u_roll);
  uv = vec2(cr * uv.x - sr * uv.y, sr * uv.x + cr * uv.y);
  // 화면 반폭·반높이 (uv 단위): 조향 시 블랙홀이 화면 밖으로 나가지 않게 하는 기준
  vec2 halfExt = 0.5 * res / min(res.x, res.y);
  float motionScale = mix(1.0, 0.14, u_reducedMotion);
  float rotTime = u_time * motionScale;

  // Stage 5~6 지평선 내부 전환 비율
  float insideMix = smoothstep(0.755, 0.835, u_progress);

  vec3 exteriorCol = vec3(0.0);
  if (insideMix < 0.999) {
    // 진행률에 따른 카메라 거리 (시각적 웅장함을 위한 연속 보간)
    float pExt = clamp(u_progress / 0.79, 0.0, 1.0);
    float camDist = mix(21.5, 2.75, pow(pExt, 0.76));
    // 휩쓸려 서서히 빨려듦: 카메라 거리 최대 22% 단축 (스크롤 진행률은 그대로)
    camDist *= 1.0 - 0.22 * u_suck;

    // 마우스와 구간에 따른 관측 경사각 (Stage 2에서 원반 기울기 인터랙션 극대화)
    float stage2Focus = smoothstep(0.10, 0.26, u_progress) * (1.0 - smoothstep(0.45, 0.62, u_progress));
    float basePitch = mix(0.21, 0.31, stage2Focus) + mix(0.0, -0.14, smoothstep(0.42, 0.74, u_progress));
    float pitch = clamp(basePitch + u_mouse.y * mix(0.16, 0.36, stage2Focus), -0.58, 0.68);
    // u_sweepYaw: 강착원반 휩쓸림으로 누적된 궤도 공전각 (원반 전면 왼→오 회전 방향 = yaw 증가)
    float yaw = u_mouse.x * 0.28 + u_steer.x * 0.45 + u_sweepYaw + sin(rotTime * 0.08) * 0.03 * (1.0 - u_reducedMotion);

    vec3 camPos = vec3(
      sin(yaw) * cos(pitch),
      sin(pitch),
      cos(yaw) * cos(pitch)
    ) * camDist;

    // 카메라 기저 벡터 (블랙홀 중심 주시)
    vec3 forward = normalize(-camPos);
    vec3 worldUp = vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(forward, worldUp));
    vec3 up = cross(right, forward);

    // Stage 4 상대론적 수차(Aberration) 및 세로 모바일 화면 구도 보정
    float blueshift = smoothstep(0.50, 0.76, u_progress);
    float aspect = res.x / res.y;
    float portraitAdjust = aspect < 0.85 ? mix(1.22, 1.0, clamp((aspect - 0.45) / 0.40, 0.0, 1.0)) : 1.0;
    float fovScale = mix(0.88, 1.18, blueshift) * portraitAdjust;
    // 조향 = 3D 구면 시선 회전: 카메라 기저 자체를 yaw(카메라 up 축)·pitch(카메라 right 축)로 회전.
    // steer ±1 끝에서 블랙홀 중심이 '화면 가장자리 각 + 그림자 각반지름'에 오도록 해
    // 검은 그림자는 화면 밖, 강착원반·광륜 빛만 가장자리에 보일 듯 말 듯 걸친다.
    vec2 steerMax = steerMaxAngles(halfExt, fovScale, camDist);
    float sYaw = u_steer.x * steerMax.x;
    float sPitch = u_steer.y * steerMax.y;
    vec3 f1 = forward * cos(sYaw) + right * sin(sYaw);
    vec3 r1 = right * cos(sYaw) - forward * sin(sYaw);
    vec3 f2 = f1 * cos(sPitch) + up * sin(sPitch);
    vec3 u2 = up * cos(sPitch) - f1 * sin(sPitch);
    vec3 rayDir = normalize(f2 + (uv.x * r1 + uv.y * u2) * fovScale);

    // 슈바르츠실트 영측지선 (Null Geodesic) 3D 레이마칭
    // d^2(pos)/dlambda^2 = -1.5 * RS * |pos x dir|^2 * pos / r^5
    vec3 pos = camPos;
    vec3 dir = rayDir;
    vec3 hVec = cross(pos, dir);
    float h2 = dot(hVec, hVec);

    vec3 diskAccum = vec3(0.0);
    float transmittance = 1.0;
    float minR = camDist;
    bool captured = false;

    float diskBoost = mix(1.02, 1.42, smoothstep(0.08, 0.32, u_progress)) * (1.0 - smoothstep(0.68, 0.79, u_progress) * 0.45);
    int maxSteps = u_quality > 0.5 ? 92 : 76;

    for (int i = 0; i < 92; i++) {
      if (i >= maxSteps) break;

      float r = length(pos);
      minR = min(minR, r);

      if (r < RS * 1.015) {
        captured = true;
        break;
      }
      if (r > 56.0 && i > 10) {
        break;
      }

      // 적응형 스텝 크기 (강착원반 평면·광자구 부근 정밀화)
      float stepSize = clamp(r * 0.09, 0.048, 1.42);
      if (r < 5.0) {
        stepSize *= 0.66;
      }

      vec3 prevPos = pos;

      // RK2 (중간점) 측지선 적분
      float r2 = max(r * r, 0.01);
      float r5 = r2 * r2 * r;
      vec3 acc1 = (-1.5 * RS * h2 / max(r5, 0.01)) * pos;
      vec3 midDir = normalize(dir + acc1 * (stepSize * 0.5));
      vec3 midPos = pos + midDir * (stepSize * 0.5);

      float mr = length(midPos);
      float mr2 = max(mr * mr, 0.01);
      float mr5 = mr2 * mr2 * mr;
      vec3 acc2 = (-1.5 * RS * h2 / max(mr5, 0.01)) * midPos;

      dir = normalize(dir + acc2 * stepSize);
      pos = pos + dir * stepSize;

      // 적도 강착원반 평면(y = 0) 교차 검사
      if ((prevPos.y > 0.0 && pos.y <= 0.0) || (prevPos.y < 0.0 && pos.y >= 0.0)) {
        float tHit = abs(prevPos.y) / max(abs(prevPos.y - pos.y), 1e-5);
        vec3 hitPos = mix(prevPos, pos, tHit);
        vec4 diskSample = sampleAccretionDisk(hitPos, dir, rotTime, diskBoost);
        diskAccum += diskSample.rgb * transmittance;
        transmittance *= (1.0 - diskSample.a * 0.72);
        if (transmittance < 0.04) {
          break;
        }
      }
    }

    vec3 bgCol = vec3(0.0);
    if (!captured) {
      bgCol = sampleStarfield(dir, blueshift);
    }

    // 광자구(r = 1.5 r_s) 스친 광선의 날카로운 광자 링 광륜
    float photonRing = exp(-pow((minR - 1.52) / 0.16, 2.0));
    float ringBoost = mix(0.32, 1.15, smoothstep(0.28, 0.56, u_progress));
    vec3 ringCol = mix(vec3(1.0, 0.88, 0.72), vec3(0.62, 0.84, 1.0), blueshift * 0.65);
    vec3 photonGlow = ringCol * photonRing * ringBoost * (captured ? 0.25 : 1.0);

    exteriorCol = bgCol * transmittance + diskAccum + photonGlow;
  }

  vec3 finalCol = exteriorCol;
  if (insideMix > 0.001) {
    vec3 interiorCol = renderInterior(uv, u_progress, rotTime, u_mouse, halfExt);
    finalCol = mix(exteriorCol, interiorCol, insideMix);
  }

  // 미세한 우주 비네팅 (가장자리 HUD 가독성 확보)
  float vignette = 1.0 - smoothstep(0.55, 1.45, length(uv));
  finalCol *= mix(0.76, 1.0, vignette);
  // 휩쓸림 열기: 화면 가장자리 은은한 호박색 글로우
  float heatEdge = smoothstep(0.45, 1.25, length(uv));
  finalCol += vec3(1.0, 0.52, 0.16) * heatEdge * u_sweep * 0.22;

  finalCol = acesToneMap(finalCol);
  finalCol = pow(max(finalCol, vec3(0.0)), vec3(1.0 / 2.15));

  fragColor = vec4(finalCol, 1.0);
}
`;

  BV.shaders = {
    vertex: VERTEX_SHADER_SOURCE,
    fragment: FRAGMENT_SHADER_SOURCE
  };
})(window);
