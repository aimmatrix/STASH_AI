#!/usr/bin/env python3
"""Build the one-page Stash AI Ltd business-activities description as a PDF.

Written for bank / payment-provider KYB onboarding, where the reviewer wants a
plain statement of what the company does and — just as important for a company
whose name reads as fintech — what it deliberately does NOT do.

Pair it with a PDF of the public App Store listing: a self-written description is
an assertion, the listing is third-party verifiable.

OPEN ITEM: the annual Stash Pro price is deliberately omitted. Sources in this
repo disagree (.wolf/memory.md 2026-05-03 says GBP 64.99; GROWTH_PLAN_90DAY.pdf
2026-06-13 says GBP 49.99) and prices are served live by RevenueCat rather than
hard-coded, so the repo cannot settle it. Confirm in App Store Connect before
adding a figure — a wrong price in a KYB pack is worse than no price.

Run: python3 scripts/build_activities_pdf.py
Output: STASH_AI_LTD_Business_Activities.pdf in the current directory.
"""

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable,
)

OUT = "STASH_AI_LTD_Business_Activities.pdf"

INK = colors.HexColor("#111111")
MUTED = colors.HexColor("#555555")
RULE = colors.HexColor("#CCCCCC")

title = ParagraphStyle(
    "title", fontName="Helvetica-Bold", fontSize=15, leading=18, textColor=INK)
subtitle = ParagraphStyle(
    "subtitle", fontName="Helvetica", fontSize=9, leading=12, textColor=MUTED)
h2 = ParagraphStyle(
    "h2", fontName="Helvetica-Bold", fontSize=9.5, leading=12, textColor=INK,
    spaceBefore=8, spaceAfter=3)
body = ParagraphStyle(
    "body", fontName="Helvetica", fontSize=9, leading=12.4, textColor=INK,
    alignment=TA_JUSTIFY)
bullet = ParagraphStyle(
    "bullet", parent=body, leftIndent=10, bulletIndent=1, spaceAfter=1.5,
    alignment=TA_LEFT)
small = ParagraphStyle(
    "small", fontName="Helvetica", fontSize=8, leading=10.5, textColor=MUTED)

doc = SimpleDocTemplate(
    OUT, pagesize=A4,
    leftMargin=19 * mm, rightMargin=19 * mm,
    topMargin=16 * mm, bottomMargin=14 * mm,
    title="Stash AI Ltd - Business Activities Description",
    author="Stash AI Ltd",
    subject="Description of business activities for account verification",
)

S = []
S.append(Paragraph("STASH AI LTD", title))
S.append(Paragraph(
    "Description of Business Activities &nbsp;&middot;&nbsp; September 2026", subtitle))
S.append(HRFlowable(width="100%", thickness=0.6, color=RULE,
                    spaceBefore=5, spaceAfter=7))

rows = [
    ["Registered name", "STASH AI LTD"],
    ["Company number", "17428170"],
    ["Incorporated", "29 August 2026, England and Wales"],
    ["SIC code", "58290 &ndash; Other software publishing"],
    ["Structure", "Private company limited by shares; sole director and shareholder"],
    ["Website", "https://stashai.co.uk &nbsp;&middot;&nbsp; support@astraai.co.uk"],
]
cell_k = ParagraphStyle("k", fontName="Helvetica-Bold", fontSize=8.5,
                        leading=11, textColor=MUTED)
cell_v = ParagraphStyle("v", fontName="Helvetica", fontSize=8.5,
                        leading=11, textColor=INK)
tbl = Table([[Paragraph(k, cell_k), Paragraph(v, cell_v)] for k, v in rows],
            colWidths=[34 * mm, 138 * mm])
tbl.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 1.5),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
    ("LEFTPADDING", (0, 0), (0, -1), 0),
]))
S.append(tbl)

S.append(Paragraph("What the business does", h2))
S.append(Paragraph(
    "Stash AI Ltd publishes <b>Stash AI</b>, a consumer personal-finance mobile app "
    "for the UK market. It helps individuals — primarily younger adults and students — "
    "understand their spending, set savings goals, split bills with friends and plan "
    "ahead. Its central feature is an AI money coach the user can chat with or speak "
    "to, which explains their finances in plain language and prompts them before "
    "impulse purchases.",
    body))
S.append(Spacer(1, 3))
S.append(Paragraph(
    "The app is live on the Apple App Store, built with React Native (Expo), with "
    "server infrastructure hosted on Supabase in the European Union. An Android "
    "version is built and pending release. The company has no physical premises, no "
    "inventory and no employees beyond its director.",
    body))

S.append(Paragraph("How the business earns its income", h2))
S.append(Paragraph(
    "All income is earned from <b>consumer software subscriptions</b>. The app is free "
    "with limited features; users may subscribe to <b>Stash Pro</b> — a monthly plan at "
    "&pound;6.99, or a discounted annual plan — for the full feature set. Subscriptions "
    "are sold "
    "exclusively through <b>Apple In-App Purchase</b>, with entitlements managed by "
    "RevenueCat. Apple collects payment from the customer, deducts its commission and "
    "remits the balance to the company. Income therefore arrives from a single "
    "corporate counterparty, not from individual consumers.",
    body))
S.append(Spacer(1, 3))
S.append(Paragraph(
    "The business is early stage: a few hundred registered users, monthly subscription "
    "revenue currently under &pound;100, and operating costs of roughly &pound;250 per "
    "month funded by the director.",
    body))

S.append(Paragraph("Regulatory position", h2))
S.append(Paragraph(
    "Stash AI is an informational and educational tool, strictly read-only with respect "
    "to customer money. The company:",
    body))
S.append(Spacer(1, 2))
for line in [
    "does <b>not</b> hold, receive, store or transmit customer funds at any point;",
    "does <b>not</b> operate an e-money, payment, custody or safeguarding account;",
    "does <b>not</b> lend money, offer credit or give regulated financial advice;",
    "does <b>not</b> deal in, custody or exchange crypto-assets;",
    "does <b>not</b> earn income from dividends, interest, royalties, rent or other "
    "passive assets.",
]:
    S.append(Paragraph(line, bullet, bulletText="•"))
S.append(Spacer(1, 3))
S.append(Paragraph(
    "Where the app displays a user's bank data it does so only with that user's explicit "
    "consent, through an FCA-authorised open banking provider and under that provider's "
    "permissions. The company carries out no regulated activity in its own right, and is "
    "an <b>Active Non-Financial Entity</b> for CRS and FATCA purposes.",
    body))

S.append(Paragraph("Expected use of the account", h2))
S.append(Paragraph(
    "<b>Incoming:</b> monthly subscription payouts from Apple; occasional capital "
    "introduced by the director. <b>Outgoing:</b> cloud hosting and software suppliers "
    "(Supabase, Apple Developer Program, Google Play, Expo, AI model providers, error "
    "monitoring and analytics), accountancy and professional fees, and marketing. "
    "Expected turnover in the first year is low, consistent with an early-stage "
    "business, with counterparties in the UK, the EU and the United States.",
    body))

S.append(HRFlowable(width="100%", thickness=0.6, color=RULE,
                    spaceBefore=10, spaceAfter=5))
S.append(Paragraph(
    "Stash AI Ltd, registered in England and Wales, company number 17428170. Provided "
    "to support business account verification and accurate as at the date shown above.",
    small))

doc.build(S)
print("wrote", OUT)
