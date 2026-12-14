"""Compare the public game to a verified main snapshot. This never deploys."""
import subprocess
import sys

from build import ROOT, build


URL = "https://tokyo-walk.idanhacm.chatgpt.site/"
END = b"</body></html>"


def matches(snapshot, served):
    if served == snapshot:
        return True
    # The host can append its own script immediately before the closing body.
    # Compare every byte of the game, including the HTML, assets and scripts.
    if not snapshot.endswith(END) or not served.endswith(END):
        return False
    game = snapshot[:-len(END)]
    if not served.startswith(game):
        return False
    extra = served[len(game):-len(END)]
    return (extra.startswith(b"<script>") and extra.endswith(b"</script>")
            and extra.count(b"</script>") == 1
            and b"/cdn-cgi/challenge-platform/" in extra)


def main():
    path = ROOT / "index.html"
    snapshot = path.read_bytes() if path.is_file() else None
    if snapshot is None or snapshot != build("taito").encode("utf-8"):
        print("Local snapshot is missing or stale. Check main before publishing.", file=sys.stderr)
        return 2
    try:
        served = subprocess.check_output([
            "curl", "--fail", "--silent", "--show-error", "--compressed",
            "--max-time", "45", "--retry", "1", "-H", "Cache-Control: no-cache", URL,
        ])
    except (OSError, subprocess.CalledProcessError) as exc:
        print(f"Could not verify {URL} ({exc})", file=sys.stderr)
        return 2
    if matches(snapshot, served):
        print(f"Live game matches the offline snapshot at {URL}")
        return 0
    if b'<script type="importmap">' not in served or b'Tokyo Walk' not in served:
        print("Unexpected response. Check the site before publishing.", file=sys.stderr)
        return 2
    print("Live game differs from the offline snapshot. Check release history.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
