"""The Miltiadis logo and every application icon, from one drawing: a map sheet folded into an M.

Writes, beside this file:
  mark.svg         the mark in full, 64 px and larger
  mark-small.svg   the mark on a 24 px grid without the route, for the top bar and other small places
  mark-mono.svg    one ink (currentColor), for print and engraving
  app-icon.svg     the mark on its dark tile, the source of the icons of 64 px and larger
  logo-on-dark.svg, logo-on-light.svg   the mark with the name; the letters are outlines
  logo-greek-on-dark.svg, logo-greek-on-light.svg   the same with the Greek name under it
and into packages/app/build/, which electron-builder reads:
  icon.ico         Windows: program, shortcut, installer and uninstaller
  icons/<n>x<n>.png  Linux: AppImage and Debian package

Below 64 px each icon is its own drawing on whole pixels (`fitted`): the folds stay sharp, and the
route is left out under 32 px, where it would only blur.

The letters are Inter, the interface font (SIL Open Font License 1.1, which allows this use).

Usage: python3 docs/design/logo/build.py [--letters | --check]
--check writes nothing and fails when an .svg or the list of icon sizes is not current. The pictures
themselves are not compared: another browser version may smooth an edge differently.
Needs Playwright with Chromium for the pictures (NODE_PATH=$(npm root -g)), and pdftocairo (Poppler)
only with `--letters`, which first draws the names again into letters.json.
"""
import json, os, re, struct, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..", "..")
BUILD = os.path.join(ROOT, "packages", "app", "build")
FONT = os.path.join(ROOT, "packages/app/src/renderer/app/styles/fonts/InterVariable.woff2")
LETTERS = os.path.join(HERE, "letters.json")
sys.path.insert(0, os.path.join(HERE, "..", "design-system"))
from tokens import C  # noqa: E402

COLOR = {row[0]: row[1] for row in C}
LIGHT, INK, PAPER_INK = COLOR["accent"], COLOR["ink"], COLOR["paper-ink"]
# The logo's own colours, not interface tokens: the shaded folds, the cut of the route and the tile.
SHADE, CUT, TILE_TOP, TILE_FOOT = "#b9821f", "#1a222c", "#1d2630", "#0f151b"

SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256, 512]
WINDOWS = [16, 20, 24, 32, 40, 48, 64, 128, 256]
# Size: panel width, fold depth, sheet height, top of a high fold, route (stroke, point) or none.
FITTED = {
    16: (3, 2, 8, 3, None),
    20: (4, 3, 9, 4, None),
    24: (5, 4, 11, 4.5, None),
    32: (6, 5, 14, 6.5, (2, 2.2)),
    40: (8, 6, 18, 8, (2.4, 2.8)),
    48: (9, 7, 21, 10, (2.6, 3.2)),
}


def num(v):
    return f"{v:.3f}".rstrip("0").rstrip(".")


def panels(x, y, w, fold, h, light=LIGHT, shade=SHADE, extra=""):
    """The four panels of the sheet, `y` being the top of a high fold. Neighbours overlap a hair, so no
    ground shows through the fold."""
    out = []
    for i in range(4):
        left, right = (y + fold, y) if i % 2 == 0 else (y, y + fold)
        a, b = x + i * w, x + (i + 1) * w
        pts = [(a, left), (b, right), (b, right + h), (a, left + h)]
        fill = f'fill="{light}"' if i % 2 == 0 else f'fill="{shade}"{extra}'
        out.append('<path d="M' + "L".join(f"{num(p)} {num(q)}" for p, q in pts) + f'Z" {fill}/>')
    return "".join(out)


def route(x, y, w, fold, h, stroke, point, ink=CUT):
    """The route: it follows the folds from the first panel to a point on the last."""
    at = lambda i, up: (x + i * w, y + (fold if i % 2 == 0 else 0) + h * up)  # noqa: E731
    pts = [(x + 0.42 * w, y + fold * 0.58 + h * 0.74), at(1, 0.63), at(2, 0.576), (x + 3.1 * w, y + fold * 0.1 + h * 0.4)]
    line = "L".join(f"{num(p)} {num(q)}" for p, q in pts)
    cx, cy = pts[-1]
    return (
        f'<path d="M{line}" fill="none" stroke="{ink}" stroke-width="{num(stroke)}" stroke-linejoin="round" stroke-linecap="round"/>'
        f'<circle cx="{num(cx)}" cy="{num(cy)}" r="{num(point)}" fill="{ink}"/>'
    )


FULL = (192, 268, 160, 120, 368)
FULL_ROUTE = (*FULL, 36, 46)


def svg(box, inner, attrs=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}"{attrs}>{inner}</svg>\n'


def tile(size, inner, inset, radius, rim):
    side = size - 2 * inset
    return svg(
        f"0 0 {size} {size}",
        f'<defs><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{TILE_TOP}"/><stop offset="1" stop-color="{TILE_FOOT}"/></linearGradient></defs>'
        f'<rect x="{inset}" y="{inset}" width="{side}" height="{side}" rx="{num(radius)}" fill="url(#tile)"/>'
        f'<rect x="{num(inset + rim / 2)}" y="{num(inset + rim / 2)}" width="{num(side - rim)}" height="{num(side - rim)}" rx="{num(radius - rim / 2)}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="{num(rim)}"/>'
        + inner,
    )


def app_icon():
    return tile(1024, panels(*FULL) + route(*FULL_ROUTE), 32, 212, 16)


def fitted(size):
    w, fold, h, top, way = FITTED[size]
    at = ((size - 4 * w) / 2, top, w, fold, h)
    return tile(size, panels(*at) + (route(*at, *way) if way else ""), 0, size * 0.2, 1 if size >= 32 else 0.75)


def mark():
    return svg("172 148 680 680", panels(*FULL) + route(*FULL_ROUTE))


def mark_small():
    return svg("0 0 24 24", panels(2, 3.75, 5, 4, 12.5), ' width="24" height="24"')


def mark_mono():
    """One ink: gaps stand for the folds, and the route is cut out."""
    x, y, w, fold, h = FULL
    gaps = "".join(f'<path d="M{x + i * w} 0V1024" stroke="#000" stroke-width="14"/>' for i in (1, 2, 3))
    cut = route(*FULL_ROUTE, ink="#000")
    return svg(
        "172 148 680 680",
        f'<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path d="M0 0H1024V1024H0Z" fill="#fff"/>{gaps}{cut}</mask>'
        f'<g mask="url(#cut)">{panels(*FULL, light="currentColor", shade="currentColor")}</g>',
    )


def letters(text, weight, spacing):
    """The outlines of `text` in Inter at 75 units to the em, the origin on the baseline, from the browser's
    own layout: printed to PDF and read back by pdftocairo."""
    with tempfile.TemporaryDirectory() as tmp:
        page, pdf, out = (os.path.join(tmp, n) for n in ("n.html", "n.pdf", "n.svg"))
        with open(page, "w", encoding="utf-8") as f:
            f.write(
                f"<!doctype html><meta charset=utf-8><style>@font-face{{font-family:I;src:url('file://{os.path.abspath(FONT)}');font-weight:100 900}}"
                f"@page{{size:800px 200px;margin:0}}body{{margin:0}}p{{margin:0;position:absolute;left:0;top:0;font:{weight} 100px/200px I;letter-spacing:{spacing}em}}</style><p>{text}</p>"
            )
        browser(["pdf", page, pdf])
        subprocess.run(["pdftocairo", "-svg", pdf, out], check=True)
        with open(out, encoding="utf-8") as f:
            drawn = f.read()
    shapes = dict(re.findall(r'<g id="([^"]+)">\s*<path d="([^"]*)"', drawn))
    path, right = [], 0.0
    for name, x in re.findall(r'<use xlink:href="#([^"]+)" x="([^"]+)"', drawn):
        horizontal = True
        for part in shapes[name].split():
            if part.isalpha():
                if part not in "MLCZ":
                    raise ValueError(f"path command {part}")
                path.append(part)
                horizontal = True
                continue
            value = float(part) + (float(x) if horizontal else 0)
            right = max(right, value) if horizontal else right
            path.append(f"{value:.2f}".rstrip("0").rstrip("."))
            horizontal = not horizontal
    return {"d": " ".join(path), "width": round(right, 2)}


def browser(args):
    subprocess.run(["node", os.path.join(HERE, "render.cjs"), *args], check=True)


def logo(ink, greek):
    """The mark, 100 high, with the name beside it; `greek` adds the Greek name under it."""
    with open(LETTERS, encoding="utf-8") as f:
        names = json.load(f)
    lines = [("latin", 0.72, 46 if greek else 70, 1)]
    if greek:
        lines.append(("greek", 0.4, 80, 0.72))
    left = 112
    width = left + max(names[n]["width"] * k for n, k, _, _ in lines) + 2
    text = "".join(
        f'<path transform="translate({left} {y}) scale({k})" d="{names[n]["d"]}" fill="{ink}"{"" if o == 1 else f' fill-opacity="{o}"'}/>'
        for n, k, y, o in lines
    )
    k = 100 / 680
    return svg(
        f"0 0 {num(width)} 100",
        f'<title>Miltiadis</title><g transform="scale({k:.5f}) translate(-172 -148)">{panels(*FULL)}{route(*FULL_ROUTE)}</g>{text}',
    )


def ico(files):
    """An .ico of PNG pictures, which every Windows since Vista reads."""
    head = struct.pack("<HHH", 0, 1, len(files))
    at, body = 6 + 16 * len(files), b""
    for size, data in files:
        head += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), at + len(body))
        body += data
    return head + body


def sources():
    return {
        "mark.svg": mark(),
        "mark-small.svg": mark_small(),
        "mark-mono.svg": mark_mono(),
        "app-icon.svg": app_icon(),
        "logo-on-dark.svg": logo(INK, False),
        "logo-on-light.svg": logo(PAPER_INK, False),
        "logo-greek-on-dark.svg": logo(INK, True),
        "logo-greek-on-light.svg": logo(PAPER_INK, True),
    }


def check():
    problems = []
    for name, text in sources().items():
        path = os.path.join(HERE, name)
        if not os.path.exists(path) or open(path, encoding="utf-8").read() != text:
            problems.append(name)
    want = sorted(f"{n}x{n}.png" for n in SIZES)
    if sorted(os.listdir(os.path.join(BUILD, "icons"))) != want:
        problems.append("packages/app/build/icons")
    if problems:
        sys.exit("logo: not current, run python3 docs/design/logo/build.py: " + ", ".join(problems))
    print("logo: current")


def main():
    if "--letters" in sys.argv:
        names = {"latin": letters("Miltiadis", 650, -0.01), "greek": letters("Μιλτιάδης", 450, 0)}
        with open(LETTERS, "w", encoding="utf-8") as f:
            f.write(json.dumps(names, indent=1) + "\n")
    if "--check" in sys.argv:
        check()
        return
    for name, text in sources().items():
        with open(os.path.join(HERE, name), "w", encoding="utf-8") as f:
            f.write(text)
    icons = os.path.join(BUILD, "icons")
    os.makedirs(icons, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        jobs = []
        for n in SIZES:
            path = os.path.join(tmp, f"{n}.svg")
            with open(path, "w", encoding="utf-8") as f:
                f.write(fitted(n) if n in FITTED else app_icon())
            jobs += [path, str(n), os.path.join(icons, f"{n}x{n}.png")]
        browser(["png", *jobs])
    pictures = [(n, open(os.path.join(icons, f"{n}x{n}.png"), "rb").read()) for n in WINDOWS]
    with open(os.path.join(BUILD, "icon.ico"), "wb") as f:
        f.write(ico(pictures))
    print(f"logo: {len(sources())} drawings, {len(SIZES)} icon sizes and icon.ico written")


if __name__ == "__main__":
    main()
