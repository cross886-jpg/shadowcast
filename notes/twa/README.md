# Play TWA 준비 메모

`assetlinks.sample.json`은 Digital Asset Links 샘플입니다. 값 3개는 나중에 채웁니다.

| 자리표 | 채울 값 | 어디서 |
| --- | --- | --- |
| `PACKAGE_NAME_TBD` | 앱 패키지 이름 (예: `com.<회사도메인 역순>.mimiloop`) | 사업자 상호·도메인 정한 뒤 결정. 한 번 출시하면 바꿀 수 없음 |
| `PLAY_APP_SIGNING_SHA256_TBD` | Play 앱 서명 키의 SHA-256 | Play Console → 설정 → 앱 서명 |
| `UPLOAD_KEY_SHA256_TBD` | 업로드 키의 SHA-256 (내부 테스트에서 직접 서명한 빌드를 설치할 때 필요) | `keytool -list -v -keystore <keystore>` |

키스토어 파일과 비밀번호는 이 공개 저장소에 절대 올리지 않습니다(`.gitignore`에 `*.jks`, `*.keystore` 추가 권장).

## 꼭 정해야 할 것: assetlinks.json을 둘 위치

TWA는 `https://<도메인>/.well-known/assetlinks.json` — **도메인 루트**에서만 이 파일을 찾습니다.
지금 앱은 GitHub Pages 프로젝트 사이트 `https://cross886-jpg.github.io/shadowcast/` 에 있어서, 이 저장소에 `.well-known/`을 넣어도 `.../shadowcast/.well-known/`이 되어 인식되지 않습니다. 방법은 둘입니다.

1. **사용자 사이트 저장소 사용**: `cross886-jpg/cross886-jpg.github.io` 저장소를 만들고 그 루트에 `.well-known/assetlinks.json`을 둠. 무료. 대신 앱 주소가 개인 GitHub 계정 이름에 묶임.
2. **자체 도메인 연결 (권장)**: 사업자 도메인(예: `mimiloop.app`)을 사서 GitHub Pages 커스텀 도메인으로 연결하고, 이 저장소 루트에 `.well-known/assetlinks.json`을 둠. 주소가 계정과 분리되고 개인정보처리방침 URL도 깔끔해짐. GitHub Pages(Jekyll)는 점으로 시작하는 폴더를 빼므로 저장소 루트에 빈 `.nojekyll` 파일이 필요함.

도메인을 바꾸면 기존 `github.io` 주소에 저장된 진도·음성팩은 새 주소로 옮겨지지 않습니다(브라우저 저장소는 출처별). 출시 전에 정하는 게 좋습니다.

## Bubblewrap / PWABuilder로 만들 때 manifest.json 손볼 것

- `name`이 "mimi Loop — 다국어 섀도잉 스튜디오", `description`이 한국어 고정. 앱 서랍 이름은 `short_name`/런처 이름으로 정해지므로 `mimi Loop` 확인.
- `id`, `scope`, `lang` 없음 → `"id": "./"`, `"scope": "./"` 추가 권장.
- 아이콘이 `"purpose": "any maskable"` 하나로 묶여 있음. 같은 그림을 두 용도로 쓰면 원형 마스크에서 잘릴 수 있어, `any`용과 여백을 둔 `maskable`용을 따로 두는 것이 권장 방식.
- 스플래시는 `background_color`(#f8f5ee)와 512 아이콘으로 만들어짐.

## 오프라인

서비스워커(`sw.js`)가 앱 셸·4개 언어 데이터·글꼴·privacy/terms를 설치 때 미리 받아 두고, 음성은 설정의 음성팩 다운로드로 별도 캐시(`shadowcast-audio-<lang>`)에 저장합니다. TWA는 Chrome 저장소를 쓰므로 같은 방식으로 동작합니다. 2026-12-27 헤드리스 Chrome에서 오프라인 새로고침 시 440문장·아이콘 글꼴·4개 언어 데이터·privacy/terms 모두 캐시에서 열리는 것을 확인했습니다.
