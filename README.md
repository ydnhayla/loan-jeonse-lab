# 전월세·대출 갈아타기 계산소 (Loan & Jeonse Lab)

전세 vs 월세의 월 실질 주거비와 손익분기 전세대출 금리, 대출 갈아타기의 이자 절감·순이익·회수 기간, 상환방식별 총이자와 간이 DSR을 계산하는 정적 웹 도구입니다.

- 라이브: https://ydnhayla.github.io/loan-jeonse-lab/
- 계산 엔진: `assets/js/calc.js` (의존성 없음, 브라우저 전역 `LoanLab` / CommonJS `module.exports`)
- 화면: `assets/js/app.js` — 탭 3개, 막대·선 그래프, 결과 복사, 1080×1350 요약 PNG, localStorage 저장
- 계산 기준·산식: `guide.html`

## 원칙
- 100% 직접 작성한 HTML/CSS/JS/SVG. 외부 라이브러리·폰트·CDN·광고·추적 없음.
- 입력값은 브라우저 localStorage에만 저장, 서버 전송 0건.
- 참고용 시뮬레이션이며 실제 금융사·세무 조건과 다를 수 있음을 모든 화면에 표시.

## 테스트
```bash
python3 tests/run.py     # 계산 엔진 80개 시나리오(무작위 1,500건 포함)
LD_LIBRARY_PATH=/workspace/local-libs/usr/lib/x86_64-linux-gnu:/workspace/local-libs/lib/x86_64-linux-gnu \
  python3 tools/test-site.py   # Playwright 실브라우저 QA
```

## 이미지 재생성
```bash
python3 tools/make_images.py
```
