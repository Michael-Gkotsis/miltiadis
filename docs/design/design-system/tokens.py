"""Loader of the token source for the design system and the mockup generator.

The values live in docs/design/tokens/tokens.json (Design Tokens Community Group format), which the
application reads too (`pnpm tools tokens`). Change a value there, never here. This module gives the
design generators the lists they use: C, SPACE, RADIUS, SIZE, SHADOW and TYPE, for the dark theme.
"""
import json, os

SOURCE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tokens", "tokens.json")
with open(SOURCE, encoding="utf-8") as _f:
    _DOC = json.load(_f)
_SEM = _DOC["semantic"]

def _value(v):
    """A token value with every {path.to.token} reference followed."""
    while isinstance(v, str) and v.startswith("{"):
        node = _DOC
        for part in v[1:-1].split("."):
            node = node[part]
        v = node["$value"]
    return v

def _entries(group):
    return [(n, t) for n, t in group.items() if not n.startswith("$")]

def _color(v):
    v = _value(v)
    alpha = v.get("alpha", 1)
    return v["hex"] + ("" if alpha == 1 else "%02x" % round(alpha * 255))

def _number(n):
    return str(int(n)) if n == int(n) else str(n)

def _px(v):
    return _number(_value(v)["value"]) + "px"

def _shadow(v):
    lengths = [_px(v[k]) for k in ("offsetX", "offsetY", "blur", "spread")]
    if lengths[3] == "0px":
        del lengths[3]
    return " ".join(["0" if n == "0px" else n for n in lengths] + [_color(v["color"])])

def _rows(group, css):
    return [(n, css(t["$value"]), t["$description"]) for n, t in _entries(group)]

def _stack(v):
    return ", ".join(f'"{n}"' if " " in n else n for n in _value(v))

def _style(name, token):
    v = token["$value"]
    size = _value(v["fontSize"])["value"]
    style = {"name": name, "fontSize": _px(v["fontSize"]), "lineHeight": _number(round(size * v["lineHeight"], 2)) + "px",
             "fontWeight": _value(v["fontWeight"])}
    spacing = _value(v["letterSpacing"])["value"]
    if spacing:
        style["letterSpacing"] = _number(round(spacing / size, 4)) + "em"  # the designs give it in em
    style["sample"] = token["$extensions"]["gr.miltiadis"]["sample"]
    style["usage"] = token["$description"]
    return style

_DARK = _SEM["themes"]["dark"]
C = _rows(_DARK["color"], _color)
SHADOW = _rows(_DARK["shadow"], _shadow)
SPACE = _rows(_SEM["space"], _px)
RADIUS = _rows(_SEM["radius"], _px)
SIZE = _rows(_SEM["size"], _px)

TYPE = {
 "fonts": [],
 "families": {n[len("font-"):]: _stack(t["$value"]) for n, t in _entries(_SEM["font"])},
 "groups": [
  {"name": group["$extensions"]["gr.miltiadis"]["label"],
   # every style of a group has one family: "{semantic.font.font-sans}" is "sans"
   "family": _entries(group)[0][1]["$value"]["fontFamily"][1:-1].rsplit("font-", 1)[1],
   "styles": [_style(n, t) for n, t in _entries(group)]}
  for _, group in _entries(_SEM["type"])
 ],
}

def tokens():
    return {
      "name": "Miltiadis", "version": 1,
      "color": {"themes": [{"id": "dark", "name": "Dark"}],
                "tokens": [{"name": n, "value": v, "usage": u} for n, v, u in C]},
      "type": TYPE,
      "spacing": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SPACE]},
      "radius": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in RADIUS]},
      "shadow": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SHADOW]},
      "size": {"note": _SEM["size"]["$description"], "tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SIZE]},
    }

def tokens_css():
    o = ["/* Miltiadis — generated from tokens.json */", ':root, [data-theme="dark"] {']
    o += [f"  --{n}: {v};" for n, v, _ in C]
    o += [f"  --{n}: {v};" for n, v, _ in SHADOW]
    o.append("}")
    o.append(":root {")
    o += [f"  --{n}: {v};" for n, v, _ in SPACE + RADIUS + SIZE]
    for k, v in TYPE["families"].items():
        o.append(f"  --font-{k}: {v};")
    o.append("}")
    for g in TYPE["groups"]:
        fam = g["family"]
        for s in g["styles"]:
            ls = f" letter-spacing: {s['letterSpacing']};" if "letterSpacing" in s else ""
            o.append(f".{s['name']} {{ font-family: var(--font-{fam}); font-size: {s['fontSize']}; line-height: {s['lineHeight']}; font-weight: {s['fontWeight']};{ls} }}")
    return "\n".join(o) + "\n"
