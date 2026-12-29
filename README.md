# follow-band

Rhythm section that follows your guitar. Open `index.html` over https (or GitHub Pages) and tap the screen to turn it on.

- `drums.json`: real recorded drums at several strengths, loaded automatically by the app.
- `bass.json`: Jonah's recorded bass notes, loaded automatically.
- `bass-lines.js`: writes the bass part a bar at a time, aims for the next chord, and learns from the choices made on Setup > Teach the bass. No audio or screen code. Test: `node test/bass-lines-test.js`.
- `stage/`: Follow Band Stage, a separate app with the song list and chord sheets. It uses this folder's sounds, fonts and `bass-lines.js`, and keeps its own saved data (`fbstage` names). It only reads what Follow Band (`followband`) and Song-scroller (`cs2`) saved.
- `stage/chord-sheet.js`: reads a pasted chord sheet into parts and chords. No audio or screen code. Test: `node test/chord-sheet-test.js`.
- `stage/voice-follow.js`: matches sung words to lines of the sheet, from the Song-scroller app. Test: `node test/voice-follow-test.js`.
- `stage/songs.js`: the song list, the sheet that scrolls with the band, practice, and a saved band setup per song. It reads the Song-scroller app's songs from the storage both apps share at jtcward.github.io, and never writes to them.
- `tools/build_drums.py`: rebuilds `drums.json`.

Drum samples: AVL Drumkits by Glen MacArthur, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Trimmed, levelled, and EQ added to the kick drums. `drums.json` is shared under the same licence.

The pedal face uses `texture.png` and the fonts in `fonts/`: DSEG (digits) and Barlow Semi Condensed under the SIL Open Font License, Yellowtail under Apache 2.0. Each licence is next to its font.
