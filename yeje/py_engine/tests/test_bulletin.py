import io
import unittest
from datetime import date
from xml.etree import ElementTree as ET

from pypdf import PdfReader

try:
    import bulletin
except ModuleNotFoundError:
    bulletin = None


class BulletinTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(bulletin, "Python 주보 생성 모듈이 필요합니다")

    def test_upcoming_sunday_includes_sunday_and_crosses_calendar_boundaries(self):
        for day in range(9, 16):
            self.assertEqual(bulletin.upcoming_sunday(date(2026, 11, day)), date(2026, 11, 15))
        self.assertEqual(bulletin.upcoming_sunday(date(2026, 12, 31)), date(2027, 1, 3))
        self.assertEqual(bulletin.upcoming_sunday(date(2024, 2, 29)), date(2024, 3, 3))

    def test_auto_date_and_manual_date_have_distinct_meanings(self):
        data = bulletin.normalize({"reference_date": "2026-11-10"})
        self.assertEqual(data["service_date"], "2026-11-15")
        manual = bulletin.normalize({"reference_date": "2026-11-10", "service_date": "2026-11-22"})
        self.assertEqual(manual["service_date"], "2026-11-22")

    def test_validation_rejects_invalid_dates_types_controls_and_extreme_layout(self):
        for payload in [{"service_date": "2026-02-30"}, {"prayer": []}, {"prayer": "a\x00b"}, {"layout": {"font_size": 2}}, {"layout": {"block_height": 180}}, {"unknown": "x"}]:
            with self.subTest(payload=payload), self.assertRaises(bulletin.ValidationError):
                bulletin.normalize(payload)

    def test_pdf_is_one_a4_page_reusing_the_same_half_page_form_twice(self):
        document = bulletin.build(bulletin.normalize({"reference_date": "2026-11-10"}))
        reader = PdfReader(io.BytesIO(document.pdf))
        self.assertEqual(len(reader.pages), 1)
        page = reader.pages[0]
        self.assertAlmostEqual(float(page.mediabox.width), 210 * 72 / 25.4, places=3)
        self.assertAlmostEqual(float(page.mediabox.height), 297 * 72 / 25.4, places=3)
        forms = page["/Resources"]["/XObject"]
        self.assertEqual(len(forms), 1)
        name = next(iter(forms))
        operations = page.get_contents().operations
        draws = [i for i, (args, command) in enumerate(operations) if command == b"Do" and args == [name]]
        self.assertEqual(len(draws), 2)
        matrices = [operations[index - 1] for index in draws]
        for args, command in matrices:
            self.assertEqual(command, b"cm")
            self.assertEqual(list(args[:5]), [1, 0, 0, 1, 0])
        self.assertAlmostEqual(float(matrices[0][0][5]), 148.5 * 72 / 25.4, places=4)
        self.assertEqual(matrices[1][0][5], 0)
        text = page.extract_text()
        self.assertEqual(text.count("2026년 11월 15일"), 2)
        self.assertEqual(text.count("주 일 예 배"), 2)
        self.assertEqual(text.count("신명규 목사"), 4)

    def test_svg_uses_the_same_definition_at_exactly_one_half_page_offset(self):
        document = bulletin.build(bulletin.normalize({"sermon": "사랑 <믿음> & 소망"}))
        root = ET.fromstring(document.svg)
        uses = root.findall("{http://www.w3.org/2000/svg}use")
        self.assertEqual([use.attrib["y"] for use in uses], ["0", "148.5"])
        self.assertEqual([use.attrib["href"] for use in uses], ["#bulletin", "#bulletin"])
        self.assertIn("&lt;믿음&gt; &amp;", document.svg)
        self.assertNotIn("<믿음>", document.svg)

    def test_long_content_fits_or_reports_a_layout_error_instead_of_clipping(self):
        notices = "\n".join(f"교회소식 {number}. 이번 주 예배 후 교제가 있습니다." for number in range(1, 8))
        ordinary = bulletin.normalize({"announcements": notices})
        document = bulletin.build(ordinary)
        self.assertEqual(document.meta["font_size"], 10)
        self.assertGreaterEqual(document.meta["frame_top_mm"], 8)
        with self.assertRaises(bulletin.LayoutError):
            bulletin.build(bulletin.normalize({"announcements": "\n".join(["추가 소식"] * 60)}))

    def test_automatic_fit_changes_vertical_margin_without_narrowing_the_sides(self):
        notices = "\n".join(f"교회소식 {number}" for number in range(1, 7))
        settings = {"layout": {"margin_x": 23}}
        short = bulletin.build(bulletin.normalize(settings))
        dense = bulletin.build(bulletin.normalize({**settings, "announcements": notices}))
        self.assertLess(dense.meta["frame_top_mm"], short.meta["frame_top_mm"])
        for document in (short, dense):
            self.assertEqual(document.meta["side_margin_mm"], 23)
            self.assertEqual(document.meta["frame_width_mm"], 164)

    def test_outer_margin_changes_without_stretching_or_shrinking_text(self):
        short = bulletin.build(bulletin.normalize({}))
        long = bulletin.build(bulletin.normalize({"announcements": ("긴 교회소식\n" * 6) + "마지막 소식"}))
        for document in (short, long):
            root = ET.fromstring(document.svg)
            texts = {node.text: node for node in root.findall(".//{http://www.w3.org/2000/svg}text")}
            creed = texts["사도신경"].attrib
            hymn = texts["찬양"].attrib
            self.assertEqual(creed["font-size"], "3.52778")
            self.assertAlmostEqual(float(hymn["y"]) - float(creed["y"]), 1.66 * 10 * 25.4 / 72, places=4)
            self.assertAlmostEqual(float(creed["y"]) - document.meta["frame_top_mm"], 24.7, places=4)
        self.assertAlmostEqual(short.meta["frame_top_mm"] - long.meta["frame_top_mm"], 6 * 1.66 * 10 * 25.4 / 72 / 2)
        with self.assertRaises(bulletin.LayoutError):
            bulletin.build(bulletin.normalize({"announcements": ("긴 교회소식\n" * 11) + "마지막 소식"}))

    def test_custom_service_item_and_reordered_defaults_print_in_the_requested_order(self):
        order = ["creed", "scripture", {"label": "특별찬양", "text": "청년부 합창\n기쁨의 노래"},
                 "hymn", "prayer", "sermon", "response_song", "offering_song", "announcements", "benediction"]
        document = bulletin.build(bulletin.normalize({"order": order}))
        preview = ET.fromstring(document.svg)
        labels = [item.text for item in preview.findall(".//{http://www.w3.org/2000/svg}text")]
        requested = ["말씀", "특별찬양", "청년부 합창", "기쁨의 노래", "찬양", "대표기도"]
        self.assertEqual([item for item in labels if item in requested], requested)
        pdf = PdfReader(io.BytesIO(document.pdf)).pages[0].extract_text()
        self.assertEqual(pdf.count("특별찬양"), 2)
        self.assertEqual(pdf.count("기쁨의 노래"), 2)
        self.assertLess(pdf.index("특별찬양"), pdf.index("대표기도"))

    def test_half_page_frame_is_centered_and_margins_stay_symmetric(self):
        document = bulletin.build(bulletin.normalize({"layout": {"margin_x": 18, "block_height": 108, "font_size": 11}}))
        self.assertEqual(document.meta["half_height_mm"], 148.5)
        self.assertEqual(document.meta["frame_top_mm"], (148.5 - 108) / 2)
        self.assertEqual(document.meta["frame_width_mm"], 210 - 36)
        self.assertEqual(document.meta["copies"], 2)

    def test_empty_prayer_and_announcements_omit_dots_and_default_offering_info_is_set(self):
        data = bulletin.normalize({"prayer": "", "announcements": ""})
        self.assertEqual(data["prayer"], "")
        self.assertIn("CIMB : JONG SUNG YI / 800 7075 247", data["offering_info"])
        self.assertIn("카카오뱅크 : 3333-08-2367968 (예금주 : 이수만)", data["offering_info"])
        document = bulletin.build(data)
        root = ET.fromstring(document.svg)
        circles = root.findall(".//{http://www.w3.org/2000/svg}circle")
        # 9 default items total; prayer and announcements are empty -> 7 dots
        self.assertEqual(len(circles), 7)
    def test_parse_message_fills_known_labels_and_ignores_reference_verses(self):
        message = ("예제교회 말씀 제목과 본문 및 참고 구절 입니다.\n제목: 부르심과 교제의 의미\n본문: 누가복음 19:1-10절\n"
                   "참고 구절:\n마가복음 2:13-17\n출애굽기 22:1\n마태복음 13:44-46\n계시록 3:20\n고린도 후서 6:10")
        result = bulletin.parse_message(message)
        self.assertEqual(result["fields"], {"sermon": "부르심과 교제의 의미", "scripture": "누가복음 19:1~10절"})
        self.assertEqual(result["ignored"], ["참고 구절"])
        self.assertEqual(result["unknown"], [])

    def test_default_items_can_be_removed_from_the_order(self):
        order = [item for item in bulletin.ORDER_LABELS if item not in ("creed", "announcements")]
        document = bulletin.build(bulletin.normalize({"order": order}))
        labels = [n.text for n in ET.fromstring(document.svg).findall(".//{http://www.w3.org/2000/svg}text")]
        self.assertNotIn("사도신경", labels)
        self.assertNotIn("교회소식", labels)
        self.assertIn("찬양", labels)
        for bad in ([], ["hymn", "hymn"], ["nope"]):
            with self.subTest(order=bad), self.assertRaises(bulletin.ValidationError):
                bulletin.normalize({"order": bad})

    def test_parse_message_reads_sentence_style_hymn_line_after_reference_verses(self):
        message = ("제목: 부르심과 교제의 의미\n본문: 누가복음 19:1-10절\n참고 구절:\n마가복음 2:13-17\n고린도 후서 6:10\n"
                   "찬송은 182장 '강물같이 흐르는 기쁨'")
        result = bulletin.parse_message(message)
        self.assertEqual(result["fields"]["hymn"], "182장 '강물같이 흐르는 기쁨'")
        self.assertEqual(result["unknown"], [])

    def test_parse_message_order_independent_and_reports_unknown(self):
        result = bulletin.parse_message("찬송: 182장 강물같이\n기도: 이종성 장로\n헌금찬양: 나의 모습\n교회소식:\n수련회 안내\n간식 봉사\n특송: 청년부")
        self.assertEqual(result["fields"]["hymn"], "182장 강물같이")
        self.assertEqual(result["fields"]["announcements"], "수련회 안내\n간식 봉사")
        self.assertEqual(result["unknown"], ["특송: 청년부"])
        with self.assertRaises(bulletin.ValidationError):
            bulletin.parse_message(123)


    def test_all_four_design_styles_render_svg_and_pdf(self):
        for style in ("default", "classic", "minimal", "split"):
            with self.subTest(style=style):
                doc = bulletin.build(bulletin.normalize({"layout": {"style": style}}))
                self.assertEqual(doc.meta["style"], style)
                root = ET.fromstring(doc.svg)
                self.assertEqual(len(root.findall("{http://www.w3.org/2000/svg}use")), 2)
                reader = PdfReader(io.BytesIO(doc.pdf))
                self.assertEqual(len(reader.pages), 1)
                if style == "minimal":
                    # minimal (2번) has only the offering box rect, no outer frame or sermon highlight box
                    rects = root.findall(".//{http://www.w3.org/2000/svg}rect")
                    self.assertEqual(len(rects), 1)
        with self.assertRaises(bulletin.ValidationError):
            bulletin.normalize({"layout": {"style": "unknown-style"}})

    def test_multiline_order_value_and_rotation_summary_render_across_all_styles(self):
        payload = {
            "service_date": "2026-12-13",
            "offering_song": "온맘다해",
            "offering_member": "최효영집사",
            "prayer_upcoming_text": "12/20 지경아 권사 · 12/27 장명희 권사",
            "offering_schedule_text": "12/13 최효영집사 · 12/20 최주희집사 · 12/27 김민정집사",
        }
        for style in ("default", "classic", "minimal", "split"):
            with self.subTest(style=style):
                doc = bulletin.build(bulletin.normalize({**payload, "layout": {"style": style}}))
                self.assertTrue(doc.meta["has_rotation_block"])
                self.assertLessEqual(
                    doc.meta["rot_top_mm"] + doc.meta["rot_block_height_mm"],
                    doc.meta["footer_top_mm"] - 1.5,
                )
                root = ET.fromstring(doc.svg)
                texts = [n.text for n in root.findall(".//{http://www.w3.org/2000/svg}text")]
                self.assertIn("대표기도", texts)
                self.assertIn("온맘다해", texts)
                self.assertIn("(헌금위원: 최효영집사)", texts)
                self.assertIn("[대표기도]", texts)
                self.assertIn("[헌금위원]", texts)
                pdf_text = PdfReader(io.BytesIO(doc.pdf)).pages[0].extract_text()
                self.assertIn("최효영집사", pdf_text)
                self.assertIn("대표기도", pdf_text)

    def test_offering_member_replaces_legacy_inline_line_without_duplication(self):
        payload = {
            "offering_song": "온맘다해\n(헌금위원: 유경미집사)",
            "offering_member": "최효영집사",
        }
        doc = bulletin.build(bulletin.normalize(payload))
        self.assertIn("(헌금위원: 최효영집사)", doc.svg)
        self.assertNotIn("(헌금위원: 유경미집사)", doc.svg)


if __name__ == "__main__":
    unittest.main()
