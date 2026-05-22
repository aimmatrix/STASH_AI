"""
Stash AI — Investor Pitch Deck generator.

Builds a 12-slide first-pitch deck designed for a 30-min cold Zoom.
Run: python3 build_deck.py
Output: Stash_AI_Pitch_Deck.pptx in this directory.
"""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Emu, Inches, Pt


# ─── Palette ──────────────────────────────────────────────────────────────────
BG = RGBColor(0x0A, 0x0E, 0x1A)        # deep charcoal
SURFACE = RGBColor(0x14, 0x1B, 0x2D)   # slightly lifted surface
ACCENT = RGBColor(0x10, 0xB9, 0x81)    # emerald (matches app)
ACCENT_DIM = RGBColor(0x05, 0x6E, 0x4D)
GOLD = RGBColor(0xF5, 0x9E, 0x0B)       # warm amber
TEXT = RGBColor(0xF4, 0xF4, 0xF5)       # off-white
MUTED = RGBColor(0x94, 0xA3, 0xB8)      # cool gray
LINE = RGBColor(0x1F, 0x29, 0x3D)

FONT = "Helvetica"
FONT_MONO = "Courier New"

SLIDE_W_IN = 13.333
SLIDE_H_IN = 7.5


# ─── Helpers ──────────────────────────────────────────────────────────────────
def make_pres() -> Presentation:
    pres = Presentation()
    pres.slide_width = Inches(SLIDE_W_IN)
    pres.slide_height = Inches(SLIDE_H_IN)
    return pres


def blank_slide(pres: Presentation):
    slide = pres.slides.add_slide(pres.slide_layouts[6])  # blank
    bg = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, 0, 0, pres.slide_width, pres.slide_height
    )
    bg.line.fill.background()
    bg.fill.solid()
    bg.fill.fore_color.rgb = BG
    return slide


def add_text(
    slide,
    text,
    x,
    y,
    w,
    h,
    *,
    size=18,
    bold=False,
    color=TEXT,
    align=PP_ALIGN.LEFT,
    font=FONT,
    line_spacing=1.15,
):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0

    lines = text if isinstance(text, list) else [text]
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        run = p.add_run()
        run.text = line
        run.font.name = font
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.color.rgb = color
    return box


def add_rich_text(slide, runs, x, y, w, h, *, align=PP_ALIGN.LEFT, line_spacing=1.2):
    """runs = list of dicts: {text, size, bold, color, font}.
    Each dict spawns its own paragraph (one line per dict)."""
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, r in enumerate(runs):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        run = p.add_run()
        run.text = r["text"]
        run.font.name = r.get("font", FONT)
        run.font.size = Pt(r.get("size", 18))
        run.font.bold = r.get("bold", False)
        run.font.color.rgb = r.get("color", TEXT)
    return box


def add_rect(slide, x, y, w, h, color=SURFACE, line_color=None):
    sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.fill.solid()
    sh.fill.fore_color.rgb = color
    if line_color is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line_color
        sh.line.width = Pt(0.75)
    sh.shadow.inherit = False
    return sh


def add_line(slide, x1, y1, x2, y2, color=LINE, weight=1.0):
    sh = slide.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    sh.line.color.rgb = color
    sh.line.width = Pt(weight)
    return sh


def add_accent_bar(slide, x, y, h, color=ACCENT, width_pt=4):
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Pt(width_pt), Inches(h))
    bar.fill.solid()
    bar.fill.fore_color.rgb = color
    bar.line.fill.background()
    return bar


def add_header(slide, slide_num: int, total: int = 12):
    """Top mark + slide counter."""
    # Brand chip top-left
    chip = add_rect(slide, 0.5, 0.42, 1.1, 0.32, color=SURFACE)
    add_text(
        slide,
        "STASH AI",
        0.5,
        0.45,
        1.1,
        0.3,
        size=10,
        bold=True,
        color=ACCENT,
        align=PP_ALIGN.CENTER,
    )
    # Slide counter top-right
    add_text(
        slide,
        f"{slide_num:02d} / {total:02d}",
        SLIDE_W_IN - 1.3,
        0.45,
        0.9,
        0.3,
        size=10,
        color=MUTED,
        align=PP_ALIGN.RIGHT,
        font=FONT_MONO,
    )


def add_footer(slide, label: str):
    """Bottom footer with section label."""
    add_text(
        slide,
        label.upper(),
        0.5,
        SLIDE_H_IN - 0.55,
        6,
        0.3,
        size=9,
        color=MUTED,
        font=FONT_MONO,
    )
    add_text(
        slide,
        "STASH AI · CONFIDENTIAL",
        SLIDE_W_IN - 4.5,
        SLIDE_H_IN - 0.55,
        4,
        0.3,
        size=9,
        color=MUTED,
        align=PP_ALIGN.RIGHT,
        font=FONT_MONO,
    )


# ─── Slides ───────────────────────────────────────────────────────────────────
def slide_01_title(pres):
    s = blank_slide(pres)
    # Big emerald block on left ~40%
    add_rect(s, 0, 0, 5.4, SLIDE_H_IN, color=ACCENT_DIM)
    add_text(
        s,
        "STASH AI",
        0.6,
        0.6,
        4.5,
        0.5,
        size=14,
        bold=True,
        color=TEXT,
        font=FONT_MONO,
    )
    # Headline — broken into lines that actually fit the 4.6" column at 34pt
    add_text(
        s,
        ["The AI money coach", "built around", "your payday."],
        0.6,
        2.6,
        4.6,
        3.0,
        size=34,
        bold=True,
        color=TEXT,
        line_spacing=1.1,
    )
    # Divider + founder block — pushed clearly below headline
    add_line(s, 0.6, 5.95, 1.5, 5.95, color=TEXT, weight=1.5)
    add_text(
        s,
        ["[Founder Name]", "Founder & CEO"],
        0.6,
        6.15,
        4.6,
        1.0,
        size=13,
        color=TEXT,
        line_spacing=1.3,
    )

    # Right side — meta block
    add_text(
        s,
        "INVESTOR DECK · 2026",
        5.9,
        0.7,
        7,
        0.4,
        size=11,
        color=MUTED,
        font=FONT_MONO,
    )

    add_text(
        s,
        "First pitch — pre-seed round",
        5.9,
        SLIDE_H_IN - 2.6,
        7,
        0.5,
        size=14,
        color=MUTED,
    )
    add_text(
        s,
        ["[contact@stashai.uk]", "[stashai.uk]"],
        5.9,
        SLIDE_H_IN - 2.0,
        7,
        1.0,
        size=14,
        color=TEXT,
        line_spacing=1.3,
    )

    # Tiny accent ticker bottom-right
    add_accent_bar(s, SLIDE_W_IN - 1, SLIDE_H_IN - 1, 0.5, color=ACCENT, width_pt=3)
    return s


def slide_02_problem(pres):
    s = blank_slide(pres)
    add_header(s, 2)
    add_footer(s, "Problem")

    add_text(
        s,
        "01",
        0.5,
        1.4,
        1,
        0.6,
        size=14,
        color=ACCENT,
        font=FONT_MONO,
        bold=True,
    )
    add_text(
        s,
        ["Personal finance apps treat money", "like a calendar-month problem.", "Life doesn't."],
        0.5,
        2.0,
        12,
        2.5,
        size=38,
        bold=True,
        color=TEXT,
        line_spacing=1.05,
    )

    # Three pain points across the bottom
    pts = [
        (
            "Pay cycles ≠ calendar months",
            "Mint, YNAB, Monarch reset on the 1st. People get paid on the 27th, the 15th, or the last working Friday. 'Safe to spend' is a lie if it ignores that.",
        ),
        (
            "Annual bills wreck monthly budgets",
            "Car insurance £600. Council tax £180/qtr. MOT £54. None of the incumbents stash for these — users get blindsided every year.",
        ),
        (
            "People want a coach, not a spreadsheet",
            "Under-35s won't keep a budget. They will text a friend who knows their finances. The interface is conversation, not a pie chart.",
        ),
    ]
    col_w = 4.0
    gap = 0.2
    start_x = 0.5
    y = 5.2
    for i, (head, body) in enumerate(pts):
        x = start_x + i * (col_w + gap)
        add_accent_bar(s, x, y, 1.5, color=ACCENT, width_pt=3)
        add_text(s, head, x + 0.2, y, col_w - 0.2, 0.5, size=14, bold=True, color=TEXT)
        add_text(s, body, x + 0.2, y + 0.55, col_w - 0.2, 1.4, size=11, color=MUTED, line_spacing=1.3)
    return s


def slide_03_whynow(pres):
    s = blank_slide(pres)
    add_header(s, 3)
    add_footer(s, "Why now")
    add_text(s, "02", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Three shifts just converged.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    items = [
        (
            "Open banking",
            "is mature.",
            "TrueLayer's FCA-authorised AISP covers 90+ UK banks (Monzo, Starling, Barclays, HSBC, Revolut, Chase…). Read-only, revocable, real-time. The plumbing is done.",
        ),
        (
            "LLMs are cheap enough",
            "to coach 1:1.",
            "A Gemini Flash turn costs sub-cent. We can run a personalised coach against every user's actual balance, every day, for less than the cost of a push notification.",
        ),
        (
            "The incumbents",
            "left a vacuum.",
            "Mint shut down in 2024. Cleo plateaued (single sass persona, no banking depth). Monzo is a bank, not a coach. The category is wide open for a UK-native, AI-first build.",
        ),
    ]
    y = 3.5
    for i, (a, b, body) in enumerate(items):
        x = 0.5 + i * 4.2
        add_text(s, a, x, y, 4, 0.4, size=18, bold=True, color=ACCENT)
        add_text(s, b, x, y + 0.45, 4, 0.4, size=18, bold=True, color=TEXT)
        add_text(s, body, x, y + 1.1, 4, 2.5, size=11, color=MUTED, line_spacing=1.4)
    return s


def slide_04_product(pres):
    s = blank_slide(pres)
    add_header(s, 4)
    add_footer(s, "Product")
    add_text(s, "03", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "What we built.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )
    add_text(
        s,
        "Three pillars, built mobile-first, pay-cycle native, UK from day 1.",
        0.5,
        2.95,
        12,
        0.5,
        size=15,
        color=MUTED,
    )

    pillars = [
        (
            "I.",
            "Bank-aware activity feed",
            "Auto-categorisation via a rules engine + Gemini fallback. The 'Tidy-Up' sweep lets a user categorise 12 transactions in one tap and creates a Postgres trigger so future merchants auto-route. No spreadsheet. No re-categorising every Monday.",
        ),
        (
            "II.",
            "Obligations Engine",
            "Track every annual / quarterly / monthly bill. On insert, the app auto-creates a 'sinking fund' pot and tells you exactly how much to set aside per month. Council tax, car insurance, MOT — handled before they hit.",
        ),
        (
            "III.",
            "Two AI coaches",
            "Atlas — warm sidekick. Solon — stern impulse guard. Both grounded in the user's real wallet, cycle, and goals. Ask Atlas: 'Can I afford £200 on dinner?' — he answers with your actual numbers. Solon flags impulse buys before they happen.",
        ),
    ]
    y = 3.8
    for i, (num, title, body) in enumerate(pillars):
        x = 0.5 + i * 4.2
        add_rect(s, x, y, 4.0, 3.0, color=SURFACE)
        add_accent_bar(s, x, y, 3.0, color=ACCENT, width_pt=3)
        add_text(s, num, x + 0.3, y + 0.25, 1, 0.5, size=22, bold=True, color=ACCENT, font=FONT_MONO)
        add_text(s, title, x + 0.3, y + 0.85, 3.5, 0.5, size=16, bold=True, color=TEXT)
        add_text(s, body, x + 0.3, y + 1.4, 3.5, 1.5, size=10.5, color=MUTED, line_spacing=1.4)
    return s


def slide_05_demo(pres):
    s = blank_slide(pres)
    add_header(s, 5)
    add_footer(s, "Product · live")
    add_text(s, "04", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Live demo — 4 minutes.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )
    add_text(
        s,
        "If we have time, here's the path. (Three iPhone screens — placeholders to swap in.)",
        0.5,
        2.95,
        12,
        0.5,
        size=14,
        color=MUTED,
    )

    # Three phone-shaped placeholders
    captions = [
        ("Dashboard", "Daily safe-to-spend across every linked account · UK tax tile · sinking funds tile."),
        ("Activity + Tidy-Up", "Tap once, categorise 12 transactions, create a rule, recategorise the past — all in 2 seconds."),
        ("Atlas chat", "'Can I afford £200 on dinner?' — Atlas answers with your real wallet and cycle spend."),
    ]
    phone_w, phone_h = 2.4, 3.4
    y = 3.6
    for i, (label, caption) in enumerate(captions):
        x = 0.95 + i * 4.0
        # Phone frame
        frame = slide_phone_frame(s, x, y, phone_w, phone_h)
        # Caption
        add_text(s, label, x, y + phone_h + 0.15, phone_w, 0.35, size=13, bold=True, color=ACCENT)
        add_text(s, caption, x, y + phone_h + 0.55, phone_w, 1, size=10.5, color=MUTED, line_spacing=1.35)
    return s


def slide_phone_frame(slide, x, y, w, h):
    # Rounded body
    body = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    body.fill.solid()
    body.fill.fore_color.rgb = SURFACE
    body.line.color.rgb = LINE
    body.line.width = Pt(1)
    # Notch
    notch = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x + w/2 - 0.4), Inches(y + 0.12), Inches(0.8), Inches(0.18))
    notch.fill.solid()
    notch.fill.fore_color.rgb = BG
    notch.line.fill.background()
    # "Screen placeholder" centred text
    add_text(slide, "[ screenshot ]", x, y + h/2 - 0.2, w, 0.4, size=10, color=MUTED, align=PP_ALIGN.CENTER, font=FONT_MONO)
    return body


def slide_06_competition(pres):
    s = blank_slide(pres)
    add_header(s, 6)
    add_footer(s, "Competition")
    add_text(s, "05", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Why we win where Mint died and Cleo plateaued.",
        0.5,
        2.0,
        12,
        1.4,
        size=30,
        bold=True,
        color=TEXT,
        line_spacing=1.05,
    )

    # Comparison table — 5 columns: us, Cleo, Monzo, Snoop/Emma, Plum
    headers = ["", "Stash AI", "Cleo", "Monzo", "Snoop / Emma", "Plum"]
    rows = [
        ["AI-coach FIRST",            "●", "●", "○", "○", "○"],
        ["Banking-aware (UK open banking)", "●", "◐", "●*", "●", "●"],
        ["Pay-cycle native",          "●", "○", "○", "○", "○"],
        ["Sinking funds for annual bills", "●", "○", "○", "○", "○"],
        ["Dual personas (sidekick + guard)", "●", "○", "○", "○", "○"],
        ["Shared goals + chat",       "●", "○", "○", "○", "○"],
        ["UK-native day 1",           "●", "○", "●", "●", "●"],
    ]
    # Layout
    x0 = 0.5
    y0 = 3.7
    col_first = 3.6
    col_other = 1.55
    row_h = 0.42

    # Header bar
    add_rect(s, x0, y0, col_first + col_other * 5, row_h, color=SURFACE)
    for i, h in enumerate(headers):
        x = x0 + (col_first if i > 0 else 0) + (i - 1) * col_other if i > 0 else x0
        w = col_first if i == 0 else col_other
        is_us = (i == 1)
        add_text(
            s,
            h,
            x + 0.15,
            y0 + 0.05,
            w - 0.15,
            row_h,
            size=11,
            bold=True,
            color=ACCENT if is_us else MUTED,
            align=PP_ALIGN.LEFT if i == 0 else PP_ALIGN.CENTER,
            font=FONT_MONO,
        )
    # Rows
    for r, row in enumerate(rows):
        yr = y0 + row_h + r * row_h
        if r % 2 == 0:
            add_rect(s, x0, yr, col_first + col_other * 5, row_h, color=SURFACE)
        for c, val in enumerate(row):
            x = x0 if c == 0 else x0 + col_first + (c - 1) * col_other
            w = col_first if c == 0 else col_other
            is_us_col = (c == 1)
            # Treat marker columns specially
            if c == 0:
                add_text(s, val, x + 0.15, yr + 0.03, w - 0.15, row_h, size=11.5, color=TEXT, font=FONT)
            else:
                if val == "●":
                    color = ACCENT if is_us_col else TEXT
                elif val == "◐":
                    color = GOLD
                else:
                    color = MUTED
                add_text(s, val, x, yr + 0.03, w, row_h, size=16, bold=True, color=color, align=PP_ALIGN.CENTER)

    add_text(
        s,
        "● has it · ◐ partial · ○ doesn't · *Monzo is a bank, not a coach",
        x0,
        y0 + row_h * (len(rows) + 1) + 0.1,
        12,
        0.4,
        size=9.5,
        color=MUTED,
        font=FONT_MONO,
    )
    return s


def slide_07_gtm(pres):
    s = blank_slide(pres)
    add_header(s, 7)
    add_footer(s, "Go-to-market")
    add_text(s, "06", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Acquisition is built into the product.",
        0.5,
        2.0,
        12,
        1.2,
        size=32,
        bold=True,
        color=TEXT,
        line_spacing=1.05,
    )

    items = [
        (
            "Split bills → Faster Payments",
            "Pay-a-friend in under 10 seconds. Recipient doesn't need a Stash account. Every split = a viral cold touch with a stranger's bank.",
        ),
        (
            "Shared goals + in-thread chat",
            "Save with a partner / housemates. Group goals become savings circles — pulls each member's network in.",
        ),
        (
            "Founder-led short-form",
            "TIKTOK_SCRIPTS.md already drafted. Hooks built around UK pay-day chaos, council tax shock, 'Solon vs the impulse buy'. Distribution before paid spend.",
        ),
        (
            "UK-only at launch",
            "Sharper ICP than 'fintech for humanity'. Faster P-M-F signal. TrueLayer covers the rails; UK Tax tile + UK-specific copy = clear local advantage.",
        ),
    ]
    y = 3.5
    for i, (head, body) in enumerate(items):
        col = i % 2
        row = i // 2
        x = 0.5 + col * 6.3
        yy = y + row * 1.7
        add_accent_bar(s, x, yy, 1.4, color=ACCENT, width_pt=3)
        add_text(s, head, x + 0.25, yy, 6.0, 0.5, size=16, bold=True, color=TEXT)
        add_text(s, body, x + 0.25, yy + 0.55, 6.0, 1.2, size=11, color=MUTED, line_spacing=1.4)
    return s


def slide_08_model(pres):
    s = blank_slide(pres)
    add_header(s, 8)
    add_footer(s, "Business model")
    add_text(s, "07", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "How we make money.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    # Two tiers + future revenue strip
    # Free tier card
    add_rect(s, 0.5, 3.5, 4.0, 3.3, color=SURFACE)
    add_text(s, "FREE", 0.7, 3.7, 3.6, 0.4, size=12, color=MUTED, font=FONT_MONO, bold=True)
    add_text(s, "Stash", 0.7, 4.2, 3.6, 0.6, size=24, bold=True, color=TEXT)
    add_text(
        s,
        ["5 Atlas messages / day", "Activity feed + auto-categorisation", "Obligations + sinking funds", "Manual bank tracking", "Shared goals (1)"],
        0.7,
        5.0,
        3.6,
        2.0,
        size=11,
        color=MUTED,
        line_spacing=1.6,
    )

    # Pro tier card — highlighted
    add_rect(s, 4.8, 3.5, 4.0, 3.3, color=ACCENT_DIM)
    add_text(s, "£4.99 / MONTH  ·  £39 / YEAR", 5.0, 3.7, 3.6, 0.4, size=11, color=TEXT, font=FONT_MONO, bold=True)
    add_text(s, "Stash Pro", 5.0, 4.2, 3.6, 0.6, size=24, bold=True, color=TEXT)
    add_text(
        s,
        ["Unlimited Atlas + Solon", "Voice mode (Whisper + TTS)", "AI Cashflow Hub", "Weekly recaps + monthly audits", "AI category budgets · simulations"],
        5.0,
        5.0,
        3.6,
        2.0,
        size=11,
        color=TEXT,
        line_spacing=1.6,
    )

    # Future revenue card
    add_rect(s, 9.1, 3.5, 3.7, 3.3, color=SURFACE, line_color=LINE)
    add_text(s, "FUTURE REVENUE", 9.3, 3.7, 3.3, 0.4, size=11, color=GOLD, font=FONT_MONO, bold=True)
    add_text(s, "Beyond Pro", 9.3, 4.2, 3.3, 0.6, size=22, bold=True, color=TEXT)
    add_text(
        s,
        [
            "Take rate on PIS transfers (Split Bills → Faster Payments → £/txn)",
            "B2B2C — embed Atlas into bank, employer, or money-coach apps",
            "Affiliate / referral on savings & debt products (with FCA cover)",
        ],
        9.3,
        5.0,
        3.3,
        2.0,
        size=10.5,
        color=MUTED,
        line_spacing=1.5,
    )
    return s


def slide_09_status(pres):
    s = blank_slide(pres)
    add_header(s, 9)
    add_footer(s, "Status")
    add_text(s, "08", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Pre-launch. Ready to ship.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    rows = [
        ("PRODUCT", "v2 build complete", "Activity feed, Obligations Engine, two AI coaches, shared goals + chat, split bills with Faster Payments, UK Tax helper, voice mode."),
        ("iOS", "Submission-ready", "App Store listing finalised. Privacy questionnaire complete. TestFlight build verified end-to-end."),
        ("ANDROID", "Closed testing", "In Google Play's mandatory 14-day production-access window. Production rollout ready immediately after."),
        ("OPEN BANKING", "TrueLayer AISP — production approval pending", "Email sent. Sandbox fully integrated; flip-the-switch on approval (expected within days)."),
        ("TRACTION", "[Waitlist N · Beta testers N]", "Placeholder — fill in your current waitlist size, TestFlight installs, beta user retention, or anything else honest."),
    ]
    y = 3.4
    for i, (lab, head, body) in enumerate(rows):
        yy = y + i * 0.7
        add_text(s, lab, 0.5, yy, 1.5, 0.4, size=10.5, color=ACCENT, font=FONT_MONO, bold=True)
        add_text(s, head, 2.2, yy, 4.5, 0.4, size=14, bold=True, color=TEXT)
        add_text(s, body, 7.0, yy, 6.0, 0.6, size=10.5, color=MUTED, line_spacing=1.4)
    return s


def slide_10_team(pres):
    s = blank_slide(pres)
    add_header(s, 10)
    add_footer(s, "Team")
    add_text(s, "09", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Team.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    # Founder card
    add_rect(s, 0.5, 3.4, 6.0, 3.5, color=SURFACE)
    add_accent_bar(s, 0.5, 3.4, 3.5, color=ACCENT, width_pt=3)
    add_text(s, "FOUNDER", 0.85, 3.6, 5.5, 0.4, size=10.5, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(s, "[Founder Name]", 0.85, 4.0, 5.5, 0.6, size=22, bold=True, color=TEXT)
    add_text(s, "Founder & CEO", 0.85, 4.7, 5.5, 0.4, size=13, color=MUTED)
    add_text(
        s,
        [
            "[1-line founder-market fit hook — e.g. 'Built Stash v1 + v2 solo across 14 months.']",
            "[Previous role / company / domain credibility]",
            "[Lived experience of the problem — your own £600 car insurance bill story]",
        ],
        0.85,
        5.3,
        5.5,
        1.5,
        size=11,
        color=TEXT,
        line_spacing=1.5,
    )

    # Why this team
    add_rect(s, 6.8, 3.4, 6.0, 3.5, color=BG, line_color=LINE)
    add_text(s, "WHY THIS TEAM", 7.1, 3.6, 5.5, 0.4, size=10.5, color=GOLD, font=FONT_MONO, bold=True)
    add_text(
        s,
        [
            "Built end-to-end:",
            "Expo / React Native / Supabase / Edge Functions / Gemini integration.",
            "Shipped 19 v2 features in 14 months as a single builder.",
            "",
            "Hiring with this round:",
            "1 backend / data engineer.",
            "1 growth / content lead (UK).",
        ],
        7.1,
        4.0,
        5.5,
        3.0,
        size=11.5,
        color=TEXT,
        line_spacing=1.5,
    )
    return s


def slide_11_roadmap(pres):
    s = blank_slide(pres)
    add_header(s, 11)
    add_footer(s, "Roadmap")
    add_text(s, "10", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "What this round buys.",
        0.5,
        2.0,
        12,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    # Timeline
    quarters = [
        ("Q3 2026", "Launch", ["v2 GA on iOS + Android", "TrueLayer live (90+ UK banks)", "Pro monetisation live", "First 10k installs"]),
        ("Q4 2026", "Monetise", ["PIS take-rate live on split bills", "Founder-led content engine at scale", "First B2B2C pilot conversation", "Atlas + Solon model upgrades"]),
        ("Q1 2027", "Expand", ["Irregular-income tools (freelancers, students)", "Shared sinking funds", "First partner integration shipped", "Series A targets in sight"]),
    ]
    x0 = 0.5
    y0 = 3.5
    col_w = 4.1
    gap = 0.2
    for i, (q, label, items) in enumerate(quarters):
        x = x0 + i * (col_w + gap)
        add_rect(s, x, y0, col_w, 3.3, color=SURFACE)
        add_text(s, q, x + 0.25, y0 + 0.25, col_w - 0.4, 0.4, size=11, color=ACCENT, font=FONT_MONO, bold=True)
        add_text(s, label, x + 0.25, y0 + 0.7, col_w - 0.4, 0.6, size=22, bold=True, color=TEXT)
        # bullets
        bullet_lines = ["• " + it for it in items]
        add_text(s, bullet_lines, x + 0.25, y0 + 1.6, col_w - 0.4, 2.0, size=11, color=MUTED, line_spacing=1.6)
    return s


def slide_12_ask(pres):
    s = blank_slide(pres)
    add_header(s, 12)
    add_footer(s, "The ask")

    # Left side — big number
    add_text(s, "11", 0.5, 1.4, 1, 0.6, size=14, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        "The ask.",
        0.5,
        2.0,
        7,
        1,
        size=38,
        bold=True,
        color=TEXT,
    )

    add_text(
        s,
        "Raising",
        0.5,
        3.2,
        7,
        0.5,
        size=18,
        color=MUTED,
    )
    add_text(
        s,
        "£[ TBD ]",
        0.5,
        3.7,
        7,
        2.0,
        size=84,
        bold=True,
        color=ACCENT,
        line_spacing=1.0,
    )
    add_text(
        s,
        "pre-seed · ~18-month runway",
        0.5,
        5.6,
        7,
        0.5,
        size=16,
        color=MUTED,
    )

    # Right side — allocation + ask
    add_rect(s, 7.8, 2.6, 5.0, 4.3, color=SURFACE)
    add_accent_bar(s, 7.8, 2.6, 4.3, color=ACCENT, width_pt=3)
    add_text(s, "USE OF FUNDS", 8.05, 2.85, 4.7, 0.4, size=10.5, color=ACCENT, font=FONT_MONO, bold=True)
    add_text(
        s,
        [
            "55%  Two hires — engineer + growth",
            "25%  Paid + creator-led growth (UK)",
            "10%  Open-banking + compliance",
            "10%  Buffer + contingency",
        ],
        8.05,
        3.3,
        4.7,
        2.2,
        size=12,
        color=TEXT,
        line_spacing=1.7,
    )
    add_line(s, 8.05, 5.55, 12.55, 5.55, color=LINE, weight=0.8)
    add_text(s, "OPEN TO", 8.05, 5.7, 4.7, 0.4, size=10.5, color=GOLD, font=FONT_MONO, bold=True)
    add_text(
        s,
        "Leads + meaningful angel checks. UK-based investors with fintech / consumer experience preferred.",
        8.05,
        6.1,
        4.7,
        0.8,
        size=11,
        color=MUTED,
        line_spacing=1.4,
    )

    # Footer contact
    add_text(s, "[Founder Name] · [contact@stashai.uk] · [stashai.uk]", 0.5, SLIDE_H_IN - 0.85, 12, 0.4, size=12, color=TEXT)
    return s


# ─── Build ────────────────────────────────────────────────────────────────────
def main():
    pres = make_pres()
    builders = [
        slide_01_title,
        slide_02_problem,
        slide_03_whynow,
        slide_04_product,
        slide_05_demo,
        slide_06_competition,
        slide_07_gtm,
        slide_08_model,
        slide_09_status,
        slide_10_team,
        slide_11_roadmap,
        slide_12_ask,
    ]
    for b in builders:
        b(pres)

    out = Path(__file__).parent / "Stash_AI_Pitch_Deck.pptx"
    pres.save(out)
    print(f"Wrote {out}  ({out.stat().st_size:,} bytes, {len(builders)} slides)")


if __name__ == "__main__":
    main()
