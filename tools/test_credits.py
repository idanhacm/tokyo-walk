"""Run with python3 -m unittest discover -s tools -p test_credits.py.

Every case uses synthetic files in a temporary folder; credits/ is not read."""
import tempfile
import unittest
from pathlib import Path

from build import CreditError, contributors, parse_credit


def build_from(files):
    with tempfile.TemporaryDirectory() as folder:
        for name, text in files.items():
            Path(folder, name).write_text(text, encoding="utf-8")
        return contributors(folder)


class AcceptedCredits(unittest.TestCase):
    def test_alias_and_anonymous(self):
        self.assertEqual(parse_credit('{"alias":"MoonlitPath"}'), "MoonlitPath")
        self.assertEqual(parse_credit('{"anonymous":true}'), "Anonymous")
        self.assertEqual(parse_credit('  {"alias": "Night Owl-7"}\n'), "Night Owl-7")

    def test_unicode_alias(self):
        self.assertEqual(parse_credit('{"alias":"夜の散歩"}'), "夜の散歩")
        self.assertEqual(parse_credit('{"alias":"Zoë_Ōta"}'), "Zoë_Ōta")

    def test_alias_length(self):
        self.assertEqual(parse_credit('{"alias":"%s"}' % ("a" * 24)), "a" * 24)
        with self.assertRaises(CreditError):
            parse_credit('{"alias":"%s"}' % ("a" * 25))

    def test_several_anonymous_entries_in_file_order(self):
        names = build_from({
            "c.json": '{"anonymous":true}',
            "a.json": '{"alias":"Alpha"}',
            "b.json": '{"anonymous":true}',
        })
        self.assertEqual(names, ["Alpha", "Anonymous", "Anonymous"])

    def test_changed_alias_replaces_the_old_one(self):
        before = build_from({"x.json": '{"alias":"Alpha"}', "y.json": '{"alias":"Gamma"}'})
        after = build_from({"x.json": '{"alias":"Beta"}', "y.json": '{"alias":"Gamma"}'})
        self.assertEqual(before, ["Alpha", "Gamma"])
        self.assertEqual(after, ["Beta", "Gamma"])
        self.assertEqual(after, build_from({"y.json": '{"alias":"Gamma"}', "x.json": '{"alias":"Beta"}'}))

    def test_empty_folder(self):
        self.assertEqual(build_from({}), [])


class RejectedCredits(unittest.TestCase):
    BAD = {
        "repeated alias": '{"alias":"Alpha","alias":"Beta"}',
        "repeated anonymous": '{"anonymous":true,"anonymous":true}',
        "alias then anonymous": '{"alias":"Alpha","anonymous":true}',
        "anonymous then alias": '{"anonymous":true,"alias":"Alpha"}',
        "numeric flag": '{"anonymous":1}',
        "float flag": '{"anonymous":1.0}',
        "string flag": '{"anonymous":"true"}',
        "false flag": '{"anonymous":false}',
        "blank alias": '{"alias":""}',
        "spaces alias": '{"alias":"   "}',
        "numeric alias": '{"alias":7}',
        "punctuation alias": '{"alias":"me@example"}',
        "newline alias": '{"alias":"Alpha\\n"}',
        "extra field": '{"alias":"Alpha","note":"hi"}',
        "other field": '{"name":"Alpha"}',
        "empty object": "{}",
        "malformed": '{"alias":"Alpha"',
        "empty file": "",
        "array": '["Alpha"]',
        "string": '"Alpha"',
        "true": "true",
        "null": "null",
        "nested duplicate": '{"alias":{"a":1,"a":2}}',
    }

    def test_each_bad_file(self):
        for label, text in self.BAD.items():
            with self.subTest(label), self.assertRaises(CreditError):
                parse_credit(text)

    def test_message_names_the_file_but_not_the_value_or_path(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "k3f9.json").write_text('{"alias":"Secret Name","alias":"Other Name"}', encoding="utf-8")
            with self.assertRaises(CreditError) as caught:
                contributors(folder)
        message = str(caught.exception)
        self.assertIn("k3f9.json", message)
        self.assertIn("repeats a field", message)
        for leak in ("Secret", "Other", folder, "/"):
            self.assertNotIn(leak, message)

    def test_messages_never_echo_values(self):
        for label, text in self.BAD.items():
            with self.subTest(label):
                try:
                    parse_credit(text)
                except CreditError as error:
                    for value in ("Alpha", "Beta", "example", "note"):
                        self.assertNotIn(value, str(error))

    def test_one_bad_file_stops_the_build(self):
        with self.assertRaises(CreditError):
            build_from({"a.json": '{"alias":"Alpha"}', "b.json": '{"anonymous":1}'})

    def test_non_utf8_file(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "z.json").write_bytes(b'{"alias":"\xff"}')
            with self.assertRaises(CreditError) as caught:
                contributors(folder)
        self.assertIn("not UTF-8", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
