#!/usr/bin/env python3
"""Generate an image through the project's OpenAI-compatible image gateway."""

from __future__ import annotations

import argparse
import base64
from contextlib import ExitStack
from io import BytesIO
import os
from pathlib import Path
import sys
from urllib.request import Request, urlopen

DEFAULT_BASE_URL = "https://codeauv.com/v1"
DEFAULT_MODEL = "gpt-image-2"


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def _read_env_value(path: Path, name: str) -> str | None:
    if not path.exists():
        return None
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        if key.strip() != name:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        return value
    return None


def _api_key() -> str:
    key = os.environ.get("IMAGE_GEN_KEY") or _read_env_value(_repo_root() / ".env", "IMAGE-GEN-KEY")
    if not key:
        raise RuntimeError("IMAGE-GEN-KEY is missing from the project .env file.")
    return key


def _read_prompt(args: argparse.Namespace) -> str:
    if bool(args.prompt) == bool(args.prompt_file):
        raise RuntimeError("Provide exactly one of --prompt or --prompt-file.")
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip() if args.prompt_file else args.prompt.strip()
    if not prompt:
        raise RuntimeError("Prompt is empty.")
    return prompt


def _write_image(item: object, output: Path) -> str:
    image_b64 = getattr(item, "b64_json", None)
    image_url = getattr(item, "url", None)
    if image_b64:
        image_bytes = base64.b64decode(image_b64)
        source = "b64_json"
    elif image_url:
        request = Request(image_url, headers={"User-Agent": "project-imagegen/1.0"})
        with urlopen(request, timeout=240) as response:
            image_bytes = response.read()
        source = "url"
    else:
        raise RuntimeError("Image response contained neither b64_json nor url.")
    if not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        from PIL import Image, UnidentifiedImageError

        try:
            with Image.open(BytesIO(image_bytes)) as image:
                image.load()
                if image.format not in {"JPEG", "WEBP"}:
                    raise RuntimeError(f"Unsupported image response format: {image.format}")
                source += f"/{image.format.lower()}->png"
                converted = BytesIO()
                image.convert("RGBA" if "A" in image.getbands() else "RGB").save(converted, format="PNG")
                image_bytes = converted.getvalue()
        except UnidentifiedImageError as exc:
            raise RuntimeError("Image response was not a valid PNG, JPEG, or WebP image.") from exc
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(image_bytes)
    return source


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prompt")
    parser.add_argument("--prompt-file")
    parser.add_argument("--image", type=Path, action="append", help="Input/reference image; repeat for multiple images. Uses /images/edits.")
    parser.add_argument("--mask", type=Path, help="Optional PNG edit mask for the first input image; transparent pixels are edited.")
    parser.add_argument("--out", default="output/imagegen/output.png")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--size", default="1024x1024")
    parser.add_argument("--quality", choices=("low", "medium", "high", "auto"), default="medium")
    parser.add_argument("--base-url", default=os.environ.get("IMAGE_GEN_BASE_URL", DEFAULT_BASE_URL))
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--list-models", action="store_true")
    args = parser.parse_args()

    try:
        from openai import OpenAI
    except ImportError as exc:
        raise RuntimeError("The openai Python package is required.") from exc

    client = OpenAI(api_key=_api_key(), base_url=args.base_url.rstrip("/"))
    if args.list_models:
        for model in client.models.list().data:
            print(model.id)
        return 0

    output = Path(args.out)
    if output.exists() and not args.force:
        raise RuntimeError(f"Output already exists: {output} (use --force to replace it).")
    request_args = dict(
        model=args.model,
        prompt=_read_prompt(args),
        size=args.size,
        quality=args.quality,
        n=1,
    )
    if args.mask and not args.image:
        raise RuntimeError("--mask requires --image.")
    if args.image:
        from PIL import Image

        for path in args.image:
            with Image.open(path) as image:
                image.verify()
        if args.mask:
            with Image.open(args.image[0]) as image, Image.open(args.mask) as mask:
                if mask.format != "PNG" or "A" not in mask.getbands() or image.size != mask.size:
                    raise RuntimeError("Edit mask must be a PNG with alpha and match the first image dimensions.")
        with ExitStack() as stack:
            images = [stack.enter_context(path.open("rb")) for path in args.image]
            if args.mask:
                request_args["mask"] = stack.enter_context(args.mask.open("rb"))
            result = client.images.edit(image=images[0] if len(images) == 1 else images, **request_args)
    else:
        result = client.images.generate(**request_args)
    source = _write_image(result.data[0], output)
    print(f"Wrote {output} ({output.stat().st_size} bytes, source={source})")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
