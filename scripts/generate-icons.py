#!/usr/bin/env python3
"""Genereert de PWA- en Tauri-pictogrammen van OpenWrite zonder externe libraries.

De pictogrammen zijn een blauw rond vierkant met een witte 'O' en een klein turkooizen accent,
passend bij het merk in de app (zie src/components/TopBar.tsx en public/icons/icon.svg).
"""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)


def encode_png(width: int, height: int, pixels: list[tuple[int, int, int, int]]) -> bytes:
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(pixels[y * width + x])

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)

    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
        + chunk(b'sRGB', b'\x00')
        + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
        + chunk(b'IEND', b'')
    )


def rounded_rect_sdf(x: float, y: float, cx: float, cy: float, half: float, radius: float) -> float:
    dx = abs(x - cx) - (half - radius)
    dy = abs(y - cy) - (half - radius)
    outside = math.hypot(max(dx, 0.0), max(dy, 0.0))
    inside = min(max(dx, dy), 0.0)
    return outside + inside - radius


def dist_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    t = max(0.0, min(1.0, (wx * vx + wy * vy) / (vx * vx + vy * vy)))
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def blend(dst, src, alpha):
    if alpha <= 0:
        return dst
    if alpha >= 1:
        return src
    return tuple(int(round(src[i] * alpha + dst[i] * (1 - alpha))) for i in range(3))


def render(size: int, maskable: bool) -> bytes:
    """Render een vierkant pictogram. maskable=True vult het volledige vlak (veilige zone rondom)."""
    # Kleuren
    grad_a = (62, 108, 245)
    grad_b = (22, 48, 143)
    accent = (95, 224, 208)
    white = (255, 255, 255)
    pixels = []
    cx = size / 2.0
    inset = 0.0 if maskable else size * 0.05
    half = size / 2.0 - inset
    radius = size * (0.0 if maskable else 0.21)
    scale = 0.80 if maskable else 1.0

    # O-ring: ellips in genormaliseerde coordinaten, iets omlaag geplaatst voor het accent rechtsboven.
    ring_cx, ring_cy = cx, size * 0.53
    ring_rx, ring_ry = size * 0.205 * scale, size * 0.255 * scale
    stroke = size * 0.088 * scale

    for y in range(size):
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            if maskable:
                bg_alpha = 1.0
            else:
                sdf = rounded_rect_sdf(px, py, cx, cx, half, radius)
                bg_alpha = max(0.0, min(1.0, 0.5 - sdf))
            if bg_alpha <= 0:
                pixels.append((0, 0, 0, 0))
                continue
            # Diagonaal kleurverloop
            t = max(0.0, min(1.0, (px * 0.35 + py) / (size * 1.35)))
            rgb = tuple(int(round(grad_a[i] * (1 - t) + grad_b[i] * t)) for i in range(3))
            # Teken de O als ring: afstand tot de ellips benaderd via de genormaliseerde straal.
            nx = (px - ring_cx) / ring_rx
            ny = (py - ring_cy) / ring_ry
            norm = math.hypot(nx, ny)
            if norm > 1e-6:
                d = abs(norm - 1.0) * min(ring_rx, ring_ry)
                a = max(0.0, min(1.0, stroke / 2.0 - d + 0.5))
                if a > 0:
                    rgb = blend(rgb, white, a)
            # Accentstip rechtsboven (alleen niet-maskable, buiten de veilige zone bij maskable)
            if not maskable:
                dot_r = size * 0.085
                dot_cx, dot_cy = cx + size * 0.275, cx - size * 0.275
                dd = math.hypot(px - dot_cx, py - dot_cy) - dot_r
                da = max(0.0, min(1.0, 0.5 - dd))
                if da > 0:
                    rgb = blend(rgb, accent, da)
            pixels.append((rgb[0], rgb[1], rgb[2], int(round(bg_alpha * 255))))
    return encode_png(size, size, pixels)


def write(path: str, data: bytes):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh:
        fh.write(data)


def make_ico(png_bytes: bytes, size: int) -> bytes:
    """ICO-bestand met een PNG-afbeelding als enige afbeelding (ondersteund door Windows Vista+)."""
    header = struct.pack('<HHH', 0, 1, 1)
    dim = 0 if size >= 256 else size
    entry = struct.pack('<BBBBHHII', dim, dim, 0, 0, 1, 32, len(png_bytes), 6 + 16)
    return header + entry + png_bytes


def make_icns(png_bytes: bytes) -> bytes:
    """Minimaal ICNS-bestand met een ic07 (128x128 PNG) en ic09 (512x512 PNG) blok."""
    def block(kind: bytes, payload: bytes) -> bytes:
        return kind + struct.pack('>I', len(payload) + 8) + payload
    # Gebruik de 512-afbeelding voor ic09; voor ic07 is een 128px vereist, maar macOS accepteert ook grotere PNG's niet.
    # Daarom alleen ic09 (512x512) opnemen; moderne macOS gebruikt dit formaat voor de app-pictogrammen.
    body = block(b'ic09', png_bytes)
    return b'icns' + struct.pack('>I', len(body) + 8) + body


def main():
    icon_dir = os.path.join(ROOT, 'public', 'icons')
    tauri_icons = os.path.join(ROOT, 'src-tauri', 'icons')
    png192 = render(192, False)
    png512 = render(512, False)
    png_mask = render(512, True)
    write(os.path.join(icon_dir, 'icon-192.png'), png192)
    write(os.path.join(icon_dir, 'icon-512.png'), png512)
    write(os.path.join(icon_dir, 'icon-maskable-512.png'), png_mask)
    write(os.path.join(tauri_icons, '32x32.png'), render(32, False))
    write(os.path.join(tauri_icons, '128x128.png'), render(128, False))
    write(os.path.join(tauri_icons, '128x128@2x.png'), render(256, False))
    write(os.path.join(tauri_icons, 'icon.png'), png512)
    write(os.path.join(tauri_icons, 'icon.ico'), make_ico(png512, 512))
    write(os.path.join(tauri_icons, 'icon.icns'), make_icns(png512))
    print('Pictogrammen geschreven naar public/icons en src-tauri/icons')


if __name__ == '__main__':
    main()
