-- Initial Electrical Materials Seed Data for RROOM

INSERT INTO products (name, category, description, price, stock, is_inquiry_only, image_url)
VALUES
  (
    '전구',
    '조명',
    '고효율 E26 베이스 LED 전구 (주광색 6500K / 12W)',
    8500,
    40,
    FALSE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/Led-lampa.jpg?width=600'
  ),
  (
    '전선',
    '전선/케이블',
    'KS 인증 2.5SQ VCTF 절연 전선 (롤 단위 30m)',
    32000,
    25,
    FALSE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/Electrical_wire.jpg?width=600'
  ),
  (
    'LED 바',
    '조명',
    '슬림 알루미늄 간접조명 LED 바 (1200mm / 전구색)',
    18000,
    30,
    FALSE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/LED_light_strip.jpg?width=600'
  ),
  (
    '실내 조명',
    '조명',
    '플리커 프리 슬림 면발광 천장 실내 조명등 (50W)',
    54000,
    15,
    FALSE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/3000K_LED_T-Bar_Ceiling_Light.JPG?width=600'
  ),
  (
    '스탠드',
    '조명',
    '각도 조절 가능한 LED 작업·독서용 스탠드 조명',
    42000,
    12,
    FALSE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/Desk_lamp.jpg?width=600'
  ),
  (
    '배전반',
    '배전/분전',
    '현장 규격 및 차단기 용량 맞춤 제작 배전반 (견적 및 사양 별도 상담)',
    0,
    0,
    TRUE,
    'https://commons.wikimedia.org/wiki/Special:FilePath/Eaton_circuit_breaker_panel_open.JPG?width=600'
  )
ON CONFLICT (name) DO NOTHING;
