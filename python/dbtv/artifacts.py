"""Validate dbt project files and install the single-file viewer."""

import json
import shutil
import sys
from dataclasses import dataclass
from importlib.metadata import distribution
from pathlib import Path
from tempfile import TemporaryDirectory


class InvalidArtifact(ValueError):
    """A file cannot be used as the requested dbt artifact."""


def viewer() -> bytes:
    # Editable installs keep the HTML in site-packages and the Python source in the checkout.
    return distribution("dbtv").locate_file("dbtv/index.html").read_bytes()


def _invalid_number(token: str) -> None:
    # Python accepts NaN and Infinity by default. JSON.parse in the viewer does not.
    raise ValueError(f"Invalid JSON number {token}")


def _metadata(path: Path, kind: str) -> dict:
    # Match the checks in src/lib/artifacts.js. Both artifacts have "nodes".
    try:
        with path.open(encoding="utf-8-sig") as stream:
            data = json.load(stream, parse_constant=_invalid_number)
    except (ValueError, RecursionError) as exc:
        raise InvalidArtifact(f"Cannot read {path} as JSON: {exc}") from exc
    nodes = data.get("nodes") if isinstance(data, dict) else None
    if not isinstance(nodes, dict):
        raise InvalidArtifact(f"Expected a dbt {kind} with a 'nodes' object in {path}.")
    metadata = data.get("metadata") or {}
    other = "catalog" if kind == "manifest" else "manifest"
    if not isinstance(metadata, dict) or f"/{other}/" in str(metadata.get("dbt_schema_version")):
        raise InvalidArtifact(f"Expected a dbt {kind} in {path}.")
    if kind == "catalog" and data.get("errors"):
        print(
            "dbtv: warning: dbt reported errors while building the catalog. "
            "Some column metadata may be missing. Check catalog.json for details.",
            file=sys.stderr,
        )
    return metadata


@dataclass(frozen=True)
class Project:
    manifest: Path
    catalog: Path | None

    @classmethod
    def read(cls, target: Path) -> "Project":
        manifest = target / "manifest.json"
        if not manifest.exists():
            manifest = target / "metadata.json"
        if not manifest.is_file():
            raise ValueError(
                f"No manifest.json or metadata.json in {target}. "
                "Run 'dbtv docs generate' or set --target-path to a directory with dbt JSON files."
            )
        info = _metadata(manifest, "manifest")
        catalog = target / "catalog.json"
        if catalog.exists():
            try:
                details = _metadata(catalog, "catalog")
            except (OSError, InvalidArtifact) as exc:
                print(f"dbtv: warning: {exc} Using the manifest only.", file=sys.stderr)
            else:
                if (
                    info.get("invocation_id")
                    and details.get("invocation_id")
                    and info["invocation_id"] != details["invocation_id"]
                ):
                    print(
                        "dbtv: warning: catalog.json comes from a different dbt run. "
                        "Verify the column metadata before publishing.",
                        file=sys.stderr,
                    )
                return cls(manifest, catalog)
        return cls(manifest, None)


def apply(target: Path, output: Path | None = None) -> None:
    project = Project.read(target)
    directory = output if output is not None else target
    export = directory.resolve() != target.resolve()
    if export and project.catalog is None and (directory / "catalog.json").exists():
        raise ValueError(
            f"{directory} contains a catalog.json with no valid source catalog. "
            "Choose a clean --output-dir to avoid mixing projects."
        )

    # Prepare the files on the destination filesystem. Replace index.html last
    # so a failed copy cannot truncate an existing viewer.
    html = viewer()
    directory.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".dbtv-", dir=directory) as staging:
        stage = Path(staging)
        if export:
            shutil.copy2(project.manifest, stage / "manifest.json")
            if project.catalog:
                shutil.copy2(project.catalog, stage / "catalog.json")
        (stage / "index.html").write_bytes(html)
        for name in ("manifest.json", "catalog.json", "index.html"):
            if (stage / name).exists():
                (stage / name).replace(directory / name)

    print(f"dbtv: wrote {directory / 'index.html'}")
