import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.audit import audit
from pipeline.deduplicate import merge_papers
from pipeline.enrich import assign_inferred_topics, assign_tags
from pipeline.evaluate_tags import holdout
from pipeline.ingest import merge_existing_years, write_json
from pipeline.models import Paper, Source
from pipeline.identity import resolve_identities
from pipeline.models import Author
from pipeline.sources.ccn_direct import (ARCHIVES, parse_legacy_detail, parse_legacy_listing, parse_meetingtrakr_detail,
                                         parse_meetingtrakr_listing, split_authors, split_legacy_authors)

ROOT = Path(__file__).resolve().parents[1]


class PipelineTests(unittest.TestCase):
    def test_dedupe_keeps_multiple_sources(self):
        first = Paper(id="first", title="A shared title", year=2025, authors=[Author("Ada Lovelace")],
                      sources=[Source("ccn_archive", "2025:1", "https://example.org", "now", "sum", "v1")])
        other = Paper(id="other", title=first.title.upper(), year=first.year, authors=first.authors,
                      sources=[Source("secondary", "1", "https://example.org", "now", "sum", "v1")])
        merged = merge_papers([first, other])
        self.assertEqual(1, len(merged)); self.assertEqual(2, len(merged[0].sources))

    def test_audit(self):
        records = [Paper(id=f"p{i}", title=f"Paper {i}", year=year, authors=[Author("Ada Lovelace")],
                         sources=[Source("ccn_archive", f"{year}:{i}", "https://example.org", "now", "sum", "v1")]).to_dict()
                   for i, year in enumerate([2017, 2017, 2025])]
        report = audit(records)
        self.assertEqual(3, report["paper_count"]); self.assertEqual({"2017": 2, "2025": 1}, report["by_year"])
        self.assertEqual(0, report["duplicate_source_identity_groups"])

    def test_direct_legacy_listing_and_detail(self):
        listing = b'''<table><tr><td>1010</td><td><a href="ViewPaper.html?PaperNum=1010">A paper title</a></td><td>Ada Lovelace, Grace Hopper, Example University, United States</td></tr></table>'''
        records = parse_legacy_listing(listing, ARCHIVES[2018])
        self.assertEqual(1, len(records)); self.assertEqual("1010", records[0].record_id)
        detail = b'''<table><tr><td>Paper Title:</td><td><b>A paper title</b></td></tr><tr><td>Authors:</td><td>Ada Lovelace, Grace Hopper, Example University, United States</td></tr><tr><td>Abstract:</td><td>Public abstract text.</td></tr><tr><td>DOI:</td><td>https://doi.org/10.1000/example</td></tr><tr><td>License:</td><td>Creative Commons Attribution 4.0</td></tr><tr><td>Manuscript:</td><td><a href="/paper.pdf">PDF</a></td></tr></table>'''
        fields = parse_legacy_detail(detail, records[0].detail_url)
        self.assertEqual("10.1000/example", fields["doi"])
        self.assertEqual("Public abstract text.", fields["abstract"])
        self.assertEqual(["Ada Lovelace", "Grace Hopper"], [author.name for author in split_legacy_authors(str(fields["authors"]))])

    def test_legacy_authors_keep_every_affiliation_group(self):
        raw = ("Leila Wehbe, UC Berkeley, United States; Alexander G Huth, UT Austin, United States; Fatma Deniz, James Gao, "
               "Univeristy of California, Berkeley, United States; Dileep George, Vicarious AI, United States")
        credits = split_legacy_authors(raw)
        self.assertEqual(["Leila Wehbe", "Alexander G Huth", "Fatma Deniz", "James Gao", "Dileep George"], [a.name for a in credits])
        self.assertEqual(["UC Berkeley", "UT Austin", "Univeristy of California, Berkeley", "Univeristy of California, Berkeley", "Vicarious AI"],
                         [a.affiliation for a in credits])

    def test_numbered_authors_map_affiliations(self):
        credits = split_authors("Ivan Grahek 1,2 ( ivan@brown.edu ), Daniel Yon, Michael J. Frank 2 ; 1 Brown University, 2 Carney Institute, Providence")
        self.assertEqual(["Ivan Grahek", "Daniel Yon", "Michael J. Frank"], [a.name for a in credits])
        self.assertEqual(["Brown University; Carney Institute, Providence", None, "Carney Institute, Providence"], [a.affiliation for a in credits])

    def test_direct_meetingtrakr_listing_and_detail(self):
        listing = b'''<table class="listing"><tr><td>B1</td><td><a href="/poster/?id=abc">A poster</a></td><td>Ada Lovelace</td><td>Computational Models</td></tr></table>'''
        records = parse_meetingtrakr_listing(listing, ARCHIVES[2024])
        self.assertEqual(("abc", "B1"), (records[0].record_id, records[0].poster_number))
        detail = b'''<div class="fl-rich-text"><h2>A poster</h2><p>Ada Lovelace<sup>1</sup>, Grace Hopper<sup>2</sup>; 1 Example University</p><p>This is a sufficiently long public abstract that describes a visual neural network experiment and contains enough words to be recognized as abstract content by the parser. It continues with a clear explanation of the method and result.</p><p>Topic Area: Computational Models</p><p>Keywords: vision; neural network</p><a href="/poster.pdf">View PDF</a></div>'''
        fields = parse_meetingtrakr_detail(detail, records[0].detail_url)
        self.assertEqual("A poster", fields["title"])
        self.assertEqual(["Ada Lovelace", "Grace Hopper"], [author.name for author in split_authors(str(fields["authors"]))])
        self.assertEqual(["vision", "neural network"], fields["keywords"])
        emspace = parse_meetingtrakr_detail("<div class='fl-rich-text'><h2>T</h2><p>Keywords:&emsp;decision-making&emsp;recurrent neural networks&emsp;</p></div>".encode(), "https://x")
        self.assertEqual(["decision-making", "recurrent neural networks"], emspace["keywords"])
        self.assertEqual(["Priyanshu"], [author.name for author in split_authors("Priyanshu")])

    def test_transparent_topic_assignment(self):
        paper = Paper(id="x", title="Vision in neural networks", year=2025)
        assign_inferred_topics([paper])
        self.assertEqual(["Vision", "AI, LLM, & neural networks"], paper.inferred_topics)
        self.assertEqual(["primary", "secondary"], [tag.rank for tag in paper.tags if tag.level == "theme"])

    def test_ccn_topic_area_is_primary_tag(self):
        source = Source("ccn_archive", "2026:1", "https://example.org", "now", "sum", "v1",
                        field_annotations={"topic_area": "Auditory, Speech & Language Processing"})
        paper = Paper(id="x", title="Transformer models of speech perception", year=2026, sources=[source],
                      keywords=["Auditory, Speech & Language Processing"])
        assign_tags([paper])
        primary = paper.tags[0]
        self.assertEqual(("Language/auditory neuroscience", "primary", "ccn_topic_area"), (primary.label, primary.rank, primary.source))
        self.assertIn("Speech perception", [tag.label for tag in paper.tags if tag.rank == "tertiary"])
        self.assertTrue(all(tag.parent for tag in paper.tags if tag.level == "subtopic"))

    def test_rules_respect_word_boundaries_and_generic_terms(self):
        paper = Paper(id="x", title="Facets of prefrontal cortex ensembles", year=2018)
        assign_tags([paper])
        self.assertNotIn("Vision", paper.inferred_topics)
        self.assertEqual("Unclassified", paper.tags[0].label)
        self.assertEqual([], paper.inferred_topics)
        faces = Paper(id="y", title="Faces in the ventral stream", year=2018)
        assign_tags([faces])
        self.assertEqual("Vision", faces.tags[0].label)

    def test_2017_discipline_area_informs_discipline_mix(self):
        source = Source("ccn_archive", "2017:1", "https://example.org", "now", "sum", "v1", field_annotations={"topic_area": "Neuroscience"})
        paper = Paper(id="x", title="Something", year=2017, sources=[source], keywords=["Neuroscience"])
        assign_tags([paper])
        self.assertEqual(1.0, paper.discipline_mix["Neuroscience"])
        self.assertEqual("Unclassified", paper.tags[0].label)

    def test_tags_round_trip_through_json(self):
        paper = Paper(id="x", title="Episodic memory replay in the hippocampus", year=2019)
        assign_tags([paper])
        restored = Paper.from_dict(json.loads(json.dumps(paper.to_dict())))
        self.assertEqual(paper.tags, restored.tags)
        self.assertEqual(paper.discipline_mix, restored.discipline_mix)

    def test_holdout_hides_topic_area(self):
        source = Source("ccn_archive", "2026:1", "https://example.org", "now", "sum", "v1",
                        field_annotations={"topic_area": "Auditory, Speech & Language Processing"})
        paper = Paper(id="x", title="Speech perception in auditory cortex", year=2026, sources=[source])
        report = holdout([paper])
        self.assertEqual((1, 1.0), (report["papers"], report["primary_in_area_themes"]))

    def test_identity_merges_variants_only_with_evidence(self):
        def paper(pid, *names, affiliation=None, title="Untitled"):
            return Paper(id=pid, title=title, year=2023, authors=[Author(name, affiliation=affiliation) for name in names])
        papers = [
            paper("1", "Christopher Summerfield", "Andrew Saxe"),
            paper("2", "Chris Summerfield", "Andrew Saxe"),                       # nickname + shared coauthor
            paper("3", "Joshua B. Tenenbaum", "Kelsey Allen"),
            paper("4", "Joshua B Tenenbaum", "Someone Else"),                     # punctuation only
            paper("5", "Michael J. Frank", affiliation="Brown University"),
            paper("6", "Michael C. Frank", affiliation="Stanford University"),
            paper("7", "Michael Frank", affiliation="Brown University"),          # missing middle + same affiliation
            paper("8", "Y. Wang", "Grace Hopper"),
            paper("9", "Yifan Wang", "Ada Lovelace"),                             # no evidence: stays separate
            paper("10", "J. Smith", "John Smith"),                                # same paper: different people
        ]
        groups = resolve_identities(papers)
        ids = {author.name: author.provisional_researcher_id for p in papers for author in p.authors}
        self.assertEqual(ids["Christopher Summerfield"], ids["Chris Summerfield"])
        self.assertEqual(ids["Joshua B. Tenenbaum"], ids["Joshua B Tenenbaum"])
        self.assertEqual(ids["Michael J. Frank"], ids["Michael Frank"])
        self.assertNotEqual(ids["Michael J. Frank"], ids["Michael C. Frank"])
        self.assertNotEqual(ids["Y. Wang"], ids["Yifan Wang"])
        self.assertNotEqual(ids["J. Smith"], ids["John Smith"])
        merged = groups[ids["Chris Summerfield"]]
        self.assertEqual({"Christopher Summerfield", "Chris Summerfield"}, set(merged["name_variants"]))
        self.assertIn("shared coauthor", merged["evidence"][0])

    @unittest.skipUnless(importlib.util.find_spec("sklearn"), "requires pipeline[discovery]")
    def test_unlabeled_papers_borrow_themes_from_similar_labeled_papers(self):
        def labeled(i, area, words):
            source = Source("ccn_archive", f"2026:{i}", "https://example.org", "now", "sum", "v1", field_annotations={"topic_area": area})
            return Paper(id=str(i), title=f"{words} study {i}", abstract=f"{words} cohort {i}", year=2026, sources=[source])
        papers = [labeled(i, "Development, Individual Differences & Clinical Populations", "lexicon growth corpus") for i in range(10)]
        papers += [labeled(i + 10, "Auditory, Speech & Language Processing", "phonetic boundary contrast") for i in range(10)]
        papers.append(Paper(id="x", title="Lexicon growth across a corpus", abstract="lexicon growth corpus", year=2019))
        assign_tags(papers)
        primary = papers[-1].tags[0]
        self.assertEqual(("Development & individual differences", "similar_papers"), (primary.label, primary.source))
        self.assertTrue(primary.evidence[0].startswith("Similar to"))

    def test_talk_videos_page_formats(self):
        from pipeline.sources.ccn_talks import parse_videos_page
        def item(src, heading, byline=""):
            return f'<li class="media"><iframe src="https://www.youtube.com/embed/{src}"></iframe><div class="media-body"><h4 class="media-heading">{heading}</h4>{byline}</div></li>'
        raw = ("<ul>" + item("AAAAAAAAAAA", "CCN 2019 Keynote: Alison Gopnik")
               + item("BBBBBBBBBBB", 'CCN 2019: Tim Behrens "Abstraction and inference"')
               + item("CCCCCCCCCCC", "CCN 2019: T-A - Representing states and spaces")
               + item("DDDDDDDDDDD", "CCN 2019: GS-1.1: Learning Divisive Normalization", "<p>Ada Lovelace, Grace Hopper, MIT, United States</p>")
               + item("EEEEEEEEEEE", 'What makes representations "useful"?') + "</ul>").encode()
        talks = parse_videos_page(raw, 2019, "https://2019.ccneuro.org/videos.html")
        self.assertEqual(["keynote", "keynote", "tutorial", "contributed", "talk"], [talk.kind for talk in talks])
        self.assertEqual([], talks[4].speakers)  # a quoted word in a title is not a speaker
        self.assertEqual([None, "Abstraction and inference", "Tutorial: Representing states and spaces", "Learning Divisive Normalization", 'What makes representations "useful"?'], [talk.title for talk in talks])
        self.assertEqual(["Alison Gopnik"], [a.name for a in talks[0].speakers])
        self.assertEqual(["Tim Behrens"], [a.name for a in talks[1].speakers])
        self.assertEqual(["Ada Lovelace", "Grace Hopper"], [a.name for a in talks[3].speakers])
        self.assertEqual("https://www.youtube.com/watch?v=BBBBBBBBBBB", talks[1].recording_url)

    def test_talk_formats_keep_ccns_own_names(self):
        from pipeline.sources.ccn_talks import (event_page_recording, listing_entries, parse_2017_videos, parse_2021_programme, parse_schedule,
                                                parse_speaker_list, parse_videos_page)
        # 2018: a special event and a shared tutorial on the videos page; the mixed speaker list adds keynotes only.
        item = lambda src, heading: f'<li class="media"><iframe src="https://www.youtube.com/embed/{src}"></iframe><h4 class="media-heading">{heading}</h4></li>'
        videos = parse_videos_page(("<ul>" + item("AAAAAAAAAAA", "CCN 2018 SE-CC: Challenges and Controversies - Hyo Gweon, Dan Yamins")
                                    + item("BBBBBBBBBBB", "CCN 2018 T-B: Cognitive Science - Sam Gershman and Anne Collins") + "</ul>").encode(), 2018, "u")
        self.assertEqual([("event", "Challenges and Controversies", ["Hyo Gweon", "Dan Yamins"]), ("tutorial", "Tutorial", ["Sam Gershman", "Anne Collins"])],
                         [(t.kind, t.format, [a.name for a in t.speakers]) for t in videos])
        listed = parse_speaker_list(b"<h2>Keynote Speakers</h2><h3>Ryan Adams</h3><h4>Princeton</h4><h2>Tutorial and Special Event Speakers</h2><h3>Hyo Gweon</h3><h4>Stanford</h4>", 2018, "u")
        self.assertEqual(["Ryan Adams"], [t.speakers[0].name for t in listed])
        # 2017: sections, an italic part, a video and "Title<br>Name, Affiliation"; a panel lists only people.
        page = ("<p>Wednesday, September 6, 2017</p><p class='style3'>Keynote 1</p><p><a href='https://youtu.be/QHxKrGQFMQE'><img/></a></p>"
                "<p>I have not decided yet<br/>Michael N. Shadlen, Columbia University</p>"
                "<p><strong>Closing Keynote Debate: What is the best level?</strong></p><p><em>Panel Discussion:</em></p>"
                "<p><a href='https://youtu.be/ETZjaej_Pwo'><img/></a></p><p>Tom Griffiths, UC-Berkeley<br/>Moderator:<br/>Jonathan Cohen, Princeton</p>")
        keynote, panel = parse_2017_videos(page.encode(), "u")
        self.assertEqual(("keynote", "I have not decided yet", "Columbia University", "https://www.youtube.com/watch?v=QHxKrGQFMQE"),
                         (keynote.kind, keynote.title, keynote.speakers[0].affiliation, keynote.recording_url))
        self.assertEqual(("Closing Keynote Debate", ["Tom Griffiths", "Jonathan Cohen"]), (panel.format, [a.name for a in panel.speakers]))
        # 2021: programme badges; GACs stay on the GACs page.
        cell = lambda badge, title: (f'<div class="eventcell"><div class="badge">{badge}</div><a href="https://www.youtube.com/watch?v=jobQmEJpbhY">Watch</a>'
                                     f'<a href="event.html"><strong>{title}</strong></a><div class="event-speakers"><span class="name">Fatma Deniz, Jack Gallant</span></div></div>')
        programme = parse_2021_programme((cell("K&T", "Voxelwise Modeling") + cell("GAC", "A debate")).encode(), "https://2021.ccneuro.org/technical_program.html")
        self.assertEqual([("Keynote & Tutorial", ["Fatma Deniz", "Jack Gallant"])], [(t.format, [a.name for a in t.speakers]) for t in programme])
        # 2024-2026: the schedule's own categories, with organizers from the listing pages.
        row = lambda title, category: (f"<tr><td>10:00</td><td><p class='schedule_event'><a href='/ce/'>{title}</a>&emsp;<a href='https://x.panopto.eu/Panopto/Pages/Viewer.aspx?id=1'>View&nbsp;Recording</a></p></td>"
                                       f"<td><p class='schedule_event'>{category}</p></td><td>Room</td></tr>")
        events = parse_schedule(("<table>" + row("The Algonauts 2025 Project Challenge", "Community Event") + row("Contributed Talks I", "Contributed Talk")
                                 + row("Back2NY Event", "Panel") + "</table>").encode(), 2025, "https://2025.ccneuro.org/schedule-of-events/")
        self.assertEqual([("event", "Community Event", "The Algonauts 2025 Project Challenge", "panopto", "https://2025.ccneuro.org/ce/")],
                         [(t.kind, t.format, t.title, t.recording_host, t.page_url) for t in events])
        entries = listing_entries(b"<h3><a href='/k-and-t-keynotes/'>K&amp;T Keynotes</a></h3><p>Monday</p>"
                                  b"<h3><a>The Algonauts Project 2025 Challenge</a></h3><p><em><i>Wednesday</i></em>Organizers: Ada Lovelace &amp; Grace Hopper</p>",
                                  "https://2026.ccneuro.org/keynotes-tutorials/")
        self.assertEqual([("https://2026.ccneuro.org/k-and-t-keynotes/", []), (None, ["Ada Lovelace", "Grace Hopper"])],
                         [(page, [a.name for a in names]) for page, names in entries.values()])
        # An event page that shows its recording, and one that does not yet.
        self.assertEqual(("https://www.youtube.com/watch?v=LR1RigGJoXE", "youtube"),
                         event_page_recording(b"<a href='https://youtu.be/LR1RigGJoXE?si=x'>Play YouTube Recording</a>"))
        self.assertEqual((None, None), event_page_recording(b"<a href='https://framing-the-problem.github.io/'>More information</a>"))

    def test_talk_lecture_list_titles_and_recordings(self):
        from pipeline.sources.ccn_talks import lecture_list, parse_keynote_page
        listing = (b'<div class="fl-rich-text"><h3><a href="/keynote-anna-schapiro/">Anna Schapiro - Learning over time</a></h3>'
                   b'<p><em><a href="https://x.panopto.eu/Viewer.aspx?id=1"><b>View Recording</b></a></em></p>'
                   b'<h3><a href="/keynote-doris-tsao/">Representing the visual world</a></h3><p><i>Monday</i></p></div>')
        listed = lecture_list(listing, "https://2025.ccneuro.org/keynote-lectures/")
        self.assertEqual(("Anna Schapiro - Learning over time", "https://x.panopto.eu/Viewer.aspx?id=1", "panopto"), listed["/keynote-anna-schapiro"])
        self.assertIsNone(listed["/keynote-doris-tsao"][1])
        talk = parse_keynote_page(b"<h1>Keynote Lecture: Andrew Saxe</h1><h2>What does deep learning imply about cognition?</h2>", 2024, "https://2024.ccneuro.org/keynote-andrew-saxe/")
        self.assertEqual(("Andrew Saxe", "What does deep learning imply about cognition?"), (talk.speakers[0].name, talk.title))

    def test_talks_merge_spellings_and_match_playlists_unambiguously(self):
        from pipeline.models import Talk
        from pipeline.sources.ccn_talks import _merge, match_playlist_videos, same_person
        self.assertTrue(same_person("Bernhard Schoelkopf", "Bernhard Schölkopf"))
        self.assertTrue(same_person("Liz Spelke", "Elizabeth Spelke"))
        self.assertFalse(same_person("Michael J. Frank", "Michael C. Frank"))
        listed = Talk(id="a", year=2019, kind="keynote", title=None, speakers=[Author("Liz Spelke", affiliation="Harvard")])
        video = Talk(id="b", year=2019, kind="keynote", title="Core concepts", speakers=[Author("Elizabeth Spelke")], recording_url="https://youtu.be/x")
        merged = _merge([listed, video])
        self.assertEqual(1, len(merged)); self.assertEqual(("Core concepts", "https://youtu.be/x"), (merged[0].title, merged[0].recording_url))
        talks = [Talk(id="1", year=2023, kind="keynote", title="T", speakers=[Author("Helen Barron")]),
                 Talk(id="2", year=2023, kind="keynote", title="T", speakers=[Author("Tim Kietzmann")])]
        matched = match_playlist_videos(talks, [("vid00000001", "CCN 2023 Keynote: Helen Barron"), ("vid00000002", "Kietzmann keynote"), ("vid00000003", "Kietzmann tutorial")])
        self.assertEqual(1, matched)
        self.assertEqual("https://www.youtube.com/watch?v=vid00000001", talks[0].recording_url)
        self.assertIsNone(talks[1].recording_url)  # two candidate videos: left unmatched

    def test_proceedings_and_extended_abstracts_are_told_apart(self):
        from pipeline.sources.ccn_direct import parse_meetingtrakr_detail
        proceeding = parse_meetingtrakr_detail(b"""<div class='fl-rich-text'><p><span><b>&ensp;PROCEEDING&ensp;</b></span> <a href='https://doi.org/10.32470/rfgh6r8'>doi.org/10.32470/rfgh6r8</a></p>
            <h2>How to sample the world</h2><p>Ada Lovelace<sup>1</sup>; <sup>1</sup>Univ A</p>
            <p>Proceeding: <a href='https://openreview.net/forum?id=T9k6KkZoca'>Full Text on OpenReview</a></p></div>""", "https://2025.ccneuro.org/poster/?id=T9k6KkZoca")
        self.assertEqual(("proceedings", "https://openreview.net/forum?id=T9k6KkZoca", "https://doi.org/10.32470/rfgh6r8"),
                         (proceeding["paper_format"], proceeding["full_text_url"], proceeding["doi"]))
        abstract = parse_meetingtrakr_detail(b"""<div class='fl-rich-text'><h2>A grammar</h2><p>Ada Lovelace<sup>1</sup>; <sup>1</sup>Univ A</p>
            <p>Extended Abstract: <a href='https://openreview.net/pdf?id=H49wK2pDQJ'>Full Text PDF</a></p></div>""", "https://2026.ccneuro.org/poster/?id=H49wK2pDQJ")
        self.assertEqual(("extended_abstract", "", False), (abstract["paper_format"], abstract["full_text_url"], abstract["spotlight"]))
        spotlight = parse_meetingtrakr_detail(b"""<div class='fl-rich-text'><h2>A grammar</h2><p>Ada Lovelace<sup>1</sup>; <sup>1</sup>Univ A</p>
            <p>Extended Abstract: <a href='https://openreview.net/pdf?id=H49wK2pDQJ'>Full Text PDF</a> <b><i>Spotlight Presentation</i></b></p></div>""", "https://2026.ccneuro.org/poster/?id=H49wK2pDQJ")
        self.assertEqual(("extended_abstract", True), (spotlight["paper_format"], spotlight["spotlight"]))

    def test_contributed_talk_session_pages(self):
        from pipeline.sources.ccn_talks import parse_contributed_session, parse_keynote_page, parse_legacy_session
        wordpress = ("<div><h1>Vision</h1><p><a href='https://hva-uva.cloud.panopto.eu/Panopto/Pages/Viewer.aspx?id=abc'><b>View Recording</b></a></p>"
                     "<h2>How to sample the world</h2><p><i>Talk 1, 10:00 am</i> &ndash; Ada Lovelace<sup>1</sup> (ada@x.org), Grace Hopper<sup>2</sup>; <sup>1</sup>Univ A</p>"
                     "<p>Presenter: Grace Hopper</p><h2>Second talk</h2><p><i>Alan Turing<sup>1</sup>; <sup>1</sup>Univ B</i></p></div><footer><h2>Footer</h2></footer>").encode()
        talks = parse_contributed_session(wordpress, 2025, "https://2025.ccneuro.org/contributed-talk/?id=32")
        self.assertEqual(["How to sample the world", "Second talk"], [talk.title for talk in talks])
        self.assertEqual(["Grace Hopper", "Alan Turing"], [talk.speakers[0].name for talk in talks])  # presenter, else first author
        self.assertEqual({("Vision", "panopto", "session")}, {(talk.session, talk.recording_host, talk.recording_scope) for talk in talks})
        legacy = (b"<div class='session-detail'><div class='card-header'>CT-1: Contributed Talks 1</div></div>"
                  b"<div class='session-paper-info'><a href='view_paper861f.html?PaperNum=1297&amp;talk'><h4 class='paper-title'>CT-1.1: The best advice you can give.</h4></a>"
                  b"<div class='author-text'>Sevan Harootonian, Yael Niv, Princeton University, United States</div></div>")
        [talk] = parse_legacy_session(legacy, 2022, "https://2022.ccneuro.org/view_session.html?SessionID=1003&talk")
        self.assertEqual(("The best advice you can give.", "Contributed Talks 1", "2022:1297", "Sevan Harootonian"),
                         (talk.title, talk.session, talk.paper_ref, talk.speakers[0].name))
        keynote = parse_keynote_page(b"<div><h1>Keynote Lecture: Alona Fyshe</h1><h2>Parrots</h2><a href='https://youtu.be/c2mLNq7xD40?si=x'>Watch</a></div>", 2026, "https://2026.ccneuro.org/keynote-alona-fyshe/")
        self.assertEqual("https://www.youtube.com/watch?v=c2mLNq7xD40", keynote.recording_url)

    def test_contributed_talks_link_papers_and_gac_sessions_leave(self):
        from pipeline.models import Source, Talk
        from pipeline.talks import drop_gac_sessions, link_papers
        papers = [Paper(id="p1", title="The best advice you can give", year=2022, authors=[], sources=[Source("ccn_archive", "2022:1297", "u", "t", "c", "v")]),
                  Paper(id="p2", title="How to Sample the World for Understanding the Visual System", year=2025, authors=[])]
        talks = [Talk(id="a", year=2022, kind="contributed", title="Something else entirely", paper_ref="2022:1297"),
                 Talk(id="b", year=2025, kind="contributed", title="How to sample the world for understanding the visual system"),
                 Talk(id="c", year=2024, kind="contributed", title="How to sample the world for understanding the visual system")]
        self.assertEqual(2, link_papers(talks, papers))
        self.assertEqual(["p1", "p2", None], [talk.paper_id for talk in talks])  # wrong meeting: no link
        kept = drop_gac_sessions([Talk(id="g", year=2021, kind="talk", title="What makes representations “useful”?"),
                                  Talk(id="s", year=2021, kind="talk", title="Progress and process summary for GAC 2020"),
                                  Talk(id="k", year=2021, kind="tutorial", title="Voxelwise Modeling")], ['What makes representations "useful"?'])
        self.assertEqual(["k"], [talk.id for talk in kept])

    def test_talk_speakers_link_to_paper_identities(self):
        from pipeline.models import Talk
        from pipeline.talks import link_speakers
        papers = [Paper(id="p", title="x", year=2024, authors=[Author("Andrew Saxe", provisional_researcher_id="r1")])]
        talks = [Talk(id="t", year=2024, kind="keynote", title="x", speakers=[Author("Andrew  Saxe"), Author("Someone New")])]
        self.assertEqual(1, link_speakers(talks, papers))
        self.assertEqual(["r1", None], [a.provisional_researcher_id for a in talks[0].speakers])
        papers = [Paper(id="p", title="x", year=2024, authors=[Author("Nicole C. Rust", provisional_researcher_id="r2"), Author("Brian Kim", provisional_researcher_id="r3"),
                                                              Author("Ann B. Lee", provisional_researcher_id="r4"), Author("Ann C. Lee", provisional_researcher_id="r5")])]
        talks = [Talk(id="t", year=2024, kind="keynote", title="x", speakers=[Author("Nicole Rust"), Author("Been Kim"), Author("Ann Lee")])]
        self.assertEqual(1, link_speakers(talks, papers))  # a missing middle name links; a different first name or two candidates do not
        self.assertEqual(["r2", None, None], [a.provisional_researcher_id for a in talks[0].speakers])

    def test_gac_index_reads_years_teams_and_paper_status(self):
        from pipeline.sources.ccn_gacs import INDEX_URL, parse_index
        gacs = parse_index((ROOT / "fixtures/ccn_gacs_index.html").read_bytes(), INDEX_URL, "now")
        self.assertEqual([2020, 2025], [gac.year for gac in gacs])
        first, second = gacs
        self.assertEqual("Jessica E. Taylor", first.team[0].name)
        self.assertEqual(("published", "youtube"), (first.paper_status, first.recording_host))
        self.assertIsNotNone(first.commentary_url)
        self.assertEqual(("awaiting", "panopto"), (second.paper_status, second.recording_host))
        self.assertTrue(second.page_url.endswith("/2025-gacs/2025-1"))

    def test_gac_page_reads_affiliations_summary_and_kickoff(self):
        from pipeline.sources.ccn_gacs import parse_gac_page
        details = parse_gac_page((ROOT / "fixtures/ccn_gac_page.html").read_bytes())
        self.assertEqual("Is V1 a cognitive map?", details["title"])
        self.assertEqual(("Paul Linton", "Columbia University"), (details["team"][0].name, details["team"][0].affiliation))
        self.assertTrue(details["summary"].startswith("A ‘Cognitive Map’"))
        self.assertEqual("August 6", details["kickoff_date"])
        self.assertIn("drive.google.com", details["proposal_url"])

    @unittest.skipUnless(importlib.util.find_spec("sklearn"), "requires pipeline[discovery]")
    def test_related_papers_link_similar_text(self):
        from pipeline.enrich import assign_related_papers
        papers = [Paper(id="a", title="Hippocampal replay during sleep", year=2020), Paper(id="b", title="Replay in the hippocampus during sleep", year=2021),
                  Paper(id="c", title="Color constancy in macaque V4", year=2022)]
        assign_related_papers(papers)
        self.assertEqual("b", papers[0].related_papers[0]["id"])
        self.assertNotIn("a", [item["id"] for item in papers[0].related_papers])

    def test_senior_authors_need_full_multi_author_lists(self):
        from pipeline.researcher_map import senior_papers
        def paper(pid, names, scope="full"):
            return Paper(id=pid, title=pid, year=2025, authors=[Author(n, provisional_researcher_id=n) for n in names],
                         sources=[Source("ccn_archive", pid, "https://x", "now", "sum", "v1", field_annotations={"author_scope": scope})])
        papers = [paper("1", ["Student A", "Lead"]), paper("2", ["Student B", "Lead"]), paper("3", ["Lead"]),
                  paper("4", ["Presenter", "Lead"], scope="presenter_only"), paper("5", ["Lead", "Other"])]
        senior = senior_papers(papers)
        self.assertEqual([0, 1], senior["Lead"])  # single-author and presenter-only papers do not count
        self.assertEqual([4], senior["Other"])

    @unittest.skipUnless(importlib.util.find_spec("sklearn"), "requires pipeline[discovery]")
    def test_researcher_map_places_everyone_with_two_papers(self):
        from pipeline.researcher_map import build_researcher_map
        topics = ["Hippocampal replay during sleep", "Episodic memory consolidation", "Visual cortex object recognition", "Scene perception in the ventral stream"]
        papers = []
        for lead in ("Ann Lead", "Bob Lead", "Cy Lead", "Di Lead"):
            for i, title in enumerate(topics[:2] if lead in ("Ann Lead", "Bob Lead") else topics[2:]):
                papers.append(Paper(id=f"{lead}{i}", title=title, year=2024 + i, authors=[Author(f"Student {lead}{i}"), Author("Shared Coauthor"), Author(lead)]))
        papers.append(Paper(id="x", title="Joint memory work", year=2025, authors=[Author("Ann Lead"), Author("Bob Lead")]))
        assign_tags(papers)
        result = build_researcher_map(papers)
        people = {person["name"]: person for person in result["people"]}
        # Everyone with two or more papers, in any position; the students have one each.
        self.assertEqual({"Ann Lead", "Bob Lead", "Cy Lead", "Di Lead", "Shared Coauthor"}, set(people))
        self.assertEqual(8, people["Shared Coauthor"]["total_papers"])
        self.assertEqual(0, people["Shared Coauthor"]["senior_papers"])
        self.assertEqual("Memory", people["Ann Lead"]["primary_theme"])
        self.assertIn({"key": people["Bob Lead"]["key"], "papers": 1}, people["Ann Lead"]["collaborators"])
        self.assertTrue(all(-1 <= person["x"] <= 1 and -1 <= person["y"] <= 1 for person in people.values()))

    @unittest.skipUnless(importlib.util.find_spec("sklearn"), "requires pipeline[discovery]")
    def test_paper_map_links_shared_authors_and_similar_papers(self):
        from pipeline.paper_map import build_paper_map
        titles = ["Hippocampal replay during sleep", "Episodic memory consolidation", "Memory replay in the hippocampus",
                  "Visual cortex object recognition", "Scene perception in the ventral stream", "Object recognition in visual cortex"]
        papers = [Paper(id=str(i), title=title, year=2024, authors=[Author(f"Person {i}"), Author("Ann Lead" if i < 3 else "Cy Lead")])
                  for i, title in enumerate(titles)]
        assign_tags(papers)
        result = build_paper_map(papers)
        items = {item["id"]: item for item in result["papers"]}
        self.assertEqual(set(items), {str(i) for i in range(len(titles))})
        self.assertEqual("Memory", items["0"]["primary_theme"])
        self.assertEqual({"1", "2"}, {link["id"] for link in items["0"]["shared"]})  # only papers with a common author
        self.assertTrue(all(link["authors"] == 1 for link in items["0"]["shared"]))
        self.assertNotIn("0", items["0"]["neighbors"])
        self.assertTrue(all(-1 <= item["x"] <= 1 and -1 <= item["y"] <= 1 for item in items.values()))

    @unittest.skipUnless(importlib.util.find_spec("sklearn"), "requires pipeline[discovery]")
    def test_researcher_profiles_cluster_and_link_similar_people(self):
        from pipeline.researchers import build_researcher_profiles
        titles = ["Visual cortex object recognition", "Scene perception in the ventral stream", "Face perception and gaze",
                  "Reward prediction error and dopamine", "Exploration in bandit tasks", "Model based planning and reward",
                  "Episodic memory replay", "Hippocampal consolidation during sleep", "Working memory capacity"]
        papers = [Paper(id=str(i), title=title, year=2024, authors=[Author(f"Person {i}"), Author("Shared Author")])
                  for i, title in enumerate(titles)]
        assign_tags(papers)
        profiles = build_researcher_profiles(papers)
        self.assertEqual(len(titles) + 1, len(profiles["researchers"]))
        shared = next(item for item in profiles["researchers"] if item["key"] == "shared author")
        self.assertEqual(len(titles), shared["paper_count"])
        single = next(item for item in profiles["researchers"] if item["key"] == "person 0")
        self.assertGreater(shared["interdisciplinarity"], single["interdisciplinarity"])
        cluster_ids = {cluster["id"] for cluster in profiles["clusters"]}
        for researcher in profiles["researchers"]:
            self.assertTrue(researcher["clusters"])
            self.assertTrue({item["id"] for item in researcher["clusters"]} <= cluster_ids)
            self.assertNotIn(researcher["key"], {item["key"] for item in researcher["similar"]})
            self.assertNotIn("shared author", {item["key"] for item in researcher["similar"]})

    def test_partial_year_merge_keeps_other_years(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "papers.json"
            write_json([Paper(id="old-2018", title="Old", year=2018), Paper(id="old-2025", title="Replace", year=2025)], path)
            merged = merge_existing_years(path, [Paper(id="new-2025", title="New", year=2025)], {2025})
            self.assertEqual({"old-2018", "new-2025"}, {paper.id for paper in merged})


if __name__ == "__main__": unittest.main()

