#!/usr/bin/env python3
"""Build the STASH AI marketing plan as a styled, investor-ready PDF."""
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether
)

# ---- Brand palette -----------------------------------------------------------
INK     = colors.HexColor("#0F1B2D")   # near-black navy
TEAL    = colors.HexColor("#0E7C7B")   # accent
TEALDK  = colors.HexColor("#0A5A59")
SLATE   = colors.HexColor("#475569")
LIGHT   = colors.HexColor("#EAF2F2")   # table row tint
LIGHT2  = colors.HexColor("#F6F9F9")
LINE    = colors.HexColor("#D6DEE2")
AMBER   = colors.HexColor("#B45309")

OUT = "MARKETING_PLAN.pdf"

# ---- Styles ------------------------------------------------------------------
ss = getSampleStyleSheet()
def style(name, **kw):
    kw.setdefault("parent", ss["Normal"])
    return ParagraphStyle(name, **kw)

H_TITLE = style("Htitle", fontName="Helvetica-Bold", fontSize=24, leading=28,
                textColor=INK, spaceAfter=2)
H_SUB   = style("Hsub", fontName="Helvetica", fontSize=10.5, leading=15,
                textColor=SLATE, spaceAfter=2)
H1      = style("H1", fontName="Helvetica-Bold", fontSize=14.5, leading=18,
                textColor=TEALDK, spaceBefore=16, spaceAfter=6)
H2      = style("H2", fontName="Helvetica-Bold", fontSize=11.5, leading=15,
                textColor=INK, spaceBefore=10, spaceAfter=4)
BODY    = style("Body", fontName="Helvetica", fontSize=9.8, leading=14,
                textColor=INK, spaceAfter=5, alignment=TA_LEFT)
BULLET  = style("Bullet", parent=BODY, leftIndent=12, bulletIndent=2, spaceAfter=3)
NUM     = style("Num", parent=BODY, leftIndent=14, bulletIndent=2, spaceAfter=3)
SMALL   = style("Small", fontName="Helvetica", fontSize=8.6, leading=12, textColor=SLATE)
CALL    = style("Call", fontName="Helvetica-Oblique", fontSize=10, leading=14,
                textColor=TEALDK)
# table cell styles
TH      = style("TH", fontName="Helvetica-Bold", fontSize=8.6, leading=11,
                textColor=colors.white)
TD      = style("TD", fontName="Helvetica", fontSize=8.6, leading=11, textColor=INK)
TDB     = style("TDB", parent=TD, fontName="Helvetica-Bold")

def P(t, s=BODY): return Paragraph(t, s)
def cells(row, base=TD):
    return [Paragraph(c, base) for c in row]

# ---- Table helper ------------------------------------------------------------
def make_table(header, rows, widths, bold_last_row=False, bold_col0=False):
    data = [[Paragraph(h, TH) for h in header]]
    for r in rows:
        data.append([Paragraph(c, TDB if (bold_col0 and i == 0) else TD)
                     for i, c in enumerate(r)])
    t = Table(data, colWidths=widths, repeatRows=1)
    cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), TEAL),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("LINEAFTER", (0, 0), (-2, -1), 0.4, LINE),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
    ]
    for i in range(1, len(data)):
        if i % 2 == 0:
            cmds.append(("BACKGROUND", (0, i), (-1, i), LIGHT2))
    if bold_last_row:
        cmds.append(("BACKGROUND", (0, -1), (-1, -1), LIGHT))
        cmds.append(("LINEABOVE", (0, -1), (-1, -1), 0.8, TEAL))
    return Table  # placeholder (unused)

def tbl(header, rows, widths, total_row=False):
    data = [cells(header, TH)]
    for r in rows:
        data.append(cells(r, TD))
    t = Table(data, colWidths=widths, repeatRows=1)
    cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), TEAL),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.3, LINE),
    ]
    for i in range(1, len(data)):
        if i % 2 == 0:
            cmds.append(("BACKGROUND", (0, i), (-1, i), LIGHT2))
    if total_row:
        cmds += [("BACKGROUND", (0, -1), (-1, -1), LIGHT),
                 ("LINEABOVE", (0, -1), (-1, -1), 1.0, TEAL),
                 ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold")]
    t.setStyle(TableStyle(cmds))
    return t

def rule():
    return HRFlowable(width="100%", thickness=0.6, color=LINE,
                      spaceBefore=4, spaceAfter=8)

# ---- Page furniture ----------------------------------------------------------
def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.5)
    canvas.line(18*mm, 15*mm, A4[0]-18*mm, 15*mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(SLATE)
    canvas.drawString(18*mm, 10.5*mm, "STASH AI — Marketing & Budget Plan · Confidential")
    canvas.drawRightString(A4[0]-18*mm, 10.5*mm, "Page %d" % doc.page)
    canvas.restoreState()

# ---- Build content -----------------------------------------------------------
story = []
W = A4[0] - 36*mm   # usable width

# Title block
story.append(Paragraph("STASH&nbsp;AI", H_TITLE))
story.append(Paragraph("Marketing &amp; Budget Plan — 90 Days", style(
    "sub2", fontName="Helvetica-Bold", fontSize=13, textColor=TEAL, spaceAfter=8)))
story.append(Paragraph(
    "Prepared 16 June 2026 · Owner: Ammad · <b>Confidential</b>", H_SUB))
story.append(Paragraph(
    "Soft launch complete (~200 downloads, £0 spend, organic IG/Snap). MRR £19, revenue £98/mo. "
    "Paid marketing begins next week. Funding is non-dilutive (funding only — no equity given); the "
    "funder asked what I need, so the ask is <b>sized bottom-up from this plan (~£4.7k — see §2)</b>, "
    "not picked as a round number.", H_SUB))
story.append(Paragraph(
    "Grounded in live PostHog / RevenueCat data and fresh 2026 benchmark research "
    "(Apple Ads via AppTweak; RevenueCat State of Subscription Apps; UK influencer rates).", SMALL))
story.append(rule())

# 0. Headline
story.append(Paragraph("The Headline", H1))
for t in [
    "<b>Spend ~£3.35k on paid over 90 days — not the whole ask.</b> The rest is tooling + contingency, "
    "not ad fuel. At a paid CAC of ~£100–150 per payer vs an LTV of ~£25–40, ads don't pay back directly — "
    "their job is to prove the retention / conversion model and seed the organic / referral loop "
    "(which de-risks the model and sets up the next raise).",
    "<b>The bucket-fix work is built and shipped — the gate is now in measurement, not yet cleared.</b> "
    "All Phase-0 app fixes (#1–#7) are live in the v2.0.x build; new activation events started firing "
    "<b>14 Jun 2026</b>. The gate stays D7 retention ≥25% and session-1 AI activation ≥40% on the post-fix "
    "cohort — but the first post-fix D7 doesn't mature until <b>~21 Jun</b>, so hold paid at ~£150 until the "
    "data clears the gate. (Caveat: the session-1 activation tile currently reads a false 0 — a "
    "sign_up↔atlas_message_sent identity-stitching gap — fix that before trusting the number.)",
    "<b>Two near-£0 moves with the highest ROI here:</b> (a) re-test the 3-day trial — 2026 data "
    "shows short trials convert far worse; (b) Custom Product Pages with the Solon call as screenshot #1.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 1. Benchmarks
story.append(Paragraph("1 · Fresh 2026 Benchmarks", H1))
story.append(Paragraph("Apple Search Ads <font size=8 color='#475569'>(AppTweak 2025 — 3,500 apps, $1B spend)</font>", H2))
story.append(tbl(
    ["Metric", "Value", "Note"],
    [
        ["UK CPI (search results, all categories)", "$2.60 (~£2.05)", "country median"],
        ["US Finance CPI", "$8.23", "Finance ≈ 2× the median"],
        ["UK Finance CPI (derived)", "~£4–5 generic", "UK median × Finance premium"],
        ["UK CPT", "$1.35 (~£1.07)", "per tap"],
        ["Finance tap→install CR", "46%", "below 54% avg → screenshots matter"],
        ["Brand campaign CR", "73%", "brand-defence is cheap + high-converting"],
        ["Custom Product Page lift", "+6% CR", "near-£0 to do"],
    ],
    [W*0.42, W*0.26, W*0.32]))
story.append(Spacer(1, 8))

story.append(Paragraph("Subscriptions <font size=8 color='#475569'>(RevenueCat State of Subscription Apps 2025/26)</font>", H2))
for t in [
    "<b>Trial length is decisive:</b> 17–32 day trials convert <b>42.5%</b>; trials under 4 days only "
    "<b>25.5%</b>. → The 3-day trial is likely costing conversion. <b>Test it.</b>",
    "<b>80% of trial conversions happen on Day 1</b> → the first-session aha is everything.",
    "AI apps “print money — but only if they stand out” (rev/install &gt;$0.63). Solon (the AI that <i>calls</i> you) is the stand-out.",
    "Winner-take-all: top 5% of new apps earn <b>400×</b> the bottom 25% → execution &amp; retention beat spend.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))
story.append(Spacer(1, 6))

story.append(Paragraph("UK Influencers <font size=8 color='#475569'>(Influee / Charle / Limelight 2026)</font>", H2))
for t in [
    "Nano (1K–10K): £40–250/post · Micro (10K–50K): £100–500/post · TikTok nano video £20–160.",
    "<b>Gifted-first is standard</b> for nano/micro → gift Pro + affiliate code, minimal cash.",
    "Personal-finance creators command a premium → target nano / early-micro money creators.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 2. What we do with the money
story.append(Paragraph("2 · What We Do With the Money (£3,350 core)", H1))
story.append(tbl(
    ["Line", "Budget", "Channel", "Expected installs"],
    [
        ["Phase 0 (Wk 1–3) “fix the bucket”", "£150", "small ASA brand-defence test + tooling setup", "~100 + tracking"],
        ["ASA — generic discovery", "£700", "“ai budget / money coach / split bills” + CPP", "~140–175"],
        ["ASA — brand defence", "£250", "“stash ai” + variants (block poaching)", "~120–250"],
        ["Micro-influencers", "£500", "4–6 UK money creators, gifted Pro + code", "~150–500"],
        ["UGC / content top-up", "£200", "editing, hooks, props for TikTok", "feeds organic"],
        ["TikTok Live giveaway", "£350", "prize draw on Live — entry = download + follow + comment", "~100–300 + follower spike"],
        ["Phase 2 (Wk 9–13) scale winner", "£700", "double down on best Phase-1 channel", "~100–250"],
        ["TikTok Spark Ads", "£400", "boost 1–2 best organic videos only", "~150–400"],
        ["Referral reward float", "£100", "double-sided 14-day Pro payouts", "viral multiplier"],
        ["TOTAL", "£3,350", "→ ~665–865 paid + organic + referral", "~865–1,165 downloads"],
    ],
    [W*0.30, W*0.12, W*0.40, W*0.18], total_row=True))
story.append(Spacer(1, 8))
story.append(Paragraph(
    "<b>Sizing the ask — the number to give the funder.</b> It's non-dilutive (no equity), and the funder "
    "asked what I need — so build it bottom-up from this plan rather than naming a round figure:", BODY))
story.append(tbl(
    ["Item", "Amount"],
    [
        ["Paid acquisition (table above)", "£3,350"],
        ["Tooling, gifting & ASA setup (ESP/email, creator gifting, design)", "~£750"],
        ["Contingency — ~15% on spend (UK Finance CPI £4–5 and creator rates swing)", "~£600"],
        ["Bottom-up need (90 days)", "~£4,700"],
    ],
    [W*0.74, W*0.26], total_row=True))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "So the ask is <b>~£4.7k</b>, not a round £5k. <b>Contingency is the only soft line</b> — flex it up "
    "toward ~£1k for more headroom (→ ~£5.1k) or trim it to run leaner; everything above it is committed. "
    "Whatever the funder agrees, the §0 rule holds: <b>don't spend the contingency on ads pre-retention</b> — "
    "it exists to absorb CPI / creator-rate variance and keep the lights on long enough to fix the bucket.", BODY))

# 3. The sequence
story.append(Paragraph("3 · The Sequence (the sequence IS the strategy)", H1))

story.append(Paragraph("Phase 0 · Weeks 1–3 · “Fix the bucket” · ~£150", H2))
story.append(Paragraph(
    "<b>App (precondition for spend) — ✅ BUILT &amp; SHIPPED (live in v2.0.x, events firing 14 Jun 2026):</b> "
    "AI-aha-on-first-load, activation instrumentation, ungate weekly report + reword push, daily-insight "
    "streak, one free Solon call, referral loop (detailed in GROWTH_PLAN_90DAY.md §4).", BODY))
story.append(Paragraph(
    "<b>Status (16 Jun):</b> code is in users' hands but the rollout is still early (single-digit daily "
    "event volume). Two open items before the gate can be read: (a) confirm the v2.0.3 store release is "
    "actually rolling out (not stuck in phased release / review) so the cohort grows; (b) fix the "
    "sign_up↔atlas_message_sent identity stitching so the session-1 activation funnel stops reporting a "
    "false 0. <b>First real post-fix D7 lands ~21 Jun</b> — that's the gate-decision date.", BODY))
for t in [
    "Start TikTok cadence 4–6/wk → cross-post to Reels (founder-face + UGC).",
    "Build Custom Product Pages (Solon call → Audit ring → AI insight) for ASA. +6% CR, free.",
    "Wire server-side push + email lifecycle (D0–D14) — where 3%→20% is won.",
    "ASO refresh: title “STASH AI: AI Money Coach”. Never lead on “stash” generic (trademark).",
    "Push Android 12-tester opt-in (£0). Re-pull true RevenueCat baseline.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))
story.append(Paragraph(
    "EXIT GATE: D7 ≥25% and session-1 activation ≥40% before scaling. If not met → hold paid, keep fixing.",
    CALL))

story.append(Paragraph("Phase 1 · Weeks 4–8 · “Defend + buy intent” · ~£2,000", H2))
for t in [
    "ASA generic + brand defence (CPPs live) + 4–6 gifted micro-influencers + UGC.",
    "<b>£350 TikTok Live giveaway</b> once the cadence has traction (don't run it cold — needs concurrent "
    "viewers to convert). Entry = download + follow + comment so it compounds installs <i>and</i> followers; "
    "draw the winner live, on the back of a hook that's already popping. Check TikTok's promotion rules.",
    "Run the hybrid paywall A/B now activation is fixed. Measure payers vs the <b>active</b> denominator "
    "(target 8–12%, stretch 20%).",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

story.append(Paragraph("Phase 2 · Weeks 9–13 · “Scale the winner” · ~£1,200", H2))
for t in [
    "Double down on the single best Phase-1 channel + Spark-boost the best organic video + referral float.",
    "Lock winning paywall arm; kill the loser. Mirror winning creative to Google Play if testers cleared.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 4. Hooks
story.append(Paragraph("4 · Creative Hooks (first 3 seconds win)", H1))
story.append(Paragraph("Wedge: <b>“Cleo texts you. STASH <i>calls</i> you.”</b>", BODY))
hooks = [
    "“I let an AI phone me about my spending” — record a Solon call. #1 differentiator.",
    "“My AI money team rated my finances 34/100” — Strategic Audit reveal reaction.",
    "“AI roasted my subscriptions” — brutal-honest over the tracker.",
    "“POV: your group chat actually saves money now” — shared goal + chat (tag-a-friend baked in).",
    "“Split the bill without the awkward ‘who owes what’ text.”",
    "“3 things my AI noticed that my bank never told me.”",
    "“My private-banking statement, except I’m broke” — PDF export reveal.",
]
for i, t in enumerate(hooks, 1):
    story.append(Paragraph(t, NUM, bulletText=f"{i}."))
story.append(Paragraph(
    "Cadence: 4–6 TikToks/wk, all cross-posted to Reels, ~50/50 founder-face vs UGC, "
    "trending sounds, expect ~1-in-15 to pop.", SMALL))

# 5. Near-zero experiments
story.append(Paragraph("5 · Two Near-£0 Experiments — Run Immediately", H1))
for t in [
    "<b>Trial length A/B (3-day vs 7–14 day).</b> 2026 data: &lt;4-day trials convert 25.5% vs 42.5% for "
    "longer. The hybrid free-aha model may offset this — so <i>test</i>, don't assume. Potentially the "
    "single biggest conversion lever, at zero cost.",
    "<b>Custom Product Pages</b> mapped to ASA keyword intent → +6% CR on paid <i>and</i> organic, free.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 6. KPIs
story.append(Paragraph("6 · KPIs — Watch 7 Numbers Weekly", H1))
story.append(tbl(
    ["#", "KPI", "Target", "Red line"],
    [
        ["1", "D7 retention (binding)", "≥28–30%", "<20% → freeze paid"],
        ["2", "Session-1 AI activation", "≥45%", "<35%"],
        ["3", "New downloads / wk", "~75–80", "<50"],
        ["4", "Blended CPI", "≤£4.50", ">£6 → pause channel"],
        ["5", "Install→trial start", "≥40%", "<30%"],
        ["6", "Trial→paid", "≥20% (bench 25–42%)", "<15%"],
        ["7", "Payers % of active (the goal)", "→ ≥20%", "flat <8% by wk6"],
    ],
    [W*0.06, W*0.40, W*0.27, W*0.27]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "<b>Tag the TikTok Live giveaway cohort.</b> Prize-draw entrants are low-intent and will drag D7 "
    "retention / session-1 activation down for that week — which would falsely trip the Phase-0 gate and "
    "red lines. Capture entrants as their own PostHog cohort (e.g. <i>acquisition_source = "
    "tiktok_live_giveaway</i> set at install) and read KPIs #1, #2 and #5 with that cohort <b>excluded</b>. "
    "Track the giveaway on its own funnel (installs → D7 → trial) to judge whether the £350 bought retained "
    "users or just a vanity download spike.", BODY))

# 7. This week
story.append(Paragraph("7 · This Week", H1))
week = [
    "Re-pull RevenueCat baseline (true subs / trial→paid / A/B).",
    "Ship the app “ship-first 5” (aha → instrument → return engine → free Solon → referral).",
    "Build Custom Product Pages + ASO refresh; set up ASA account.",
    "Wire server-side push + draft D0–D7 email/push sequence.",
    "Film the Solon-call TikTok (hook #1); start the 4–6/wk cadence.",
    "Stand up the trial-length A/B.",
    "Push Android 12-tester opt-in.",
]
for i, t in enumerate(week, 1):
    story.append(Paragraph(t, NUM, bulletText=f"{i}."))

story.append(Spacer(1, 8))
story.append(rule())
story.append(Paragraph(
    "The money’s job is to survive long enough to fix the bucket and let organic compound — then buy "
    "high-intent installs and let the paywall A/B settle the 20%. Win D7 retention and every other "
    "number follows.", CALL))

# ---- Render ------------------------------------------------------------------
doc = SimpleDocTemplate(
    OUT, pagesize=A4,
    leftMargin=18*mm, rightMargin=18*mm, topMargin=16*mm, bottomMargin=20*mm,
    title="STASH AI — Marketing & Budget Plan", author="Ammad")
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print("Wrote", OUT)
