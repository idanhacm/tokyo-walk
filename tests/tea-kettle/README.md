# Tea stall kettle

The west Nakamise tea stall (bay 9, see `wards/taito/layers/tea-stall.js`) has
one inspectable object: the iron kettle on the tasting counter. The prompt
appears only inside the stall. You must stand on the open side of the counter,
within 2.2 m of the kettle, facing within about 35° of it. The note describes a
fictional tea service. It names no shop and offers nothing to buy.

```
python3 tools/build.py taito -o preview.html
node tests/tea-kettle/kettle.cjs preview.html                    # about 4 minutes in software rendering
node tests/tea-kettle/kettle.cjs preview.html --capture shots    # also save day, night, note and phone views
```

The test runs offline and fails on script errors, WebSocket attempts or network
requests. Positions come from the stall's local frame. Headings are set with a
spot link at the player's own position; all movement is ordinary walking with W.

1. Travel to Nakamise by the map. From the lane and from the neighbouring bays,
   there must be no prompt.
2. Walk through the curtain to the counter and face the kettle. The prompt must
   read "Inspect kettle".
3. Open and close the note in these ways:
   - E opens it, and a second E keeps it open. Escape closes it.
   - With W held while opening, closing must leave the player still.
   - Gamepad A opens it and B closes it.

   After each close, the player must be at the same spot with the same heading,
   focus must be back on the view, and the prompt must return.
4. With the player turned 90° away, or with the map open, there must be no
   prompt.
5. Walk out to the lane, north to the next bay, and back in. Then walk out
   south and back in. There must be no prompt on the lane.
6. Return to Kaminarimon by the map. Both gate signs must still read
   "Inspect sign" and open their own notes.
7. On an emulated iPhone 13, tapping Inspect and then Close must open and
   close the note, and the view must be restored.

The kettle adds 775 bytes to the Taitō build.
