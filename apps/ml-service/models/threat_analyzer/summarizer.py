import re

SUSPICIOUS_KEYWORDS = [
    "attack", "bomb", "weapon", "threat", "kill", "explosive",
    "terrorist", "robbery", "armed", "hostage", "kidnap", "assassinate",
    "smuggle", "infiltrate", "ambush", "raid", "gang", "cartel",
    "ied", "suicide", "arsenal", "militant", "extremist", "urgent",
]


def _split_sentences(text):
    """Split text into sentences using punctuation boundaries."""
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    return [s.strip() for s in sentences if s.strip()]


def _score_sentence(sentence, index, total, keyword_set):
    """Score: keyword density + position bonus (first/last sentences)."""
    lower = sentence.lower()
    words = lower.split()
    if not words:
        return 0.0

    keyword_hits = sum(1 for w in words if any(kw in w for kw in keyword_set))
    density_score = keyword_hits / len(words)

    # Position bonus: first and last sentences are often most informative
    if index == 0:
        position_bonus = 0.3
    elif index == total - 1:
        position_bonus = 0.1
    else:
        position_bonus = 0.0

    # Length bonus: prefer medium-length sentences (not too short/long)
    length_score = min(len(words), 25) / 25.0 * 0.2

    return density_score + position_bonus + length_score


def summarize_report(text, max_sentences=3):
    """Extractive summarization: return top 2-3 sentences by score."""
    sentences = _split_sentences(text)

    if len(sentences) <= max_sentences:
        return text  # Already short enough

    keyword_set = set(SUSPICIOUS_KEYWORDS)
    scored = [
        (i, _score_sentence(s, i, len(sentences), keyword_set), s)
        for i, s in enumerate(sentences)
    ]

    # Sort by score descending, take top N, then restore original order
    top = sorted(scored, key=lambda x: x[1], reverse=True)[:max_sentences]
    top.sort(key=lambda x: x[0])   # restore sentence order

    return ' '.join(s for _, _, s in top)
