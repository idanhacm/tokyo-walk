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


def contributors():
    names = []
    for entry in sorted((ROOT / "credits").glob("*.json")):
        credit = json.loads(read(entry))
        if credit == {"anonymous": True}:
            names.append("Anonymous")
        elif (list(credit) == ["alias"] and isinstance(credit["alias"], str)
              and re.fullmatch(r"[\w -]{1,24}", credit["alias"]) and credit["alias"].strip()):
            names.append(credit["alias"].strip())
        else:
            raise ValueError(f"Invalid credit in {entry.name}")
    return names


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
    engine = ["src/engine.js", "src/city.js", "src/community.js"]
    local = [folder / "scene.js", folder / "landmarks.js"]
    local.extend(sorted((ROOT / folder / "layers").glob("*.js")))
    js = "\n".join(read(p) for p in engine + local + ["src/walk.js"])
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
const data={data};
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
