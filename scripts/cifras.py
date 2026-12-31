"""Shortcut for the AI and for the terminal: the tool lives in resources/python/procesos."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parents[1] / "resources" / "python" / "procesos" / "cifras.py"), run_name="__main__")
