"""Turns caption text into text the narrator reads correctly (numbers as words in Arabic, symbols spelled out)."""
import re
O=['صفر','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة','عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر']
D=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون']
H=['','مئة','مئتان','ثلاثمئة','أربعمئة','خمسمئة','ستمئة','سبعمئة','ثمانمئة','تسعمئة']
def num(n):
  if n<20:return O[n]
  if n<100:return (O[n%10]+' و' if n%10 else '')+D[n//10]
  if n<1000:return H[n//100]+(' و'+num(n%100) if n%100 else '')
  if n<10**6:
    k,r=divmod(n,1000);w='ألف' if k==1 else 'ألفان' if k==2 else num(k)+(' آلاف' if k<11 else ' ألف')
    return w+(' و'+num(r) if r else '')
  return ' '.join(O[int(c)] for c in str(n))
L = dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'إيه|بي|سي|دي|إي|إف|جي|إتش|آي|جيه|كيه|إل|إم|إن|أو|بي|كيو|آر|إس|تي|يو|في|دبليو|إكس|واي|زد'.split('|')))
EN = 'zero one two three four five six seven eight nine'.split()
SYM = {'en': [('(*.docx)', '(docx)'), ('>', ', then '), ('&', ' and '), ('×', ' times '), ('¶', 'the paragraph mark'), ('Ctrl+', 'Control '), ('/', ' or ')],
       'ar': [('(*.docx)', '(docx)'), ('>', '، ثم '), ('&', ' and '), ('×', ' ضرب '), ('¶', 'علامة الفقرة'), ('Ctrl+', 'كنترول '), ('/', ' أو '), ('\u200e', ''), ('\u200f', '')]}


BITS = {'en': r'\b(?:one|zero)(?: (?:one|zero)\b){2,}', 'ar': r'(?<!\w)(?:واحد|صفر)(?: (?:واحد|صفر)(?!\w)){2,}'}


def ar_number(m):
    a, _, b = m[0].partition('.')
    z = num(int(a))
    return z + (' فاصلة ' + ' '.join(O[int(c)] for c in b) if b else '')


# course terms, applied before the general symbol rules
TERMS = {'en': [('C++', 'C plus plus'), ('G++', 'G plus plus'), ('Code::Blocks', 'Code Blocks'), ('std::', 'S T D '), ('input/output', 'input output'),
                ('.cpp', ' dot C P P'), ('.cbp', ' dot C B P'), ('\u2019', "'"), ('Ctrl + ', 'Control '), ('Tools+', 'Tools plus'), (' (+)', '')],
         'ar': [('\u2066', ''), ('\u2069', ''), ('C++', 'سي بلس بلس'), ('G++', 'جي بلس بلس'), ('Code::Blocks', 'Code Blocks'), ('std::', 'S T D '),
                ('.cpp', ' دوت سي بي بي'), ('.cbp', ' دوت سي بي بي'), ('«', ''), ('»', ''), ('\ufd3e', ''), ('\ufd3f', ''), ('Ctrl + ', 'كنترول '), ('Tools+', 'Tools plus'), (' (+)', '')]}
WORDS = {'en': {'cout': 'C out', 'endl': 'end L', 'mingw': 'min G W', 'gcc': 'G C C'},
         'ar': {'cout': 'سي آوت', 'endl': 'إند إل', 'mingw': 'مين جي دبليو', 'gcc': 'جي سي سي'}}


def terms(t, lang):
    for a, b in TERMS[lang]:
        t = t.replace(a, b)
    return re.sub(r'(?<![A-Za-z])(cout|endl|mingw|gcc)(?![A-Za-z])', lambda m: WORDS[lang][m[1].lower()], t, flags=re.I)


E1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
E10 = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()


def en_words(n):
    if n < 20: return E1[n]
    if n < 100: return E10[n // 10] + ('-' + E1[n % 10] if n % 10 else '')
    k, w = (1000, 'thousand') if n >= 1000 else (100, 'hundred')
    return en_words(n // k) + ' ' + w + (' ' + en_words(n % k) if n % k else '')


def speech_text(t, lang):
    t = terms(t, lang)
    for a, b in SYM[lang]:
        t = t.replace(a, b)
    if lang == 'en':
        t = re.sub(r'^([A-D]), ', r'Option \1: ', t)   # quiz choices, too short to be clear alone
        t = re.sub(r'(\d+)\.(\d+)', lambda m: m[1] + ' point ' + ' '.join(EN[int(c)] for c in m[2]), t)
        # the English voice garbles large numbers written as digits; 0/1 strings are binary and stay as they are
        t = re.sub(r'(?<![\w.])(?![01]+\b)\d{3,6}(?![\w])', lambda m: en_words(int(m[0])), t)
    if lang == 'ar':
        t = re.sub(r'(?<![A-Za-z-])([A-Z])-(?=\d)', r'\1 ', t)   # G-15
        t = re.sub(r'(?<![A-Za-z-])(?![aI] [a-z]{3})([A-Za-z])(?![A-Za-z])', lambda m: L[m[1].upper()], t)
        t = re.sub(r'\d+(?:\.\d+)?', ar_number, t)
    # binary numbers written as words: a short pause after each digit, so repeated digits can be counted
    t = re.sub(BITS[lang], lambda m: m[0].replace(' ', '، ' if lang == 'ar' else ', '), t)
    return re.sub(r'\s+', ' ', t).strip()
