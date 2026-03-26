from __future__ import annotations

from pathlib import Path

import nltk
from flask import Flask, render_template, request
from nltk.stem import WordNetLemmatizer
from nltk.tokenize import word_tokenize

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = BASE_DIR / "assets"

app = Flask(__name__, static_folder=str(ASSETS_DIR), static_url_path="/static")

STOP_WORDS = {
    "a",
    "ain",
    "am",
    "an",
    "are",
    "aren",
    "aren't",
    "as",
    "be",
    "been",
    "being",
    "couldn",
    "couldn't",
    "d",
    "did",
    "didn",
    "didn't",
    "do",
    "does",
    "doesn",
    "doesn't",
    "don",
    "don't",
    "for",
    "hadn",
    "hadn't",
    "has",
    "hasn",
    "hasn't",
    "haven",
    "haven't",
    "having",
    "i",
    "is",
    "isn",
    "isn't",
    "itself",
    "ll",
    "m",
    "ma",
    "mightn",
    "mightn't",
    "mustn",
    "mustn't",
    "needn",
    "needn't",
    "nor",
    "o",
    "off",
    "re",
    "s",
    "shan",
    "shan't",
    "she's",
    "shouldn",
    "shouldn't",
    "should've",
    "such",
    "t",
    "that",
    "that'll",
    "the",
    "then",
    "ve",
    "was",
    "wasn",
    "wasn't",
    "were",
    "weren",
    "weren't",
    "whom",
    "wouldn",
    "wouldn't",
    "y",
    "you'd",
    "you'll",
    "you're",
    "you've",
    "won't",
}

NLTK_RESOURCES = [
    ("tokenizers/punkt", "punkt"),
    ("tokenizers/punkt_tab", "punkt_tab"),
    ("taggers/averaged_perceptron_tagger", "averaged_perceptron_tagger"),
    ("taggers/averaged_perceptron_tagger_eng", "averaged_perceptron_tagger_eng"),
    ("corpora/wordnet", "wordnet"),
    ("corpora/omw-1.4", "omw-1.4"),
]

_nltk_ready = False


def ensure_nltk_resources() -> None:
    global _nltk_ready
    if _nltk_ready:
        return

    for resource_path, package_name in NLTK_RESOURCES:
        try:
            nltk.data.find(resource_path)
        except LookupError:
            try:
                nltk.download(package_name, quiet=True)
            except Exception:
                # Fallback handling below avoids crashing when a download fails.
                pass

    _nltk_ready = True


def resolve_token(token: str) -> str | None:
    token = token.strip()
    if not token:
        return None

    candidates = [token, token.title(), token.upper(), token.lower()]
    seen = set()
    for candidate in candidates:
        if candidate in seen:
            continue
        seen.add(candidate)
        if (ASSETS_DIR / f"{candidate}.mp4").exists():
            return candidate

    return None


def lemmatize_word(word: str, pos_tag: str, lemmatizer: WordNetLemmatizer) -> str:
    if pos_tag in {"VBG", "VBD", "VBZ", "VBN", "NN"}:
        return lemmatizer.lemmatize(word, pos="v")
    if pos_tag in {"JJ", "JJR", "JJS", "RBR", "RBS"}:
        return lemmatizer.lemmatize(word, pos="a")
    return lemmatizer.lemmatize(word)


def to_sign_sequence(text: str) -> list[str]:
    ensure_nltk_resources()

    try:
        words = word_tokenize(text)
    except LookupError:
        words = text.split()

    if not words:
        return []

    try:
        tagged = nltk.pos_tag(words)
    except LookupError:
        tagged = [(word, "NN") for word in words]

    tense = {
        "future": len([word for word in tagged if word[1] == "MD"]),
        "present": len([word for word in tagged if word[1] in {"VBP", "VBZ", "VBG"}]),
        "past": len([word for word in tagged if word[1] in {"VBD", "VBN"}]),
        "present_continuous": len([word for word in tagged if word[1] == "VBG"]),
    }

    lemmatizer = WordNetLemmatizer()
    filtered_words: list[str] = []
    for word, pos in tagged:
        if not any(ch.isalnum() for ch in word):
            continue
        if word.lower() in STOP_WORDS:
            continue

        base_word = lemmatize_word(word, pos, lemmatizer)
        filtered_words.append("Me" if base_word.lower() == "i" else base_word)

    if not filtered_words:
        return []

    probable_tense = max(tense, key=tense.get)
    words_with_tense = filtered_words.copy()

    if probable_tense == "past" and tense["past"] >= 1:
        words_with_tense.insert(0, "Before")
    elif probable_tense == "future" and tense["future"] >= 1:
        if all(word.lower() != "will" for word in words_with_tense):
            words_with_tense.insert(0, "Will")
    elif probable_tense == "present" and tense["present_continuous"] >= 1:
        words_with_tense.insert(0, "Now")

    sign_tokens: list[str] = []
    for word in words_with_tense:
        resolved_word = resolve_token(word)
        if resolved_word:
            sign_tokens.append(resolved_word)
            continue

        for char in word:
            if not char.isalnum():
                continue
            resolved_char = resolve_token(char)
            if resolved_char:
                sign_tokens.append(resolved_char)

    return sign_tokens


@app.route("/", methods=["GET", "POST"])
def converter():
    text = ""
    words: list[str] = []

    if request.method == "POST":
        text = (request.form.get("sen") or "").strip()
        if text:
            words = to_sign_sequence(text)

    return render_template("animation.html", text=text, words=words)


if __name__ == "__main__":
    app.run(debug=True)
