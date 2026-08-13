# 포토리얼 캐릭터 구현 보고서

## 결과

- 내장 `image_gen` 경로를 확인하고 `probe/test.png`에 사과 테스트 이미지를 저장했다.
- 가상의 성인 여성 캐릭터 Hana와 Jina를 각각 한 장의 전신 크로마키 이미지로 생성한 뒤, 캐릭터별 6개 투명 PNG 파츠(`head`, `torso`, `armL`, `armR`, `legL`, `legR`)로 분리했다.
- Hana는 긴 짙은 머리, 흰 블라우스, 검은 무릎 길이 스커트, 낮은 검은 힐의 오피스 룩이다.
- Jina는 묶은 갈색 머리, 러스트색 니트 상의, 청바지, 오프화이트 스니커즈의 캐주얼 룩이다.
- 두 인물 모두 실존 인물을 참조하지 않은 가상의 성인이며, 완전히 옷을 입은 절제된 이미지다.

## 생성 경로와 프롬프트

내장 `image_gen`으로 캐릭터별 전신 이미지를 생성하고, 평면 `#00ff00` 배경을 로컬 크로마키 제거 도구로 투명화했다. 파츠별 생성 대신 브리프가 허용한 전신 이미지 분리 방식을 사용해 얼굴, 의상, 조명을 일관되게 유지했다.

- Probe: `A small photorealistic studio photograph of a single red apple on a plain warm-gray seamless background; centered; soft neutral studio light; no text, logo, or watermark.`
- Hana: `A completely fictional adult woman with long straight dark hair, an opaque white office blouse, a tasteful knee-length black A-line skirt, and closed-toe black low heels; full body; slightly right of frontal; arms down and clear of the torso; legs separated; soft neutral studio light; flat #00ff00 background; no real-person likeness, text, logo, watermark, shadow, or sexualized pose.`
- Jina: `A completely fictional adult woman with warm brown hair in a low ponytail, a muted rust knit crew-neck top, medium-blue straight-leg jeans, and off-white low-top sneakers; full body; slightly right of frontal; arms down and clear of the torso; legs separated; soft neutral studio light; flat #00ff00 background; no real-person likeness, text, logo, watermark, shadow, or sexualized pose.`

원본 투명 전신 이미지는 각 캐릭터 자산 폴더의 `source-alpha.png`에 보존했으며, `scripts/build-photo-parts.py`가 파츠 마스크와 `meta.json` 앵커를 재생성한다.

## 조립과 폴백

- `photo` 프리셋 자산은 캐릭터별 공유 캐시에 한 번만 비동기 로드한다.
- 로딩 중에는 기존 Dancy blob을 그린다. 메타데이터나 PNG 로드가 실패하면 Hana는 Yuna, Jina는 Ara의 `adult` 렌더러로 폴백한다.
- 렌더 순서는 다리, 몸통, 팔, 머리다. 다리는 발 오프셋으로 회전·길이 보정하고, 몸통은 허리에서 `bend`, 팔은 어깨에서 `armL`/`armR`, 머리는 목에서 `headTilt`를 적용한다.
- 기존 그림자, 좌우 반전, 기울기, 점프, squash 변환은 그대로 재사용한다.
- 트레이 아이콘은 비동기 로드가 끝난 뒤 해당 캐릭터의 `head.png`를 32px 캔버스에 맞춰 다시 그린다.

## 검증

- `node --check`로 변경된 JavaScript 파일을 검사하고 Python 파츠 빌더를 컴파일했다.
- `git diff --check`와 12개 파츠의 RGBA/투명 모서리 검사를 통과했다.
- 메인 체크아웃의 Dancy가 실행 중이어서 사용자의 Electron 프로세스를 종료하거나 실제 `%APPDATA%\dancy\settings.json`을 변경하지 않았다. 대신 작업 트리 내부의 격리된 `--user-data-dir`로 동일 소스를 실행하고 `DANCY_FORCE_SOURCE=off`, `DANCY_SHOT_PATH`를 사용했다.
- 최종 실행 캡처는 `VERIFY_hana.png`, `VERIFY_jina.png`다.

## 알려진 한계

- 얼굴은 사진 파츠이므로 눈 깜박임과 입 모양 변화는 표현하지 않고 머리 기울기만 적용한다.
- 뒷모습 전용 사진이 없어 turnaround 동작에서도 앞면 이미지를 좌우 반전해 사용한다.
- 96px 기본 크기에서는 자연스럽지만, 큰 크기에서 빠른 관절 회전 시 파츠 절단 경계가 보일 수 있다.
