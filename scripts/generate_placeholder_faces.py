"""Generate 6 placeholder zombie face PNGs (512x512) into public/faces/.
Replace any faceN.png / faceN.jpg with your own image - the game loads them automatically.
Requires Pillow: pip install pillow
"""
import math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "faces"
OUT.mkdir(parents=True, exist_ok=True)

VARIANTS = [
    dict(skin=(168, 176, 138), dark=(96, 104, 78), iris=(210, 190, 60),  hair="messy",  mouth="open", scar="cut",   seed=11),
    dict(skin=(150, 148, 122), dark=(82, 84, 66),  iris=(190, 40, 30),   hair="bald",   mouth="teeth", scar="stitch", seed=22),
    dict(skin=(178, 158, 128), dark=(108, 92, 70), iris=(220, 220, 210), hair="grey",   mouth="grin", scar="bite",   seed=33),
    dict(skin=(132, 142, 150), dark=(66, 76, 84),  iris=(70, 200, 160),  hair="messy",  mouth="open", scar="cut",    seed=44),
    dict(skin=(186, 170, 150), dark=(120, 104, 88),iris=(240, 140, 30),  hair="bald",   mouth="teeth", scar="stitch", seed=55),
    dict(skin=(146, 130, 116), dark=(80, 68, 54),  iris=(160, 60, 200),  hair="grey",   mouth="grin", scar="bite",   seed=66),
]

def lerp(a, b, t): return tuple(int(a[i] + (b[i]-a[i])*t) for i in range(3))

def smudge(d, cx, cy, r, col, alpha=60):
    d.ellipse([cx-r, cy-r*0.7, cx+r, cy+r*0.7], fill=col + (alpha,))

def make_face(v, idx):
    rnd = random.Random(v["seed"])
    S = 512
    img = Image.new("RGB", (S, S), v["skin"])
    d = ImageDraw.Draw(img, "RGBA")
    # mottled skin blotches
    for _ in range(260):
        x, y = rnd.uniform(0, S), rnd.uniform(0, S)
        r = rnd.uniform(8, 46)
        c = lerp(v["skin"], v["dark"], rnd.uniform(0.15, 0.6))
        smudge(d, x, y, r, c, rnd.randint(18, 55))
    for _ in range(90):  # pale patches
        x, y = rnd.uniform(0, S), rnd.uniform(0, S)
        smudge(d, x, y, rnd.uniform(6, 26), lerp(v["skin"], (225, 225, 205), 0.5), rnd.randint(15, 40))
    # forehead wrinkles
    for i in range(3):
        y = 118 + i*22 + rnd.uniform(-3, 3)
        d.line([(120, y), (250, y+rnd.uniform(-5, 5)), (392, y+rnd.uniform(-4, 4))], fill=v["dark"]+(140,), width=5)
    # blood drip from hairline
    bx = rnd.choice([150, 350])
    d.line([(bx, 60), (bx+rnd.uniform(-8, 8), 175)], fill=(120, 16, 14, 180), width=9)
    d.ellipse([bx-11, 168, bx+11, 192], fill=(120, 16, 14, 190))
    # eye sockets (sunken dark)
    for cx in (172, 340):
        d.ellipse([cx-72, 176, cx+72, 252], fill=v["dark"]+(170,))
        d.ellipse([cx-58, 186, cx+58, 244], fill=(28, 26, 22, 110))
    # eyebrows - angry, uneven
    d.polygon([(102, 188), (238, 206), (236, 224), (108, 210)], fill=(30, 24, 18, 235))
    d.polygon([(274, 206), (410, 184), (404, 208), (276, 224)], fill=(30, 24, 18, 235))
    # eyes - deranged offset pupils
    for cx, off in ((172, rnd.uniform(-14, 14)), (340, rnd.uniform(-16, 10))):
        ey = 214
        d.ellipse([cx-44, ey-26, cx+44, ey+26], fill=(228, 222, 198, 255))
        # bloodshot veins
        for _ in range(5):
            a = rnd.uniform(0, math.tau)
            x1, y1 = cx, ey
            x2, y2 = cx+math.cos(a)*rnd.uniform(24, 42), ey+math.sin(a)*rnd.uniform(12, 22)
            d.line([(x1, y1), (x2, y2)], fill=(170, 30, 26, 160), width=3)
        d.ellipse([cx-21+off, ey-20, cx+21+off, ey+20], fill=v["iris"]+(255,))
        d.ellipse([cx-8+off, ey-12, cx+8+off, ey+12], fill=(10, 8, 8, 255))
        d.ellipse([cx-3+off, ey-9, cx+1+off, ey-5], fill=(255, 255, 255, 220))
        # milky cataract film
        d.ellipse([cx-40, ey-22, cx+10, ey+22], fill=(210, 210, 190, 55))
    # dark circles under eyes
    for cx in (172, 340):
        d.arc([cx-52, 238, cx+52, 282], start=15, end=165, fill=v["dark"]+(150,), width=7)
    # nose
    d.polygon([(256, 248), (232, 320), (252, 330)], fill=lerp(v["skin"], v["dark"], 0.45)+(200,))
    d.polygon([(256, 248), (280, 320), (260, 330)], fill=lerp(v["skin"], v["dark"], 0.7)+(200,))
    d.ellipse([226, 316, 248, 334], fill=(20, 16, 14, 230))
    d.ellipse([264, 316, 286, 334], fill=(20, 16, 14, 230))
    d.line([(228, 328), (256, 338), (284, 328)], fill=v["dark"]+(160,), width=5)
    # cheek wounds / scars
    if v["scar"] == "cut":
        x, y = 118, 300
        d.line([(x, y), (x+64, y+86)], fill=(140, 22, 18, 220), width=8)
        d.line([(x+8, y+6), (x+58, y+78)], fill=(215, 205, 185, 200), width=4)
        for t in (0.25, 0.5, 0.75):
            sx, sy = x+64*t, y+86*t
            d.line([(sx-12, sy-4), (sx+12, sy+4)], fill=(215, 205, 185, 200), width=4)
    elif v["scar"] == "stitch":
        x, y = 384, 300
        d.line([(x, y), (x-46, y+110)], fill=(120, 18, 16, 210), width=7)
        for i in range(6):
            t = i/5; sx, sy = x-46*t, y+110*t
            d.line([(sx-14, sy), (sx+14, sy+6)], fill=(220, 212, 195, 220), width=5)
    else:  # bite - torn cheek
        d.ellipse([366, 306, 442, 384], fill=(96, 14, 12, 235))
        d.ellipse([384, 324, 424, 366], fill=(40, 8, 8, 255))
        for ang in range(0, 360, 45):
            a = math.radians(ang)
            d.line([(404+math.cos(a)*34, 345+math.sin(a)*34), (404+math.cos(a)*52, 345+math.sin(a)*52)], fill=(150, 30, 24, 220), width=6)
    # mouth variants
    my = 402
    if v["mouth"] == "open":
        d.ellipse([176, my-34, 336, my+52], fill=(24, 6, 8, 255))
        d.ellipse([196, my+16, 316, my+48], fill=(96, 24, 28, 255))  # tongue
        for i in range(7):  # top teeth stubs
            tx = 192 + i*20
            d.polygon([(tx, my-30), (tx+15, my-30), (tx+7, my-30+rnd.uniform(12, 24))], fill=(205, 196, 168, 255))
    elif v["mouth"] == "teeth":
        d.ellipse([184, my-22, 328, my+30], fill=(20, 6, 8, 255))
        for i in range(8):
            tx = 196 + i*17
            d.rectangle([tx, my-20, tx+13, my-20+rnd.uniform(10, 20)], fill=(212, 202, 172, 255))
            d.rectangle([tx+4, my+8, tx+17, my+8+rnd.uniform(8, 16)], fill=(198, 188, 160, 255))
        d.line([(184, my+2), (328, my+2)], fill=(30, 10, 12, 255), width=5)
    else:  # grin - too many teeth, stretched
        d.arc([168, my-46, 344, my+58], start=15, end=165, fill=(26, 8, 10, 255), width=26)
        for i in range(9):
            tx = 192 + i*16
            d.rectangle([tx, my-6, tx+11, my+18], fill=(216, 208, 182, 255))
        d.line([(172, my+4), (340, my+4)], fill=(26, 8, 10, 180), width=4)
    # chin grime + neck shadow at bottom
    for _ in range(40):
        smudge(d, rnd.uniform(150, 362), rnd.uniform(440, 500), rnd.uniform(8, 26), v["dark"], rnd.randint(30, 80))
    d.rectangle([0, 478, S, S], fill=v["dark"]+(90,))
    # hair
    if v["hair"] == "messy":
        for _ in range(46):
            x = rnd.uniform(30, 482)
            d.line([(x, 6), (x+rnd.uniform(-44, 44), rnd.uniform(40, 130))], fill=(24, 20, 16, 230), width=rnd.randint(5, 11))
        d.rectangle([0, 0, S, 22], fill=(24, 20, 16, 255))
    elif v["hair"] == "grey":
        for _ in range(34):
            x = rnd.uniform(40, 472)
            d.line([(x, 4), (x+rnd.uniform(-30, 30), rnd.uniform(30, 84))], fill=(168, 164, 156, 220), width=rnd.randint(4, 8))
        d.rectangle([0, 0, S, 16], fill=(120, 116, 108, 255))
    else:  # bald - shiny scalp + stubble fringe
        d.ellipse([150, 6, 360, 90], fill=lerp(v["skin"], (235, 235, 220), 0.35)+(70,))
        for _ in range(160):
            x = rnd.uniform(60, 452)
            d.point((x, rnd.uniform(18, 92)), fill=v["dark"]+(160,))
        d.line([(40, 66), (120, 44)], fill=v["dark"]+(120,), width=6)
        d.line([(392, 44), (472, 66)], fill=v["dark"]+(120,), width=6)
    # vignette darkening edges
    vig = Image.new("L", (S, S), 0)
    vd = ImageDraw.Draw(vig)
    vd.ellipse([-90, -90, S+90, S+90], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(70))
    black = Image.new("RGB", (S, S), (8, 8, 8))
    img = Image.composite(img, black, vig)
    # grain
    px = img.load()
    for _ in range(4000):
        x, y = rnd.randrange(S), rnd.randrange(S)
        r, g, b = px[x, y]; n = rnd.randint(-18, 18)
        px[x, y] = (max(0, min(255, r+n)), max(0, min(255, g+n)), max(0, min(255, b+n)))
    img.save(OUT / f"face{idx}.png")
    print("wrote", OUT / f"face{idx}.png")

for i, v in enumerate(VARIANTS, 1):
    make_face(v, i)
print("Done: replace any faceN.png (or add faceN.jpg) with your own photos.")
