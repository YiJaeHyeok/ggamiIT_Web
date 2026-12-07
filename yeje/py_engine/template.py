"""All print geometry lives here, in millimetres measured from the top left.

The SAME half-page drawing is reused twice in both SVG and PDF. Keep placement
changes here; neither the browser nor an AI guesses where print content goes.
"""
from __future__ import annotations

from datetime import date
from html import escape
from io import BytesIO
from pathlib import Path
from threading import RLock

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
    if style != "split" and title_width > frame_width - 20:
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

    # Optional compact rotation summary block (대표기도 2주치 · 헌금위원 월간) between body & footer
    rot_size = max(7.5, min(size - 1.5, footer_size))
    rot_lh = rot_size * PT_TO_MM * 1.42
    rot_inner_x = x + (1.0 if style == "minimal" else INNER_PADDING_MM + 0.5)
    rot_inner_right = PAGE_WIDTH_MM - x - (1.0 if style == "minimal" else INNER_PADDING_MM)
    rot_label_w = 18.5
    rot_text_x = rot_inner_x + rot_label_w
    rot_avail_w = max(40.0, rot_inner_right - rot_text_x - 1.0)
    rotation_rows: list[tuple[str, list[str]]] = []
    prayer_up = (data.get("prayer_upcoming_text") or "").strip()
    offering_sched = (data.get("offering_schedule_text") or "").strip()
    if prayer_up:
        rotation_rows.append(("[대표기도]", wrap(prayer_up, rot_avail_w, rot_size, False)))
    if offering_sched:
        rotation_rows.append(("[헌금위원]", wrap(offering_sched, rot_avail_w, rot_size, False)))
    rot_total_lines = sum(len(lines) for _, lines in rotation_rows)
    rot_block_height = (
        (2.4 + rot_total_lines * rot_lh + max(0, len(rotation_rows) - 1) * 0.6 + 1.8)
        if rotation_rows
        else 0.0
    )

    if style == "split":
        col_gap = 7.0
        left_col_w = 38.0
        div_x = x + INNER_PADDING_MM + left_col_w + col_gap / 2
        label_x = div_x + col_gap / 2 + 1.0
        content_x = label_x + 31.0
        row_gap = 0.9
    elif style == "minimal":
        label_x = x + 1.0
        content_x = x + CONTENT_OFFSET_MM - INNER_PADDING_MM + 1.0
        row_gap = 1.2
    else:
        label_x = x + INNER_PADDING_MM + .5
        content_x = x + CONTENT_OFFSET_MM
        row_gap = 0.0

    measured = [
        (wrap(label, content_x - label_x - 4, size, True),
         wrap(value, (PAGE_WIDTH_MM - x - (2.0 if style == "minimal" else INNER_PADDING_MM + 2)) - content_x, size, highlighted),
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
    body_span = (sum(row_lines) - 1) * line_height + sum(row_gaps)

    rot_gap = (rot_block_height + 2.0) if rotation_rows else 0.0
    if style == "split":
        body_start_rel = 10.5
        cols_bottom_rel = max(body_start_rel + body_span + 4.5, 68.0)
        rot_offset = cols_bottom_rel + 2.5
        footer_offset = cols_bottom_rel + 4.5 + rot_gap
        required_height = footer_offset + footer_height + FOOTER_BOTTOM_MARGIN_MM
    elif style == "minimal":
        body_start_rel = 22.5
        rot_offset = body_start_rel + body_span + 3.2
        footer_offset = body_start_rel + body_span + BODY_TO_FOOTER_MM + 0.5 + rot_gap
        required_height = footer_offset + footer_height + 3.2
    else:
        body_start_rel = BODY_START_MM
        rot_offset = BODY_START_MM + body_span + 3.0
        footer_offset = BODY_START_MM + body_span + BODY_TO_FOOTER_MM + rot_gap
        required_height = footer_offset + footer_height + FOOTER_BOTTOM_MARGIN_MM

    # Keep the spacing inside the box fixed and center it in each half sheet.
    fixed_height = settings["block_height"]
    frame_height = float(fixed_height) if fixed_height is not None else required_height
    top = (HALF_HEIGHT_MM - frame_height) / 2
    if required_height > frame_height or top < MIN_PRINT_EDGE_MM - 1e-9:
        raise LayoutError("현재 글자 크기로는 주보 한 면에 모두 담기 어렵습니다. 내용을 줄이거나 인쇄 설정에서 글자 크기를 직접 조정한 뒤 OK를 눌러주세요.")
    footer_top = top + footer_offset
    rot_top = top + rot_offset

    def draw_rotation_block():
        if not rotation_rows:
            return
        rule_x1 = x if style == "minimal" else x + INNER_PADDING_MM
        rule_x2 = (PAGE_WIDTH_MM - x) if style == "minimal" else right
        line(rule_x1, rot_top, rule_x2, rot_top, stroke=0.18, color="#CCCCCC")
        ry = rot_top + 3.4
        for r_idx, (r_label, r_lines) in enumerate(rotation_rows):
            text(r_label, rot_inner_x, ry, rot_size, True, color="#333333")
            for l_idx, r_line in enumerate(r_lines):
                text(r_line, rot_text_x, ry + l_idx * rot_lh, rot_size, False, color="#222222")
            ry += len(r_lines) * rot_lh + (0.6 if r_idx < len(rotation_rows) - 1 else 0.0)

    if style == "minimal":
        line(x, top + 1.0, PAGE_WIDTH_MM - x, top + 1.0, stroke=0.8)
        logo(x + 1.0, top + 3.2, 13.0)
        text(title, x + 14.5, top + 9.2, 14.0, True, word_spacing=title_spacing)
        text("YEJE COMMUNITY CHURCH", x + 14.5, top + 13.8, 7.2, False, color="#666666")
        text(f"{service_date.year}년 {service_date.month}월 {service_date.day}일", PAGE_WIDTH_MM - x - 1.0, top + 10.0, 9.5, True, "end", color="#333333")
        line(x, top + 17.5, PAGE_WIDTH_MM - x, top + 17.5, stroke=0.2, color="#CCCCCC")
        y = top + body_start_rel
        for index, (labels, lines, highlighted) in enumerate(measured):
            for offset, label in enumerate(labels):
                text(label, label_x, y + offset * line_height, size, True, color="#222222")
            for offset, value in enumerate(lines):
                text(value, content_x, y + offset * line_height, size, highlighted)
            if index < len(row_gaps):
                sep_y = y + (row_lines[index] - 1) * line_height + line_height * 0.42
                line(x, sep_y, PAGE_WIDTH_MM - x, sep_y, stroke=0.14, color="#E5E3DF")
                y += row_lines[index] * line_height + row_gaps[index]
        draw_rotation_block()
        rect(x, footer_top, frame_width, footer_height, 0, stroke=0.25, fill=None, stroke_color="#000000")
        text("온라인 헌금 안내", x + 3.0, footer_top + 4.1, footer_size, True, color="#000000")
        for index, value in enumerate(footer_lines):
            text(value, x + 3.0, footer_top + 4.1 + (index + 1) * footer_size * PT_TO_MM * 1.45, footer_size)
        line(x, top + frame_height - 0.8, PAGE_WIDTH_MM - x, top + frame_height - 0.8, stroke=0.55)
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
            if highlighted:
                max_width = max(width(value, size, True) for value in lines)
                rect(content_x - 1.5, y - size * PT_TO_MM * .86 - .45, max_width + 3,
                     (len(lines) - 1) * line_height + size * PT_TO_MM * 1.14 + .9, .8, stroke=0.28)
            for offset, value in enumerate(lines):
                text(value, content_x, y + offset * line_height, size, highlighted)
            if index < len(row_gaps):
                y += row_lines[index] * line_height + row_gaps[index]
        draw_rotation_block()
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
            if highlighted:
                max_width = max(width(value, size, True) for value in lines)
                rect(content_x - 1.5, y - size * PT_TO_MM * .86 - .45, max_width + 3,
                     (len(lines) - 1) * line_height + size * PT_TO_MM * 1.14 + .9, .8 if is_classic else .6)
            for offset, value in enumerate(lines):
                text(value, content_x, y + offset * line_height, size, highlighted)
            if index < len(row_gaps):
                y += row_lines[index] * line_height + row_gaps[index]
        draw_rotation_block()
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
            "has_rotation_block": bool(rotation_rows), "rot_top_mm": rot_top if rotation_rows else None,
            "rot_block_height_mm": rot_block_height if rotation_rows else 0.0, "footer_top_mm": footer_top}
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
