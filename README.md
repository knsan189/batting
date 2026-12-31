# NIGHT BAT

`npm run build`로 빌드한 뒤 `dist/index.html`을 열면 오프라인에서 실행할 수 있습니다. 원본은 `index.html`, `main.ts`, `src/`이며 빌드 결과는 `dist/`에 모입니다.

## 개발

Node.js 24 이상을 기준으로 `npm ci` 후 `npm run dev`를 실행합니다.

| 명령                   | 용도                                                                              |
| ---------------------- | --------------------------------------------------------------------------------- |
| `npm test`             | 타입 검사 후 Vitest로 게임 로직과 캐릭터 동작 검사                                |
| `npm run test:ui`      | 단일 파일 생성 후 Chrome에서 연습 설정과 터치 조작 검사                           |
| `npm run test:visual`  | Chrome에서 타격, PCI, 분석 화면 등을 실행하고 비교용 캡처 생성                    |
| `npm run test:browser` | 한 번 빌드한 뒤 Playwright Test로 UI와 화면 시나리오 모두 실행                    |
| `npm run build`        | 타입 검사 후 웹 배포와 오프라인 실행에 함께 쓰는 단일 파일 `dist/index.html` 생성 |
| `npm run format`       | 소스와 테스트 코드 정리                                                           |

## 테스트와 이미지

- `src/assets/`에는 타이틀 이미지와 투수·수비수 스프라이트 원본 PNG가 있습니다. 스프라이트는 512×512픽셀 6칸을 3열 2행으로 배치합니다. 빌드 시 Sharp로 시트 크기를 검사하고 원본 해상도를 유지한 무손실 WebP로 변환합니다.
- `art/concepts/`에는 콘셉트 시안, `art/sprites/`에는 캐릭터 원본과 미리보기가 있습니다.
- `tests/game/`은 경기 로직, `tests/ui/`는 브라우저 조작, `tests/visual/`은 화면 확인용 시나리오입니다. 포구 테스트는 뜬공·땅볼·1루 송구에서 공과 글러브의 픽셀 및 잔상 소멸을 검사합니다. 전체 화면의 이미지 차이는 자동 판정하지 않습니다.
- 브라우저 테스트는 설치된 Chrome을 사용합니다. `playwright.config.mjs`에서 실행 설정을, `tests/browser.mjs`에서 페이지 오류 검사와 게임 시각 제어를 관리합니다. 실패한 테스트의 화면은 `artifacts/playwright/`에 저장합니다.
- `tests/paths.mjs`가 실행 파일 경로와 캡처 저장 위치를 관리합니다. 새 캡처는 `artifacts/screenshots/<시나리오>/`에 생성되며 재실행하면 같은 이름의 캡처가 갱신됩니다.
- `archive/screenshots/`에는 정리 전 캡처를 보존했습니다. `archive/drafts/`의 이전 코드 조각은 빌드에 사용하지 않습니다.

## 코드 구조

- `main.ts`가 입력과 화면을 연결하고 매 프레임 같은 시각을 게임과 화면에 전달합니다.
- `src/game/session.ts`가 한 연습 세션의 투구, 타격, 카운트, 타석 기록을 관리합니다. 브라우저 API를 사용하지 않습니다.
- `src/game/judge.ts`가 스윙의 타이밍과 PCI 정확도를 따로 평가합니다. 둘 다 완벽하면 퍼펙트-퍼펙트입니다. 몸쪽 공은 조금 일찍, 바깥쪽 공은 조금 늦게 쳐야 정확한 타이밍입니다. 노말·컨택·파워 스윙의 PCI 크기, 타이밍 폭, 타구 속도도 이 파일의 `swings`에서 정합니다. 조작은 클릭·Space(노말), Q(컨택), E·우클릭(파워)입니다.
- `src/game/fielding.ts`가 수비수 8명의 위치, 속도, 반응 시간으로 안타와 아웃을 정합니다. 타구에 가장 먼저 닿는 수비수를 찾고, 공이 땅에 닿은 뒤라면 송구와 타자 주자의 도착 시간을 비교합니다. 땅볼은 1루 송구가 도착할 때 결과가 정해지고, 1루수는 직접 베이스를 밟습니다.
- `src/render/fielders.ts`가 투구에서 타구 추적으로 전환할 때 선수 표시를 조정합니다. `src/render/animation/`의 `SpriteAnimator.ts`는 프레임 선택, 발 위치, 그림자 처리를 공유하고 `PitcherAnimator.ts`, `FielderAnimator.ts`, `RunnerAnimator.ts`는 각각 투구, 수비, 주루를 처리합니다. 투구는 공을 놓는 시점 기준 밀리초, 수비와 주루는 타격 후 시뮬레이션 초를 사용합니다.
- `src/game/practice.ts`에서 구종, 배합, 코스, 카운트 규칙을 정의합니다. 난이도 네 단계(`levels`)는 공이 보이는 속도, PCI 크기, 타이밍 폭, 투수의 배합을 함께 정합니다. 타구 세기는 난이도와 상관없이 표시된 실제 구속으로 계산합니다. 구종의 `run`은 우완 기준이며, 좌완은 공을 놓는 위치와 좌우 변화가 반대입니다. 좌타석은 `session.ts`가 공과 조준을 좌우로 뒤집어 우타자 스윙으로 계산하고 타구 방향을 되돌립니다.
- `src/game/bat.ts`에서 계산한 배트 윤곽과 자세를 충돌 검사와 3D 표시에 함께 사용합니다. `flight.ts`는 충돌 후 비행과 바운드를 계산합니다.
- `src/render/cameras.ts`에서 타격 카메라의 거리와 위치를 정합니다. 처음 실행하면 타격 집중 시점을 사용합니다. 세로와 가로 모두 마운드를 중앙에 두고 스트라이크존을 8% 확대합니다. 투구의 코스와 변화에는 망원 시점의 배율을 적용해 높낮이를 구분하기 쉽게 합니다. 연습 설정에서 기존 시점(기본, 대각, 가까이, 망원)으로 바꿀 수 있으며 저장한 선택은 유지됩니다. 시점은 판정에 영향을 주지 않습니다.
- `src/input/controls.ts`는 마우스와 터치 좌표를 존 중심 기준 PCI 좌표로 변환합니다.
- `src/audio/`는 타격음, 헛스윙, 미트, 관중 소리를 Web Audio로 합성합니다. 음원 파일은 없으며, `sound.ts`가 매 프레임 Session 상태를 읽어 재생합니다.
- `src/render/`는 Three.js 경기장 및 배트, PixiJS 타격 커서와 타구 잔상을 그립니다. `textures.ts`가 노을, 잔디, 관중석, 전광판 텍스처를 시작할 때 픽셀아트로 그리고, `stadium.ts`가 이를 경기장에 배치합니다.
- `src/ui/Hud.tsx`는 React 점수판, 타격 분석, 모바일 조작 버튼과 Motion 전환을 표시합니다.
- `src/ui/PracticeSettings.tsx`는 Base UI 대화상자와 Lucide 아이콘을 사용합니다. 편집 중인 설정은 적용할 때만 저장합니다.
- `src/ui/store.ts`는 Zustand로 설정과 입력 방식을 관리합니다. 경기 단계나 기록이 바뀔 때만 Session에서 HUD용 데이터를 복사합니다. PCI 좌표와 매 프레임의 공 위치는 게임 루프에서 처리합니다.
- `src/ui/theme.css`는 Tailwind CSS 유틸리티를 생성합니다. 경기 화면과 터치 레이아웃은 `base.css`, `mobile.css`에 유지합니다.
- `vite.config.ts`의 `singleFile` 플러그인이 묶은 게임 코드와 CSS를 `dist/index.html`에 포함합니다. 이미지는 data URL로 코드에 들어갑니다.

시간은 프레임의 밀리초 단위 시각을 사용합니다. 비행 계산은 초, 거리와 속도는 m와 m/s입니다. PCI의 오른쪽과 아래가 양수이며, 게임 공간에서 투수 방향은 음의 Z축입니다.
