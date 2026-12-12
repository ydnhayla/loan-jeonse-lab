#!/usr/bin/env python3
"""전월세·대출 갈아타기 계산소 로컬 QA (Playwright).

정적 파일을 가상 오리진(http://local.test/)으로 서빙해 서버 없이 검사합니다.
- 콘솔 오류·실패 요청 0건, 외부 도메인 요청 0건
- 탭 3개 전환, 예시 채우기, 입력 변경, 기간 칩
- 결과 수치·차트·표·진단 문구
- 결과 복사, 요약 PNG 저장, 인쇄(PDF)
- 새로고침 후 localStorage 복원, 초기화
- 데스크톱·모바일·다크 스크린샷, 모바일 가로스크롤 확인
"""
import json
import mimetypes
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
BASE = "https://local.test/"
report = {"checks": [], "errors": [], "console": [], "requests": []}


def check(name, ok, detail=""):
    report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)})
    if not ok:
        report["errors"].append(f"{name}: {detail}")
    print(("  ok   " if ok else "  FAIL ") + name + ((" :: " + str(detail)) if detail and not ok else ""))


def serve(route):
    url = route.request.url
    path = url[len(BASE):].split("?")[0].split("#")[0]
    if path == "":
        path = "index.html"
    target = (ROOT / path).resolve()
    if not str(target).startswith(str(ROOT)) or not target.exists() or target.is_dir():
        route.fulfill(status=404, body="not found", content_type="text/plain")
        return
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    route.fulfill(status=200, body=target.read_bytes(), content_type=ctype, headers={"cache-control": "no-store"})


def text(page, sel):
    el = page.locator(sel).first
    return el.inner_text().strip() if el.count() else ""


def set_field(page, sel, value):
    page.fill(sel, "")
    page.type(sel, value)
    page.wait_for_timeout(160)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR",
                              accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
    ctx.route(BASE + "**", serve)
    page = ctx.new_page()
    page.on("console", lambda m: (report["console"].append({"type": m.type, "text": m.text}),
                                  report["errors"].append("console:" + m.text) if m.type == "error" else None))
    page.on("pageerror", lambda e: report["errors"].append("pageerror:" + str(e)))
    page.on("request", lambda r: report["requests"].append(r.url))
    page.on("requestfailed", lambda r: report["errors"].append("requestfailed:" + r.url))

    print("\n[1] 첫 화면")
    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(250)
    check("제목", "전월세·대출 갈아타기 계산소" in page.title(), page.title())
    check("h1 하나", page.locator("h1").count() == 1, page.locator("h1").count())
    check("탭 3개", page.locator("[role=tab]").count() == 3, page.locator("[role=tab]").count())
    check("첫 탭 선택", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("1번 패널 보임", page.locator("#panel-1").is_visible())
    check("2·3번 패널 숨김", page.locator("#panel-2").is_hidden() and page.locator("#panel-3").is_hidden())
    check("빈 상태 안내", "금액을 넣으면" in page.inner_text("#r1"))
    check("외부 도메인 요청 0건", all(u.startswith(BASE) for u in report["requests"]),
          [u for u in report["requests"] if not u.startswith(BASE)])
    check("자원 4개 이상 로드", len(report["requests"]) >= 4, report["requests"])
    check("JS 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"])
    labels_ok = page.evaluate("""() => {
      const inputs = [...document.querySelectorAll('input.money, select')];
      return inputs.filter(el => !document.querySelector('label[for="' + el.id + '"]')).map(el => el.id);
    }""")
    check("모든 입력에 라벨", len(labels_ok) == 0, labels_ok)
    page.screenshot(path=str(SHOTS / "01-empty-desktop.png"), full_page=True)

    print("\n[2] ① 예시로 채우기")
    page.click("#demo-1")
    page.wait_for_timeout(300)
    r1 = page.inner_text("#r1")
    check("판정 '월세가 유리'", "월세가 유리" in r1, r1[:80])
    check("전세 월 주거비 900,000원", "900,000원" in r1)
    check("월세 월 주거비 805,000원", "805,000원" in r1)
    check("월 차이 95,000원", "95,000원" in r1)
    check("손익분기 금리 2.9%", "2.9%" in r1, r1)
    check("2년 누적 안내", "2년이면 2,280,000원" in r1, r1[:220])
    check("막대 2개", page.locator("#r1-chart .bc-row").count() == 2, page.locator("#r1-chart .bc-row").count())
    check("막대 구성 6조각", page.locator("#r1-chart .bc-seg").count() == 6, page.locator("#r1-chart .bc-seg").count())
    check("누적 표 3행", page.locator("#r1-acc tbody tr").count() >= 3, page.locator("#r1-acc tbody tr").count())
    check("진단 문구 2개 이상", page.locator("#r1-notes .adv").count() >= 2, page.locator("#r1-notes .adv").count())
    check("요약 캔버스 표시", page.locator("#canvas-1").is_visible())
    check("복사 버튼 표시", page.locator("#copy-1").is_visible())
    page.screenshot(path=str(SHOTS / "02-jeonse-result.png"), full_page=True)

    print("\n[3] ① 복사·기간 변경·입력 변경")
    page.click("#copy-1")
    page.wait_for_timeout(300)
    clip = page.evaluate("navigator.clipboard.readText()")
    check("결과 복사 내용", "[전세 vs 월세] 월세가 유리" in clip and "900,000원" in clip, clip[:120])
    set_field(page, "#years", "4")
    page.wait_for_timeout(300)
    page.click("#r1-acc-wrap > summary")
    page.wait_for_timeout(200)
    check("4년 누적 표 펼침", page.locator("#r1-acc").is_visible())
    hl = page.inner_text("#r1-acc tr.hl") if page.locator("#r1-acc tr.hl").count() else ""
    check("4년 누적 행 강조", hl.startswith("4년"), hl + " / years=" + page.input_value("#years"))
    set_field(page, "#w-rent", "1000000")
    page.wait_for_timeout(250)
    check("월세 인상 → 전세 유리", "전세가 유리" in page.inner_text("#r1"), page.inner_text("#r1-big"))
    set_field(page, "#j-rate", "0")
    page.wait_for_timeout(250)
    check("금리 0% → 손익분기 없음 안내", "손익분기" in page.inner_text("#r1"))
    page.click("#reset-1")
    page.wait_for_timeout(200)
    check("초기화 후 빈 상태", "금액을 넣으면" in page.inner_text("#r1"))

    print("\n[4] ② 갈아타기 예시")
    page.click("#tab-2")
    page.wait_for_timeout(200)
    check("2번 패널 보임", page.locator("#panel-2").is_visible())
    page.click("#demo-2")
    page.wait_for_timeout(350)
    r2 = page.inner_text("#r2")
    check("순이익 21,965,937원", "21,965,937원" in r2, r2[:120])
    check("절감 25,415,937원", "25,415,937원" in r2)
    check("비용 3,450,000원", "3,450,000원" in r2)
    check("손익분기 1년 10개월(22개월)", "1년 10개월 (22개월)" in r2, r2[:400])
    check("월 상환액 1,475,724원", "1,475,724원" in r2)
    check("선 그래프 표시", page.locator("#r2-chart svg").count() == 1)
    check("스케줄 21행(20년+합계)", page.locator("#r2-sched tbody tr").count() == 21, page.locator("#r2-sched tbody tr").count())
    check("차트에 비용선", page.locator("#r2-chart .lc-cost").count() == 1)
    page.screenshot(path=str(SHOTS / "03-refinance.png"), full_page=True)

    print("\n[5] ② 기간 칩·이득 없음·PNG")
    page.click("[data-months='120']")
    page.wait_for_timeout(300)
    check("기간 칩 120개월 반영", page.input_value("#b-months") == "120", page.input_value("#b-months"))
    set_field(page, "#b-new", "5.2")
    page.wait_for_timeout(250)
    check("신규 금리 인상 → 이득 없음", "이득 없음" in page.inner_text("#r2-tag"), page.inner_text("#r2-tag"))
    page.click("#demo-2")
    page.wait_for_timeout(300)
    with page.expect_download() as dl_info:
        page.click("#card-2")
    dl = dl_info.value
    path = SHOTS / "download-refinance.png"
    dl.save_as(str(path))
    check("PNG 저장", path.exists() and path.stat().st_size > 20000, path.stat().st_size if path.exists() else 0)
    check("파일명", dl.suggested_filename == "loan-jeonse-refinance.png", dl.suggested_filename)

    print("\n[6] ③ 상환방식·DSR 예시")
    page.click("#tab-3")
    page.wait_for_timeout(200)
    page.click("#demo-3")
    page.wait_for_timeout(350)
    r3 = page.inner_text("#r3")
    check("DSR 28.6%", "DSR 28.6%" in r3, r3[:100])
    check("기준 이내", "기준 이내" in r3)
    check("스트레스 DSR 31.3%", "31.3%" in r3, r3[:200])
    check("대출 여력 418,922,481원", "418,922,481원" in r3, r3)
    check("비교 표 3행", page.locator("#r3-table tbody tr").count() == 3, page.locator("#r3-table tbody tr").count())
    check("막대 3개", page.locator("#r3-chart .bc-row").count() == 3, page.locator("#r3-chart .bc-row").count())
    check("원금균등 총이자 180,500,000원", "180,500,000원" in r3)
    page.screenshot(path=str(SHOTS / "04-repay-dsr.png"), full_page=True)

    print("\n[7] ③ 방식 변경·소득 없음")
    page.select_option("#p-method", "bullet")
    page.wait_for_timeout(250)
    check("만기일시 선택 반영", "만기일시" in page.inner_text("#r3-sub"), page.inner_text("#r3-sub"))
    check("DSR 상승 표시", "DSR 36.7%" in page.inner_text("#r3-big"), page.inner_text("#r3-big"))
    set_field(page, "#p-income", "")
    page.wait_for_timeout(250)
    check("소득 없으면 DSR 안내", "연소득 필요" in page.inner_text("#r3"), page.inner_text("#r3")[:300])
    page.click("#demo-3")
    page.wait_for_timeout(300)

    print("\n[8] 새로고침 복원·키보드 탭")
    page.reload(wait_until="load")
    page.wait_for_timeout(350)
    check("새로고침 후 3번 탭 유지", page.get_attribute("#tab-3", "aria-selected") == "true")
    check("새로고침 후 입력 복원", page.input_value("#p-amount") == "300,000,000", page.input_value("#p-amount"))
    check("새로고침 후 결과 복원", "DSR" in page.inner_text("#r3-big"), page.inner_text("#r3-big"))
    page.focus("#tab-3")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(200)
    check("키보드 → 첫 탭", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("키보드 이동 후 패널", page.locator("#panel-1").is_visible())

    print("\n[9] 인쇄용 PDF")
    page.click("#tab-2")
    page.wait_for_timeout(250)
    page.emulate_media(media="print")
    page.pdf(path=str(SHOTS / "print.pdf"), format="A4", print_background=True)
    page.emulate_media(media="screen")
    check("인쇄 PDF 생성", (SHOTS / "print.pdf").stat().st_size > 20000, (SHOTS / "print.pdf").stat().st_size)

    print("\n[10] 다크 모드")
    dark = browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", color_scheme="dark")
    dark.route(BASE + "**", serve)
    dp = dark.new_page()
    dp.goto(BASE)
    dp.click("#demo-1")
    dp.wait_for_timeout(300)
    check("다크: 결과 표시", "월세가 유리" in dp.inner_text("#r1"))
    dp.screenshot(path=str(SHOTS / "05-dark.png"), full_page=True)
    dark.close()

    print("\n[11] 모바일 390px")
    m = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", is_mobile=True,
                            has_touch=True, device_scale_factor=2, permissions=["clipboard-read", "clipboard-write"])
    m.route(BASE + "**", serve)
    mp = m.new_page()
    m_errs = []
    mp.on("pageerror", lambda e: m_errs.append(str(e)))
    mp.goto(BASE, wait_until="load")
    mp.wait_for_timeout(300)
    sw = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 가로스크롤 없음", sw <= 391, sw)
    mp.screenshot(path=str(SHOTS / "06-mobile-top.png"))
    mp.click("#demo-1")
    mp.wait_for_timeout(300)
    mp.evaluate("document.querySelector('#r1').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "07-mobile-jeonse.png"))
    sw2 = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 결과 후 가로스크롤 없음", sw2 <= 391, sw2)
    mp.click("#tab-2")
    mp.wait_for_timeout(200)
    mp.click("#demo-2")
    mp.wait_for_timeout(350)
    sw3 = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 2번 탭 가로스크롤 없음", sw3 <= 391, sw3)
    mp.evaluate("document.querySelector('#r2').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "08-mobile-refinance.png"))
    mp.click("#tab-3")
    mp.wait_for_timeout(200)
    mp.click("#demo-3")
    mp.wait_for_timeout(350)
    sw4 = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 3번 탭 가로스크롤 없음", sw4 <= 391, sw4)
    check("모바일 JS 오류 0건", not m_errs, m_errs)
    m.close()

    print("\n[12] 마무리")
    check("콘솔 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"][:6])
    check("실패 요청 0건", not [e for e in report["errors"] if e.startswith("requestfailed")])
    ext = [u for u in report["requests"] if not u.startswith(BASE)]
    check("외부 요청 0건(전체)", not ext, ext)
    check("errcheck 훅 오류 없음", page.evaluate("window.__errs || []") == [] if page.evaluate("!!window.__errs") else True)

    report["summary"] = {"checks": len(report["checks"]), "failed": len(report["errors"]),
                         "requests": len(report["requests"]), "console": report["console"]}
    (SHOTS / "qa-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    browser.close()

print("")
print(f"checks: {len(report['checks'])} · failed: {len(report['errors'])}")
print("ALL PASS" if not report["errors"] else "FAILURES: " + str(report["errors"][:5]))
raise SystemExit(0 if not report["errors"] else 1)
