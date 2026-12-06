# Builds the app logo files from assets/logo-src.png (the SLM logo):
#   assets/logo.png  - trimmed logo for the panel header (height 96)
#   assets/icon.png  - 512x512 square window icon
#   assets/icon.ico  - Windows exe icon (16..256)
# Run: python tools/make-logo.py
from PIL import Image
import os

root = os.path.join(os.path.dirname(__file__), '..', 'assets')
src = Image.open(os.path.join(root, 'logo-src.png')).convert('RGBA')
src = src.crop(src.getbbox())  # trim empty edges

h = 96
src.resize((round(src.width * h / src.height), h), Image.LANCZOS).save(os.path.join(root, 'logo.png'))

side = max(src.size)
pad = round(side * 0.06)
sq = Image.new('RGBA', (side + 2 * pad, side + 2 * pad), (0, 0, 0, 0))
sq.paste(src, ((sq.width - src.width) // 2, (sq.height - src.height) // 2), src)
sq.resize((512, 512), Image.LANCZOS).save(os.path.join(root, 'icon.png'))
sq.resize((256, 256), Image.LANCZOS).save(os.path.join(root, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('ok', src.size)
