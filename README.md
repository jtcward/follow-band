# follow-band

Rhythm section that follows your guitar. Open `index.html` over https (or GitHub Pages) and tap the screen to turn it on.

- `drums.json`: real recorded drums at several strengths, loaded automatically by the app.
- `bass.json`: Jonah's recorded bass notes, loaded automatically.
- `bass-lines.js`: writes the bass part a bar at a time, aims for the next chord, and learns from the choices made on Setup > Teach the bass. No audio or screen code. Test: `node test/bass-lines-test.js`.
- `sideman/`: Sideman, a separate app with the song list and chord sheets. It uses this folder's sounds, fonts and `bass-lines.js`, and keeps its own saved data (`sideman` names). It only reads what Follow Band (`followband`) and Song-scroller (`cs2`) saved.
- `sideman/chord-sheet.js`: reads a pasted chord sheet into parts and chords. No audio or screen code. Test: `node test/chord-sheet-test.js`.
- `sideman/voice-follow.js`: matches sung words to lines of the sheet, from the Song-scroller app. Test: `node test/voice-follow-test.js`.
- `sideman/songs.js`: the song list, the sheet that scrolls with the band, practice, and a saved band setup per song. It reads the Song-scroller app's songs from the storage both apps share at jtcward.github.io, and never writes to them.
- `sideman/answer.js`: writes the answer instrument's phrases and the chords the strings hold, so they fit the chords they are played over. No audio or screen code. Test: `node test/answer-test.js`.
- `sideman/layers.js`: the Moog, Rhodes, 70s electric piano, combo organ and string machine, and the percussion that goes on top of the drums. Uses the audio code in `sideman/index.html`.
- `sideman/sounds/`: the notes of the answer instruments and the held layers, made by `tools/build_answers.py`.
- `tools/build_drums.py`: rebuilds `drums.json`.

Drum samples: AVL Drumkits by Glen MacArthur, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Trimmed, levelled, and EQ added to the kick drums. `drums.json` is shared under the same licence.

Piano and strings: MuseScore General soundfont (piano public domain, strings from VSCO 2 Community Edition, CC0). The honky-tonk piano is made from that piano, and the soft bell keys from the soundfont's tine piano and marimba (MIT). The drumsticks that count in are from the same soundfont (MIT). Wurlitzer: EP200 recorded by [Greg Sullivan](http://www.sullivang.net/), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), via [sfzinstruments](https://github.com/sfzinstruments/GregSullivan.E-Pianos), shortened, levelled and warmed up. Saxophone: [Sunset Sax](https://github.com/GeoffreyPlitt/sunset-sax), made from [Weresax](https://github.com/sfzinstruments/karoryfer.weresax) by Karoryfer Samples (both CC0). Fiddle: tonejs-instruments (violin), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), shortened and levelled. Pedal steel: made from the electric guitar in the same collection. Accordion: [FreePats Button Accordion HN](https://github.com/freepats/button-accordion-HN), recorded by Jeff Stauffer (CC0). Trumpets: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) (CC0). Rhodes: samples are from [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeff Learman, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened and levelled. Tambourine and guiro: VCSL (CC0). The 70s electric piano uses the Wurlitzer recordings. Mandolin: made from the strumstick in [VCSL](https://github.com/sgossner/VCSL) (CC0), two strings to a note.

The pedal face uses `texture.png` and the fonts in `fonts/`: DSEG (digits) and Barlow Semi Condensed under the SIL Open Font License, Yellowtail under Apache 2.0. Each licence is next to its font.
