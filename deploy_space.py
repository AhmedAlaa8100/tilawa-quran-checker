"""Create or update the Hugging Face Docker Space that hosts the site (free CPU hardware).

    $env:HF_TOKEN = "<write token>"           # in your own terminal; never commit it
    python deploy_space.py --space m-shalll/tilawa

Uploads the Dockerfile and what the image needs (Python modules, web sources, Quran text, example clips) with
space/README.md as the Space's README. The Space then builds the image itself. Secrets are added by hand in the
Space settings, never from here:
    HF_TOKEN        read token with access to the Paper 3 checkpoint repo (needed for the Paper 3 model)
    OPENAI_API_KEY or GEMINI_API_KEY   optional, turns on the AI explanation
"""
import argparse
import os
import shutil
import tempfile
from pathlib import Path

from huggingface_hub import HfApi

ROOT = Path(__file__).parent
FILES = ["Dockerfile", "requirements.txt", ".dockerignore", "server.py", "engines.py", "asr.py", "audio_utils.py",
         "text_utils.py", "llm_feedback.py", "quran.py"]
FOLDERS = ["paper3", "assets", "examples", "web"]
SKIP = shutil.ignore_patterns("node_modules", "dist", "__pycache__", "*.pyc")


def stage(folder):
    for f in FILES:
        shutil.copy(ROOT / f, folder / f)
    for d in FOLDERS:
        shutil.copytree(ROOT / d, folder / d, ignore=SKIP)
    shutil.copy(ROOT / "space" / "README.md", folder / "README.md")


def main(a):
    if not os.environ.get("HF_TOKEN"):
        raise SystemExit("set HF_TOKEN to a Hugging Face write token first")
    api = HfApi()
    api.create_repo(a.space, repo_type="space", space_sdk="docker", exist_ok=True, private=a.private)
    with tempfile.TemporaryDirectory() as tmp:
        stage(Path(tmp))
        api.upload_folder(folder_path=tmp, repo_id=a.space, repo_type="space", commit_message=a.message,
                          delete_patterns=["*.py", "web/**", "paper3/**"])
    api.add_space_variable(a.space, "ENABLED_MODELS", a.models)
    api.add_space_variable(a.space, "PRELOAD", a.preload)
    print(f"https://huggingface.co/spaces/{a.space}")
    print("Add the HF_TOKEN secret (and optionally OPENAI_API_KEY or GEMINI_API_KEY) in the Space settings.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--space", required=True, help="owner/name of the Space")
    p.add_argument("--models", default="p2-small,p2-turbo,p3-arabestrq", help="ENABLED_MODELS for the Space")
    p.add_argument("--preload", default="p2-small", help="models loaded at startup")
    p.add_argument("--private", action="store_true")
    p.add_argument("--message", default="Deploy Tilawa")
    main(p.parse_args())
