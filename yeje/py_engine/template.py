"""All print geometry lives here, in millimetres measured from the top left.

The SAME half-page drawing is reused twice in both SVG and PDF. Keep placement
changes here; neither the browser nor an AI guesses where print content goes.
"""
from __future__ import annotations

from datetime import date
from functools import lru_cache
from html import escape
from io import BytesIO
from pathlib import Path
import re
from threading import RLock

from reportlab.graphics.barcode import qr as rl_qr
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

PAGE_WIDTH_MM = 210.0
PAGE_HEIGHT_MM = 297.0
HALF_HEIGHT_MM = PAGE_HEIGHT_MM / 2
PT_TO_MM = 25.4 / 72

# Edit these positions to change the bulletin design. All values are millimetres.
INNER_PADDING_MM = 8.0
DATE_BASELINE_MM = 8.5
TITLE_BASELINE_MM = 16.0
HEADER_RULE_MM = 19.3
BODY_START_MM = 24.7
CONTENT_OFFSET_MM = 45.5
FOOTER_BOTTOM_MARGIN_MM = 5.0
BODY_LINE_FACTOR = 1.66
SERMON_SPACING_MM = .85
TITLE_WORD_GAP_MM = 3.35
MIN_PRINT_EDGE_MM = 8.0
BODY_TO_FOOTER_MM = 4.8
LOGO_PATH = Path(__file__).parent / "static" / "yeje-logo.jpg"
LOGO_URL = "/assets/yeje-logo.jpg"
LOGO_TOP_MM = 2.6
LOGO_HEIGHT_MM = 14.5
LOGO_WIDTH_MM = LOGO_HEIGHT_MM * (640 / 720)
QR_WEBSITE_URL = "https://yeje-church.vercel.app"
QR_LABEL = "교회 홈페이지"
_TITLE_SUFFIX_RE = re.compile(r"^(.*?)\s*(안수집사|전도사|장로|권사|집사|목사|성도)$")

FONT_DIR = Path(__file__).parent / "static" / "fonts"
FONT_REGULAR = "YEJE-Regular"
FONT_BOLD = "YEJE-Bold"
pdfmetrics.registerFont(TTFont(FONT_REGULAR, str(FONT_DIR / "NanumGothic-Regular.ttf")))
pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONT_DIR / "NanumGothic-Bold.ttf")))
PDF_LOCK = RLock()


class LayoutError(ValueError):
    pass


def check_glyphs(text: str):
    glyphs = pdfmetrics.getFont(FONT_REGULAR).face.charToGlyph
    missing = [c for c in text if c != "\n" and ord(c) not in glyphs]
    if missing:
        raise LayoutError("글꼴에서 지원하지 않는 문자가 있습니다. 이모지·특수 문자를 일반 글자로 바꿔주세요.")


def width(text: str, size: float, bold: bool = False) -> float:
    return pdfmetrics.stringWidth(text, FONT_BOLD if bold else FONT_REGULAR, size) / mm


def wrap(text: str, available: float, size: float, bold: bool = False) -> list[str]:
    """Measured CJK wrapping, retaining explicit line breaks; never truncate."""
    lines = []
    for paragraph in text.split("\n"):
        line = ""
        for char in paragraph:
            if line and width(line + char, size, bold) > available:
                lines.append(line.rstrip())
                line = char.lstrip()
            else:
                line += char
        lines.append(line.rstrip())
    return lines or [""]


def _rgb(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


@lru_cache(maxsize=4)
def _qr_matrix(url: str) -> tuple[tuple[bool, ...], ...]:
    widget = rl_qr.QrCodeWidget(url, barLevel="M")
    widget.qr.make()
    n = widget.qr.getModuleCount()
    return tuple(tuple(bool(widget.qr.isDark(r, c)) for c in range(n)) for r in range(n))


def _split_name_title(full_name: str) -> tuple[str, str]:
    s = (full_name or "").strip()
    if not s:
        return ("", "")
    m = _TITLE_SUFFIX_RE.match(s)
    if m and m.group(1).strip():
        return (m.group(1).strip(), m.group(2).strip())
    parts = s.split()
    if len(parts) >= 2:
        return (" ".join(parts[:-1]), parts[-1])
    return (s, "")


def _compare_row_date(row_date: str, service_date: date) -> int:
    """Return -1 if row_date < service_date, 0 if equal, +1 if > service_date."""
    s = (row_date or "").strip()
    if not s:
        return 1
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        try:
            d = date.fromisoformat(s)
            return -1 if d < service_date else (1 if d > service_date else 0)
        except ValueError:
            return 1
    m = re.fullmatch(r"(\d{1,2})\s*/\s*(\d{1,2})", s)
    if not m:
        return 1
    mon, day = int(m.group(1)), int(m.group(2))
    year = service_date.year
    # Handle Dec <-> Jan year boundary (e.g., service_date=2026-12-27, row_date='1/3')
    if service_date.month >= 11 and mon <= 2:
        year += 1
    elif service_date.month <= 2 and mon >= 11:
        year -= 1
    try:
        d = date(year, mon, day)
    except ValueError:
        return 1
    return -1 if d < service_date else (1 if d > service_date else 0)


def _parse_compact_offering_blocks(offering_info: str) -> list[tuple[str, str, str]]:
    """Parse standard CIMB + KakaoBank offering_info into [(bank, holder, account), ...]."""
    raw = (offering_info or "").strip()
    if not raw:
        return []
    blocks: list[tuple[str, str, str]] = []
    # Split on '|' or newline
    segments = [seg.strip().lstrip("•·- ").strip() for seg in re.split(r"[|\n]+", raw) if seg.strip()]
    for seg in segments:
        # Pattern A: "CIMB : JONG SUNG YI / 800 7075 247"
        m_a = re.match(r"^([^:：]+?)\s*[:：]\s*([^/]+?)\s*/\s*(.+)$", seg)
        if m_a:
            blocks.append((m_a.group(1).strip(), m_a.group(2).strip(), m_a.group(3).strip()))
            continue
        # Pattern B: "카카오뱅크 : 3333-08-2367968 (예금주 : 이수만)"
        m_b = re.match(r"^([^:：]+?)\s*[:：]\s*([^\(（]+?)\s*[\(（]\s*(?:예금주\s*[:：]\s*)?([^\)）]+?)\s*[\)）]$", seg)
        if m_b:
            blocks.append((m_b.group(1).strip(), m_b.group(3).strip(), m_b.group(2).strip()))
            continue
        return []
    return blocks if len(blocks) >= 1 else []


def compose(data: dict, rows: list[tuple[str, str, bool]]) -> tuple[list[dict], dict]:
    settings = data["layout"]
    style = settings.get("style", "default")
    x = float(settings["margin_x"])
    frame_width = PAGE_WIDTH_MM - 2 * x
    right = PAGE_WIDTH_MM - x - INNER_PADDING_MM
    size = float(settings["font_size"])
    line_height = size * PT_TO_MM * BODY_LINE_FACTOR
    service_date = date.fromisoformat(data["service_date"])
    title_size = 14.5
    title = " ".join(data["service_title"].split())
    title_spacing = TITLE_WORD_GAP_MM - width(" ", title_size, True)
    title_width = width(title, title_size, True) + title.count(" ") * title_spacing
    if style not in ("split", "minimal") and title_width > frame_width - 20:
        raise LayoutError("예배 제목이 너무 깁니다. 제목을 짧게 입력해주세요.")

    ops = []
    def text(value, tx, ty, font_size, bold=False, align="start", word_spacing=0, color="#000000"):
        ops.append({"kind": "text", "text": value, "x": tx, "y": ty, "size": font_size, "bold": bold,
                    "align": align, "word_spacing": word_spacing, "color": color})
    def line(x1, y1, x2, y2, stroke=.25, color="#000000"):
        ops.append({"kind": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "stroke": stroke, "color": color})
    def rect(rx, ry, rw, rh, radius=0, stroke=.25, fill=None, stroke_color="#000000"):
        ops.append({"kind": "rect", "x": rx, "y": ry, "width": rw, "height": rh, "radius": radius,
                    "stroke": stroke, "fill": fill, "stroke_color": stroke_color})
    def logo(lx, ly, lh=LOGO_HEIGHT_MM):
        if LOGO_PATH.is_file():
            ops.append({"kind": "image", "href": LOGO_URL, "path": str(LOGO_PATH),
                        "x": lx, "y": ly, "width": lh * (640 / 720), "height": lh})

    footer_size = min(size, 9.5)
    footer_lines = wrap(data["offering_info"], frame_width - 2 * INNER_PADDING_MM - 5, footer_size)
    footer_height = 6.1 + len(footer_lines) * footer_size * PT_TO_MM * 1.45

    # Bottom rotation area: prefer 3-column monthly table (날짜 | 대표기도 | 헌금위원);
    # fall back to 2-line text (prayer_upcoming_text / offering_schedule_text) if rotation_table is empty.
    rotation_table: list[dict] = data.get("rotation_table") or []
    rotation_month_label: str = (data.get("rotation_month_label") or "").strip()
    tbl_font = 7.8
    tbl_head_h = 4.0
    tbl_row_h = 3.7
    tbl_x = x if style == "minimal" else x + INNER_PADDING_MM
    tbl_w = frame_width if style == "minimal" else (frame_width - 2 * INNER_PADDING_MM)

    sched_size = max(7.5, min(size - 1.5, 8.2))
    sched_lh = sched_size * PT_TO_MM * 1.48
    sched_inner_x = x + (1.0 if style == "minimal" else INNER_PADDING_MM + 0.5)
    sched_inner_right = PAGE_WIDTH_MM - x - (1.0 if style == "minimal" else INNER_PADDING_MM)
    sched_label_w = 17.5
    sched_text_x = sched_inner_x + sched_label_w
    sched_avail_w = max(40.0, sched_inner_right - sched_text_x - 1.0)
    schedule_rows: list[tuple[str, list[str]]] = []
    if not rotation_table:
        prayer_up = (data.get("prayer_upcoming_text") or "").strip()
        offering_sched = (data.get("offering_schedule_text") or "").strip()
        if prayer_up:
            schedule_rows.append(("대표기도", wrap(prayer_up, sched_avail_w, sched_size, False)))
        if offering_sched:
            schedule_rows.append(("헌금위원", wrap(offering_sched, sched_avail_w, sched_size, False)))
    has_table = bool(rotation_table)
    has_schedule = has_table or bool(schedule_rows)
    sched_total_lines = sum(len(lines) for _, lines in schedule_rows)
    sched_em = sched_size * PT_TO_MM
    sched_pad_v = 2.2 if has_table else 3.0
    sched_row_gap = 0.7
    if has_table:
        sched_block_height = tbl_head_h + len(rotation_table) * tbl_row_h
    elif schedule_rows:
        sched_visual_h = (
            (sched_total_lines - 1) * sched_lh + max(0, len(schedule_rows) - 1) * sched_row_gap + 0.90 * sched_em
        )
        sched_block_height = sched_pad_v + sched_visual_h
    else:
        sched_block_height = 0.0

    if style == "split":
        col_gap = 7.0
        left_col_w = 38.0
        div_x = x + INNER_PADDING_MM + left_col_w + col_gap / 2
        label_x = div_x + col_gap / 2 + 1.0
        content_x = label_x + 31.0
        row_gap = 0.7
    elif style == "minimal":
        fixed_h_override = settings["block_height"] is not None
        min_body_size = size if fixed_h_override else min(11.5, size + 0.8)
        min_sermon_size = min(12.2, min_body_size + 0.7)
        left_col_w = frame_width * 0.31
        div_x = x + left_col_w
        label_x = div_x + 5.0
        content_x = label_x + 35.0
        row_gap = 0.75 if fixed_h_override else 1.55
    else:
        label_x = x + INNER_PADDING_MM + .5
        content_x = x + CONTENT_OFFSET_MM
        row_gap = 0.0

    eff_size = min_body_size if style == "minimal" else size
    eff_line_height = eff_size * PT_TO_MM * (1.62 if style == "minimal" else BODY_LINE_FACTOR)

    measured = [
        (wrap(label, content_x - label_x - 4, eff_size, True),
         wrap(value, (PAGE_WIDTH_MM - x - (1.5 if style == "minimal" else INNER_PADDING_MM + 2)) - content_x,
              (min_sermon_size if (style == "minimal" and highlighted) else eff_size), highlighted),
         highlighted)
        for label, value, highlighted in rows
    ]
    row_lines = [max(len(labels), len(values)) for labels, values, _ in measured]
    if style == "default":
        row_gaps = [SERMON_SPACING_MM if current[2] or following[2] else 0
                    for current, following in zip(measured, measured[1:])]
    elif style == "classic":
        row_gaps = [SERMON_SPACING_MM + 0.4 if current[2] or following[2] else 0.4
                    for current, following in zip(measured, measured[1:])]
    else:
        row_gaps = [row_gap for _ in zip(measured, measured[1:])]
    body_span = (sum(row_lines) - 1) * eff_line_height + sum(row_gaps)

    if style == "split":
        body_start_rel = 10.5
        cols_bottom_rel = max(body_start_rel + body_span + 4.0, 64.0)
        sched_offset = cols_bottom_rel + 2.0
        footer_offset = (sched_offset + sched_block_height + sched_pad_v) if has_schedule else (cols_bottom_rel + 4.5)
        required_height = footer_offset + footer_height + FOOTER_BOTTOM_MARGIN_MM
    elif style == "minimal":
        em = eff_size * PT_TO_MM
        # Compact vertical rhythm slightly if content is very dense (e.g. 5+ lines of announcements)
        minimal_bottom_h = 30.8
        upper_pad = 3.2 if fixed_h_override else 4.6
        if not fixed_h_override and (1.0 + 2 * upper_pad + 0.90 * em + 1.0 + body_span + minimal_bottom_h + 0.8) > 130.5:
            row_gap = 0.7
            row_gaps = [row_gap for _ in zip(measured, measured[1:])]
            body_span = (sum(row_lines) - 1) * eff_line_height + sum(row_gaps)
            upper_pad = 3.0
        body_start_rel = 1.0 + upper_pad + 0.78 * em + 0.5
        upper_bottom_rel = max(body_start_rel + body_span + 0.12 * em + 0.5, 58.0)
        bottom_div_rel = upper_bottom_rel + upper_pad
        cols_bottom_rel = upper_bottom_rel
        sched_offset = bottom_div_rel + 2.0
        footer_offset = bottom_div_rel
        required_height = bottom_div_rel + minimal_bottom_h + 0.8
    else:
        body_start_rel = BODY_START_MM
        sched_offset = BODY_START_MM + body_span + 2.8
        footer_offset = (sched_offset + sched_block_height + sched_pad_v) if has_schedule else (BODY_START_MM + body_span + BODY_TO_FOOTER_MM)
        required_height = footer_offset + footer_height + FOOTER_BOTTOM_MARGIN_MM

    # Keep the spacing inside the box fixed and center it in each half sheet.
    # For minimal (auto height), expand to standard full-print height (128.5mm -> top 9.5mm, bottom 10.5mm).
    fixed_height = settings["block_height"]
    if style == "minimal" and fixed_height is None:
        target_min_h = 128.5
        if required_height < target_min_h:
            extra_h = target_min_h - required_height
            upper_pad += extra_h / 2
            body_start_rel += extra_h / 2
            upper_bottom_rel += extra_h / 2
            bottom_div_rel += extra_h
            cols_bottom_rel = upper_bottom_rel
            sched_offset = bottom_div_rel + 2.0
            footer_offset = bottom_div_rel
            required_height = target_min_h
        frame_height = required_height
        top = 9.5 if frame_height <= 128.5 + 1e-6 else (HALF_HEIGHT_MM - frame_height) / 2
    else:
        frame_height = float(fixed_height) if fixed_height is not None else required_height
        top = (HALF_HEIGHT_MM - frame_height) / 2
    if required_height > frame_height + 1e-9 or top < MIN_PRINT_EDGE_MM - 1e-9:
        raise LayoutError("현재 글자 크기로는 주보 한 면에 모두 담기 어렵습니다. 내용을 줄이거나 인쇄 설정에서 글자 크기를 직접 조정한 뒤 OK를 눌러주세요.")
    footer_top = top + footer_offset
    sched_top = top + sched_offset

    def draw_schedule_block():
        if rotation_table:
            col1_w = tbl_w * 0.20
            col2_w = tbl_w * 0.40
            col3_w = tbl_w - col1_w - col2_w
            current_short = f"{service_date.month}/{service_date.day}"
            current_iso = data["service_date"]
            # Header row: light warm-gray fill (#F6F5F2), hairline top & bottom (#E5E3DF)
            rect(tbl_x, sched_top, tbl_w, tbl_head_h, 0, stroke=0, fill="#F6F5F2")
            line(tbl_x, sched_top, tbl_x + tbl_w, sched_top, stroke=0.18, color="#D8D5CF")
            line(tbl_x, sched_top + tbl_head_h, tbl_x + tbl_w, sched_top + tbl_head_h, stroke=0.18, color="#D8D5CF")
            head_y = sched_top + 2.8
            date_header = f"{rotation_month_label} 날짜" if rotation_month_label else "날짜"
            text(date_header, tbl_x + col1_w / 2, head_y, tbl_font, True, "middle", color="#222222")
            text("대표기도", tbl_x + col1_w + col2_w / 2, head_y, tbl_font, True, "middle", color="#222222")
            text("헌금위원", tbl_x + col1_w + col2_w + col3_w / 2, head_y, tbl_font, True, "middle", color="#222222")
            # Data rows: clean horizontal hairlines (#E5E3DF), bold highlight for current service Sunday
            for r_idx, row in enumerate(rotation_table):
                ry = sched_top + tbl_head_h + r_idx * tbl_row_h
                row_date = (row.get("date") or "").strip()
                is_current = row_date in (current_short, current_iso)
                row_color = "#000000" if is_current else "#444444"
                by = ry + 2.65
                text(row_date, tbl_x + col1_w / 2, by, tbl_font, is_current, "middle", color=row_color)
                text(row.get("prayer", ""), tbl_x + col1_w + col2_w / 2, by, tbl_font, is_current, "middle", color=row_color)
                text(row.get("offering", ""), tbl_x + col1_w + col2_w + col3_w / 2, by, tbl_font, is_current, "middle", color=row_color)
                line(tbl_x, ry + tbl_row_h, tbl_x + tbl_w, ry + tbl_row_h, stroke=0.14, color="#E5E3DF")
            return
        if not schedule_rows:
            return
        rule_x1 = x if style == "minimal" else x + INNER_PADDING_MM
        rule_x2 = (PAGE_WIDTH_MM - x) if style == "minimal" else right
        line(rule_x1, sched_top, rule_x2, sched_top, stroke=0.2, color="#CCCCCC")
        block_x = sched_inner_x
        block_text_x = block_x + sched_label_w
        ry = sched_top + sched_pad_v + 0.78 * sched_em
        for r_idx, (r_label, r_lines) in enumerate(schedule_rows):
            text(r_label, block_x, ry, sched_size, True, color="#222222")
            for l_idx, r_line in enumerate(r_lines):
                text(r_line, block_text_x, ry + l_idx * sched_lh, sched_size, False, color="#333333")
            ry += len(r_lines) * sched_lh + (sched_row_gap if r_idx < len(schedule_rows) - 1 else 0.0)

    if style == "minimal":
        # Print Ready (0% background shading, pure white #FFFFFF, 10mm full-bleed print proportions)
        line(x, top + 1.0, PAGE_WIDTH_MM - x, top + 1.0, stroke=0.8, color="#111111")
        upper_top_y = top + 1.0 + upper_pad
        upper_bot_y = top + upper_bottom_rel
        left_cx = (x + div_x) / 2
        logo_h = 19.5
        logo_w = logo_h * (640 / 720)
        split_title = title.replace(" ", "")
        header_block_h = 54.0 if len(split_title) == 4 else 46.5
        header_top = (upper_top_y + upper_bot_y - header_block_h) / 2
        logo(left_cx - logo_w / 2, header_top, logo_h)
        if len(split_title) == 4:
            text(" ".join(split_title[:2]), left_cx, header_top + 28.5, 17.0, True, "middle", word_spacing=2.2, color="#111111")
            text(" ".join(split_title[2:]), left_cx, header_top + 36.3, 17.0, True, "middle", word_spacing=2.2, color="#111111")
            sub_y = header_top + 41.5
        else:
            text(title, left_cx, header_top + 29.5, 15.0, True, "middle", color="#111111")
            sub_y = header_top + 34.8
        text("YEJE COMMUNITY CHURCH", left_cx, sub_y, 7.2, False, "middle", color="#111111")
        bar_y = sub_y + 3.4
        line(left_cx - 6.0, bar_y, left_cx + 6.0, bar_y, stroke=0.55, color="#444444")
        text(f"{service_date.year}년 {service_date.month}월 {service_date.day}일", left_cx, bar_y + 5.8, 10.0, True, "middle", color="#111111")

        # Vertical divider between left brand column & right worship order
        line(div_x, upper_top_y, div_x, upper_bot_y, stroke=0.18, color="#E2E2E2")

        # Right worship order rows (10.8pt body, 11.5pt Bold sermon title, vertically centered labels)
        y = top + body_start_rel
        for index, (labels, lines, highlighted) in enumerate(measured):
            label_y_offset = ((row_lines[index] - len(labels)) * eff_line_height) / 2
            for offset, label in enumerate(labels):
                text(label, label_x, y + label_y_offset + offset * eff_line_height, eff_size, True, color="#111111")
            for offset, value in enumerate(lines):
                if highlighted:
                    row_fs = min_sermon_size if offset == 0 else max(9.5, eff_size - 0.5)
                    text(value, content_x, y + offset * eff_line_height, row_fs, offset == 0,
                         color="#111111")
                else:
                    text(value, content_x, y + offset * eff_line_height, eff_size, False,
                         color="#111111")
            if index < len(row_gaps):
                sep_y = y + (row_lines[index] - 1) * eff_line_height + (eff_line_height + row_gaps[index] - 0.66 * eff_size * PT_TO_MM) / 2
                line(label_x, sep_y, PAGE_WIDTH_MM - x, sep_y, stroke=0.14, color="#ECECEC")
                y += row_lines[index] * eff_line_height + row_gaps[index]

        # Full-width #111111 divider above bottom 3-column section
        bdiv_y = top + bottom_div_rel
        line(x, bdiv_y, PAGE_WIDTH_MM - x, bdiv_y, stroke=0.38, color="#111111")

        # Bottom 3-column layout: 좌 26% | 중 1fr | 우 23mm (QR 18mm) + 3.5mm breathing gap above bottom thick bar
        b_gap = 3.2
        c1_w = frame_width * 0.26
        c3_w = 23.0
        c2_w = frame_width - c1_w - c3_w - 2 * b_gap
        c1_x = x
        vdiv1_x = c1_x + c1_w + b_gap / 2
        c2_x = vdiv1_x + b_gap / 2
        vdiv2_x = c2_x + c2_w + b_gap / 2
        c3_x = vdiv2_x + b_gap / 2

        bottom_bar_y = top + frame_height - 0.8
        b_top = bdiv_y + 2.4
        b_bot = bottom_bar_y - 3.5
        line(vdiv1_x, b_top, vdiv1_x, b_bot, stroke=0.18, color="#E5E5E5")
        line(vdiv2_x, b_top, vdiv2_x, b_bot, stroke=0.18, color="#E5E5E5")

        # Col 1 (26%): Online Offering Info (compact 2-block, zero fill, no outer box)
        text("온라인 헌금 안내", c1_x, b_top + 3.0, 8.6, True, color="#111111")
        line(c1_x, b_top + 4.8, c1_x + c1_w, b_top + 4.8, stroke=0.18, color="#E5E5E5")
        compact_blocks = _parse_compact_offering_blocks(data["offering_info"])
        if compact_blocks:
            cy = b_top + 10.0
            for b_idx, (bank_name, holder, acct) in enumerate(compact_blocks[:2]):
                text(bank_name, c1_x, cy, 8.0, True, color="#111111")
                bank_w = width(bank_name, 8.0, True)
                text(f" · {holder}", c1_x + bank_w, cy, 7.5, False, color="#111111")
                text(acct, c1_x, cy + 3.7, 7.9, False, color="#111111")
                cy += 9.2
        else:
            fallback_lines = wrap(data["offering_info"], c1_w - 1.0, 7.6)
            for fl_idx, fl_val in enumerate(fallback_lines[:4]):
                text(fl_val, c1_x, b_top + 9.2 + fl_idx * 4.0, 7.6, False, color="#111111")

        # Col 2 (1fr): 4-C + P2 Horizontal Matrix (3.5mm breathing gap above bottom thick bar)
        m_head_h = 5.8
        m_row_h = 9.0
        m_total_h = m_head_h + 2 * m_row_h
        m_top = b_top + max(0.0, ((b_bot - b_top) - m_total_h) / 2)
        m_bot = m_top + m_total_h
        if rotation_table:
            lbl_w = 14.5
            n_cols = len(rotation_table)
            col_w = (c2_w - lbl_w) / n_cols
            line(c2_x, m_top, c2_x + c2_w, m_top, stroke=0.16, color="#E2E2E2")
            line(c2_x, m_top + m_head_h, c2_x + c2_w, m_top + m_head_h, stroke=0.16, color="#E2E2E2")
            line(c2_x, m_top + m_head_h + m_row_h, c2_x + c2_w, m_top + m_head_h + m_row_h, stroke=0.14, color="#ECECEC")
            line(c2_x, m_bot, c2_x + c2_w, m_bot, stroke=0.16, color="#E2E2E2")

            # Left row labels (top-left cell intentionally blank — no month text)
            text("대표기도", c2_x + 0.4, m_top + m_head_h + m_row_h * 0.60, 7.8, True, color="#111111")
            text("헌금위원", c2_x + 0.4, m_top + m_head_h + m_row_h + m_row_h * 0.60, 7.8, True, color="#111111")

            for c_idx, row in enumerate(rotation_table):
                col_x = c2_x + lbl_w + c_idx * col_w
                col_cx = col_x + col_w / 2
                row_date = (row.get("date") or "").strip()
                name_color = "#111111"
                title_color = "#111111"

                # Row 0: Date header
                text(row_date, col_cx, m_top + 4.1, 7.9, False, "middle", color=name_color)

                # Row 1: Representative Prayer (Name line 1 + Title line 2)
                p_name, p_title = _split_name_title(row.get("prayer", ""))
                r1_top = m_top + m_head_h
                if p_title:
                    text(p_name, col_cx, r1_top + 4.0, 7.9, False, "middle", color=name_color)
                    text(p_title, col_cx, r1_top + 7.2, 6.8, False, "middle", color=title_color)
                else:
                    text(p_name, col_cx, r1_top + 5.5, 7.9, False, "middle", color=name_color)

                # Row 2: Offering Committee (Name line 1 + Title line 2)
                o_name, o_title = _split_name_title(row.get("offering", ""))
                r2_top = m_top + m_head_h + m_row_h
                if o_title:
                    text(o_name, col_cx, r2_top + 4.0, 7.9, False, "middle", color=name_color)
                    text(o_title, col_cx, r2_top + 7.2, 6.8, False, "middle", color=title_color)
                else:
                    text(o_name, col_cx, r2_top + 5.5, 7.9, False, "middle", color=name_color)
        elif schedule_rows:
            ry = b_top + 5.0
            for r_label, r_lines in schedule_rows:
                text(r_label, c2_x, ry, 7.8, True, color="#111111")
                for l_idx, r_line in enumerate(r_lines[:2]):
                    text(r_line, c2_x + 15.5, ry + l_idx * 4.0, 7.6, False, color="#111111")
                ry += max(1, len(r_lines[:2])) * 4.0 + 1.8

        # Col 3 (23mm): Vector QR Code (18x18mm + 1.5mm white quiet zone = 21x21mm) + '교회 홈페이지'
        c3_cx = c3_x + c3_w / 2
        qr_symbol_mm = 18.0
        qr_quiet_mm = 1.5
        qr_box_mm = qr_symbol_mm + 2 * qr_quiet_mm
        qr_box_x = c3_cx - qr_box_mm / 2
        qr_box_y = b_top + 0.1
        rect(qr_box_x, qr_box_y, qr_box_mm, qr_box_mm, 0, stroke=0.18, fill=None, stroke_color="#EAEAEA")
        matrix = _qr_matrix(QR_WEBSITE_URL)
        n_mod = len(matrix)
        mod_mm = qr_symbol_mm / n_mod
        qr_origin_x = qr_box_x + qr_quiet_mm
        qr_origin_y = qr_box_y + qr_quiet_mm
        for r_idx, row_bits in enumerate(matrix):
            for c_idx, dark in enumerate(row_bits):
                if dark:
                    rect(
                        qr_origin_x + c_idx * mod_mm,
                        qr_origin_y + r_idx * mod_mm,
                        mod_mm + 0.015,
                        mod_mm + 0.015,
                        0,
                        stroke=0,
                        fill="#111111",
                    )
        text(QR_LABEL, c3_cx, qr_box_y + qr_box_mm + 3.2, 7.2, True, "middle", color="#111111")

        # Bottom thick black bar
        line(x, bottom_bar_y, PAGE_WIDTH_MM - x, bottom_bar_y, stroke=0.8, color="#111111")
    elif style == "split":
        rect(x, top, frame_width, frame_height, 1.5, stroke=0.28, stroke_color="#333333")
        lx = x + INNER_PADDING_MM
        logo(lx, top + 6.5, 19.0)
        split_title = title.replace(" ", "")
        if len(split_title) == 4:
            text(" ".join(split_title[:2]), lx, top + 33.5, 14.0, True, word_spacing=2.0)
            text(" ".join(split_title[2:]), lx, top + 40.5, 14.0, True, word_spacing=2.0)
            bar_y = top + 44.5
        else:
            text(title, lx, top + 34.5, 12.5, True)
            bar_y = top + 39.0
        line(lx, bar_y, lx + 10.0, bar_y, stroke=0.5)
        text(f"{service_date.year}년 {service_date.month}월 {service_date.day}일", lx, bar_y + 5.5, 9.0, False, color="#555555")
        line(div_x, top + 6.5, div_x, top + cols_bottom_rel, stroke=0.22, color="#CCCCCC")
        y = top + body_start_rel
        for index, (labels, lines, highlighted) in enumerate(measured):
            for offset, label in enumerate(labels):
                text(label, label_x, y + offset * line_height, size, True)
            for offset, value in enumerate(lines):
                if highlighted:
                    text(value, content_x, y + offset * line_height, size, offset == 0,
                         color="#000000" if offset == 0 else "#333333")
                else:
                    text(value, content_x, y + offset * line_height, size, False)
            if index < len(row_gaps):
                y += row_lines[index] * line_height + row_gaps[index]
        draw_schedule_block()
        rect(lx, footer_top, frame_width - 2 * INNER_PADDING_MM, footer_height, 1.0, stroke=0.2, fill="#F4F3F1", stroke_color="#CCCCCC")
        text("온라인 헌금 안내", lx + 3.0, footer_top + 4.1, footer_size, True)
        for index, value in enumerate(footer_lines):
            text(value, lx + 3.0, footer_top + 4.1 + (index + 1) * footer_size * PT_TO_MM * 1.45, footer_size)
    else:
        is_classic = style == "classic"
        rect(x, top, frame_width, frame_height, 1.4 if is_classic else 1, stroke=0.3 if is_classic else 0.25,
             stroke_color="#222222" if is_classic else "#000000")
        logo(x + INNER_PADDING_MM, top + LOGO_TOP_MM)
        text(f"[ {service_date.year}년 {service_date.month}월 {service_date.day}일 ]", PAGE_WIDTH_MM / 2,
             top + DATE_BASELINE_MM, 9.5 if is_classic else 10, True, "middle", color="#555555" if is_classic else "#000000")
        text(title, (PAGE_WIDTH_MM - title_width) / 2, top + TITLE_BASELINE_MM, title_size, True,
             word_spacing=title_spacing)
        line(x + INNER_PADDING_MM, top + HEADER_RULE_MM, right, top + HEADER_RULE_MM, stroke=0.3 if is_classic else 0.25)
        y = top + body_start_rel
        for index, (labels, lines, highlighted) in enumerate(measured):
            for offset, label in enumerate(labels):
                text(label, label_x, y + offset * line_height, size, True)
            if any(value.strip() for value in lines):
                ops.append({"kind": "circle", "x": content_x - 3, "y": y - size * PT_TO_MM * .3, "radius": .32})
            for offset, value in enumerate(lines):
                if highlighted:
                    text(value, content_x, y + offset * line_height, size, offset == 0,
                         color="#000000" if offset == 0 else "#333333")
                else:
                    text(value, content_x, y + offset * line_height, size, False)
            if index < len(row_gaps):
                y += row_lines[index] * line_height + row_gaps[index]
        draw_schedule_block()
        line(x + INNER_PADDING_MM, footer_top - 1.4, right, footer_top - 1.4,
             stroke=0.22 if is_classic else 0.25, color="#CCCCCC" if is_classic else "#000000")
        rect(x + INNER_PADDING_MM, footer_top, frame_width - 2 * INNER_PADDING_MM, footer_height,
             1.0 if is_classic else .6, stroke=0.22 if is_classic else 0.25,
             fill="#F4F3F1" if is_classic else None, stroke_color="#CCCCCC" if is_classic else "#000000")
        text("온라인 헌금 안내", x + INNER_PADDING_MM + 2.5, footer_top + 4.1, footer_size, True)
        for index, value in enumerate(footer_lines):
            text(value, x + INNER_PADDING_MM + 2.5, footer_top + 4.1 + (index + 1) * footer_size * PT_TO_MM * 1.45, footer_size)

    meta = {"service_date": data["service_date"], "page_width_mm": PAGE_WIDTH_MM, "page_height_mm": PAGE_HEIGHT_MM,
            "half_height_mm": HALF_HEIGHT_MM, "copies": 2, "font_size": size, "requested_font_size": size,
            "frame_top_mm": top, "frame_width_mm": frame_width, "frame_height_mm": frame_height, "side_margin_mm": x,
            "style": style, "auto_fit": False, "coordinate_origin": "top-left", "renderer": "Python / ReportLab",
            "has_schedule_block": has_schedule, "has_rotation_table": has_table,
            "rotation_table_rows": len(rotation_table), "sched_top_mm": sched_top if has_schedule else None,
            "sched_block_height_mm": sched_block_height if has_schedule else 0.0, "footer_top_mm": footer_top,
            "qr_url": QR_WEBSITE_URL if style == "minimal" else None,
            "qr_label": QR_LABEL if style == "minimal" else None}
    return ops, meta


def to_svg(drawing: list[dict]) -> str:
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" role="img" aria-label="A4 한 장에 동일한 주보 두 장"><defs><g id="bulletin">']
    for op in drawing:
        if op["kind"] == "text":
            color = op.get("color", "#000")
            parts.append(f'<text x="{op["x"]:.5f}" y="{op["y"]:.5f}" font-family="Nanum Gothic" font-weight="{700 if op["bold"] else 400}" font-size="{op["size"] * PT_TO_MM:.5f}" text-anchor="{op["align"]}" fill="{color}" style="font-kerning:none;word-spacing:{op["word_spacing"]:.5f}px">{escape(op["text"])}</text>')
        elif op["kind"] == "rect":
            fill = op.get("fill") or "none"
            stroke = op["stroke"]
            stroke_attr = f'stroke="{op.get("stroke_color", "#000")}" stroke-width="{stroke}"' if stroke > 0 else 'stroke="none"'
            parts.append(f'<rect x="{op["x"]:.5f}" y="{op["y"]:.5f}" width="{op["width"]:.5f}" height="{op["height"]:.5f}" rx="{op["radius"]}" fill="{fill}" {stroke_attr}/>')
        elif op["kind"] == "line":
            parts.append(f'<line x1="{op["x1"]:.5f}" y1="{op["y1"]:.5f}" x2="{op["x2"]:.5f}" y2="{op["y2"]:.5f}" stroke="{op.get("color", "#000")}" stroke-width="{op["stroke"]}"/>')
        elif op["kind"] == "image":
            parts.append(f'<image href="{escape(op["href"])}" x="{op["x"]:.5f}" y="{op["y"]:.5f}" width="{op["width"]:.5f}" height="{op["height"]:.5f}" preserveAspectRatio="xMidYMid meet"/>')
        else:
            parts.append(f'<circle cx="{op["x"]:.5f}" cy="{op["y"]:.5f}" r="{op["radius"]}" fill="#000"/>')
    parts.append('</g></defs><use href="#bulletin" y="0"/><use href="#bulletin" y="148.5"/></svg>')
    return "".join(parts)


def to_pdf(drawing: list[dict], service_date: str) -> bytes:
    with PDF_LOCK:
        output = BytesIO()
        pdf = canvas.Canvas(output, pagesize=(PAGE_WIDTH_MM * mm, PAGE_HEIGHT_MM * mm), pageCompression=1)
        pdf.setTitle(f"YEJE 주일예배 주보 {service_date}")
        pdf.setAuthor("YEJE")
        pdf.beginForm("bulletin", 0, 0, PAGE_WIDTH_MM * mm, HALF_HEIGHT_MM * mm)
        for op in drawing:
            if op["kind"] == "text":
                pdf.setFillColorRGB(*_rgb(op.get("color", "#000000")))
                pdf.setFont(FONT_BOLD if op["bold"] else FONT_REGULAR, op["size"])
                draw = (pdf.drawCentredString if op["align"] == "middle"
                        else pdf.drawRightString if op["align"] == "end"
                        else pdf.drawString)
                draw(op["x"] * mm, (HALF_HEIGHT_MM - op["y"]) * mm, op["text"],
                     wordSpace=op["word_spacing"] * mm or None)
            elif op["kind"] == "rect":
                has_stroke = op["stroke"] > 0
                has_fill = bool(op.get("fill"))
                if has_stroke:
                    pdf.setStrokeColorRGB(*_rgb(op.get("stroke_color", "#000000")))
                    pdf.setLineWidth(op["stroke"] * mm)
                if has_fill:
                    pdf.setFillColorRGB(*_rgb(op["fill"]))
                pdf.roundRect(op["x"] * mm, (HALF_HEIGHT_MM - op["y"] - op["height"]) * mm,
                              op["width"] * mm, op["height"] * mm, op["radius"] * mm,
                              stroke=1 if has_stroke else 0, fill=1 if has_fill else 0)
            elif op["kind"] == "line":
                pdf.setStrokeColorRGB(*_rgb(op.get("color", "#000000")))
                pdf.setLineWidth(op["stroke"] * mm)
                pdf.line(op["x1"] * mm, (HALF_HEIGHT_MM - op["y1"]) * mm, op["x2"] * mm, (HALF_HEIGHT_MM - op["y2"]) * mm)
            elif op["kind"] == "image":
                pdf.drawImage(op["path"], op["x"] * mm, (HALF_HEIGHT_MM - op["y"] - op["height"]) * mm,
                              width=op["width"] * mm, height=op["height"] * mm, preserveAspectRatio=True, anchor="c")
            else:
                pdf.setFillColorRGB(0, 0, 0)
                pdf.circle(op["x"] * mm, (HALF_HEIGHT_MM - op["y"]) * mm, op["radius"] * mm, stroke=0, fill=1)
        pdf.endForm()
        for y in (HALF_HEIGHT_MM, 0):
            pdf.saveState()
            pdf.translate(0, y * mm)
            pdf.doForm("bulletin")
            pdf.restoreState()
        pdf.showPage()
        pdf.save()
        return output.getvalue()
