"""Build both offline pages from their HTML entry points."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
CSS = re.compile(r'<link rel="stylesheet" href="([^"]+)">')
SCRIPT = re.compile(r'<script(?: id="([^"]+)")? src="([^"]+)" defer></script>')


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def bundle(page):
    html = read(page)
    html, count = CSS.subn(lambda m: "<style>\n" + read(m[1]) + "</style>", html)
    scripts = []
    for module_id, path in SCRIPT.findall(html):
        # The world worker reads these elements when no external URL exists.
        if page == "index.html":
            module_id = module_id or Path(path).stem + "-module"
        attr = f' id="{module_id}"' if module_id else ""
        scripts.append(f"<script{attr}>\n{read(path)}</script>\n")
    html = SCRIPT.sub("", html)
    if page == "editor.html":
        html = re.sub(r"(?m)^ +\n", "", html)
    if count != 1 or not scripts or html.count("</body>") != 1 or "<script" in html:
        raise ValueError(f"Unexpected dependencies or markup in {page}")
    return html.replace("</body>", "".join(scripts) + "</body>")


if __name__ == "__main__":
    pages = {name: bundle(name) for name in ("index.html", "editor.html")}
    output = ROOT / "dev"
    output.mkdir(exist_ok=True)
    for name, content in pages.items():
        (output / name).write_bytes(content.encode("utf-8"))
