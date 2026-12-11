(function (global) {
  'use strict';

  var BV = (global.BlackholeVoyage = global.BlackholeVoyage || {});

  // 6개 항해 구간 데이터 (순수 HTML 유니코드·위/아래첨자 공식 사용, em-dash 미사용)
  BV.stages = [
    {
      id: 'stage-1',
      title: '외곽 관측 궤도',
      anchorProgress: 0.0,
      description1:
        '질량이 태양의 1억 배에 이르는 초대질량 블랙홀 SGR-V 외곽입니다. 아직은 중력이 완만해 안정된 궤도를 유지할 수 있지만, 중심의 검은 그림자 둘레에서 배경 별빛이 고리 모양으로 휘어지기 시작합니다.',
      description2:
        '마우스를 움직여 관측창의 시야각을 살짝 기울여 보세요. 스크롤을 내리면 본격적인 하강이 시작됩니다.',
      formulaHtml: '기준 천체: SGR-V · M = 10<sup>8</sup> M<sub>☉</sub> · r<sub>s</sub> = 2GM / c<sup>2</sup> ≈ 2.95 × 10<sup>8</sup> km',
      statusLabel: '안전 궤도',
      photonHint: null
    },
    {
      id: 'stage-2',
      title: '강착원반 진입',
      anchorProgress: 0.23,
      description1:
        '블랙홀로 빨려 들어가는 초고온 플라즈마가 빛에 가까운 속도로 회전하며 거대한 강착원반을 이룹니다. 강한 중력 렌즈 덕분에 블랙홀 뒤편에 숨은 원반의 빛까지 위아래 아치로 꺾여 보입니다.',
      description2:
        '우리 쪽으로 다가오는 원반은 상대론적 도플러 비밍으로 눈부신 백열 금빛을 띠고, 멀어지는 쪽은 어두운 붉은빛으로 가라앉습니다. 마우스를 위아래로 움직여 원반 경사각을 조절해 보세요.',
      formulaHtml: '도플러 증폭: I<sub>obs</sub> ∝ δ<sup>3</sup> I<sub>emit</sub> · 원반 내측 안정 궤도 r<sub>ISCO</sub> = 3 r<sub>s</sub>',
      statusLabel: '고온 플라즈마권',
      photonHint: null
    },
    {
      id: 'stage-3',
      title: '광자구와 아인슈타인 링',
      anchorProgress: 0.45,
      description1:
        '중심에서 1.5 r<sub>s</sub> 거리는 빛조차 블랙홀 둘레를 공전하는 불안정한 광자구입니다. 이 경계를 스친 광자는 여러 바퀴를 감고 튕겨 나오며 검은 그림자 가장자리에 날카로운 광자 링을 새깁니다.',
      description2:
        '화면을 클릭하거나 드래그해 가상 광자를 직접 발사해 보세요. 임계 충돌 매개변수 안쪽의 빛은 블랙홀에 포획되고, 바깥쪽의 빛은 중력에 휘어져 통과합니다.',
      formulaHtml: '광자구 반지름: r<sub>ph</sub> = 1.5 r<sub>s</sub> · 임계 충돌 매개변수 b<sub>c</sub> = (3√3 / 2) r<sub>s</sub> ≈ 2.60 r<sub>s</sub>',
      statusLabel: '광자 불안정 궤도',
      photonHint: '화면을 클릭하거나 드래그하면 중력장에 휘어지는 광자를 발사할 수 있습니다.'
    },
    {
      id: 'stage-4',
      title: '시간 지연의 경계',
      anchorProgress: 0.65,
      description1:
        '사건의 지평선에 바짝 다가설수록 중력 우물이 깊어지며 선내 시간은 외부 우주보다 훨씬 느리게 흐릅니다. 우주선 시계가 몇 초를 세는 동안 먼 지구에서는 날과 해가 빠르게 지나갑니다.',
      description2:
        '외부에서 쏟아지는 별빛은 중력 에너지를 얻어 푸른빛으로 치우치고(중력 청색편이), 시야 가장자리로 몰리며 전방의 어둠이 압도적으로 커집니다.',
      formulaHtml: '중력 시간 지연: γ<sub>g</sub> = Δt<sub>earth</sub> / Δτ<sub>ship</sub> = 1 / √(1 − r<sub>s</sub> / r)',
      statusLabel: '극심한 시간 지연',
      photonHint: null
    },
    {
      id: 'stage-5',
      title: '사건의 지평선 돌파',
      anchorProgress: 0.82,
      description1:
        '탈출 속도가 빛의 속도에 도달하는 돌아올 수 없는 경계(r = r<sub>s</sub>)를 넘어섰습니다. 초대질량 블랙홀은 지평선에서의 조석력이 완만해 별다른 충격 없이 통과하지만, 밖으로 보내는 모든 신호는 영원히 차단됩니다.',
      description2:
        '뒤돌아보면 외부 우주 전체가 머리 위 좁은 빛의 원(Sky Circle)으로 수축되어 보이고, 사방은 완전한 어둠으로 닫힙니다.',
      formulaHtml: '탈출 속도: v<sub>esc</sub> = c · √(r<sub>s</sub> / r) ≥ c · 외부 인과 동기화 단절',
      statusLabel: '탈출 불가 영역',
      photonHint: null
    },
    {
      id: 'stage-6',
      title: '조석력과 특이점',
      anchorProgress: 0.96,
      description1:
        '중심에 가까워질수록 발끝과 머리끝에 작용하는 중력 차이가 기하급수적으로 벌어지며 시야가 세로로 길게 늘어나고 가로로 압축되는 스파게티화 현상이 일어납니다.',
      description2:
        '현대 물리학의 방정식이 한계에 닿는 특이점 너머에서 여정이 마무리됩니다. 스크롤을 끝까지 내리면 항해 기록을 확인하고 외곽 궤도로 귀환할 수 있습니다.',
      formulaHtml: '조석 가속도: Δa ≈ (2GM / r<sup>3</sup>) · ΔL · r → 0 에서 곡률 발산',
      statusLabel: '조석력 임계 도달',
      photonHint: null
    }
  ];
})(window);
