import compileall
import shutil
from pathlib import Path

from Cython.Build import cythonize
from setuptools import Extension, setup


def main() -> None:
    service_targets = [
        str(p.as_posix())
        for p in Path("app/services").glob("*.py")
        if p.name != "__init__.py"
    ]

    if service_targets:
        extensions = [
            Extension(p[:-3].replace("/", "."), [p])
            for p in service_targets
        ]
        setup(
            ext_modules=cythonize(
                extensions,
                compiler_directives={
                    "language_level": "3",
                    "binding": True,
                    "annotation_typing": False,
                },
                quiet=True,
            ),
            script_args=["build_ext", "--inplace"],
        )

    for target in service_targets:
        Path(target).unlink(missing_ok=True)
        Path(target[:-3] + ".c").unlink(missing_ok=True)

    for cache_dir in Path("app").rglob("__pycache__"):
        shutil.rmtree(cache_dir, ignore_errors=True)

    compileall.compile_dir("app", force=True, quiet=1, legacy=True)

    keep_names = {"main.py", "__init__.py"}
    for py_file in Path("app").rglob("*.py"):
        if py_file.name not in keep_names:
            pyc_sibling = py_file.with_suffix(".pyc")
            if pyc_sibling.exists():
                py_file.unlink()

    for cache_dir in Path("app").rglob("__pycache__"):
        shutil.rmtree(cache_dir, ignore_errors=True)

    shutil.rmtree("build", ignore_errors=True)


if __name__ == "__main__":
    main()