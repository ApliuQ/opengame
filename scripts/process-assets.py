"""把 AI 生成的原始图片（透明 PNG / 背景图）裁边、缩放、压缩后放入 games/<id>/assets。
用法: python scripts/process-assets.py <原始图片目录根>
原始图片由 gpt-image 系列模型生成（提示词见 docs/美术资源说明.md），不随仓库提交。"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.tmp', 'raw')
# 游戏 id -> (原始子目录, {文件名前缀: 最大边长})
MAP = {
    'meow-merge': ('merge', {'m': 220, 'cat': 300}),
    'panda-tiles': ('tiles', {'t': 132, 'panda': 300}),
    'fox-survivor': ('survivor', {'hero': 160, 'slime': 120, 'bat': 120, 'skull': 130, 'boss': 260, 'chest': 120}),
    'parking-jam': ('parking', {'car': 200, 'bus': 300}),
    'penguin-jump': ('jump', {'penguin': 200}),
}

def trim(im):
    a = im.getchannel('A')
    box = a.point(lambda v: 255 if v > 12 else 0).getbbox()
    return im.crop(box) if box else im

def sprite(src, dst, size):
    im = Image.open(src).convert('RGBA')
    im = trim(im)
    im.thumbnail((size, size), Image.LANCZOS)
    im = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    im.save(dst, optimize=True)

def background(src, dst):
    im = Image.open(src).convert('RGB')
    w = 720
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(dst, quality=80, optimize=True, progressive=False)

for gid, (sub, sizes) in MAP.items():
    sdir = os.path.join(RAW, sub)
    if not os.path.isdir(sdir):
        continue
    out = os.path.join(ROOT, 'games', gid, 'assets')
    os.makedirs(out, exist_ok=True)
    for fn in sorted(os.listdir(sdir)):
        if not fn.endswith('.png'):
            continue
        name = fn[:-4]
        src = os.path.join(sdir, fn)
        if name == 'bg':
            background(src, os.path.join(out, 'bg.jpg'))
        else:
            size = next((v for k, v in sizes.items() if name.startswith(k)), 200)
            sprite(src, os.path.join(out, fn), size)
    tot = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(gid, len(os.listdir(out)), 'files', round(tot / 1024), 'KB')
