"""Exercise the installed wheel against disposable projects with no warehouse."""

import io
import json
import os
import subprocess
import unittest
from contextlib import redirect_stderr, redirect_stdout
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest.mock import patch

from dbtv.cli import main
from dbtv.preview import preview_server

VIEWER = (Path(__file__).resolve().parents[1] / "dist/index.html").read_bytes()
MANIFEST = b'{"nodes": {"model.shop.orders": {}}, "metadata":{"invocation_id":"new"}}'
CATALOG = b'{"nodes": {}, "metadata": {"invocation_id":"new"}}'


class CLI(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.project = Path(folder.name).resolve() / "shop project"
        self.target = self.project / "target"
        self.target.mkdir(parents=True)
        self.index = self.target / "index.html"
        self.manifest = self.target / "manifest.json"
        self.catalog = self.target / "catalog.json"
        self.manifest.write_bytes(MANIFEST)
        self.index.write_bytes(b"customized docs")
        env = patch.dict(os.environ, {"DBT_PROJECT_DIR": str(self.project)})
        env.start()
        self.addCleanup(env.stop)
        for key in (
            "DBT_TARGET_PATH",
            "DBT_DOCS_TARGET_PATH",
            "DBT_DOCS_OUTPUT_DIR",
            "DBT_DOCS_NO_COMPILE",
        ):
            os.environ.pop(key, None)

    def cli(self, *args, status=0):
        log = io.StringIO()
        with redirect_stdout(log), redirect_stderr(log):
            result = main(list(map(str, args)))
        self.assertEqual(result, status, log.getvalue())
        return log.getvalue()

    def test_reapply_preserves_inputs_and_leaves_no_backup(self):
        self.catalog.write_bytes(CATALOG)
        times = [file.stat().st_mtime_ns for file in (self.manifest, self.catalog)]
        for _ in range(2):
            with patch("subprocess.run") as run:
                self.cli("apply")
                run.assert_not_called()
            self.assertEqual(self.index.read_bytes(), VIEWER)
            self.assertEqual(self.manifest.read_bytes(), MANIFEST)
            self.assertEqual(self.catalog.read_bytes(), CATALOG)
            self.assertEqual(
                times, [file.stat().st_mtime_ns for file in (self.manifest, self.catalog)]
            )
            self.assertEqual(set(self.target.iterdir()), {self.manifest, self.catalog, self.index})

    def test_nonstandard_paths_and_catalog(self):
        site = self.project / "published site"
        self.catalog.write_bytes(CATALOG)
        (self.target / "private.sql").write_text("select 42")
        self.cli("apply", "--target-path", self.target, "--output-dir", site)
        self.assertEqual(
            {p.name for p in site.iterdir()}, {"index.html", "manifest.json", "catalog.json"}
        )
        self.assertEqual((site / "index.html").read_bytes(), VIEWER)
        self.assertEqual((site / "manifest.json").read_bytes(), MANIFEST)
        self.assertEqual((site / "catalog.json").read_bytes(), CATALOG)
        self.assertEqual(self.index.read_bytes(), b"customized docs")

    def test_manifest_alias_without_catalog(self):
        site = self.project / "site"
        self.manifest.rename(self.target / "metadata.json")
        self.cli("apply", "--output-dir", site)
        self.assertEqual((site / "manifest.json").read_bytes(), MANIFEST)
        self.assertFalse((site / "catalog.json").exists())
        self.assertFalse(self.manifest.exists())

    def test_invalid_manifest_preserves_existing_html(self):
        (self.target / "metadata.json").write_bytes(MANIFEST)
        for invalid in [
            b"{",
            b"[]",
            b'{"nodes":[]}',
            b'{"nodes":{"id":NaN}}',
            b'{"nodes":{},"metadata":{"dbt_schema_version":"/catalog/v1.json"}}',
        ]:
            with self.subTest(invalid=invalid):
                self.manifest.write_bytes(invalid)
                self.assertIn("manifest.json", self.cli("apply", status=1))
                self.assertEqual(self.index.read_bytes(), b"customized docs")

    def test_missing_manifest_never_runs_dbt_or_opens_browser(self):
        self.manifest.unlink()
        with patch("subprocess.run") as run, patch("webbrowser.open_new_tab") as browser:
            for args in (["apply"], ["docs", "serve"], ["serve"]):
                self.assertIn("dbtv docs generate", self.cli(*args, status=1))
            self.assertEqual(self.index.read_bytes(), b"customized docs")
            run.assert_not_called()
            browser.assert_not_called()

    def test_invalid_catalog_does_not_hide_manifest(self):
        self.catalog.write_text("{")
        self.assertIn("Using the manifest only", self.cli("apply"))
        self.assertEqual(self.index.read_bytes(), VIEWER)
        self.assertEqual(self.catalog.read_text(), "{")
        self.catalog.write_bytes(CATALOG.replace(b"new", b"old"))
        self.assertIn("different dbt run", self.cli("apply"))

    def test_export_will_not_mix_in_an_unrelated_catalog(self):
        site = self.project / "site"
        site.mkdir()
        (site / "catalog.json").write_bytes(CATALOG)
        self.assertIn("--output-dir", self.cli("apply", "--output-dir", site, status=1))
        self.assertFalse((site / "index.html").exists())

    def test_partial_catalog_warns_without_printing_warehouse_details(self):
        self.catalog.write_text(json.dumps({"nodes": {}, "errors": ["private error"]}))
        log = self.cli("apply")
        self.assertIn("dbt reported errors", log)
        self.assertNotIn("private error", log)
        self.assertEqual(self.index.read_bytes(), VIEWER)

    @patch("dbtv.cli.shutil.which", return_value="dbt")
    def test_aliases_forward_flags_and_follow_the_output_directory(self, _which):
        target = self.project / "custom target"
        target.mkdir()
        site = self.project / "other site"
        flags = [
            "--project-dir",
            str(self.project),
            "--profiles-dir",
            "my profiles",
            "--target",
            "prod",
            "--vars",
            '{"region": "eu west"}',
            "--target-path=custom target",
            "--output-dir",
            str(site),
        ]

        def generate(argv, *, check):
            self.assertEqual(argv, ["dbt", "docs", "generate", *flags])
            generated = target / "manifest.json"
            generated.write_bytes(MANIFEST)
            return subprocess.CompletedProcess(argv, 0)

        for prefix in (["docs", "generate"], ["generate"]):
            (target / "manifest.json").unlink(missing_ok=True)
            with patch("subprocess.run", side_effect=generate) as run:
                self.cli(*prefix, *flags)
                run.assert_called_once()
            self.assertEqual((site / "index.html").read_bytes(), VIEWER)
            self.assertEqual((site / "manifest.json").read_bytes(), MANIFEST)
            self.assertEqual(self.index.read_bytes(), b"customized docs")

    @patch("dbtv.cli.shutil.which", return_value="dbt")
    def test_failed_dbt_or_stale_manifest_skips_replacement(self, _which):
        with patch("subprocess.run") as run:
            run.return_value.returncode = 7
            self.cli("generate", status=7)
            self.assertEqual(self.index.read_bytes(), b"customized docs")
            run.return_value.returncode = 0
            self.assertIn("did not refresh", self.cli("docs", "generate", status=1))
            self.assertEqual(self.index.read_bytes(), b"customized docs")
            self.cli("generate", "--no-compile")
            self.assertEqual(self.index.read_bytes(), VIEWER)

    def test_missing_dbt(self):
        with patch("dbtv.cli.shutil.which", return_value=None):
            self.assertIn("dbt was not found", self.cli("generate", status=1))

    def test_preview_aliases(self):
        for prefix in (["serve", "--no-open"], ["docs", "serve", "--no-browser"]):
            with patch("dbtv.cli.serve") as serve:
                self.cli(*prefix, "--port", 8123)
                serve.assert_called_once_with(self.target, "127.0.0.1", 8123, False)

    def test_preview_uses_only_viewer_and_live_artifacts(self):
        (self.target / "secrets.txt").write_text("private")
        (self.target / "metadata.json").write_text("unrelated")
        with preview_server(self.target, "127.0.0.1", 0) as server:
            thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02})
            thread.start()
            connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)

            def request(path, status=200, method="GET"):
                connection.request(method, path)
                response = connection.getresponse()
                body = response.read()
                self.assertEqual(response.status, status)
                if status == 200:
                    self.assertEqual(response.getheader("Cache-Control"), "no-store")
                return body

            try:
                self.assertEqual(request("/"), VIEWER)
                self.assertEqual(request("/index.html?reload"), VIEWER)
                self.assertEqual(request("/", method="HEAD"), b"")
                self.assertEqual(request("/manifest.json"), MANIFEST)
                self.manifest.write_text('{"nodes":{}}')
                self.assertEqual(json.loads(request("/manifest.json")), {"nodes": {}})
                for route in (
                    "/catalog.json",
                    "/metadata.json",
                    "/secrets.txt",
                    "/../dbt_project.yml",
                ):
                    request(route, 404)
                self.catalog.write_bytes(CATALOG)
                self.assertEqual(request("/catalog.json"), CATALOG)
                self.assertEqual(self.index.read_bytes(), b"customized docs")
            finally:
                connection.close()
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
