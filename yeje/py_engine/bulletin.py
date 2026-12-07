"""Validation and orchestration. Change physical placement in template.py."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
import math
import re

import template


class ValidationError(ValueError):
    pass


LayoutError = template.LayoutError
LOCAL_TIMEZONE = timezone(timedelta(hours=8))  # Church time: Malaysia, UTC+08:00.
DEFAULT_CONTENT = {
    "service_title": "주 일 예 배",
    "creed": "다함께",
    "hymn": "559장 사철에 봄바람 불어잇고",
    "prayer": "이종성 장로",
    "scripture": "신명기 16:13~15절",
    "preacher": "신명규 목사",
    "sermon": "감사의 기준",
    "response_song": "날 구원 하신 주 감사",
    "offering_song": "나의 모습 나의 소유",
    "offering_member": "",
    "announcements": "",
    "benediction": "신명규 목사",
    "prayer_upcoming_text": "",
    "offering_schedule_text": "",
    "offering_info": "• CIMB : JONG SUNG YI / 800 7075 247  |  • 카카오뱅크 : 3333-08-2367968 (예금주 : 이수만)",
}
ORDER_LABELS = {
    "creed": "사도신경",
    "hymn": "찬양",
    "prayer": "대표기도",
    "scripture": "말씀",
    "sermon": "설교",
    "response_song": "결단찬양",
    "offering_song": "헌금찬양",
    "announcements": "교회소식",
    "benediction": "헌금기도 및 축도",
}
MAX_SERVICE_ITEMS = 29
DEFAULT_LAYOUT = {"margin_x": 15.0, "block_height": None, "font_size": 10.0, "style": "default"}
STYLES = ("default", "classic", "minimal", "split")
LIMITS = {
    "announcements": 800,
    "offering_info": 500,
    "prayer_upcoming_text": 300,
    "offering_schedule_text": 400,
    "hymn": 250,
    "prayer": 200,
    "scripture": 250,
    "sermon": 250,
    "response_song": 250,
    "offering_song": 250,
    "offering_member": 100,
    "benediction": 200,
}


def upcoming_sunday(day: date) -> date:
    """Sunday itself is included; Monday through Saturday select the coming Sunday."""
    return day + timedelta(days=(6 - day.weekday()) % 7)


def local_today() -> date:
    return datetime.now(LOCAL_TIMEZONE).date()


def _date(value: object, label: str) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValidationError(f"{label}를 YYYY-MM-DD 형식으로 입력해주세요.")
    try:
        result = date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationError(f"{label}가 올바른 날짜가 아닙니다.") from exc
    if not 1900 <= result.year <= 2200:
        raise ValidationError("날짜는 1900년부터 2200년 사이로 입력해주세요.")
    return result


def _text(value: object, label: str, limit: int, *, required: bool = False) -> str:
    if not isinstance(value, str):
        raise ValidationError(f"{label}은 글자로 입력해주세요.")
    value = value.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "  ").strip()
    if any(ord(char) < 32 and char != "\n" for char in value):
        raise ValidationError("내용에 사용할 수 없는 제어 문자가 있습니다.")
    if len(value) > limit:
        raise ValidationError(f"{label}은 {limit}자 이내로 입력해주세요.")
    if required and not value:
        raise ValidationError(f"{label}을 입력해주세요.")
    template.check_glyphs(value)
    return value


def _order(value: object) -> list:
    if not isinstance(value, list) or not 1 <= len(value) <= MAX_SERVICE_ITEMS:
        raise ValidationError(f"예배 진행 순서는 1개 이상 {MAX_SERVICE_ITEMS}개까지 넣을 수 있습니다.")
    items = []
    seen = set()
    for item in value:
        if isinstance(item, str) and item in ORDER_LABELS and item not in seen:
            seen.add(item)
            items.append(item)
        elif isinstance(item, dict) and item.keys() == {"label", "text"}:
            label = _text(item["label"], "추가 순서 이름", 40, required=True)
            if "\n" in label:
                raise ValidationError("추가 순서 이름은 한 줄로 입력해주세요.")
            items.append({"label": label, "text": _text(item["text"], label, 300)})
        else:
            raise ValidationError("예배 순서에 잘못된 항목이나 중복된 기본 항목이 있습니다.")
    return items


def normalize(payload: object) -> dict:
    if not isinstance(payload, dict):
        raise ValidationError("입력 내용은 JSON 객체여야 합니다.")
    known = set(DEFAULT_CONTENT) | {"reference_date", "service_date", "layout", "order"}
    if set(payload) - known:
        raise ValidationError("알 수 없는 입력 항목이 있습니다.")
    reference = _date(payload.get("reference_date", local_today().isoformat()), "기준 날짜")
    service = _date(payload["service_date"], "예배 날짜") if payload.get("service_date") else upcoming_sunday(reference)
    result = {"reference_date": reference.isoformat(), "service_date": service.isoformat()}
    field_names = {
        "service_title": "예배 제목",
        "prayer": "대표기도",
        "preacher": "설교자",
        "sermon": "설교 제목",
        "offering_member": "헌금위원",
        "offering_info": "온라인 헌금 안내",
        "prayer_upcoming_text": "대표기도 안내",
        "offering_schedule_text": "헌금위원 안내",
    }
    required = {"service_title", "scripture", "preacher", "sermon"}
    for key, default in DEFAULT_CONTENT.items():
        label = field_names.get(key) or ORDER_LABELS[key]
        result[key] = _text(payload.get(key, default), label, LIMITS.get(key, 150), required=key in required)
    result["order"] = _order(payload.get("order", list(ORDER_LABELS)))
    supplied_layout = payload.get("layout", {})
    if not isinstance(supplied_layout, dict) or set(supplied_layout) - set(DEFAULT_LAYOUT):
        raise ValidationError("양식 설정이 올바르지 않습니다.")
    bounds = {"margin_x": (8, 25), "block_height": (90, 132.5), "font_size": (8, 12)}
    layout = DEFAULT_LAYOUT | supplied_layout
    for key, value in layout.items():
        if key == "block_height" and value is None:
            continue
        if key == "style":
            if value not in STYLES:
                raise ValidationError("지원하지 않는 주보 디자인입니다.")
            continue
        if type(value) not in (int, float) or not bounds[key][0] <= value <= bounds[key][1] or not math.isfinite(value):
            raise ValidationError("좌우 여백 8~25mm, 글자 크기 8~12pt 범위로 설정해주세요.")
    result["layout"] = layout
    return result


# 붙여넣은 메시지의 "라벨: 내용" 줄을 편집 칸에 연결한다. 라벨은 공백을 뺀 형태로 비교한다.
MESSAGE_LABELS = {
    "sermon": ("제목", "설교제목", "설교", "말씀제목"),
    "scripture": ("본문", "말씀", "성경본문", "본문말씀"),
    "hymn": ("찬양", "찬송", "찬송가", "찬송찬양"),
    "response_song": ("결단찬양", "결단찬송", "결단"),
    "offering_song": ("헌금찬양", "헌금찬송", "봉헌찬양"),
    "prayer": ("기도", "기도자", "대표기도"),
    "preacher": ("설교자", "설교목사", "말씀전하는분"),
    "announcements": ("교회소식", "교회소식및광고", "광고", "소식", "공지"),
    "benediction": ("축도", "헌금기도및축도", "헌금기도"),
    "creed": ("사도신경", "신앙고백"),
    "offering_info": ("온라인헌금안내", "헌금안내", "온라인헌금"),
}
MESSAGE_IGNORED = ("참고구절", "참고", "참고말씀", "참고성경", "날짜", "예배날짜", "일시")
_LABEL_LOOKUP = {name: key for key, names in MESSAGE_LABELS.items() for name in names}
_LABEL_LINE = re.compile(r"^\s*(?:[•·\-\*\u25cf]\s*)?([^:：\n]{1,20}?)\s*[:：]\s*(.*)$")
_LOOSE_NAMES = sorted(_LABEL_LOOKUP, key=len, reverse=True)


def _loose_label(line: str, strict: bool):
    """Sentence-style lines without a colon, e.g. "찬송은 182장 '강물같이 흐르는 기쁨'"."""
    body = re.sub(r"^[•·\-\*\u25cf]\s*", "", line.strip())
    for name in _LOOSE_NAMES:
        if body.startswith(name):
            rest = body[len(name):]
            particle = re.match(r"^(?:은|는)\s+(.+)$", rest) or (None if strict else re.match(r"^\s+(.+)$", rest))
            if particle and particle.group(1).strip():
                return _LABEL_LOOKUP[name], particle.group(1).strip()
    return None


def parse_message(text: object) -> dict:
    """Read a pasted message (e.g. from a chat app) without any external service.

    Returns {"fields": {...}, "ignored": [...], "unknown": [...]}. Fields that the message
    does not mention are left out so the editor keeps their current values.
    """
    if not isinstance(text, str):
        raise ValidationError("메시지는 글자로 입력해주세요.")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if len(text) > 4000:
        raise ValidationError("메시지는 4000자 이내로 붙여넣어주세요.")
    fields: dict[str, list[str]] = {}
    ignored: list[str] = []
    unknown: list[str] = []
    current = None  # a field key, "ignore", or None for unrecognised blocks
    for raw in text.split("\n"):
        line = raw.strip()
        match = _LABEL_LINE.match(raw)
        label = re.sub(r"\s+", "", match.group(1)) if match else ""
        if match and label in _LABEL_LOOKUP:
            current = _LABEL_LOOKUP[label]
            fields.setdefault(current, [])
            if match.group(2).strip():
                fields[current].append(match.group(2).strip())
        elif match and label in MESSAGE_IGNORED:
            current = "ignore"
            if match.group(1).strip() not in ignored:
                ignored.append(match.group(1).strip())
        elif not match and fields and (loose := _loose_label(line, strict=current == "announcements")):
            current = loose[0]
            fields.setdefault(current, [])
            fields[current].append(loose[1])
        elif current == "ignore":
            continue  # reference verses such as "마가복음 2:13-17" contain colons too
        elif match and not fields and current is None:
            current = None  # greeting line such as "예제교회 말씀 제목: ..." before any label
        elif match:
            current = None
            unknown.append(line)
        elif not line:
            continue
        elif current is None:
            if fields:
                unknown.append(line)
        elif current == "announcements":
            fields[current].append(line)
        elif fields[current]:
            unknown.append(line)  # extra lines for a one-line field: let the user decide
        else:
            fields[current].append(line)
    result = {}
    for key, lines in fields.items():
        value = "\n".join(lines) if key in ("announcements", "offering_info") else " ".join(lines)
        if key == "scripture":
            value = re.sub(r"(?<=\d)\s*[-–—]\s*(?=\d)", "~", value)
        result[key] = value
    return {"fields": result, "ignored": ignored, "unknown": unknown}


@dataclass
class Document:
    pdf: bytes
    svg: str
    meta: dict


def _format_offering_song(song: str, member: str) -> str:
    clean_member = member.strip()
    if not clean_member:
        return song
    tag = f"(헌금위원: {clean_member})"
    lines = [
        line.rstrip()
        for line in song.split("\n")
        if not re.match(r"^\(?\s*헌금\s*위원\s*[:：]", line.strip())
    ]
    base = "\n".join(line for line in lines if line.strip())
    return f"{base}\n{tag}" if base else tag


def build(data: dict) -> Document:
    rows = []
    for item in data["order"]:
        if isinstance(item, str):
            if item == "sermon":
                value = f'{data["preacher"]} : {data["sermon"]}'
            elif item == "offering_song":
                value = _format_offering_song(data["offering_song"], data.get("offering_member", ""))
            else:
                value = data[item]
            rows.append((ORDER_LABELS[item], value, item == "sermon"))
        else:
            rows.append((item["label"], item["text"], False))
    drawing, meta = template.compose(data, rows)
    return Document(template.to_pdf(drawing, data["service_date"]), template.to_svg(drawing), meta)
