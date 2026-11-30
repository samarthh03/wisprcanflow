"""Conservative text alignment. This is phrase recognition, not clinical intelligibility."""
import unicodedata

ALIASES = {}
for group in [
    ('glass', 'गिलास', 'ग्लास', 'গ্লাস', 'கிளாஸ்', 'గ్లాస్'),
    ('phone', 'फोन', 'फ़ोन', 'ফোন', 'போன்', 'ఫోన్'),
    ('doctor', 'डॉक्टर', 'डाक्टर', 'ডাক্তার', 'டாக்டர்', 'డాక్టర్'),
    ('पानी', 'पानि'),
    ('अच्छा', 'अच्छा', 'अछा'),
]:
    for word in group:
        ALIASES[unicodedata.normalize('NFC', word).casefold()] = group[0]


def tokens(s):
    s = unicodedata.normalize('NFC', s).casefold()
    s = ''.join(' ' if unicodedata.category(c)[0] in 'PS' else c for c in s)
    return [ALIASES.get(w, w) for w in s.split()]


def _chars(s):
    s = unicodedata.normalize('NFC', s).casefold()
    return ''.join(c for c in s if not c.isspace() and unicodedata.category(c)[0] not in 'PSZ')


def char_similarity(target, transcript):
    """Normalized character/grapheme-level similarity (0-100) over NFC text."""
    a, b = _chars(target), _chars(transcript)
    if not a:
        return None
    if not b:
        return 0
    la, lb = len(a), len(b)
    prev = list(range(lb + 1))
    for i, ca in enumerate(a, 1):
        curr = [i] + [0] * lb
        for j, cb in enumerate(b, 1):
            curr[j] = prev[j - 1] if ca == cb else 1 + min(prev[j], curr[j - 1], prev[j - 1])
        prev = curr
    return max(0, round(100 * (1 - prev[lb] / max(la, lb))))


def align(target, transcript, kind='sentence'):
    a, b = tokens(target), tokens(transcript)
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) - 1, -1, -1):
        for j in range(len(b) - 1, -1, -1):
            dp[i][j] = 1 + dp[i + 1][j + 1] if a[i] == b[j] else max(dp[i + 1][j], dp[i][j + 1])
    matched = set()
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            matched.add(i)
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            i += 1
        else:
            j += 1
    display = target.split()
    if kind in ('syllable', 'naming'):
        recognition = char_similarity(target, transcript)
    else:
        recognition = round(100 * len(matched) / len(a)) if a else None
    return {
        'matched_words': [{'word': w, 'matched': i in matched} for i, w in enumerate(display)],
        'recognition': recognition,
    }


def classify(recognition, delta, target, green_cutoff=80, amber_cutoff=50):
    if recognition is None or delta is None:
        return 'review'
    if recognition >= green_cutoff and delta >= target:
        return 'green'
    # Clear speech that is softer than target gets amber ("louder" hint), never red.
    if recognition >= green_cutoff:
        return 'amber'
    if amber_cutoff <= recognition < green_cutoff or target - 3 <= delta < target:
        return 'amber'
    return 'red'
