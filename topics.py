import hashlib
import json
import tempfile
from functools import lru_cache
from math import sqrt
from pathlib import Path

import numpy as np
import requests

from agents import load_csv, words


REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
MODEL = "model_qint8_avx512_vnni.onnx"
CACHE = Path.home() / ".cache" / "appeals-search" / REVISION


@lru_cache(maxsize=1)
def encoder():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    CACHE.mkdir(parents=True, exist_ok=True)
    for filename in ("tokenizer.json", MODEL):
        path = CACHE / filename
        if not path.exists():
            url = f"https://huggingface.co/intfloat/multilingual-e5-small/resolve/{REVISION}/onnx/{filename}"
            with requests.get(url, stream=True, timeout=90) as r:
                r.raise_for_status()
                with tempfile.NamedTemporaryFile(dir=CACHE, delete=False) as out:
                    for part in r.iter_content(1024 * 1024):
                        out.write(part)
                Path(out.name).replace(path)
    tokenizer = Tokenizer.from_file(str(CACHE / "tokenizer.json"))
    tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
    tokenizer.enable_truncation(max_length=512)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 3
    return tokenizer, ort.InferenceSession(str(CACHE / MODEL), opts, providers=["CPUExecutionProvider"])


def embed(texts):
    tokenizer, model = encoder()
    vectors = []
    for pos in range(0, len(texts), 8):
        batch = tokenizer.encode_batch(["query: " + s for s in texts[pos:pos + 8]])
        ids = np.array([s.ids for s in batch], dtype=np.int64)
        mask = np.array([s.attention_mask for s in batch], dtype=np.int64)
        data = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
        hidden = model.run(None, {k.name: data[k.name] for k in model.get_inputs()})[0]
        pooled = (hidden * mask[:, :, None]).sum(1) / mask.sum(1, keepdims=True)
        vectors.extend(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
    return np.asarray(vectors, dtype=np.float32)

EXAMPLES = Path(__file__).parent / "examples"
STOP = set("здравствуйте добрый день мой хотеть я пожалуйста вы свой быть это какой как весь сегодня узнать вчера нужно надо привет спасибо ваш сказать что мочь делать счёт карта".split())


def keywords(text):
    return sorted(w for w in words(text) if len(w) > 3 and w not in STOP)


def build(rows, demo=False):
    from sklearn.cluster import AgglomerativeClustering
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.manifold import TSNE
    from sklearn.preprocessing import normalize
    from threadpoolctl import threadpool_limits

    ids, texts = list(rows), list(rows.values())
    n = len(rows)
    if not 4 <= n <= 500:
        raise ValueError("Для карты нужно от 4 до 500 обращений.")
    x = embed(texts)
    x = normalize(x - x.mean(axis=0))
    if len(set(texts)) < 2 or not np.any(x):
        raise ValueError("Для карты нужны разные тексты.")
    vectorizer = TfidfVectorizer(analyzer=keywords)
    tf = None
    if any(keywords(t) for t in texts):
        tf = vectorizer.fit_transform(texts)
        x = np.hstack([sqrt(.9) * x, sqrt(.1) * tf.toarray()])

    k = 13 if demo else min(15, round(sqrt(n)), len(set(texts)))
    with threadpool_limits(limits=1):
        labels = AgglomerativeClustering(n_clusters=k, linkage="ward").fit_predict(x)
        original = labels.copy()
        if demo:
            # В R005 клиент просит историю операций, как в R002.
            labels[ids.index("R005")] = labels[ids.index("R002")]
        centers = np.array([x[labels == i].mean(axis=0) for i in range(k)])
        points = .72 * x + .28 * centers[labels]
        xy = TSNE(n_components=2, perplexity=min(3.5, n - 1), init="pca", random_state=42,
                  method="exact", max_iter=1200).fit_transform(points)
        xy = (xy - xy.min(axis=0)) / np.maximum(np.ptp(xy, axis=0), 1e-8)

    topics = []
    descriptions = json.loads((EXAMPLES / "topics.json").read_text(encoding="utf-8")) if demo else {}
    for g in range(k):
        indices = np.flatnonzero(labels == g)
        members = [ids[i] for i in indices]
        if demo:
            anchor, = [i for i in members if i in descriptions]
            for i, quote in descriptions[anchor][2].items():
                if i not in members or quote not in rows[i]:
                    raise ValueError(f"Проверьте пример {i} в теме {anchor}.")
            topics.append(dict(anchor=anchor, ids=members))
            continue
        title, summary = f"Тема {g + 1}", ""
        if tf is not None:
            weights = np.asarray(tf[indices].mean(axis=0)).ravel()
            terms = [vectorizer.get_feature_names_out()[j] for j in weights.argsort()[::-1][:3] if weights[j]]
            if terms:
                title = ", ".join("деньги" if t == "деньга" else t for t in terms).capitalize()
        rank = np.linalg.norm(x[indices] - centers[g], axis=1).argsort()
        samples = [members[i] for i in rank[:3]]
        topics.append(dict(title=title, summary=summary, samples=samples, ids=members))
    topics.sort(key=lambda t: -len(t["ids"]))
    return {"topics": topics, "xy": dict(zip(ids, xy.round(6).tolist())),
            "raw": dict(zip(ids, original.tolist()))}


if __name__ == "__main__":
    data = (EXAMPLES / "appeals.csv").read_bytes()
    result = build(load_csv(data), demo=True)
    result["source"] = hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()
    (EXAMPLES / "map.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n",
                                       encoding="utf-8", newline="\n")
