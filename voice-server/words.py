"""Sounds for words the pronunciation dictionary doesn't know.

The dictionary leaves out most Sanskrit pose names, many Indian names and some gym words. Without this,
those words would silently disappear from what Mo says.
"""
import re

# The sounds are written in the alphabet of misaki, which the voices were trained on.
KNOWN = {
    "burpee": "bˈɜɹpi", "burpees": "bˈɜɹpiz", "deadlift": "dˈɛdlˌɪft", "deadlifts": "dˈɛdlˌɪfts", "kickturn": "kˈɪktˌɜɹn", "kickturns": "kˈɪktˌɜɹnz",
    "idli": "ˈɪdli", "dosa": "dˈOsə", "poha": "pˈOhə", "upma": "ˈʊpmə", "roti": "ɹˈOti", "rotis": "ɹˈOtiz", "paratha": "pəɹˈɑtə", "rajma": "ɹˈɑʤmə",
    "dahi": "dəhˈi", "chapati": "ʧəpˈɑti", "sambar": "sˈɑmbɑɹ", "khichdi": "kˈɪʧdi", "sabzi": "sˈʌbzi", "pesarattu": "pˌɛsəɹˈʌtu", "chole": "ʧˈOlA",
    "namaste": "nˌʌməstˈA", "asana": "ˈɑsənə", "asanas": "ˈɑsənəz", "pranayama": "pɹˌɑnəjˈɑmə", "shavasana": "ʃəvˈɑsənə", "savasana": "ʃəvˈɑsənə",
}

# Longest spelling first. This is how Hindi, Telugu and Sanskrit words are usually written in English letters.
_SPELLINGS = [
    ("ksh", "kʃ"), ("chh", "ʧ"), ("aai", "I"), ("aa", "ɑ"), ("ee", "i"), ("ii", "i"), ("oo", "u"), ("uu", "u"), ("ai", "I"), ("ay", "A"), ("ei", "A"), ("au", "W"), ("ou", "W"), ("oa", "O"),
    ("sh", "ʃ"), ("ch", "ʧ"), ("th", "t"), ("dh", "d"), ("bh", "b"), ("gh", "ɡ"), ("kh", "k"), ("ph", "f"), ("jh", "ʤ"), ("ng", "ŋɡ"), ("ck", "k"), ("qu", "kw"),
    ("a", "ɑ"), ("b", "b"), ("c", "k"), ("d", "d"), ("e", "ɛ"), ("f", "f"), ("g", "ɡ"), ("h", "h"), ("i", "ɪ"), ("j", "ʤ"), ("k", "k"), ("l", "l"), ("m", "m"), ("n", "n"),
    ("o", "O"), ("p", "p"), ("q", "k"), ("r", "ɹ"), ("s", "s"), ("t", "t"), ("u", "ʊ"), ("v", "v"), ("w", "w"), ("x", "ks"), ("y", "j"), ("z", "z"),
]
_LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", ["ˈA", "bˈi", "sˈi", "dˈi", "ˈi", "ˈɛf", "ʤˈi", "ˈAʧ", "ˈI", "ʤˈA", "kˈA", "ˈɛl", "ˈɛm", "ˈɛn", "ˈO", "pˈi", "kjˈu", "ˈɑɹ", "ˈɛs", "tˈi", "jˈu", "vˈi", "dˈʌbᵊlju", "ˈɛks", "wˈI", "zˈi"]))
_VOWELS = set("ɑɛɪʊiuAIWO")


def _spelled(word: str) -> str:
    sounds, at = [], 0
    while at < len(word):
        for letters, sound in _SPELLINGS:
            if word.startswith(letters, at):
                # Double consonants are said once.
                if not (sounds and sounds[-1] == sound and sound not in _VOWELS):
                    sounds.append(sound)
                at += len(letters)
                break
        else:
            at += 1
    # An "a" at the end, or between two stressed parts, is short.
    if len(sounds) > 2 and sounds[-1] == "ɑ":
        sounds[-1] = "ə"
    if sounds and sounds[-1] == "ɪ":
        sounds[-1] = "i"
    vowels = [i for i, s in enumerate(sounds) if s[0] in _VOWELS]
    if vowels:
        # The stress falls on the last syllable but one, or on the only one.
        i = vowels[-2] if len(vowels) > 1 else vowels[0]
        sounds[i] = "ˈ" + sounds[i]
    return "".join(sounds)


def sound_out(word: str) -> str:
    """The sounds of a word that isn't in the dictionary. Never empty for a word with letters."""
    flat = re.sub(r"[^a-z]", "", word.lower())
    if flat in KNOWN:
        return KNOWN[flat]
    if len(flat) < 2 or not re.search(r"[aeiouy]", flat):
        return " ".join(_LETTERS[c] for c in flat)
    return _spelled(flat)
