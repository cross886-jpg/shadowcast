# CREDITS

mimi Loop에 들어 있는 외부 자원과 그 이용 조건입니다. 파일을 바꾸거나 새로 넣으면 이 표도 함께 고칩니다.

## 글꼴

| 파일 | 이름 | 저작권 | 라이선스 |
| --- | --- | --- | --- |
| `fonts/inter-latin.woff2` | Inter (v21, latin subset, 가변 100–900) | Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter) | [SIL Open Font License 1.1](https://openfontlicense.org) |
| `fonts/material-symbols-outlined.woff2` | Material Symbols Outlined (사용 아이콘만 서브셋, 목록: `fonts/icons.json`) | Copyright Google LLC | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) |

- 두 글꼴 모두 Google Fonts에서 받아 저장소에 넣었습니다(오프라인 동작용). 자세한 출처는 `vendor/README.md`.
- OFL은 글꼴을 앱에 넣어 배포하는 것을 허용하며, 글꼴 파일만 따로 판매하는 것은 금지합니다. 서브셋은 OFL상 수정본이지만 Reserved Font Name이 없어 이름을 그대로 써도 됩니다.
- Apache 2.0은 상업적 이용·수정·재배포를 허용하며, 이 고지(저작권·라이선스 표기)를 함께 두어야 합니다.
- 한국어·일본어 글자는 번들 글꼴이 아니라 기기 시스템 글꼴로 표시됩니다.

## 라이브러리

| 파일 | 이름 | 저작권 | 라이선스 |
| --- | --- | --- | --- |
| `vendor/tailwindcss.js` | Tailwind CSS Play CDN 3.4.x (forms 플러그인 포함) | Copyright Tailwind Labs, Inc. | MIT |

## 아이콘·이미지

| 파일 | 내용 | 출처 |
| --- | --- | --- |
| `icons/icon-192.png`, `icons/icon-512.png`, `icons/apple-touch-icon.png` | 앱 아이콘 | 자체 제작 — **제작 방식 확인 필요**(직접 그림 / 생성형 AI / 외부 소재) |
| `icons/logo.png` | Mimi 마스코트(기본 프로필 이미지) | 자체 제작 — **제작 방식 확인 필요** |
| 화면 안의 UI 아이콘 | Material Symbols (위 글꼴) | Google, Apache 2.0 |

생성형 AI로 만들었다면 사용한 도구와 그 도구의 상업적 이용 조건을 여기에 적어 둡니다.

## 문장 음성 (`audio/`)

- 개수: 언어별 440개 × 4개 언어(es·en·ko·ja) = 1,760개, 모두 여성 음성 1종. `data/<lang>/*.json`의 `audioUrl`이 가리키는 파일이 모두 있고, 가리키지 않는 파일은 없습니다(2026-12-27 확인).
- 형식: MP3, 모노, 24 kHz, 48 kbps, ID3 태그 없음.
- 생성 방식: 신경망 음성 합성(TTS). 스페인어는 커밋 `13be450`(2026-11-27)에 `es-ES-XimenaNeural`로 생성했다고 적혀 있습니다. 이 이름은 Microsoft의 신경망 음성 이름이고, 형식(24 kHz/48 kbps 모노, 태그 없음)도 Microsoft TTS 출력과 같습니다. en·ko·ja에 쓴 음성 이름과 도구는 저장소에 기록이 없습니다.
- **이용 조건: 확인 필요.** 어떤 경로로 생성했는지에 따라 달라집니다.
  - **Azure AI Speech(본인 Azure 구독, 무료 F0 포함)로 생성한 경우:** Microsoft 제품 약관상 생성된 음성을 앱에 넣어 배포할 수 있습니다. 그대로 두면 됩니다.
  - **`edge-tts` 같은 비공식 도구(Microsoft Edge 소리 내어 읽기 서비스를 호출)로 생성한 경우:** 공개 API가 아니고 상업 배포 허락이 명시되어 있지 않습니다. 출시 전에 Azure AI Speech 등 상업 이용이 허락된 서비스로 다시 생성하는 것을 권합니다(문장 텍스트는 `data/`에 있으므로 같은 파일명으로 다시 만들면 코드 변경은 없습니다).
- 음성 파일이 없거나 재생되지 않으면 앱은 기기의 음성 합성(Web Speech API)으로 읽어 줍니다. 이 소리는 앱에 들어 있지 않으므로 별도 고지 대상이 아닙니다.

## 학습 콘텐츠

`data/` 아래 문장·번역·발음 표기·해설은 이 프로젝트에서 작성했습니다. A1–B2 등급은 CEFR(유럽공통참조기준)을 참고한 표시이며 공인 인증이 아닙니다.
