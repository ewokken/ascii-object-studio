from pathlib import Path
import re
out=Path('index.html').read_text().replace('<link rel="stylesheet" href="crossing.css">','<style>\n'+Path('crossing.css').read_text()+'</style>')
code=re.findall(r'<script(?: id="[^"]+")? src="(.*?)" defer></script>',out)
out=re.sub(r'<script(?: id="[^"]+")? src="(.*?)" defer></script>', '',out)
out=out.replace('</body>', ''.join('<script id="'+Path(p).stem+'-module">\n'+Path(p).read_text()+'</script>\n' for p in code)+'</body>')
Path('dev').mkdir(exist_ok=True)
Path('dev/index.html').write_text(out)
