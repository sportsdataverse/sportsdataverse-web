"""Subset from the 2026-12-18 hoopR / sportypy collector run, with unused fields omitted."""
import json
import unittest
from pathlib import Path

from python.catalog import csv_text, is_project_modified, validate_catalog


class CatalogTest(unittest.TestCase):
    def setUp(self):
        self.projects = json.loads(Path(__file__).with_name("catalog_capture.json").read_text())
        self.users = [{"login": login} for login in sorted({
            login for project in self.projects for login in project["contributors"]
        })]
        self.manifest = ["scraper|model,sportsdataverse/hoopR", "viz,sportsdataverse/sportypy"]

    def test_catalog_contract(self):
        validate_catalog(self.projects, self.users, self.manifest)
        for projects, users in [(self.projects[::-1], self.users), (self.projects, self.users[1:])]:
            with self.assertRaises(ValueError):
                validate_catalog(projects, users, self.manifest)

    def test_dates_do_not_hide_added_or_removed_fields(self):
        row = self.projects[0]
        before = dict(row)
        del before["dates"]
        self.assertFalse(is_project_modified(before, row))
        del before["latestVersion"]
        self.assertTrue(is_project_modified(row, before))
        self.assertTrue(is_project_modified(before, row))

    def test_spreadsheet_formulas_are_inert(self):
        self.assertEqual(csv_text("  =1+2"), "'  =1+2")
        self.assertEqual(csv_text(None), None)
