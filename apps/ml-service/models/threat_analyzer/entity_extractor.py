import nltk

for pkg in ['punkt', 'punkt_tab', 'stopwords', 'averaged_perceptron_tagger',
            'averaged_perceptron_tagger_eng', 'maxent_ne_chunker', 'words']:
    nltk.download(pkg, quiet=True)

from nltk import word_tokenize, pos_tag, ne_chunk
from nltk.tree import Tree

SUSPICIOUS_KEYWORDS = [
    "attack", "bomb", "weapon", "threat", "kill", "explosive",
    "terrorist", "robbery", "armed", "hostage", "kidnap", "assassinate",
    "smuggle", "infiltrate", "ambush", "raid", "gang", "cartel"
]


def extract_entities(text):
    persons       = []
    locations     = []
    organizations = []

    try:
        tokens = word_tokenize(text)
        tagged = pos_tag(tokens)
        chunked = ne_chunk(tagged)

        for subtree in chunked:
            if isinstance(subtree, Tree):
                entity_text = ' '.join(word for word, tag in subtree.leaves())
                label = subtree.label()
                if label == 'PERSON':
                    if entity_text not in persons:
                        persons.append(entity_text)
                elif label in ('GPE', 'GSP', 'LOCATION'):
                    if entity_text not in locations:
                        locations.append(entity_text)
                elif label == 'ORGANIZATION':
                    if entity_text not in organizations:
                        organizations.append(entity_text)
    except Exception:
        pass   # NER failure is non-fatal

    # Flagged keyword scan (case-insensitive)
    lower_text = text.lower()
    keywords = [kw for kw in SUSPICIOUS_KEYWORDS if kw in lower_text]

    return {
        'persons':       persons,
        'locations':     locations,
        'organizations': organizations,
        'keywords':      keywords,
    }