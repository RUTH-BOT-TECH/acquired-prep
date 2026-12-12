"""Mark the target word/sound in JAMB English questions so the underline shows.

Why this exists
---------------
JAMB English questions say things like "choose the option nearest in meaning to
the word in italics" or "the letter(s) underlined". The source data we scraped
lost that marking, so every one of those questions is currently unanswerable —
the student cannot see WHICH word is being asked about.

What it does
------------
For each question it recovers the intended target and wraps it in the markup
that `mathrender.ts` now understands:

    __word__   underline     (synonym / antonym / sound items)
    *word*     italic        (stress items, where capitals carry the answer)

Only items where the target can be established with high confidence are touched.
A wrong underline is worse than no underline: it teaches the wrong thing, so
anything ambiguous is left exactly as it was.

Build-time helper. Not shipped in the browser bundle.
"""

import json
import re
import sys

DATA = 'data/english_questions.json'

# --------------------------------------------------------------------------
# 1. syllable splitting, for the stress pattern questions
# --------------------------------------------------------------------------

VOWELS = 'aeiouy'


def syllables(word):
    """Rough but consistent English syllabification; good enough for stress."""
    word = word.lower().strip()
    if not word:
        return []
    chunks = []
    cur = ''
    for i, ch in enumerate(word):
        cur += ch
        # a syllable closes after a vowel group that is followed by a consonant
        # and then another vowel
        if ch in VOWELS:
            rest = word[i + 1:]
            if cur and re.match(r'[a-z]{1,2}[aeiouy]', rest) and len(cur) > 1:
                chunks.append(cur)
                cur = ''
    if cur:
        chunks.append(cur)
    return chunks


def stress_label(word, index):
    """Render `word` with syllable `index` (0-based) in capitals."""
    parts = syllables(word)
    if not parts or index >= len(parts):
        return None
    parts = list(parts)
    parts[index] = parts[index].upper()
    return ''.join(parts)


# --------------------------------------------------------------------------
# 2. the synonym / antonym targets resolved offline with WordNet
# --------------------------------------------------------------------------

RESOLVED = json.load(open('/tmp/work/apply.json', encoding='utf-8'))
TARGET_BY_ID = {r['id']: r for r in RESOLVED if r.get('target')}


def underline_targets(q):
    """Wrap the resolved target word in __..__ inside the sentence."""
    rec = TARGET_BY_ID.get(q['id'])
    if not rec:
        return None
    target = rec['target']
    text = q['question']
    # do not touch the instruction line
    lines = text.split('\n')
    out = []
    done = False
    for line in lines:
        if done or re.search(r'choose the option|in each of the following|from the (words|list)', line, re.I):
            out.append(line)
            continue
        m = re.search(r'(?<![A-Za-z])(' + re.escape(target) + r')(?![A-Za-z])', line)
        if m:
            out.append(line[:m.start()] + '__' + m.group(1) + '__' + line[m.end():])
            done = True
        else:
            out.append(line)
    return '\n'.join(out) if done else None


# --------------------------------------------------------------------------
# 3. sound questions — underline the letters that carry the sound
# --------------------------------------------------------------------------

def sound_targets(q):
    """
    "choose the option that has the same vowel sound as the ones represented by
    the letter(s) underlined" followed by a bare word.

    The letters the sound belongs to cannot be recovered reliably from spelling
    alone (money -> 'o', beer -> 'ee', wound -> 'ou'), and underlining the wrong
    letters is actively misleading. The single word is therefore italicised, not
    underlined: it marks the word under discussion without claiming which
    letters make the sound.
    """
    text = q['question']
    lines = [l for l in text.split('\n') if l.strip()]
    if not lines:
        return None
    if not re.search(r'same (vowel|consonant) sound', text, re.I):
        return None
    head = lines[0]
    rest = lines[1:]
    if not rest:
        return None
    word = rest[0].strip()
    if not re.fullmatch(r"[A-Za-z’'\-]+", word):
        return None
    return '\n'.join([head, '*' + word + '*'] + rest[1:])


# --------------------------------------------------------------------------
# 4. stress questions — show which syllable the written options stress
# --------------------------------------------------------------------------

def stress_targets(q):
    """
    "choose the most appropriate stress pattern ... stressed syllables are
    written in capital letters" followed by a bare word.

    The options are already patterns such as 'siMILarly'. Italicising the word
    points at the word whose pattern is being asked for.
    """
    text = q['question']
    lines = [l for l in text.split('\n') if l.strip()]
    if not lines:
        return None
    if not re.search(r'stress pattern|stressed syllab', text, re.I):
        return None
    head = lines[0]
    rest = lines[1:]
    if not rest:
        return None
    word = rest[0].strip()
    if not re.fullmatch(r"[A-Za-z’'\-]+", word):
        return None
    return '\n'.join([head, '*' + word + '*'] + rest[1:])


# --------------------------------------------------------------------------

def main():
    questions = json.load(open(DATA, encoding='utf-8'))
    changed = 0
    counts = {'underline': 0, 'sound': 0, 'stress': 0}

    for q in questions:
        if q.get('subject') != 'English':
            continue
        # NB: gap-fill questions legitimately contain  _____  runs, so only a
        # __word__ pair (letters between the marks) counts as already marked.
        if re.search(r'(?<![_A-Za-z])__[A-Za-z][A-Za-z ,\'-]*__(?![_A-Za-z])', q['question']):
            continue

        # Gap-fill items carry a run of 2+ underscores as the blank. Only a
        # single __word__ pair (exactly two marks around letters) is ours.
        is_gap = bool(re.search(r'_{2,}|completes the gap|fills the gap|the gap', q['question'], re.I))
        new = None if is_gap else underline_targets(q)
        if new:
            q['question'] = new
            counts['underline'] += 1
            changed += 1
            continue

        new = sound_targets(q)
        if new:
            q['question'] = new
            counts['sound'] += 1
            changed += 1
            continue

        new = stress_targets(q)
        if new:
            q['question'] = new
            counts['stress'] += 1
            changed += 1

    if '--dry' in sys.argv:
        print('DRY RUN — would change', changed, counts)
        return

    json.dump(questions, open(DATA, 'w', encoding='utf-8'),
              indent=1, ensure_ascii=False)
    print('marked', changed, 'questions ->', counts)


if __name__ == '__main__':
    main()
