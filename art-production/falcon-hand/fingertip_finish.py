"""Apply the Stage 8 fingertip finish to the accepted Stage 6 character atlas.

Run with the accepted Balanced.glb and an output directory. The two PNGs can
also be packed into Falcon-contact.blend. UV coordinates below use image rows.
"""
import io
import json
import struct
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

BASE = "9914f053bd358a186e15f9347d675d58e6327ba2824becbefcbadfe1a8f7f70a"
# These five UV islands belong exclusively to the distal finger bones.
CHARTS = [(0, 144), (128, 144), (256, 144), (384, 144), (0, 96)]


def finish(color, response):
    y, x = np.mgrid[:48, :128]
    u = np.clip((x - 4) / 120, 0, 1)
    v = np.clip((y - 4) / 40, 0, 1)
    for index, (left, top) in enumerate(CHARTS):
        patch = color[top:top + 48, left:left + 128]
        rough = response[top:top + 48, left:left + 128, 1]
        # A brushed, warm gray reinforcement with a soft compressed centre.
        # Keep the underlying nap and vary its direction around the working face.
        grain = patch[:, :, 0].astype(float) - np.mean(patch[:, :, 0])
        crown = np.clip(1 - ((u - .49) / .5)**2 - ((v - .46) / .56)**2, 0, 1)
        thread = np.sin(2 * np.pi * (u * 13 + v * 5 + .32 * np.sin(5 * v + .3 * index)))
        edge = np.maximum(np.abs(u - .5) * 2, np.abs(v - .5) * 2)
        binding = np.clip((edge - .62) / .23, 0, 1)
        underturn = np.exp(-((edge - .75) / .09)**2)
        value = .55 * grain + 2.4 * thread + 5 * crown - 6 * underturn
        field = np.array([115., 119., 109.]) + value[:, :, None]
        field += binding[:, :, None] * np.array([-12., -8., -5.])
        patch[:] = np.uint8(np.clip(np.rint(field), 0, 255))
        rough[:] = np.uint8(np.rint(231 - 12 * crown + 2 * thread - 4 * binding))


def apply(source, target):
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != BASE:
        raise ValueError("Expected the accepted character textile source")
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    payload = raw[28 + length:]
    chunks = [payload[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
              for v in doc["bufferViews"]]
    maps = [next(im for im in doc["images"] if im["name"] == name)
            for name in ("field-textile-color", "field-textile-orm")]
    pixels = [np.array(Image.open(io.BytesIO(chunks[im["bufferView"]]))) for im in maps]
    assert all(p.shape == (512, 512, 3) for p in pixels)
    finish(*pixels)
    for im, p in zip(maps, pixels):
        dest = target / (im["name"] + ".png")
        Image.fromarray(p).save(dest)
        chunks[im["bufferView"]] = dest.read_bytes()
    binary = bytearray()
    for view, chunk in zip(doc["bufferViews"], chunks):
        binary.extend(bytes(-len(binary) % 4))
        view.update(byteOffset=len(binary), byteLength=len(chunk))
        binary.extend(chunk)
    doc["buffers"][0]["byteLength"] = len(binary)
    binary.extend(bytes(-len(binary) % 4))
    header = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    header += b" " * (-len(header) % 4)
    (target / "Balanced.glb").write_bytes(
        struct.pack("<4sIIII", b"glTF", 2, 28 + len(header) + len(binary), len(header), 0x4e4f534a)
        + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


if __name__ == "__main__":
    apply(Path(sys.argv[1]), Path(sys.argv[2]))
