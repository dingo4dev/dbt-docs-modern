"""Command line interface for dbtv."""

import argparse
import os
import shutil
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

from .artifacts import apply
from .preview import serve


def parser() -> argparse.ArgumentParser:
    app = argparse.ArgumentParser(
        prog="dbtv",
        description="Explore a dbt catalog and column lineage.",
        epilog="Aliases: dbtv docs generate, dbtv docs serve",
        allow_abbrev=False,
    )
    app.add_argument("-V", "--version", action="version", version=f"dbtv {version('dbtv')}")
    commands = app.add_subparsers(dest="command", required=True)
    install = commands.add_parser(
        "apply",
        help="Replace index.html beside existing dbt artifacts.",
        description="Replace index.html without a backup. The source JSON files stay unchanged.",
        allow_abbrev=False,
    )
    install.add_argument(
        "--output-dir", type=Path, help="Export the viewer and its JSON to a separate directory."
    )
    generate = commands.add_parser(
        "generate",
        help="Run dbt docs generate, then replace the generated viewer.",
        description="Run your installed dbt docs generate, then replace index.html without a backup.",
        epilog="Additional arguments pass through to dbt. See 'dbt docs generate --help'.",
        allow_abbrev=False,
    )
    generate.add_argument(
        "--output-dir", type=Path, help="Site export path for dbt versions that support it."
    )
    preview = commands.add_parser(
        "serve",
        help="Preview the viewer with existing local dbt JSON.",
        description="Preview the viewer on localhost without modifying project files.",
        allow_abbrev=False,
    )
    preview.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1).")
    preview.add_argument("--port", type=int, default=8080, help="HTTP port (default: 8080).")
    preview.add_argument(
        "--no-open",
        "--no-browser",
        dest="browser",
        action="store_false",
        help="Do not open the browser automatically.",
    )
    for command in (install, generate, preview):
        command.add_argument("--project-dir", type=Path, help="dbt project directory.")
        command.add_argument(
            "--target-path",
            type=Path,
            help="Artifact directory, relative to the project (default: target).",
        )
    return app


def target_dir(args: argparse.Namespace) -> Path:
    project = args.project_dir or os.getenv("DBT_PROJECT_DIR")
    if project is None:
        cwd = Path.cwd()
        project = next((p for p in (cwd, *cwd.parents) if (p / "dbt_project.yml").is_file()), cwd)
    target = (
        args.target_path
        or os.getenv("DBT_DOCS_TARGET_PATH")
        or os.getenv("DBT_TARGET_PATH")
        or "target"
    )
    return Path(project) / target


def generate(target: Path, output: Path | None, flags: list[str]) -> int:
    executable = shutil.which("dbt")
    if not executable:
        raise ValueError(
            "dbt was not found on PATH. Activate your dbt environment, use 'uv run dbtv generate', "
            "or run 'dbtv apply' on existing artifacts."
        )
    manifest = target / "manifest.json"
    before = manifest.stat() if manifest.is_file() else None
    # Keep the original argument order and quoting. dbt owns flag parsing,
    # profile resolution, logging and the exit status of a failed generation.
    result = subprocess.run([executable, "docs", "generate", *flags], check=False)
    if result.returncode:
        return result.returncode if result.returncode > 0 else 128 - result.returncode

    reuse = "--no-compile" in flags or os.getenv("DBT_DOCS_NO_COMPILE", "").lower() in {
        "1",
        "true",
        "yes",
    }
    if not reuse:
        after = manifest.stat() if manifest.is_file() else None
        if not after or (
            before and before.st_mtime_ns == after.st_mtime_ns and before.st_size == after.st_size
        ):
            raise ValueError(
                f"dbt did not refresh {manifest}. Check --target-path and JSON output. "
                "Use 'dbtv apply --target-path DIR' to reuse existing files."
            )
    apply(target, output)
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["docs"]:
        argv = argv[1:]
    app = parser()
    if not argv:
        app.print_help()
        return 0
    args, extra = app.parse_known_args(argv)
    if extra and args.command != "generate":
        app.error(f"unrecognized arguments: {' '.join(extra)}")
    try:
        target = target_dir(args)
        if args.command == "generate":
            output = args.output_dir or os.getenv("DBT_DOCS_OUTPUT_DIR")
            return generate(target, Path(output) if output else None, argv[1:])
        if args.command == "apply":
            apply(target, args.output_dir)
        else:
            if not 0 <= args.port <= 65535:
                app.error("--port must be between 0 and 65535")
            serve(target, args.host, args.port, args.browser)
    except (OSError, ValueError) as exc:
        print(f"dbtv: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    return 0
