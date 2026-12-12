import io
from pathlib import Path
import unittest

from pptx import Presentation
from pptx.enum.text import PP_ALIGN

import bible_parser
import ppt_builder

SAMPLE_TEMPLATE = Path(r"C:\Users\josep\Downloads\12.06.2026주일예배.pptx")


class BibleParserTests(unittest.TestCase):
    def test_parses_standard_and_abbreviated_korean_references(self):
        p1 = bible_parser.parse_reference("사무엘상 18:1-9절")
        self.assertEqual((p1["book_name"], p1["book_code"], p1["chapter"], p1["from_verse"], p1["to_verse"]),
                         ("사무엘상", "1sa", 18, 1, 9))

        p2 = bible_parser.parse_reference("신명기 16:13~15절")
        self.assertEqual((p2["book_name"], p2["book_code"], p2["chapter"], p2["from_verse"], p2["to_verse"]),
                         ("신명기", "deu", 16, 13, 15))

        p3 = bible_parser.parse_reference("요 3:16")
        self.assertEqual((p3["book_name"], p3["book_code"], p3["chapter"], p3["from_verse"], p3["to_verse"]),
                         ("요한복음", "jhn", 3, 16, 16))

        p4 = bible_parser.parse_reference("고린도 후서 6:10")
        self.assertEqual((p4["book_name"], p4["book_code"], p4["chapter"], p4["from_verse"], p4["to_verse"]),
                         ("고린도후서", "2co", 6, 10, 10))

        p5 = bible_parser.parse_reference("창 1:1-5")
        self.assertEqual((p5["book_name"], p5["book_code"], p5["chapter"], p5["from_verse"], p5["to_verse"]),
                         ("창세기", "gen", 1, 1, 5))

    def test_rejects_invalid_reference(self):
        with self.assertRaises(bible_parser.BibleParseError):
            bible_parser.parse_reference("없는책 1:1")
        with self.assertRaises(bible_parser.BibleParseError):
            bible_parser.parse_reference("창세기 1:10-5")


@unittest.skipUnless(SAMPLE_TEMPLATE.exists(), "Local church template PPTX not present")
class PptBuilderTests(unittest.TestCase):
    def test_builds_valid_pptx_updating_weekly_slides_and_inserting_lyrics(self):
        verses = [
            {"verse": 13, "content": "너희 타작 마당과 포도주 틀의 소출을 거두어 들인 후에 이레 동안 초막절을 지킬 것이요"},
            {"verse": 14, "content": "절기를 지킬 때에는 너와 네 자녀와 노비와 네 성중에 거주하는 레위인과 객과 고아와 과부가 함께 즐거워하되"},
            {"verse": 15, "content": "네 하나님 여호와께서 택하신 곳에서 너는 이레 동안 네 하나님 여호와 앞에서 절기를 지키고"},
        ]
        lyrics = [
            {"section": "praise", "song_title": "주 발 앞에 나 엎드려", "lyrics_raw": "주 발 앞에 나 엎드려\n주의 사랑 찬양해\n\n온 맘 다해 주 경배해\n영원토록 찬양해"},
            {"section": "response", "song_title": "날 구원하신 주 감사", "lyrics_raw": "날 구원하신 주 감사\n모든 것 주심 감사"},
        ]
        bulletin = {
            "service_date": "2026-12-13",
            "hymn": "559장 사철에 봄바람 불어잇고",
            "prayer": "지경아 권사",
            "scripture": "신명기 16:13~15절",
            "sermon": "감사의 기준",
            "offering_song": "나의 모습 나의 소유",
            "announcements": "1. 다음 주일 성찬식이 있습니다.\n2. 예배 후 공동 식사 교제가 있습니다.",
        }

        pptx_bytes, summary = ppt_builder.build_worship_pptx(
            SAMPLE_TEMPLATE,
            bulletin=bulletin,
            verses=verses,
            verses_per_slide=2,
            lyrics=lyrics,
        )

        # Base 33 - 4 original scripture + 1 height-fitted scripture slide + 2 praise + 1 response + 1 announcement = 34 slides
        self.assertEqual(summary["slide_count"], 34)
        self.assertEqual(summary["inserted"]["praise"], 2)
        self.assertEqual(summary["inserted"]["scripture"], 1)
        self.assertEqual(summary["inserted"]["response"], 1)
        self.assertEqual(summary["inserted"]["announcements"], 1)

        prs = Presentation(io.BytesIO(pptx_bytes))
        self.assertEqual(len(prs.slides), 34)

        all_text = "\n".join(
            sh.text_frame.text
            for s in prs.slides
            for sh in s.shapes
            if sh.has_text_frame
        )
        self.assertIn("559장\n사철에 봄바람 불어잇고", all_text)
        self.assertIn("지경아 권사", all_text)
        self.assertIn("신명기 16:13~15절", all_text)
        self.assertIn("감사의 기준", all_text)
        self.assertIn("나의 모습 나의 소유", all_text)
        self.assertIn("주 발 앞에 나 엎드려", all_text)
        self.assertIn("날 구원하신 주 감사", all_text)
        self.assertIn("다음 주일 성찬식이 있습니다.", all_text)
        # Verify fixed slides preserved (Lord's Prayer / Blessing)
        self.assertIn("신앙고백", all_text)
        self.assertIn("축도", all_text)

    def test_fit_verses_packs_short_verses_and_splits_long_verses_with_blank_lines(self):
        # 5 short verses should fit together on 1 slide with blank lines between them
        short_verses = [
            {"verse": 1, "content": "항상 기뻐하라"},
            {"verse": 2, "content": "쉬지 말고 기도하라"},
            {"verse": 3, "content": "범사에 감사하라"},
            {"verse": 4, "content": "이는 그리스도 예수 안에서"},
            {"verse": 5, "content": "너희를 향하신 하나님의 뜻이니라"},
        ]
        short_slides = ppt_builder.fit_verses_to_slides(short_verses)
        self.assertEqual(len(short_slides), 1)
        self.assertEqual(short_slides[0].count("\n\n"), 4)

        # 2 very long verses (4+ lines each) should NOT overflow; they split to 1 verse per slide
        long_text = (
            "그가 이같이 말하여 그들에게 보이시며 모든 백성 앞에서 크게 외쳐 이르되 "
            "너희는 오늘 여호와께서 행하시는 구원을 보고 마음과 뜻을 다하여 주 너희 하나님을 섬기며 "
            "그의 계명과 법도와 규례를 영원토록 지켜 행하라 하니라"
        )
        long_verses = [
            {"verse": 1, "content": long_text},
            {"verse": 2, "content": long_text},
        ]
        long_slides = ppt_builder.fit_verses_to_slides(long_verses)
        self.assertEqual(len(long_slides), 2)
        self.assertNotIn("\n\n", long_slides[0])
        self.assertNotIn("\n\n", long_slides[1])

        # Verify actual PPTX output preserves blank line paragraph between short verses
        pptx_bytes, summary = ppt_builder.build_worship_pptx(
            SAMPLE_TEMPLATE,
            bulletin={"service_date": "2026-12-13", "scripture": "데살로니가전서 5:16-20절"},
            verses=short_verses,
        )
        self.assertEqual(summary["inserted"]["scripture"], 1)
        prs = Presentation(io.BytesIO(pptx_bytes))
        s19 = prs.slides[18]
        body_sh = [sh for sh in s19.shapes if sh.name == "Google Shape;1144;p131"][0]
        # 5 verses + 4 blank separator paragraphs = 9 paragraphs
        self.assertEqual(len(body_sh.text_frame.paragraphs), 9)
        self.assertEqual(body_sh.text_frame.paragraphs[1].text, "")

    def test_hymn_parsing_and_two_line_bold_right_alignment(self):
        self.assertEqual(
            ppt_builder.parse_hymn_lines("내 평생에 가는 길(413)"),
            ("413장", "내 평생에 가는 길"),
        )
        self.assertEqual(
            ppt_builder.parse_hymn_lines("내 평생에 가는 길 (413장)"),
            ("413장", "내 평생에 가는 길"),
        )
        self.assertEqual(
            ppt_builder.parse_hymn_lines("413장 내 평생에 가는 길"),
            ("413장", "내 평생에 가는 길"),
        )
        self.assertEqual(
            ppt_builder.parse_hymn_lines("88장 내 진정 사모하는"),
            ("88장", "내 진정 사모하는"),
        )
        self.assertEqual(
            ppt_builder.parse_hymn_lines("주의 사랑"),
            ("", "주의 사랑"),
        )

        pptx_bytes, _ = ppt_builder.build_worship_pptx(
            SAMPLE_TEMPLATE,
            bulletin={"service_date": "2026-12-13", "hymn": "내 평생에 가는 길(413)"},
        )
        prs = Presentation(io.BytesIO(pptx_bytes))
        hymn_sh = [sh for sh in prs.slides[15].shapes if sh.name == "Google Shape;943;p104"][0]
        paras = hymn_sh.text_frame.paragraphs
        self.assertEqual([p.text for p in paras], ["413장", "내 평생에 가는 길"])
        self.assertEqual(paras[0].alignment, PP_ALIGN.RIGHT)
        self.assertEqual(paras[1].alignment, PP_ALIGN.RIGHT)
        self.assertTrue(paras[0].runs[0].font.bold)
        self.assertFalse(paras[1].runs[0].font.bold)

    def test_offering_cover_center_aligned_and_auto_inserts_6_score_slides(self):
        # 1. Matching '내게 있는 모든 것을' (with '헌금위원:' line stripped) -> +6 score slides
        pptx_bytes, summary = ppt_builder.build_worship_pptx(
            SAMPLE_TEMPLATE,
            bulletin={
                "service_date": "2026-12-13",
                "offering_song": "내게 있는 모든 것을\n헌금위원: 최효영 집사",
            },
        )
        self.assertEqual(summary["inserted"]["offering"], 6)
        self.assertEqual(summary["slide_count"], 39)
        prs = Presentation(io.BytesIO(pptx_bytes))
        s26 = prs.slides[25]
        for name in ("Google Shape;939;p104", "Google Shape;940;p104", "Google Shape;943;p104"):
            sh = [x for x in s26.shapes if x.name == name][0]
            self.assertEqual(sh.text_frame.paragraphs[0].alignment, PP_ALIGN.CENTER)
        song_sh = [x for x in s26.shapes if x.name == "Google Shape;943;p104"][0]
        self.assertEqual(song_sh.text_frame.text.strip(), "내게 있는 모든 것을")
        self.assertNotIn("헌금위원", song_sh.text_frame.text)
        # Verify 6 picture slides inserted right after Slide 27 (indices 27..32)
        for idx in range(27, 33):
            pics = [sh for sh in prs.slides[idx].shapes if sh.shape_type == 13]
            self.assertGreaterEqual(len(pics), 1)

        # 2. Non-matching offering song ('온맘다해') -> 0 score slides inserted
        _, other_summary = ppt_builder.build_worship_pptx(
            SAMPLE_TEMPLATE,
            bulletin={
                "service_date": "2026-12-13",
                "offering_song": "온맘다해",
            },
        )
        self.assertEqual(other_summary["inserted"]["offering"], 0)
        self.assertEqual(other_summary["slide_count"], 33)


if __name__ == "__main__":
    unittest.main()
