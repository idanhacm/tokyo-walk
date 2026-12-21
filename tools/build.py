"""Build one ward as a portable offline game. No network or third-party packages."""
import argparse
from base64 import b64encode
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def uri(path, mime):
    data = b64encode((ROOT / path).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


ALIAS = re.compile(r"[\w -]{1,24}")


class CreditError(ValueError):
    """A credit file that does not state exactly one explicit choice."""


def _unique_keys(pairs):
    keys = [key for key, _ in pairs]
    if len(set(keys)) != len(keys):
        raise CreditError("repeats a field; keep exactly one choice")
    return dict(pairs)


def parse_credit(text):
    """Return the credit line for one file's text, or raise CreditError.

    A file must hold one JSON object with exactly one field: "anonymous" set to
    the literal true, or "alias" set to a valid alias. Messages never repeat the
    submitted value."""
    try:
        credit = json.loads(text, object_pairs_hook=_unique_keys)
    except CreditError:
        raise
    except ValueError:
        raise CreditError("is not valid JSON") from None
    if not isinstance(credit, dict):
        raise CreditError('must be a JSON object such as {"alias":"MoonlitPath"} or {"anonymous":true}')
    if len(credit) != 1:
        raise CreditError('must hold exactly one field, "alias" or "anonymous"')
    (field, value), = credit.items()
    if field == "anonymous":
        if value is not True:
            raise CreditError('sets "anonymous" to something other than true')
        return "Anonymous"
    if field == "alias":
        if not isinstance(value, str) or not ALIAS.fullmatch(value) or not value.strip():
            raise CreditError("has an alias that is not 1 to 24 letters, numbers, underscores, spaces or hyphens")
        return value.strip()
    raise CreditError('has a field other than "alias" or "anonymous"')


def contributors(folder=None):
    names = []
    for entry in sorted(Path(folder or ROOT / "credits").glob("*.json")):
        try:
            names.append(parse_credit(entry.read_text(encoding="utf-8")))
        except CreditError as error:
            raise CreditError(f"Credit file {entry.name} {error}") from None
        except UnicodeDecodeError:
            raise CreditError(f"Credit file {entry.name} is not UTF-8 text") from None
    return names


def map_source(data):
    """Encode decimetre survey rows as deltas with unsigned base-128 integers.
    Other map fields and wards using finer units keep their original JSON.
    """
    geo = json.loads(data)
    raw = bytearray()

    def put(n):
        if not isinstance(n, int) or not 0 <= n <= 0xffffffff:
            raise ValueError("Number outside the compact map format")
        while n >= 128:
            raw.append(128 | (n & 127))
            n >>= 7
        raw.append(n)

    def units(v):
        n = round(v * 10)
        if n / 10 != v:
            raise ValueError("Finer than a decimetre")
        return n

    try:
        for name, tags in (("roads", 5), ("rail", 1), ("buildings", 2)):
            rows = geo.pop(name)
            put(len(rows))
            start = [0, 0]
            for row in rows:
                tag, points = (0, row) if tags == 1 else (row[0], row[1:])
                if not 0 <= tag < tags or len(points) % 2:
                    return "", data
                put(len(points) // 2 * tags + tag)
                prev = start.copy()
                for i, v in enumerate(points):
                    n = units(v)
                    d = n - prev[i % 2]
                    put(d * 2 if d >= 0 else -2 * d - 1)
                    prev[i % 2] = n
                    if i < 2:
                        start[i] = n
        put(int("heights" in geo))
        if "heights" in geo:
            heights = geo.pop("heights")
            if len(heights) != len(rows):
                return "", data
            for measurement in heights:
                if measurement is None:
                    put(0)
                else:
                    height, floors = measurement
                    if height <= 0:
                        return "", data
                    put(units(height))
                    put(floors)
    except (KeyError, IndexError, ValueError, TypeError, OverflowError):
        return "", data

    encoded = b64encode(raw).decode("ascii")
    base = json.dumps(geo, separators=(",", ":"))
    decoder = read("src/unpack.js")
    expr = f"unpackWard({base},'{encoded}')"
    if len(decoder) + len(expr) >= len(data):
        return "", data
    return decoder, expr


def build(slug):
    catalog = json.loads(read("wards/catalog.json"))
    if slug not in catalog:
        raise ValueError("Choose a ward from wards/catalog.json")
    ward = catalog[slug]
    folder = Path("wards") / slug
    data = read(folder / "map.json")
    geometry = json.loads(data)
    if not geometry["roads"] or not geometry["border"] or "<" in data:
        raise ValueError("Expected a numeric ward map with a boundary and roads")
    unpack, map_expr = map_source(data)
    images = {p.stem: uri(p, "image/" + p.suffix[1:].replace("jpg", "jpeg"))
              for base in (ROOT / "textures", ROOT / folder / "textures")
              for p in sorted(base.glob("*")) if p.suffix in (".webp", ".jpg")}
    core = uri("vendor/three.core.min.js", "text/javascript")
    three = read("vendor/three.module.min.js").replace("./three.core.min.js", "three-core")
    lib = b64encode(three.encode()).decode()
    # Optional shared walks. These modules are inert until the player joins.
    protocol = uri("multiplayer/protocol.mjs", "text/javascript")
    walker = uri("multiplayer/walker.mjs", "text/javascript")
    client = (read("multiplayer/client/client.mjs").replace("'../protocol.mjs'", "'tokyo-protocol'")
              .replace("'../walker.mjs'", "'tokyo-walker'"))
    together = b64encode(client.encode()).decode()
    engine = ["src/engine.js", "src/post.js", "src/city.js", "src/community.js", "src/sky.js", "src/clouds.js"]
    local = [folder / "scene.js", folder / "landmarks.js"]
    local.extend(sorted((ROOT / folder / "layers").glob("*.js")))
    # Keep source line numbers and shader directives intact. Omit standalone
    # JS/GLSL prose in the offline bundle. Keep license notices and template
    # boundaries, including embedded expressions in shader literals.
    def trim_comment(line):
        body = line.lstrip()
        if (body.startswith("// ") and not any(token in line for token in ("`", "${", "}", "\\")) and
                not any(tag in body.lower() for tag in ("copyright", "license", "spdx", "@preserve"))):
            return ""
        return line

    # Keep line numbers for diagnostics. In plain scripts leading spaces
    # are insignificant. Retain the existing indentation of bundled
    # template strings (including shader patches) and continued strings.
    def compact(path):
        source = "\n".join(trim_comment(line) for line in read(path).split("\n"))
        if "`" not in source and "\\\n" not in source:
            return re.sub(r"^ +", "", source, flags=re.MULTILINE)

        def indent(line):
            spaces = len(line) - len(line.lstrip(" "))
            return "\t" * (spaces // 4) + line[spaces - spaces % 4:]
        return "\n".join(indent(line) for line in source.split("\n"))

    js = "\n".join(compact(p) for p in engine + local + ["src/walk.js"])
    shell = read("src/shell.html").replace("@@WARD@@",ward["name"]).replace("@@JP@@",ward["japanese"])
    survey = read(folder / "attribution.html") if (ROOT / folder / "attribution.html").exists() else ""
    shell = shell.replace("@@SURVEY@@", survey.strip())
    return shell + f'''
<!-- {read("LICENSE")}
{read("vendor/LICENSE")} -->
<script type="importmap">{{"imports":{{"three-core":"{core}","tokyo-protocol":"{protocol}","tokyo-walker":"{walker}"}}}}</script>
<script type="module">
import * as T from 'data:text/javascript;base64,{lib}';
import * as Together from 'data:text/javascript;base64,{together}';
const ward={json.dumps(ward)};
const credits={json.dumps(contributors())};
{unpack}const data={map_expr};
const images={json.dumps(images)};
{js}
</script></body></html>'''


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ward", nargs="?", default="taito")
    parser.add_argument("-o", "--output", type=Path)
    args = parser.parse_args()
    out = args.output or ROOT / ("index.html" if args.ward == "taito" else args.ward + ".html")
    out.write_text(build(args.ward), encoding="utf-8")
    print(f"Built {out.name} for {args.ward}")
