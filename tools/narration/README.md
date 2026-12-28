# Narration

Records the voice of the explainer videos (`content/<class>/video/NN.html`) with a free voice that runs offline.
No account, no credits. Output: `content/<class>/video/audio/NN/<lang>-SS.mp3`, one file per scene.

| Language | Voice | Supertonic speaker id |
|---|---|---|
| English | female | 0 |
| Arabic | male | 5 |

Ids 0-4 are female and 5-9 male (judged by pitch). Change `VOICE` in `narrate.py` to use another one.

## Files

- `extract.mjs` reads the sentences out of the video pages.
- `speech_text.py` spells out what the voice misreads: in Arabic, digits and single letters (`62.5`, `x`, `B`), and symbols in both languages. Captions are not changed.
- `narrate.py` records each sentence, checks it with speech recognition (Whisper) and tries up to 3 times.
- `patch-players.mjs` connects the recordings to the pages. If an MP3 is missing, the player uses the browser's voice.
- `check.mjs` plays every scene in Chromium and checks sound, captions and scene changes.

## Setup (once)

Needs Python 3, ffmpeg, Node and Playwright with Chromium. Keep the models outside the repository.

```bash
python3 -m venv ~/narration/venv && ~/narration/venv/bin/pip install sherpa-onnx==2.0.4 numpy
mkdir -p ~/narration/models && cd ~/narration/models
R=https://github.com/k2-fsa/sherpa-onnx/releases/download
curl -L $R/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2 | tar xj
curl -L $R/asr-models/sherpa-onnx-whisper-small.tar.bz2 | tar xj
```

## Recording

From this folder. Scenes already recorded are skipped, so it can be stopped and restarted. All 11 videos take about an hour on 4 cores.

```bash
node extract.mjs > ~/narration/scripts.json
for k in 0 1 2 3; do ~/narration/venv/bin/python narrate.py ~/narration/scripts.json ~/narration/models ~/narration/work $k/4 & done; wait
node patch-players.mjs ~/narration/scripts.json ~/narration/work
node check.mjs
```

Set `GOOD=0.985 TRIES=6` for a stricter pass mark and more takes (used for the binary numbers in Logic).

To record a scene again (for example after editing its text), run `extract.mjs`, delete its
`~/narration/work/<class>-NN-<lang>-SS.json`, then run the last three commands.
`qa` in those files holds each sentence's score (1 = recognised perfectly) and what the recogniser heard.

## Credits

Voice model: [Supertonic 3](https://github.com/supertone-inc/supertonic), Copyright (c) 2025 Supertone Inc., as packaged by
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Its README says the sample code is MIT and the **model** is under the
OpenRAIL-M licence, which has use restrictions; read it before using the voice for anything else:
https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE. The players label the narration as a computer voice.
