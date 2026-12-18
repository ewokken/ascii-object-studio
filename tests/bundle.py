"""Verify clean builds, offline scripts and Worker inputs without a browser."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


class BuildTest(unittest.TestCase):
    def test_clean_build(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "clean copy"
            for folder in ("src", "tools"):
                shutil.copytree(root / folder, project / folder)
            pages = {"index.html": "editor.html", "editor.html": "./index.html"}
            for page in pages:
                shutil.copy(root / page, project)
            command = [sys.executable, project / "tools/bundle.py"]
            subprocess.run(command, cwd=tmp, check=True)
            first = {}
            for page, target in pages.items():
                output = project / "dev" / page
                first[page] = output.read_bytes()
                text = first[page].decode("utf-8")
                self.assertIn(f'href="{target}"', text)
                self.assertNotIn('rel="stylesheet"', text)
                self.assertNotRegex(text, r"<script[^>]*\bsrc=")
                if page == "index.html":
                    for name in ("landscape", "renderer"):
                        code = (project / "src/world" / (name + ".js")).read_text(encoding="utf-8")
                        self.assertIn(f'<script id="{name}-module">\n{code}</script>', text)
                folder = "world" if page == "index.html" else "studio"
                for source in (project / "src" / folder).glob("*"):
                    if source.suffix in (".js", ".css"):
                        self.assertEqual(text.count(source.read_text(encoding="utf-8")), 1, source)
            subprocess.run(command, cwd=project, check=True)
            for page in pages:
                self.assertEqual(first[page], (project / "dev" / page).read_bytes())


if __name__ == "__main__":
    unittest.main()
