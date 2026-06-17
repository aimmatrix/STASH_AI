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
    "Prepared 17 June 2026 · Owner: Ammad · <b>Confidential</b>", H_SUB))
story.append(Paragraph(
    "<b>The ask: £5,000, non-dilutive (funding only — no equity).</b> Sized bottom-up from this plan "
    "(£3,350 paid + £750 tooling/gifting + £900 contingency — see §2), rounded to a clean £5k for headroom. "
    "Soft launch done — <b>204 first-time downloads + 23 redownloads in the last 90 days, £0 spend, organic</b> "
    "(App Store Connect, to 16 Jun). The app is now <b>fully built and submitted — v2.0.4 (build 82) entered "
    "App Store review on 17 Jun, auto-releasing on approval</b> — and paid marketing begins next week. "
    "<b>Strategy this round is UGC-led, two engines:</b> <i>Solon</i> (the AI that calls you) for awareness, "
    "and <i>group goals</i> (“the holiday that never leaves the group chat”) for viral installs. ~80% of paid "
    "funds creator clips + founder-face cadence + Spark amplification of winners, not search ads. The "
    "Solon-interception USP is sequenced as the next-raise bet (§8) — <b>not</b> in this £5k.", H_SUB))
story.append(Paragraph(
    "Grounded in live PostHog / RevenueCat data and fresh 2026 benchmark research "
    "(Apple Ads via AppTweak; RevenueCat State of Subscription Apps; UK influencer / UGC rates).", SMALL))
story.append(rule())

# 0. Headline
story.append(Paragraph("The Headline", H1))
for t in [
    "<b>The ask is £5,000 non-dilutive, and most of it is a UGC content engine — not search spend.</b> "
    "~£3.35k goes to paid over 90 days, of which <b>~80% funds UGC</b> (paid creator clips, founder-face "
    "production, and Spark Ads that only ever amplify videos already proven organically). At a paid CAC of "
    "~£100–150 per payer vs an LTV of ~£25–40, ads don't pay back directly — their job is to "
    "<b>manufacture and amplify shareable proof</b> (the Solon-call demo) and seed the organic / referral "
    "loop, which de-risks the model and sets up the next raise.",
    "<b>The bucket-fix work is now shipped AND submitted — the gate is in measurement.</b> "
    "Every Phase-0 fix (#1–#7) plus the referral loop, free Solon call, lifecycle drip, screenshot scanner, "
    "Strategic-Audit redesign, weekly budgets and PDF export is consolidated into <b>v2.0.4 (build 82), "
    "submitted to App Store review 17 Jun, auto-releasing on approval</b>. Activation events have fired since "
    "<b>14 Jun</b>; once 2.0.4 is broadly live the post-fix cohort grows and the gate — D7 retention ≥25% and "
    "session-1 AI activation ≥40% — gets its first clean read. <b>Hold paid at ~£150 until it clears.</b> "
    "(Caveat: the session-1 activation tile currently reads a false 0 — a sign_up↔atlas_message_sent "
    "identity-stitching gap — fix that before trusting the number.)",
    "<b>Two near-£0 moves with the highest ROI here:</b> (a) re-test the 3-day trial — 2026 data "
    "shows short trials convert far worse; (b) Custom Product Pages with the Solon call as screenshot #1.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

story.append(Paragraph("Traction Snapshot <font size=8 color='#475569'>(App Store Connect — last 90 days, to 16 Jun)</font>", H2))
story.append(tbl(
    ["Metric (90d, ASC)", "Value", "Read"],
    [
        ["First-time downloads", "204 (+23 redownloads)", "all organic, £0 spend"],
        ["App Store conversion rate", "21.9%", "the listing converts well — the leak is post-install"],
        ["Impressions / page views", "1.81k / 600", "top-of-funnel is thin — what spend feeds"],
        ["Proceeds", "~$80 (USD)", "across 17 in-app purchases"],
        ["D7 download→paid", "1.06%", "the conversion cliff"],
        ["D35 download→paid", "2.6%", "improves with time, still low"],
    ],
    [W*0.30, W*0.24, W*0.46]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "<b>The read:</b> the store listing already converts (<b>21.9%</b>) and installs arrive with <b>zero "
    "spend</b> — <b>the money leaks <i>after</i> install</b> (only ~1% pay by D7, climbing to 2.6% by D35). "
    "That's exactly what the now-shipped activation fixes target, and exactly why we fix the bucket "
    "<i>before</i> scaling spend. It also shows the top-of-funnel is starved (1.81k impressions in 90 days) — "
    "the part paid UGC is built to feed.", BODY))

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

story.append(Paragraph("Why UGC Is the Lead Channel (not search)", H2))
for t in [
    "<b>UGC-style video out-performs polished brand ads</b> on TikTok / Reels — lower CPMs, higher "
    "watch-through, and it's the proven fintech wedge (Cleo was built on it).",
    "<b>TikTok Spark Ads boost an <i>organic</i> post</b>, so the paid impression carries the original "
    "video's social proof — typically <b>£1–3 CPI</b> vs ASA Finance <b>£4–5+</b>.",
    "The Solon voice call is a <b>category-of-one demo</b> — it spreads as content you watch, not a search "
    "keyword. UGC is how it travels.",
    "Economics favour <b>volume + amplification</b>: ~1-in-15 clips pop, so produce many cheaply, then put "
    "money only behind winners.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))
story.append(Spacer(1, 6))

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

story.append(Paragraph("UK Creators &amp; UGC <font size=8 color='#475569'>(Influee / Charle / Limelight 2026)</font>", H2))
for t in [
    "Nano (1K–10K): £40–250/post · Micro (10K–50K): £100–500/post · TikTok nano video £20–160.",
    "<b>UGC-only deals</b> (raw clips for <i>you</i> to post / whitelist, no posting on their page) run "
    "<b>~£30–120/video</b> — cheaper than sponsored posts, and you get ad-ready creative + usage rights.",
    "<b>Gifted-first is standard</b> for nano/micro → gift Pro + affiliate code + a small usage-rights fee, "
    "minimal cash.",
    "Personal-finance creators command a premium → target nano / early-micro money creators.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 2. What we do with the money
story.append(Paragraph("2 · What We Do With the Money (£3,350 paid · UGC-led)", H1))
story.append(tbl(
    ["Line", "Budget", "Channel", "Expected installs"],
    [
        ["Phase 0 (Wk 1–3) “fix the bucket”", "£100", "ASA brand-defence test + UGC kit / tooling setup", "~60 + tracking"],
        ["UGC creator content", "£1,000", "8–12 UK money creators — gifted Pro + code + usage rights; clips to whitelist / Spark", "~200–500 (can pop)"],
        ["UGC production", "£450", "founder-face kit, editing, hooks, props, variants", "feeds all organic"],
        ["TikTok Spark Ads", "£900", "boost only the best <i>organic</i> / UGC videos", "~300–600"],
        ["TikTok Live giveaway", "£350", "prize draw on Live — entry = download + follow + comment", "~100–300 + follower spike"],
        ["ASA — brand defence", "£250", "“stash ai” + variants (block poaching)", "~120–250"],
        ["ASA — generic discovery test", "£200", "“ai money coach / split bills” + CPP", "~40–50"],
        ["Referral reward float", "£100", "double-sided 14-day Pro payouts", "viral multiplier"],
        ["TOTAL", "£3,350", "UGC + TikTok ≈ 80% of paid", "~820–1,260 downloads"],
    ],
    [W*0.28, W*0.11, W*0.43, W*0.18], total_row=True))
story.append(Spacer(1, 8))
story.append(Paragraph(
    "<b>Sizing the ask — the number to give the funder.</b> Non-dilutive (no equity), and the funder asked "
    "what I need — so it's built bottom-up, then rounded to a clean £5k:", BODY))
story.append(tbl(
    ["Item", "Amount"],
    [
        ["Paid acquisition (UGC-led table above)", "£3,350"],
        ["Tooling, gifting & setup (Resend email, editing, creator gifting, CPP design, link tracking, ASA setup)", "£750"],
        ["Contingency (~27% — creator rates + CPI swing, plus runway to keep testing UGC hooks)", "£900"],
        ["The ask (90 days)", "£5,000"],
    ],
    [W*0.74, W*0.26], total_row=True))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "So the ask is a clean <b>£5,000</b>. <b>Contingency is the only soft line</b> — it can flex down to run "
    "leaner (→ ~£4.4k) or hold for headroom; everything above it is committed. The §0 rule holds regardless: "
    "<b>don't spend the contingency on ads pre-retention</b> — it exists to absorb creator-rate / CPI "
    "variance and to keep producing UGC long enough to fix the bucket and find the hook that pops.", BODY))

# 3. The sequence
story.append(Paragraph("3 · The Sequence (the sequence IS the strategy)", H1))

story.append(Paragraph("Phase 0 · Weeks 1–3 · “Fix the bucket” · ~£150", H2))
story.append(Paragraph(
    "<b>App (precondition for spend) — BUILT &amp; SUBMITTED:</b> every Phase-0 fix "
    "(AI-aha-on-first-load, activation instrumentation, ungated weekly report + reworded push, "
    "daily-insight streak, one free Solon call, referral loop) plus the lifecycle drip, screenshot scanner, "
    "Strategic-Audit redesign, weekly budgets and redesigned PDF export is consolidated into "
    "<b>v2.0.4 (build 82), submitted to App Store review 17 Jun, auto-releasing on approval</b> "
    "(detailed in GROWTH_PLAN_90DAY.md §4).", BODY))
story.append(Paragraph(
    "<b>Status (17 Jun):</b> activation events have fired since 14 Jun on the early cohort, but the full "
    "post-fix set only reaches the public when <b>2.0.4 goes live (~1–2 days' review, then auto-release)</b>. "
    "Two open items before the gate can be trusted: (a) confirm 2.0.4 is approved and rolling out so the "
    "cohort grows; (b) fix the sign_up↔atlas_message_sent identity stitching so session-1 activation stops "
    "reporting a false 0. <b>First clean post-fix D7 read lands ~1 week after 2.0.4 is live</b> — the "
    "gate-decision date.", BODY))
for t in [
    "<b>Recruit 8–12 UK money nano/micro creators</b> — gifted Pro + affiliate code + small usage fee; brief them on the Solon-call hook.",
    "Start the founder-face TikTok cadence 4–6/wk → cross-post to Reels (hooks in §4).",
    "Build Custom Product Pages (Solon call → Audit ring → AI insight) for ASA. +6% CR, free.",
    "Deploy the lifecycle drip (D0–D14) — <b>Path B: Expo push + pg_cron + Resend email</b>. Where 3%→20% is won.",
    "ASO refresh: title “STASH AI: AI Money Coach”. Never lead on “stash” generic (trademark).",
    "Push Android 12-tester opt-in (£0). Re-pull true RevenueCat baseline.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))
story.append(Paragraph(
    "EXIT GATE: D7 ≥25% and session-1 activation ≥40% before scaling. If not met → hold paid, keep "
    "producing UGC + fixing.", CALL))

story.append(Paragraph("Phase 1 · Weeks 4–8 · “Run the UGC engine + amplify winners” · ~£2,000", H2))
for t in [
    "<b>UGC at full tilt:</b> creator clips + founder cadence feeding TikTok + Reels; whitelist / "
    "Spark-boost <b>only</b> the videos already proven organically (don't boost cold). 4–6 gifted creators "
    "live with affiliate codes, collecting raw clips for ad use.",
    "<b>£350 TikTok Live giveaway</b> once the cadence has traction (don't run it cold — needs concurrent "
    "viewers to convert). Entry = download + follow + comment so it compounds installs <i>and</i> followers; "
    "draw the winner live, on the back of a hook that's already popping. Check TikTok's promotion rules.",
    "Run the hybrid paywall A/B now activation is fixed. Measure payers vs the <b>active</b> denominator "
    "(target 8–12%, stretch 20%).",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

story.append(Paragraph("Phase 2 · Weeks 9–13 · “Scale the winner” · ~£1,200", H2))
for t in [
    "Pour Spark spend into the single best-performing UGC angle / creator + referral float.",
    "Lock winning paywall arm; kill the loser. Mirror winning creative to Google Play if testers cleared.",
]:
    story.append(Paragraph(t, BULLET, bulletText="•"))

# 4. Hooks
story.append(Paragraph("4 · Two UGC Engines (the creator briefs)", H1))
story.append(Paragraph(
    "The campaign runs on <b>two distinct content engines</b> — one for awareness, one for installs. "
    "Brief both; let winners surface.", BODY))
story.append(Paragraph(
    "<b>Engine A — Solon, the “wow” (stops the thumb → awareness).</b> "
    "Wedge: <b>“Cleo texts you. STASH <i>calls</i> you.”</b>", BODY))
for i, t in enumerate([
    "“I let an AI phone me about my spending” — record a real Solon call. #1 differentiator.",
    "“My AI money team rated my finances 34/100” — Strategic Audit reveal reaction.",
    "“AI roasted my subscriptions” — brutal-honest over the tracker.",
    "“3 things my AI noticed that my bank never told me.”",
    "“My private-banking statement, except I’m broke” — PDF export reveal.",
], 1):
    story.append(Paragraph(t, NUM, bulletText=f"{i}."))
story.append(Paragraph(
    "<b>Engine B — Group goals, the viral loop (drives <i>installs</i>, because it needs friends).</b> "
    "Wedge: <b>“The holiday never makes it out of the group chat.”</b>", BODY))
for i, t in enumerate([
    "“Every year we ‘plan’ a trip in the group chat. Every year it dies” → cut to the STASH group goal, £ ticking up, then the booking.",
    "“Send this to the friend who always says ‘we should go somewhere’ and never does.”",
    "“My group chat saved £900 for Ibiza and I’m shook” — reaction over the goal-chat (progress bar + AI £-highlight + transaction chip).",
    "“Split the bill without the awkward ‘who owes what’ text.”",
], 6):
    story.append(Paragraph(t, NUM, bulletText=f"{i}."))
story.append(Paragraph(
    "Engine B <b>is</b> the referral loop: joining a shared goal is the invite (both sides get 14-day Pro on "
    "the friend’s activation), and the caption CTA — <b>“tag your group”</b> — turns comments into installs.", BODY))
story.append(Paragraph(
    "<b>Precondition before spending behind Engine B:</b> the invite → join-goal deep-link must drop friends "
    "straight into the shared goal + chat (no cold onboarding wall) — otherwise the viral click leaks at the "
    "exact W1 activation cliff this plan is built around. Verify it before pouring creator spend here.", CALL))
story.append(Paragraph(
    "<b>Briefing:</b> Engine A suits solo / founder-face creators; <b>Engine B needs friend-duos / flatmate / "
    "couple creators</b> — the format <i>is</i> the relationship. Same hook menu to everyone; ~50/50 "
    "founder-face vs creator UGC; trending sounds; expect ~1-in-15 to pop. Seasonal evergreen calendar for "
    "Engine B: summer holidays → festivals → weddings / stag-hen → Eid → Christmas.", SMALL))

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
    "<b>UGC discipline:</b> track a <b>hook hit-rate</b> (clips clearing ~10k organic views ÷ clips posted; "
    "~1-in-15 is normal) and <b>never put Spark spend behind a video that hasn't proven organically.</b> "
    "Paid amplification follows proof — it doesn't replace it.", BODY))
story.append(Spacer(1, 4))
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
    "Confirm v2.0.4 (build 82) approval + auto-release — in review since 17 Jun; watch for the approval email.",
    "Fix the sign_up↔atlas_message_sent identity stitching so session-1 activation stops reading a false 0.",
    "Recruit 8–12 UK money nano/micro creators (gifted Pro + affiliate code + usage rights); send the §4 hook menu.",
    "Film the Solon-call TikTok (hook #1); start the 4–6/wk founder-face cadence, cross-post to Reels.",
    "Build Custom Product Pages + ASO refresh; set up ASA (brand defence first).",
    "Deploy the lifecycle drip (Path B: Expo push + pg_cron + Resend); finalise the D0–D14 copy.",
    "Re-pull RevenueCat baseline; push Android 12-tester opt-in; stand up the trial-length A/B.",
]
for i, t in enumerate(week, 1):
    story.append(Paragraph(t, NUM, bulletText=f"{i}."))

story.append(Paragraph("8 · The Moat — Where Solon Goes Next <font size=9 color='#B45309'>(next-raise bet, NOT in the £5k)</font>", H1))
story.append(Paragraph(
    "Solon’s endgame is <b>the AI that intervenes in your real spending, by voice</b> — a can’t-copy USP. "
    "Feasibility is tiered, and only Tier 1 is on the roadmap this round:", BODY))
story.append(tbl(
    ["Tier", "What it is", "What it needs", "When"],
    [
        ["1 — Post-spend intercept",
         "Solon calls minutes after a flagged impulse buy: “You just dropped £85 at ASOS at 1am — was that the goal money?”",
         "Bank-linking (read-only AIS) + transaction webhooks — already scaffolded (Stripe FC / Plaid)",
         "Next (post-£5k; US/CA first)"],
        ["2 — True pre-purchase interception",
         "Solon call / cooling-off gate before the payment clears, so you can actually stop it",
         "A STASH-issued card (card-issuing / BaaS) — regulated (e-money/FCA, safeguarding); the parked custody path",
         "Series-A bet"],
    ],
    [W*0.20, W*0.34, W*0.31, W*0.15]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "<b>Honest constraints:</b> read-only bank-linking can only <i>see</i> transactions after they post — it "
    "cannot block a payment, so true interception (Tier 2) requires issuing the card the user spends through. "
    "And the UK (highest ARPU) is the <b>sales-gated</b> bank-linking market (Yapily), so Tier-1 demos land in "
    "<b>US/CA first</b>.", BODY))
story.append(Paragraph(
    "<b>Why this matters to the raise:</b> this £5k round’s job is to prove retention + that the UGC / voice + "
    "group-loop wedge works. <b>Tier-1 interception is the flagship USP we earn the right to ship once "
    "retention is proven; Tier 2 is the Series-A-shaped bet.</b> We are deliberately <b>not</b> gating the "
    "£5k campaign on bank-linking.", BODY))

story.append(Spacer(1, 8))
story.append(rule())
story.append(Paragraph(
    "The money’s job is to manufacture proof (UGC), survive long enough for the now-shipped fixes to lift "
    "retention, and let organic + referral compound — then amplify only what’s already working. "
    "Win D7 retention and every other number follows.", CALL))

# ---- Render ------------------------------------------------------------------
doc = SimpleDocTemplate(
    OUT, pagesize=A4,
    leftMargin=18*mm, rightMargin=18*mm, topMargin=16*mm, bottomMargin=20*mm,
    title="STASH AI — Marketing & Budget Plan", author="Ammad")
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print("Wrote", OUT)
