# Map pin resume

With "Guide me there on foot" ticked, tapping a street on the map drops a pin.
The pin is now saved in the ward's local save as `"pin": [east, south]`,
rounded to 1 cm, next to the existing `guide` stop index (`-1` for a pin). A
reload restores the pin, its compass mark and its distance without moving the
player. Saves with a stop guide, or with no guide, load as before.

A pin is restored only if it is two finite numbers inside the ward, on a spot
the player could stand on. Otherwise it is dropped and the saved viewpoint still
loads. Arriving, unticking guidance or pressing R clears the pin, and it stays
cleared after the next save. A spot link start ignores the saved pin. The pin
never appears in copied links, is never sent to the relay, and keeps no trail.

```
python3 tools/build.py taito -o preview.html
node tests/pin-resume/pin.cjs preview.html    # about 7 minutes in software rendering
node tests/pin-resume/pin.cjs preview.html --only=desktop,touch    # one or more of desktop, saves, blocked, touch
```

The test covers the following:

- **Saving the pin.** It drops the pin from Nakamise, about 55% across and 46%
  down the map, and checks both the 5-second periodic save and the page-hide
  save.
- **Reload.** After a reload the street label must be unchanged, the player
  must not move, and the pin error is reported in metres.
- **Clearing.** A spot link start must ignore the saved pin. R, unticking
  guidance and arrival must each remove the pin from the save.
- **Bad pins.** Four bad saved pins, one for each rule (text, infinite,
  outside the ward, inside a building), must be rejected.
- **Older saves and blocked storage.** Older saves must still load, and walking
  must work with storage blocked.
- **Touch.** A touch pass on an emulated iPhone 13 repeats the pin and reload.

On 15 December 2026 the label "Map pin · 740 m" was unchanged after reload. The
player moved 0.000 m and the pin error was 0.000 m. A save with a pin grows from
68 to 103 bytes.
