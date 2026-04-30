from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Frame, KeepInFrame, Paragraph, Spacer
from reportlab.pdfgen import canvas


PAGE_W, PAGE_H = A4
MARGIN = 28
GUTTER = 12

HEADER_H = 98
TOP_H = 86
MID_H = 290
BOTTOM_H = 170


def make_styles():
    styles = getSampleStyleSheet()
    return {
        "card_title": ParagraphStyle(
            "CardTitle",
            parent=styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=11,
            leading=13,
            textColor=colors.HexColor("#0f172a"),
            spaceAfter=8,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8.7,
            leading=11.2,
            textColor=colors.HexColor("#1f2937"),
            spaceAfter=4,
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8.4,
            leading=10.6,
            leftIndent=10,
            firstLineIndent=0,
            bulletIndent=0,
            textColor=colors.HexColor("#1f2937"),
            spaceAfter=2,
        ),
        "run": ParagraphStyle(
            "Run",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8.25,
            leading=10.3,
            leftIndent=12,
            firstLineIndent=0,
            bulletIndent=0,
            textColor=colors.HexColor("#1f2937"),
            spaceAfter=3,
        ),
        "small": ParagraphStyle(
            "Small",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=7.1,
            leading=8.6,
            textColor=colors.HexColor("#475569"),
            spaceAfter=2,
        ),
    }


def p(text: str, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(text), style)


def bullet(text: str, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(text), style, bulletText="-")


def numbered(n: int, text: str, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(text), style, bulletText=f"{n}.")


def draw_pill(c: canvas.Canvas, x: float, y: float, label: str, fill: str, text_fill: str) -> None:
    w = 10 + (len(label) * 5.1)
    h = 16
    c.setFillColor(colors.HexColor(fill))
    c.roundRect(x, y, w, h, 8, stroke=0, fill=1)
    c.setFillColor(colors.HexColor(text_fill))
    c.setFont("Helvetica-Bold", 7.2)
    c.drawString(x + 6, y + 4.6, label)


def draw_card(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    flowables,
    styles,
    fill: str = "#ffffff",
    border: str = "#d7dee8",
) -> None:
    c.setFillColor(colors.HexColor(fill))
    c.setStrokeColor(colors.HexColor(border))
    c.roundRect(x, y, w, h, 12, stroke=1, fill=1)

    c.setFillColor(colors.HexColor("#10b981"))
    c.roundRect(x + 16, y + h - 16, 34, 4, 2, stroke=0, fill=1)

    content = [p(title, styles["card_title"]), Spacer(1, 2)] + flowables
    keeper = KeepInFrame(w - 28, h - 28, content, mode="shrink")
    frame = Frame(x + 14, y + 12, w - 28, h - 24, showBoundary=0)
    frame.addFromList([keeper], c)


def build_pdf(output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(output_path), pagesize=A4)
    styles = make_styles()

    page_bg = colors.HexColor("#f4f7f9")
    card_bg = colors.HexColor("#ffffff")
    accent_bg = colors.HexColor("#0f172a")
    border = colors.HexColor("#d7dee8")

    c.setTitle("Stash AI Repo Summary")
    c.setAuthor("OpenAI Codex")

    c.setFillColor(page_bg)
    c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)

    header_y = PAGE_H - MARGIN - HEADER_H
    c.setFillColor(accent_bg)
    c.roundRect(MARGIN, header_y, PAGE_W - (MARGIN * 2), HEADER_H, 16, stroke=0, fill=1)

    c.setFillColor(colors.HexColor("#10b981"))
    c.circle(MARGIN + 28, header_y + HEADER_H - 27, 9, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 24)
    c.drawString(MARGIN + 48, header_y + HEADER_H - 35, "Stash AI")
    c.setFont("Helvetica", 11)
    c.setFillColor(colors.HexColor("#cbd5e1"))
    c.drawString(MARGIN + 48, header_y + HEADER_H - 52, "One-page repo summary generated from repo evidence only")
    c.setFont("Helvetica", 8.5)
    c.drawString(MARGIN + 48, header_y + 18, "Generated from repo on 2026-04-16")

    pill_y = header_y + 16
    pill_x = PAGE_W - MARGIN - 210
    draw_pill(c, pill_x, pill_y, "Expo Router", "#113126", "#9ae6c9")
    draw_pill(c, pill_x + 64, pill_y, "Supabase", "#113126", "#9ae6c9")
    draw_pill(c, pill_x + 124, pill_y, "Gemini", "#113126", "#9ae6c9")

    usable_w = PAGE_W - (MARGIN * 2)
    half_w = (usable_w - GUTTER) / 2

    top_y = header_y - GUTTER - TOP_H
    mid_y = top_y - GUTTER - MID_H
    bottom_y = mid_y - GUTTER - BOTTOM_H

    what_it_is = [
        p(
            "Stash AI is a mobile personal finance app built with Expo/React Native. "
            "It combines budgeting, spending tracking, savings pots and goals, statement import, "
            "and an AI finance copilot in one app.",
            styles["body"],
        ),
    ]
    who_its_for = [
        p(
            "Primary user: first-time or everyday budgeters who want clearer spending visibility, "
            "subscription control, and goal-based saving from a single mobile app.",
            styles["body"],
        ),
    ]
    features = [
        bullet("Dashboard for wallet balance, safe-to-spend, recent activity, and category budget progress.", styles["bullet"]),
        bullet("Savings pots and goals, including shared-goal invites and quick-add flows.", styles["bullet"]),
        bullet("Atlas AI chat, budget suggestions, monthly audits, and what-if simulations.", styles["bullet"]),
        bullet("Recurring subscription detection, billing review, and reminders.", styles["bullet"]),
        bullet("CSV, TXT, and PDF bank-statement import with AI analysis and transaction ingestion.", styles["bullet"]),
        bullet("Payday tracking plus local reminders, weekly recap, and quick-expense flows.", styles["bullet"]),
    ]
    architecture = [
        bullet("Client: Expo/React Native app with Expo Router tabs for Dashboard, Goals, Chat, Pots, and Profile.", styles["bullet"]),
        bullet("Auth and data: Supabase Auth plus Postgres accessed from contexts and hooks; code reads and writes profiles, transactions, pots, goals, category_budgets, obligations, conversations, and push_tokens.", styles["bullet"]),
        bullet("AI and import flow: the client invokes authed Edge Functions such as gemini-proxy, analyze-bank-statement, and process-csv; those functions keep Gemini server-side and return structured results to the app.", styles["bullet"]),
        bullet("Supporting services: RevenueCat manages Pro entitlements and syncs status into Supabase via webhook; Stripe Edge Functions exist for checkout, customer portal, and webhook handling.", styles["bullet"]),
        bullet("Operational behavior: Expo Notifications handles reminders, PostHog handles analytics, Sentry handles crash reporting, and an offline queue plus dashboard cache supports reconnect sync.", styles["bullet"]),
        bullet("Bank sync note: Live bank sync is not in the current repo path; ROADMAP_V2.md says manual CSV/PDF import is the current route.", styles["bullet"]),
    ]
    how_to_run = [
        numbered(1, "Run npm install. package-lock.json is present, so npm is the evident package manager.", styles["run"]),
        numbered(2, "Copy .env.example to .env and set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.", styles["run"]),
        numbered(3, "Start Expo with npm run start. Optional targets in package.json: npm run ios, npm run android, and npm run web.", styles["run"]),
        numbered(4, "For AI, Pro, and analytics flows, add the extra secrets listed in DEPLOYMENT_ENV.md and .env.example.", styles["run"]),
        Spacer(1, 4),
        p("Repo gaps: Pinned Node version - Not found in repo. README or local Supabase bootstrapping guide - Not found in repo.", styles["small"]),
        p(
            "Repo evidence used: APP_STORE_LISTING.md, ROADMAP_V2.md, package.json, package-lock.json, app.json, "
            "app/_layout.tsx, app/(tabs)/*, context/AuthContext.tsx, hooks/useDashboardData.ts, "
            "components/BankImportScreen.tsx, lib/supabase.ts, lib/aiService.ts, lib/subscription.ts, "
            "lib/offlineQueue.ts, lib/notificationService.ts, components/BiometricVault.tsx, "
            "supabase/functions/*, DEPLOYMENT_ENV.md.",
            styles["small"],
        ),
    ]

    draw_card(c, MARGIN, top_y, half_w, TOP_H, "What It Is", what_it_is, styles, fill=card_bg.hexval(), border=border.hexval())
    draw_card(c, MARGIN + half_w + GUTTER, top_y, half_w, TOP_H, "Who It's For", who_its_for, styles, fill=card_bg.hexval(), border=border.hexval())
    draw_card(c, MARGIN, mid_y, half_w, MID_H, "What It Does", features, styles, fill=card_bg.hexval(), border=border.hexval())
    draw_card(c, MARGIN + half_w + GUTTER, mid_y, half_w, MID_H, "How It Works", architecture, styles, fill=card_bg.hexval(), border=border.hexval())
    draw_card(c, MARGIN, bottom_y, usable_w, BOTTOM_H, "How to Run", how_to_run, styles, fill=card_bg.hexval(), border=border.hexval())

    c.save()


def main() -> None:
    output_path = Path("output/pdf/stash-ai-repo-summary.pdf")
    build_pdf(output_path)
    print(output_path.resolve())


if __name__ == "__main__":
    main()
