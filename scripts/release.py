"""Build and check dbtv release files locally. Never publish from this script."""

import hashlib
import json
import re
import shutil
import subprocess
import sys
import tarfile
import zipfile
from email.parser import BytesParser
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "build" / "release"


def verify_package(source: Path, wheel: Path, html: bytes, version: str) -> None:
    prefix = f"dbtv-{version}"
    license_text = (ROOT / "LICENSE").read_bytes()
    with tarfile.open(source) as archive:
        for path, data in (("dist/index.html", html), ("LICENSE", license_text)):
            with archive.extractfile(f"{prefix}/{path}") as stream:
                if stream.read() != data:
                    raise ValueError(f"Unexpected {path} in {source.name}")

    with zipfile.ZipFile(wheel) as archive:
        info = f"{prefix}.dist-info"
        if archive.read("dbtv/index.html") != html:
            raise ValueError("The wheel viewer differs from dist/index.html")
        if archive.read(f"{info}/licenses/LICENSE") != license_text:
            raise ValueError("The wheel license differs from LICENSE")
        package = BytesParser().parsebytes(archive.read(f"{info}/METADATA"))
        if (package["Name"], package["Version"], package["License-Expression"]) != (
            "dbtv",
            version,
            "MIT",
        ):
            raise ValueError("Check the project name, version and MIT license metadata")
        if package.get_all("Requires-Dist"):
            raise ValueError("The standalone CLI should have no runtime dependencies")


def main() -> None:
    viewer = ROOT / "dist" / "index.html"
    html = viewer.read_bytes()
    if len(html) >= 1024**2 or b'id="dbt-data">null</script>' not in html:
        raise ValueError("Build a reusable viewer under 1 MiB with no embedded project first")
    viewer_version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    # Documentation post-releases keep the original viewer version.
    version = subprocess.check_output(["uv", "version", "--short"], cwd=ROOT, text=True).strip()
    if not re.fullmatch(rf"{re.escape(viewer_version)}(?:\.post[0-9]+)?", version):
        raise ValueError(f"Python version {version} does not match viewer {viewer_version}")
    RELEASE.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=RELEASE.parent) as tmp:
        # uv builds the wheel from the sdist by default, testing both inputs.
        subprocess.run(["uv", "build", "--out-dir", tmp], cwd=ROOT, check=True)
        stage = Path(tmp)
        source = stage / f"dbtv-{version}.tar.gz"
        wheel = stage / f"dbtv-{version}-py3-none-any.whl"
        verify_package(source, wheel, html, version)
        subprocess.run(
            [
                "uv",
                "run",
                "--no-project",
                "--isolated",
                "--offline",
                "--python",
                sys.executable,
                "--with",
                str(wheel),
                "python",
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
            ],
            cwd=ROOT,
            check=True,
        )

        shutil.copyfile(viewer, stage / viewer.name)
        artifacts = (stage / viewer.name, wheel, source)
        sums = stage / "SHA256SUMS"
        sums.write_text(
            "".join(
                f"{hashlib.sha256(file.read_bytes()).hexdigest()}  {file.name}\n"
                for file in artifacts
            ),
            encoding="ascii",
            newline="\n",
        )
        for file in (*artifacts, sums):
            file.replace(RELEASE / file.name)
    print(f"Verified dbtv {version} in {RELEASE}")


if __name__ == "__main__":
    main()
