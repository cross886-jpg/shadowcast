# vendor/

앱이 인터넷 없이도 그대로 동작하도록 외부 CDN 대신 저장소에 넣어 둔 파일입니다.

| 파일 | 원본 | 비고 |
| --- | --- | --- |
| `tailwindcss.js` | https://cdn.tailwindcss.com/?plugins=forms | Tailwind CSS Play CDN 스크립트(3.4.x, forms 플러그인 포함 빌드). index.html의 `tailwind.config`가 그대로 적용된다. MIT 라이선스. |
| `../fonts/inter-latin.woff2` | Google Fonts `Inter` (v21, latin subset) | 본문 글꼴. 가변 가중치(100–900) 1개 파일. SIL Open Font License 1.1. |
| `../fonts/material-symbols-outlined.woff2` | Google Fonts `Material Symbols Outlined`, `icon_names`로 사용 아이콘만 서브셋 | UI 아이콘. Apache License 2.0. |

아이콘을 새로 추가하면 이 서브셋에 그 이름이 없어 글자로 보이므로, 서브셋을 다시 받아 교체해야 합니다.
