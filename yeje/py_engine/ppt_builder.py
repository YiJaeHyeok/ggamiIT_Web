"""YEJE Church Worship PPTX assembly engine (python-pptx).

Preserves 100% of the original 33-slide church template design while updating
weekly slides (Hymn, Prayer, Scripture Cover, Dynamic Scripture Verses, Sermon,
Offering) and inserting optional Praise/Response/Offering lyrics and Announcements.
"""
from __future__ import annotations

import copy
from io import BytesIO
from pathlib import Path
import re
from typing import Any

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.opc.packuri import PackURI
from pptx.util import Inches, Pt

NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
QNAME_EMBED = f"{{{NS_R}}}embed"

OFFERING_50_DIR = Path(__file__).parent / "static" / "offering_50"
OFFERING_50_KEYWORD = "내게있는모든것을"


def _copy_rpr(src_run, dst_run) -> None:
    src_rpr = src_run._r.find(f"{{{NS_A}}}rPr")
    if src_rpr is None:
        return
    existing = dst_run._r.find(f"{{{NS_A}}}rPr")
    if existing is not None:
        dst_run._r.remove(existing)
    dst_run._r.insert(0, copy.deepcopy(src_rpr))


def _copy_ppr(src_p, dst_p) -> None:
    src_ppr = src_p._p.find(f"{{{NS_A}}}pPr")
    if src_ppr is None:
        return
    existing = dst_p._p.find(f"{{{NS_A}}}pPr")
    if existing is not None:
        dst_p._p.remove(existing)
    dst_p._p.insert(0, copy.deepcopy(src_ppr))


def replace_text_preserving_style(shape, new_text: str, *, blank_line_ratio: float = 0.45) -> None:
    """Replace text inside a shape while preserving its original paragraph & run formatting."""
    if not shape.has_text_frame:
        return
    tf = shape.text_frame
    lines = (new_text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if not lines:
        lines = [""]

    template_p = tf.paragraphs[0]
    template_run = None
    for p in tf.paragraphs:
        if p.runs:
            template_run = p.runs[0]
            break

    saved_ppr = copy.deepcopy(template_p._p.find(f"{{{NS_A}}}pPr"))
    saved_rpr = (
        copy.deepcopy(template_run._r.find(f"{{{NS_A}}}rPr"))
        if template_run is not None
        else None
    )
    base_pt = (
        template_run.font.size.pt
        if (template_run is not None and template_run.font.size is not None)
        else 36.0
    )

    # Remove all paragraphs except the first
    txBody = tf._txBody
    p_elems = txBody.findall(f"{{{NS_A}}}p")
    for p_el in p_elems[1:]:
        txBody.remove(p_el)

    def _set_paragraph(p, text: str) -> None:
        # Clear existing runs/breaks
        for child in list(p._p):
            if child.tag in (f"{{{NS_A}}}r", f"{{{NS_A}}}br", f"{{{NS_A}}}fld"):
                p._p.remove(child)
        if saved_ppr is not None:
            old_ppr = p._p.find(f"{{{NS_A}}}pPr")
            if old_ppr is not None:
                p._p.remove(old_ppr)
            p._p.insert(0, copy.deepcopy(saved_ppr))
        run = p.add_run()
        run.text = text
        if saved_rpr is not None:
            old_rpr = run._r.find(f"{{{NS_A}}}rPr")
            if old_rpr is not None:
                run._r.remove(old_rpr)
            run._r.insert(0, copy.deepcopy(saved_rpr))
        if text == "":
            run.font.size = Pt(max(10, round(base_pt * blank_line_ratio)))

    _set_paragraph(tf.paragraphs[0], lines[0])
    for line in lines[1:]:
        p = tf.add_paragraph()
        _set_paragraph(p, line)


def replace_last_paragraph_preserving_style(shape, new_line: str) -> None:
    """For Sermon slide ('Sermon\\n\\nTitle'): keep header paragraphs and replace only the last one."""
    if not shape.has_text_frame or not shape.text_frame.paragraphs:
        return
    tf = shape.text_frame
    target_p = tf.paragraphs[-1]
    for p in reversed(tf.paragraphs):
        if p.text.strip():
            target_p = p
            break

    template_run = target_p.runs[0] if target_p.runs else None
    saved_rpr = (
        copy.deepcopy(template_run._r.find(f"{{{NS_A}}}rPr"))
        if template_run is not None
        else None
    )
    for child in list(target_p._p):
        if child.tag in (f"{{{NS_A}}}r", f"{{{NS_A}}}br", f"{{{NS_A}}}fld"):
            target_p._p.remove(child)
    run = target_p.add_run()
    run.text = new_line
    if saved_rpr is not None:
        old_rpr = run._r.find(f"{{{NS_A}}}rPr")
        if old_rpr is not None:
            run._r.remove(old_rpr)
        run._r.insert(0, copy.deepcopy(saved_rpr))


def _find_shape(slide, preferred_name: str, fallback_idx: int):
    for sh in slide.shapes:
        if sh.name == preferred_name and sh.has_text_frame:
            return sh
    if 0 <= fallback_idx < len(slide.shapes) and slide.shapes[fallback_idx].has_text_frame:
        return slide.shapes[fallback_idx]
    for sh in reversed(slide.shapes):
        if sh.has_text_frame:
            return sh
    return None


def _move_slide(prs: Presentation, old_index: int, new_index: int) -> None:
    sldIdLst = prs.slides._sldIdLst
    slides = list(sldIdLst)
    el = slides[old_index]
    sldIdLst.remove(el)
    sldIdLst.insert(new_index, el)


def _delete_slide(prs: Presentation, index: int) -> None:
    sldIdLst = prs.slides._sldIdLst
    el = list(sldIdLst)[index]
    rId = el.rId
    prs.part.drop_rel(rId)
    sldIdLst.remove(el)


def _next_unique_slide_partname(prs: Presentation) -> PackURI:
    max_num = 0
    for part in prs.part.package.iter_parts():
        m = re.match(r"^/ppt/slides/slide(\d+)\.xml$", str(part.partname))
        if m:
            max_num = max(max_num, int(m.group(1)))
    return PackURI(f"/ppt/slides/slide{max_num + 1}.xml")


def _duplicate_slide_at(prs: Presentation, src, insert_index: int):
    """Safely clone a slide object (shapes + embedded image relationships) with a unique partname."""
    unique_partname = _next_unique_slide_partname(prs)
    new_slide = prs.slides.add_slide(src.slide_layout)
    new_slide.part.partname = unique_partname

    # Clear any default placeholders on the blank copy
    for sp in list(new_slide.shapes._spTree):
        tag = sp.tag.split("}")[-1]
        if tag in ("sp", "pic", "grpSp", "graphicFrame", "cxnSp"):
            new_slide.shapes._spTree.remove(sp)

    # Copy background if present on source slide
    src_bg = src._element.cSld.find(f"{{{src._element.nsmap['p']}}}bg")
    if src_bg is not None:
        dst_cSld = new_slide._element.cSld
        old_bg = dst_cSld.find(f"{{{src._element.nsmap['p']}}}bg")
        if old_bg is not None:
            dst_cSld.remove(old_bg)
        dst_cSld.insert(0, copy.deepcopy(src_bg))

    # Build rId remap table for image/media relationships
    rid_map: dict[str, str] = {}
    for rel in src.part.rels.values():
        if "notesSlide" in rel.reltype or "slideLayout" in rel.reltype:
            continue
        if rel.is_external:
            new_rid = new_slide.part.relate_to(rel.target_ref, rel.reltype, is_external=True)
        else:
            new_rid = new_slide.part.relate_to(rel.target_part, rel.reltype)
        rid_map[rel.rId] = new_rid

    # Clone all visual shape elements and remap r:embed references
    for sp in src.shapes._spTree:
        tag = sp.tag.split("}")[-1]
        if tag in ("sp", "pic", "grpSp", "graphicFrame", "cxnSp"):
            cloned = copy.deepcopy(sp)
            for blip in cloned.iter(f"{{{NS_A}}}blip"):
                old_rid = blip.get(QNAME_EMBED)
                if old_rid and old_rid in rid_map:
                    blip.set(QNAME_EMBED, rid_map[old_rid])
            new_slide.shapes._spTree.append(cloned)

    # Remap any r:embed in background too
    for blip in new_slide._element.cSld.iter(f"{{{NS_A}}}blip"):
        old_rid = blip.get(QNAME_EMBED)
        if old_rid and old_rid in rid_map:
            blip.set(QNAME_EMBED, rid_map[old_rid])

    # Move newly added slide from end to insert_index
    _move_slide(prs, len(prs.slides) - 1, insert_index)
    return prs.slides[insert_index]


def _add_overlay_textbox(
    slide,
    prs: Presentation,
    title: str,
    body: str,
    *,
    centered: bool = True,
    font_size_pt: int = 32,
) -> None:
    slide_w = prs.slide_width
    slide_h = prs.slide_height

    if title.strip():
        tbox = slide.shapes.add_textbox(
            int(slide_w * 0.08),
            int(slide_h * 0.08),
            int(slide_w * 0.84),
            int(slide_h * 0.12),
        )
        tf = tbox.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER if centered else PP_ALIGN.LEFT
        run = p.add_run()
        run.text = title.strip()
        run.font.name = "NanumGothic"
        run.font.size = Pt(22)
        run.font.bold = True
        run.font.color.rgb = RGBColor(0xE2, 0xE8, 0xF0)

    top_ratio = 0.22 if title.strip() else 0.12
    height_ratio = 0.68 if title.strip() else 0.76
    box = slide.shapes.add_textbox(
        int(slide_w * 0.08),
        int(slide_h * top_ratio),
        int(slide_w * 0.84),
        int(slide_h * height_ratio),
    )
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE if centered else MSO_ANCHOR.TOP

    lines = body.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    for idx, line in enumerate(lines):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = PP_ALIGN.CENTER if centered else PP_ALIGN.LEFT
        p.space_after = Pt(10)
        run = p.add_run()
        run.text = line
        run.font.name = "NanumGothic"
        run.font.size = Pt(font_size_pt)
        run.font.bold = True
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)


def parse_hymn_lines(hymn: str) -> tuple[str, str]:
    """Parse hymn text into (chapter_line, title_line). Returns ('', text) when no chapter number."""
    text = (hymn or "").strip()
    if not text:
        return ("", "")
    if "\n" in text:
        parts = [p.strip() for p in text.split("\n") if p.strip()]
        if len(parts) >= 2 and re.fullmatch(r"\d+\s*장?", parts[0]):
            num = re.sub(r"\s*장?$", "", parts[0])
            return (f"{num}장", " ".join(parts[1:]))
        return ("", text)
    # Pattern 1: '내 평생에 가는 길(413)' or '내 평생에 가는 길 (413장)'
    m_trail = re.match(r"^(.+?)\s*[\(\[（]\s*(\d+)\s*장?\s*[\)\]）]\s*$", text)
    if m_trail:
        return (f"{m_trail.group(2)}장", m_trail.group(1).strip())
    # Pattern 2: '413장 내 평생에 가는 길' or '88장 내 진정 사모하는'
    m_lead = re.match(r"^(\d+)\s*장\s+(.+)$", text)
    if m_lead:
        return (f"{m_lead.group(1)}장", m_lead.group(2).strip())
    return ("", text)


def format_hymn_text(hymn: str) -> str:
    chapter, title = parse_hymn_lines(hymn)
    if chapter and title:
        return f"{chapter}\n{title}"
    return title or chapter


def clean_offering_song_title(offering_song: str) -> str:
    """Remove any '헌금위원: ...' line and return only the pure offering song title."""
    lines = [
        line.strip()
        for line in (offering_song or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
        if line.strip() and not re.match(r"^\(?\s*헌금\s*위원\s*[:：]", line.strip())
    ]
    return "\n".join(lines).strip()


def is_offering_50_song(offering_song: str) -> bool:
    normalized = re.sub(r"\s+", "", clean_offering_song_title(offering_song))
    return OFFERING_50_KEYWORD in normalized


def _apply_hymn_formatting(shape, hymn: str) -> None:
    """Render hymn as 2 lines (line 1 bold chapter, line 2 regular title) right-aligned."""
    chapter, title = parse_hymn_lines(hymn)
    formatted = f"{chapter}\n{title}" if (chapter and title) else (title or chapter)
    replace_text_preserving_style(shape, formatted)
    if not shape.has_text_frame:
        return
    paras = shape.text_frame.paragraphs
    for idx, p in enumerate(paras):
        p.alignment = PP_ALIGN.RIGHT
        if chapter and title:
            for r in p.runs:
                r.font.bold = (idx == 0)


def _center_offering_cover_slide(slide, offering_song: str) -> None:
    """Center-align '헌금', 'offering', and clean song title on the offering cover slide."""
    clean_title = clean_offering_song_title(offering_song)
    axis_in = 10.63

    # '헌금' title shape
    title_sh = _find_shape(slide, "Google Shape;939;p104", 2)
    if title_sh is not None:
        raw_title = title_sh.text_frame.text.strip() or "헌금"
        replace_text_preserving_style(title_sh, raw_title)
        title_sh.left = int(Inches(axis_in - title_sh.width.inches / 2))
        for p in title_sh.text_frame.paragraphs:
            p.alignment = PP_ALIGN.CENTER

    # 'offering' subtitle shape
    sub_sh = _find_shape(slide, "Google Shape;940;p104", 3)
    if sub_sh is not None:
        raw_sub = sub_sh.text_frame.text.strip() or "offering"
        replace_text_preserving_style(sub_sh, raw_sub)
        sub_sh.left = int(Inches(axis_in - sub_sh.width.inches / 2))
        for p in sub_sh.text_frame.paragraphs:
            p.alignment = PP_ALIGN.CENTER

    # Bottom translucent bar song title shape
    song_sh = _find_shape(slide, "Google Shape;943;p104", 6)
    if song_sh is not None:
        if clean_title:
            replace_text_preserving_style(song_sh, clean_title)
        box_w_in = 5.0
        song_sh.width = int(Inches(box_w_in))
        song_sh.left = int(Inches(axis_in - box_w_in / 2))
        for p in song_sh.text_frame.paragraphs:
            p.alignment = PP_ALIGN.CENTER


def _insert_offering_50_score_slides(prs: Presentation, bg_slide, after_index: int) -> int:
    """Insert the 6 pre-rendered offering #50 score slides fullscreen centered."""
    images = sorted(OFFERING_50_DIR.glob("slide_*.jpg"))
    if not images:
        return 0
    slide_w = prs.slide_width
    slide_h = prs.slide_height
    # 1600x1200 (4:3) score images fit full height and center horizontally on 16:9 slide
    pic_h = slide_h
    pic_w = int(round(slide_h * (4.0 / 3.0)))
    if pic_w > slide_w:
        pic_w = slide_w
        pic_h = int(round(slide_w * (3.0 / 4.0)))
    pic_left = (slide_w - pic_w) // 2
    pic_top = (slide_h - pic_h) // 2

    cursor = after_index + 1
    added = 0
    for img_path in images:
        slide = _duplicate_slide_at(prs, bg_slide, cursor)
        slide.shapes.add_picture(str(img_path), pic_left, pic_top, width=pic_w, height=pic_h)
        cursor += 1
        added += 1
    return added


def _measure_text_width_pt(text: str, font_size_pt: float) -> float:
    """Measure string width in points using NanumGothic if available, else CJK/ASCII metrics."""
    try:
        import template as _tpl  # registers YEJE-Regular (NanumGothic)
        from reportlab.pdfbase import pdfmetrics

        return float(pdfmetrics.stringWidth(text, _tpl.FONT_REGULAR, font_size_pt))
    except Exception:
        total = 0.0
        for ch in text:
            if ord(ch) > 127:
                total += font_size_pt * 0.94
            elif ch == " ":
                total += font_size_pt * 0.30
            else:
                total += font_size_pt * 0.56
        return total


def _count_wrapped_lines(text: str, usable_width_pt: float, font_size_pt: float) -> int:
    """Count visual wrapped lines inside a PowerPoint textbox width."""
    if not text:
        return 1
    lines = 0
    for para in text.split("\n"):
        if not para:
            lines += 1
            continue
        cur = ""
        para_lines = 1
        for ch in para:
            cand = cur + ch
            if cur and _measure_text_width_pt(cand, font_size_pt) > usable_width_pt:
                para_lines += 1
                cur = ch.lstrip()
            else:
                cur = cand
        lines += para_lines
    return max(1, lines)


def _extract_textbox_metrics(shape) -> tuple[float, float, float]:
    """Read (usable_width_pt, usable_height_pt, font_size_pt) from a template shape."""
    default_w, default_h, default_fs = 910.6, 305.4, 36.0
    if shape is None or not shape.has_text_frame:
        return default_w, default_h, default_fs
    tf = shape.text_frame
    ml = tf.margin_left.pt if tf.margin_left is not None else 3.6
    mr = tf.margin_right.pt if tf.margin_right is not None else 3.6
    mt = tf.margin_top.pt if tf.margin_top is not None else 3.6
    mb = tf.margin_bottom.pt if tf.margin_bottom is not None else 3.6
    usable_w = max(200.0, float(shape.width.pt) - ml - mr)
    usable_h = max(100.0, float(shape.height.pt) - mt - mb)
    font_size = default_fs
    for p in tf.paragraphs:
        for r in p.runs:
            if r.font.size is not None:
                font_size = float(r.font.size.pt)
                break
        if font_size != default_fs:
            break
    return usable_w, usable_h, font_size


def fit_verses_to_slides(
    verses: list[dict],
    *,
    box_width_pt: float = 910.6,
    box_height_pt: float = 305.4,
    font_size_pt: float = 36.0,
    line_height_factor: float = 1.22,
    blank_line_ratio: float = 0.45,
) -> list[str]:
    """Pack verses greedily into slides based on Slide 19 textbox height, with a blank line between verses."""
    if not verses:
        return []
    line_h = font_size_pt * line_height_factor
    blank_h = max(10.0, round(font_size_pt * blank_line_ratio)) * line_height_factor

    slides: list[str] = []
    buf: list[str] = []
    used_h = 0.0

    for v in verses:
        num = v.get("verse", "")
        content = str(v.get("content", "")).strip()
        if not content:
            continue
        formatted = f"{num}\u00a0\u00a0\u00a0{content}" if str(num).strip() else content
        v_lines = _count_wrapped_lines(formatted, box_width_pt, font_size_pt)
        v_h = v_lines * line_h

        added_h = v_h if not buf else (blank_h + v_h)
        if buf and (used_h + added_h > box_height_pt):
            slides.append("\n\n".join(buf))
            buf = [formatted]
            used_h = v_h
        else:
            buf.append(formatted)
            used_h += added_h

    if buf:
        slides.append("\n\n".join(buf))
    return slides


def chunk_verses(verses: list[dict], verses_per_slide: int = 2, max_chars: int = 230) -> list[str]:
    """Backward-compatible alias delegating to Slide 19 height-based packing."""
    return fit_verses_to_slides(verses)


def split_lyrics_blocks(lyrics_raw: str) -> list[str]:
    text = (lyrics_raw or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return []
    blocks = [b.strip() for b in re.split(r"\n\s*\n", text) if b.strip()]
    return blocks


def build_worship_pptx(
    template_path: str | Path,
    *,
    bulletin: dict[str, Any],
    verses: list[dict[str, Any]] | None = None,
    verses_per_slide: int = 2,
    lyrics: list[dict[str, Any]] | None = None,
    overrides: list[dict[str, Any]] | None = None,
) -> tuple[bytes, dict[str, Any]]:
    """Build weekly worship PPTX bytes from the 33-slide church template."""
    prs = Presentation(str(template_path))
    override_map = {
        str(o.get("slide_key")): o
        for o in (overrides or [])
        if isinstance(o, dict) and o.get("slide_key")
    }

    def _get_text(key: str, fallback: str) -> str:
        ov = override_map.get(key)
        if ov and ov.get("enabled", True) and str(ov.get("body", "")).strip():
            return str(ov["body"]).strip()
        return (fallback or "").strip()

    hymn = _get_text("hymn", bulletin.get("hymn", ""))
    prayer = _get_text("prayer", bulletin.get("prayer", ""))
    scripture = _get_text("scripture", bulletin.get("scripture", ""))
    sermon = _get_text("sermon", bulletin.get("sermon", ""))
    offering_song = _get_text("offering_song", bulletin.get("offering_song", ""))
    announcements = _get_text("announcements", bulletin.get("announcements", ""))
    ann_enabled = (
        override_map["announcements"].get("enabled", True)
        if "announcements" in override_map
        else bool(announcements)
    )

    # 1. Update fixed-position weekly slides BEFORE inserting/removing slides
    # Slide 16 (idx 15): Hymn (2 lines: Bold chapter + Regular title, right-aligned)
    if len(prs.slides) > 15 and hymn:
        sh = _find_shape(prs.slides[15], "Google Shape;943;p104", 6)
        if sh:
            _apply_hymn_formatting(sh, hymn)

    # Slide 17 (idx 16): Prayer
    if len(prs.slides) > 16 and prayer:
        sh = _find_shape(prs.slides[16], "Google Shape;1124;p129", 8)
        if sh:
            replace_text_preserving_style(sh, prayer)

    # Slide 18 (idx 17): Scripture Reading Cover
    if len(prs.slides) > 17 and scripture:
        sh = _find_shape(prs.slides[17], "Google Shape;1143;p131", 7)
        if sh:
            replace_text_preserving_style(sh, scripture)

    # Slide 23 (idx 22): Sermon
    if len(prs.slides) > 22 and sermon:
        sh = _find_shape(prs.slides[22], "Google Shape;1165;p133", 4)
        if sh:
            replace_last_paragraph_preserving_style(sh, sermon)

    # Slide 26 (idx 25): Offering cover slide (center-aligned, pure song title)
    if len(prs.slides) > 25:
        _center_offering_cover_slide(prs.slides[25], offering_song)

    # Organize lyrics by section
    lyrics_by_sec: dict[str, list[dict]] = {"praise": [], "response": [], "offering": []}
    for item in lyrics or []:
        sec = str(item.get("section", ""))
        if sec in lyrics_by_sec:
            lyrics_by_sec[sec].append(item)

    inserted_counts = {"praise": 0, "scripture": 0, "response": 0, "announcements": 0, "offering": 0}

    # Capture stable slide object references BEFORE any insertions/deletions
    clean_bg_slide = prs.slides[23] if len(prs.slides) > 23 else prs.slides[-1]
    scripture_master_slide = prs.slides[18] if len(prs.slides) > 18 else None

    # Helper to insert lyrics slides using clean Slide 24 as background template
    def _insert_lyrics_after(after_index: int, section_key: str) -> int:
        songs = lyrics_by_sec.get(section_key, [])
        added = 0
        cursor = after_index + 1
        for song in songs:
            title = str(song.get("song_title", "")).strip()
            blocks = split_lyrics_blocks(str(song.get("lyrics_raw", "")))
            for block in blocks:
                slide = _duplicate_slide_at(prs, clean_bg_slide, cursor)
                _add_overlay_textbox(slide, prs, title, block, centered=True, font_size_pt=32)
                cursor += 1
                added += 1
        inserted_counts[section_key] = added
        return added

    # 2. Insert/replace slides from HIGHEST index to LOWEST index so indices never shift!
    # 2a. Offering lyrics OR auto-inserted 6 score slides for '내게 있는 모든 것을' after Slide 27 (idx 26)
    if len(prs.slides) > 26:
        if lyrics_by_sec["offering"]:
            _insert_lyrics_after(26, "offering")
        elif is_offering_50_song(offering_song):
            inserted_counts["offering"] = _insert_offering_50_score_slides(prs, clean_bg_slide, 26)

    # 2b. Announcements after Slide 25 (idx 24) if enabled & non-empty
    if len(prs.slides) > 24 and ann_enabled and announcements:
        blocks = split_lyrics_blocks(announcements) or [announcements]
        cursor = 25
        for block in blocks:
            slide = _duplicate_slide_at(prs, clean_bg_slide, cursor)
            _add_overlay_textbox(slide, prs, "교회 소식", block, centered=False, font_size_pt=24)
            cursor += 1
            inserted_counts["announcements"] += 1

    # 2c. Response song lyrics after Slide 24 (idx 23)
    if len(prs.slides) > 23 and lyrics_by_sec["response"]:
        _insert_lyrics_after(23, "response")

    # 2d. Dynamic Scripture slides (Slide 19..22 -> indices 18..21) using real Slide 19 box height
    body_metrics = _extract_textbox_metrics(
        _find_shape(scripture_master_slide, "Google Shape;1144;p131", 1)
        if scripture_master_slide is not None
        else None
    )
    chunks = fit_verses_to_slides(
        verses or [],
        box_width_pt=body_metrics[0],
        box_height_pt=body_metrics[1],
        font_size_pt=body_metrics[2],
    )
    if len(prs.slides) > 21 and chunks and scripture_master_slide is not None:
        # Remove extra template scripture slides 22, 21, 20 (indices 21, 20, 19)
        for del_idx in (21, 20, 19):
            _delete_slide(prs, del_idx)

        # Update master Slide 19 (idx 18) with first chunk
        hdr_sh = _find_shape(scripture_master_slide, "Google Shape;1143;p131", 4)
        body_sh = _find_shape(scripture_master_slide, "Google Shape;1144;p131", 1)
        if hdr_sh and scripture:
            replace_text_preserving_style(hdr_sh, scripture)
        if body_sh:
            replace_text_preserving_style(body_sh, chunks[0])

        # Clone Slide 19 for remaining chunks
        for offset, chunk_text in enumerate(chunks[1:], start=1):
            new_s = _duplicate_slide_at(prs, scripture_master_slide, 18 + offset)
            n_hdr = _find_shape(new_s, "Google Shape;1143;p131", 4)
            n_body = _find_shape(new_s, "Google Shape;1144;p131", 1)
            if n_hdr and scripture:
                replace_text_preserving_style(n_hdr, scripture)
            if n_body:
                replace_text_preserving_style(n_body, chunk_text)
        inserted_counts["scripture"] = len(chunks)
    elif len(prs.slides) > 18 and scripture:
        for s_idx in range(18, min(22, len(prs.slides))):
            hdr_sh = _find_shape(prs.slides[s_idx], "Google Shape;1143;p131", 4)
            if hdr_sh:
                replace_text_preserving_style(hdr_sh, scripture)
        inserted_counts["scripture"] = 4

    # 2e. Praise lyrics after Slide 02 (idx 1)
    if len(prs.slides) > 2 and lyrics_by_sec["praise"]:
        _insert_lyrics_after(1, "praise")

    out = BytesIO()
    prs.save(out)
    pptx_bytes = out.getvalue()

    summary = {
        "slide_count": len(prs.slides),
        "inserted": inserted_counts,
        "size_bytes": len(pptx_bytes),
    }
    return pptx_bytes, summary
