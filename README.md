# ✍️ 또박또박 손글씨

iPad + Apple Pencil용 손글씨 연습장 (PWA)

**▶ 사용하기:** https://younggeunchun-ship-it.github.io/handwriting-practice/

## 기능
- **연습 종류**: 한글(단어·문장·자모), English 정자체, Cursive 필기체, 숫자
- **3단계 연습**: 따라 쓰기 → 흐리게 따라 쓰기 → 혼자 쓰기
- **획순 애니메이션·번호**: 한글(자모 51자 + 11,172음절 전체), English(A–Z, a–z), Cursive 필기체(A–Z, a–z), 숫자(0–9) 획순 애니메이션과 번호·방향 화살표 표시 (속도 조절 가능)
- **정확도 채점**: 본보기 글자와 내 획의 겹침을 비교해 글자별·줄별 점수, 벗어난 획(빨강)/빠뜨린 부분(주황) 표시
- **Apple Pencil**: 필압 반영, 손바닥·손가락 터치 무시(펜슬 감지 시 자동)
- 지우개, 실행 취소/다시 실행, 굵기 3단계, 직접 입력, 글꼴 선택(고운돋움·나눔명조·나눔손글씨 펜)
- 연습 기록: 오늘 장수·평균 점수·연속 연습일·문제별 최고 점수
- 오프라인 사용 지원

## iPad에 설치하기
1. Safari에서 위 주소 열기
2. **공유 버튼** → **홈 화면에 추가**
3. 홈 화면의 "또박또박" 아이콘으로 실행

## 구조
순수 HTML/CSS/JS (빌드 도구 없음)
- `index.html` · `styles.css` · `app.js` — 앱
- `strokes.js` — 획순 데이터 (한글 자모·음절 조합은 MIT 라이선스 [hangul-writer](https://github.com/mirodn/hangul-writer) 참고)
- `manifest.webmanifest` · `sw.js` — PWA 설치·오프라인
