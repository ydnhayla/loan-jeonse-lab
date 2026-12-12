#!/usr/bin/env python3
"""전월세·대출 갈아타기 계산소 아이콘·OG 이미지 생성 (PIL, 자체 도형만 사용)."""
import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"
IMG.mkdir(parents=True, exist_ok=True)

SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
SANS_B = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.otf"
SERIF_B = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Bold.otf"

INK = (30, 36, 52)
INK2 = (77, 86, 108)
INK3 = (111, 119, 137)
RED = (168, 63, 44)
CREAM = (246, 231, 200)
GOLD = (193, 145, 58)
GREEN = (42, 88, 92)
PAPER = (255, 253, 248)


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.truetype(SANS, size)


def mark(draw, box):
    """붉은 인장 안의 기와집 + 금색 열쇠(갈아타기)."""
    x0, y0, x1, y1 = box
    w = x1 - x0
    r = int(w * 0.2)
    draw.rounded_rectangle(box, radius=r, fill=RED)
    pad = int(w * 0.09)
    draw.rounded_rectangle((x0 + pad, y0 + pad, x1 - pad, y1 - pad), radius=int(r * 0.45),
                           outline=CREAM, width=max(2, int(w * 0.026)))
    lw = max(3, int(w * 0.038))
    # 지붕
    roof_y = y0 + w * 0.34
    eave = y0 + w * 0.44
    draw.line((x0 + w * 0.20, eave, x0 + w * 0.36, roof_y, x0 + w * 0.50, roof_y), fill=CREAM, width=lw, joint="curve")
    draw.line((x0 + w * 0.50, roof_y, x0 + w * 0.64, roof_y, x0 + w * 0.80, eave), fill=CREAM, width=lw, joint="curve")
    # 몸체
    draw.line((x0 + w * 0.25, eave, x0 + w * 0.25, y0 + w * 0.76), fill=CREAM, width=lw)
    draw.line((x0 + w * 0.75, eave, x0 + w * 0.75, y0 + w * 0.76), fill=CREAM, width=lw)
    draw.line((x0 + w * 0.25, y0 + w * 0.76, x0 + w * 0.75, y0 + w * 0.76), fill=CREAM, width=lw)
    # 문
    draw.line((x0 + w * 0.45, y0 + w * 0.76, x0 + w * 0.45, y0 + w * 0.58), fill=CREAM, width=lw)
    draw.line((x0 + w * 0.55, y0 + w * 0.58, x0 + w * 0.55, y0 + w * 0.76), fill=CREAM, width=lw)
    draw.line((x0 + w * 0.45, y0 + w * 0.58, x0 + w * 0.55, y0 + w * 0.58), fill=CREAM, width=lw)
    # 금색 화살표(갈아타기): 오른쪽 아래에 위아래 두 줄
    ax0 = x0 + w * 0.60
    ax1 = x0 + w * 0.86
    ay = y0 + w * 0.24
    draw.line((ax0, ay, ax1, ay), fill=GOLD, width=max(2, int(w * 0.028)))
    draw.line((ax1 - w * 0.05, ay - w * 0.035, ax1, ay), fill=GOLD, width=max(2, int(w * 0.028)))
    draw.line((ax1 - w * 0.05, ay + w * 0.035, ax1, ay), fill=GOLD, width=max(2, int(w * 0.028)))
    ay2 = ay + w * 0.10
    draw.line((ax1, ay2, ax0, ay2), fill=GOLD, width=max(2, int(w * 0.028)))
    draw.line((ax0 + w * 0.05, ay2 - w * 0.035, ax0, ay2), fill=GOLD, width=max(2, int(w * 0.028)))
    draw.line((ax0 + w * 0.05, ay2 + w * 0.035, ax0, ay2), fill=GOLD, width=max(2, int(w * 0.028)))


def make_icon(size, path):
    ss = 4
    im = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    mark(d, (0, 0, size * ss - 1, size * ss - 1))
    im = im.resize((size, size), Image.LANCZOS)
    im.save(path)


def hanji_canvas(w, h):
    im = Image.new("RGB", (w, h), (247, 241, 227))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line((0, y, w, y), fill=(int(249 - 12 * t), int(244 - 12 * t), int(232 - 13 * t)))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-w * 0.15, -h * 0.35, w * 0.55, h * 0.55), fill=(193, 145, 58, 26))
    gd.ellipse((w * 0.6, -h * 0.2, w * 1.15, h * 0.5), fill=(42, 88, 92, 24))
    return Image.alpha_composite(im.convert("RGBA"), glow).convert("RGB")


def make_og():
    w, h = 1200, 630
    im = hanji_canvas(w, h)
    d = ImageDraw.Draw(im)

    mark(d, (930, 84, 1122, 276))

    d.rectangle((64, 74, 74, 84), fill=GOLD)
    d.text((88, 62), "LOAN & JEONSE LAB · 전월세·대출 갈아타기", font=font(SANS_B, 21), fill=GOLD)

    f_big = font(SERIF_B, 64)
    d.text((64, 110), "전세 vs 월세,", font=f_big, fill=INK)
    d.text((64, 192), "숫자로 먼저 확인하세요", font=font(SERIF_B, 50), fill=RED)

    f_sub = font(SANS, 24)
    d.text((66, 292), "월 실질 주거비와 손익분기 전세대출 금리, 갈아타기 순이익과 회수 기간,", font=f_sub, fill=INK2)
    d.text((66, 328), "상환방식별 총이자와 간이 DSR까지 한 화면에서 계산합니다.", font=f_sub, fill=INK2)

    chips = ["전세 vs 월세", "손익분기 금리", "갈아타기 손익", "상환방식·DSR"]
    f_chip = font(SANS, 20)
    x = 66
    for c in chips:
        tw = d.textlength(c, font=f_chip)
        box = (x, 390, x + tw + 34, 434)
        d.rounded_rectangle(box, radius=22, fill=PAPER, outline=(30, 36, 52, 34), width=1)
        d.text((x + 17, 399), c, font=f_chip, fill=INK2)
        x = box[2] + 10

    d.line((64, 510, w - 64, 510), fill=(30, 36, 52, 40), width=2)
    d.text((64, 534), "ydnhayla.github.io/loan-jeonse-lab", font=font(SANS, 20), fill=INK3)
    tail = "무료 · 회원가입 없음 · 서버 전송 0건"
    d.text((w - 64 - d.textlength(tail, font=font(SANS, 20)), 534), tail, font=font(SANS, 20), fill=INK3)

    im.save(IMG / "og.png", quality=95)


def make_favicon_svg():
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="전월세·대출 갈아타기 계산소">
  <rect width="64" height="64" rx="14" fill="#a83f2c"/>
  <rect x="7" y="7" width="50" height="50" rx="8" fill="none" stroke="#f6e7c8" stroke-width="2.6"/>
  <path d="M15 31l9-9h7l9 9" fill="none" stroke="#f6e7c8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19 31v18h17V31" fill="none" stroke="#f6e7c8" stroke-width="2.8" stroke-linejoin="round"/>
  <path d="M25 49v-8h5v8" fill="none" stroke="#f6e7c8" stroke-width="2.4"/>
  <path d="M39 22h10M46 19l3 3-3 3" fill="none" stroke="#c1913a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M49 31H39M42 28l-3 3 3 3" fill="none" stroke="#c1913a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
"""
    (IMG / "favicon.svg").write_text(svg, encoding="utf-8")


if __name__ == "__main__":
    make_favicon_svg()
    make_icon(180, IMG / "apple-touch-icon.png")
    make_icon(192, IMG / "icon-192.png")
    make_icon(512, IMG / "icon-512.png")
    make_og()
    print("done", sorted(p.name for p in IMG.iterdir()))
