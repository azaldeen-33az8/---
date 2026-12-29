"""Records every explainer video with a free, offline voice (Supertonic 3, MIT licence).

  python narrate.py scripts.json MODELS_DIR WORK_DIR [shard/shards]

Writes content/<class>/video/audio/NN/<lang>-SS.mp3 and WORK_DIR/<class>-NN-<lang>-SS.json (duration, cues, QA score).
Finished scenes are skipped, so it can be stopped and restarted. See README.md.
"""
import difflib, glob, json, os, re, subprocess, sys, unicodedata
import numpy as np
import sherpa_onnx as so
from speech_text import speech_text, terms

VOICE = {'en': 0, 'ar': 5}      # Supertonic speaker ids: 0-4 female, 5-9 male
# LANGS=en records one language only (needs less memory); THREADS speeds up a single process
VOICE = {l: VOICE[l] for l in os.environ.get('LANGS', 'en,ar').split(',')}
THREADS = int(os.environ.get('THREADS', 1))
SPEED, GAP, GOOD, TRIES = 1.1, 0.28, float(os.environ.get('GOOD', 0.85)), int(os.environ.get('TRIES', 3))
scripts, models, work = sys.argv[1:4]
shard, shards = map(int, (sys.argv[4] if len(sys.argv) > 4 else '0/1').split('/'))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../content'))
os.makedirs(work, exist_ok=True)

d = os.path.dirname(glob.glob(models + '/**/vector_estimator.int8.onnx', recursive=True)[0]) + "/"
c = so.OfflineTtsConfig(); c.model.num_threads = THREADS
m = c.model.supertonic
m.duration_predictor, m.text_encoder = d + 'duration_predictor.int8.onnx', d + 'text_encoder.int8.onnx'
m.vector_estimator, m.vocoder = d + 'vector_estimator.int8.onnx', d + 'vocoder.int8.onnx'
m.tts_json, m.unicode_indexer, m.voice_style = d + 'tts.json', d + 'unicode_indexer.bin', d + 'voice.bin'
tts = so.OfflineTts(c)
w = glob.glob(models + '/**/small-encoder.int8.onnx', recursive=True)[0].replace('encoder.int8.onnx', '')


def recogniser(l):
    return so.OfflineRecognizer.from_whisper(encoder=w + 'encoder.int8.onnx', decoder=w + 'decoder.int8.onnx',
                                               tokens=w + 'tokens.txt', language=l, num_threads=THREADS)


asr = {l: recogniser(l) for l in VOICE}


EN1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
EN10 = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
WRITTEN = {'en': {'=': ' equals ', '+': ' plus ', '\u00b2': ' squared ', '\u00b3': ' cubed ', '\u00d7': ' times '},
           'ar': {'=': ' يساوي ', '+': ' زائد ', '\u00b2': ' تربيع ', '\u00b3': ' تكعيب ', '\u00d7': ' ضرب '}}


def en_number(m):
    def f(n):
        if n < 20: return EN1[n]
        if n < 100: return EN10[n // 10] + (EN1[n % 10] if n % 10 else '')
        if n < 1000: return EN1[n // 100] + 'hundred' + (f(n % 100) if n % 100 else '')
        return f(n // 1000) + 'thousand' + (f(n % 1000) if n % 1000 else '')
    a, _, b = m[0].partition('.')
    if re.fullmatch(r'[01]{4,}|111|110|101', a):      # binary: read digit by digit
        return ' ' + ' '.join(EN1[int(c)] for c in a) + (' point ' + ' '.join(EN1[int(c)] for c in b) if b else '') + ' '
    return ' ' + f(int(a)) + (' point ' + ' '.join(EN1[int(c)] for c in b) if b else '') + ' '


def norm(x, lang):
    """Same words -> same string, however the recogniser chose to write them. For scoring only."""
    x = terms(x, lang)
    for a, b in WRITTEN[lang].items():
        x = x.replace(a, b)
    x = speech_text(re.sub(r'(?<=\d),(?=\d{3})', '', x), lang).lower()
    if lang == 'en':
        x = re.sub(r'\d+(?:\.\d+)?', en_number, x)
    x = ''.join(ch for ch in unicodedata.normalize('NFKD', x) if not unicodedata.combining(ch))
    return re.sub(r'[\W_]+', '', x.replace('ة', 'ه').replace('ى', 'ي').replace('مائ', 'مئ'))


def say(text, lang, sid=None):
    """Best of up to TRIES takes, judged by speech recognition. Returns samples, rate, score."""
    spoken, best = speech_text(text, lang), None
    for _ in range(TRIES):
        g = so.GenerationConfig(); g.sid, g.num_steps, g.speed, g.extra = VOICE[lang] if sid is None else sid, 8, SPEED, {'lang': lang}
        a = tts.generate(spoken, g); x = np.array(a.samples, dtype=np.float32)
        if not len(x):
            continue
        st = asr[lang].create_stream(); st.accept_waveform(a.sample_rate, x); asr[lang].decode_stream(st)
        s = difflib.SequenceMatcher(None, norm(text, lang), norm(st.result.text, lang), autojunk=False).ratio()
        if best is None or s > best[2]:
            best = (x, a.sample_rate, s, st.result.text)
        if s >= GOOD:
            break
    if best is None:
        raise RuntimeError('no audio for: ' + text)
    return best


ENGLISH = re.compile(r"[A-Za-z][A-Za-z'-]*(?:[ ,]+[A-Za-z][A-Za-z'-]*)*")


def trim(x, sr, keep=0.05):
    on = np.flatnonzero(np.abs(x) > 0.01)
    k = int(keep * sr)
    return x[max(0, on[0] - k):on[-1] + k] if len(on) else x


def say_mixed(text, lang):
    """Arabic sentence with an English phrase in it: the same speaker says the phrase with English pronunciation."""
    if lang != 'ar':
        return say(text, lang)
    spoken, parts, at = speech_text(text, lang), [], 0
    for m in ENGLISH.finditer(spoken):
        if sum(c.isalpha() for c in m[0]) >= 8:
            parts += [(spoken[at:m.start()], 'ar'), (m[0], 'en')]; at = m.end()
    if not parts:
        return say(text, lang)
    parts.append((spoken[at:], 'ar'))
    if 'en' not in asr:
        asr['en'] = recogniser('en')
    out, score, size, heard = [], 0, 0, []
    for t, l in parts:
        t = t.strip(' ،:.')
        if not re.search(r'\w', t):
            continue
        x, sr, q, h = say(t, l, VOICE['ar'])
        out += [trim(x, sr), np.zeros(int(0.1 * sr), np.float32)]
        score += q * len(t); size += len(t); heard.append(h)
    return np.concatenate(out), sr, score / size, ' | '.join(heard)


jobs = [(v, l, i, s) for v in json.load(open(scripts, encoding='utf8')) for l in VOICE for i, s in enumerate(v[l])]
for v, lang, i, sents in jobs[shard::shards]:
    name = f'{lang}-{i + 1:02d}'
    out = f"{ROOT}/{v['cls']}/video/audio/{v['nn']}"
    meta = f"{work}/{v['cls']}-{v['nn']}-{name}.json"
    if os.path.exists(meta):
        continue
    os.makedirs(out, exist_ok=True)
    parts, cues, qa, t = [], [], [], 0.0
    held = ''
    for s in sents:
        if re.fullmatch(r'\d+\.', s):      # a list number: say it together with the item that follows
            held = s[:-1] + ', '; cues.append(round(t, 2)); continue
        x, sr, score, heard = say_mixed(held + s, lang)
        cues.append(round(t + (0.6 if held else 0), 2)); held = ''; qa.append([round(score, 2), s, heard])
        x = np.concatenate([x, np.zeros(int(GAP * sr), np.float32)]); parts.append(x); t += len(x) / sr
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', '24000',
                    '-b:a', '32k', f'{out}/{name}.mp3'], input=np.concatenate(parts).tobytes(), check=True)
    json.dump({'dur': round(t, 2), 'cues': cues, 'qa': qa}, open(meta, 'w', encoding='utf8'), ensure_ascii=False)
    print(name, v['cls'], v['nn'], round(t, 1), min(q[0] for q in qa), flush=True)
