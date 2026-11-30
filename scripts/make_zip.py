"""Package the project into a clean ZIP next to the project folder.
Usage: python scripts/make_zip.py
Leaves out local-only files: virtual env, node_modules, caches, the local
database and recordings (the app creates a fresh demo database on first start),
screenshots and backups.
"""
import zipfile, json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'.venv', 'venv', 'node_modules', '__pycache__', '.pytest_cache', '.git', '.next',
             'out.backup', 'shots', 'backup-landing', '.taste-skill', 'design-system'}
SKIP_TOP = {'data'}  # local database and recordings
SKIP_SUFFIX = {'.pyc', '.pyo', '.log', '.sqlite3', '.wav'}

name = f"Our-solution-{datetime.now():%Y-%m-%d}.zip"
target = ROOT.parent / name
files, total = [], 0
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in sorted(ROOT.rglob('*')):
        rel = p.relative_to(ROOT)
        if not p.is_file() or rel.parts[0] in SKIP_TOP or SKIP_DIRS & set(rel.parts) or p.suffix in SKIP_SUFFIX:
            continue
        z.write(p, Path('Our-solution') / rel)
        files.append(str(rel)); total += p.stat().st_size

with zipfile.ZipFile(target) as z:
    bad = z.testzip()
must = ['start-windows.bat', 'run_local.py', 'backend/app.py', 'backend/conditions.py',
        'frontend/out/studio.html', 'frontend/out/studio.js', 'frontend/out/studio.css',
        'frontend/out/404.html', 'frontend/out/index.html', 'Preview.html']
missing = [m for m in must if m not in {f.replace('\\', '/') for f in files}]
report = {'zip': str(target), 'files': len(files), 'unzipped_mb': round(total / 1e6, 2),
          'zip_mb': round(target.stat().st_size / 1e6, 2), 'corrupt': bad, 'missing': missing}
(ROOT.parent / 'zip_report.json').write_text(json.dumps(report, indent=1), encoding='utf-8')
print(report)
