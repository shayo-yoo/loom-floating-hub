"""Build the self-contained Loom local-import ZIP; no dependencies required."""
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
if manifest["id"] != "floating-hub-portable":
    raise ValueError("Keep the existing portable installation ID")
if manifest["author"] != "Loom":
    raise ValueError("Keep the original author identity")
output = ROOT / "dist"
output.mkdir(exist_ok=True)
archive_path = output / f"{manifest['id']}-{manifest['version']}.zip"
with ZipFile(archive_path, "w", compression=ZIP_STORED) as archive:
    for filename in ("index.js", "manifest.json", "README.md"):
        archive.write(ROOT / filename, filename)
print(f"{archive_path}: {archive_path.stat().st_size} bytes")
