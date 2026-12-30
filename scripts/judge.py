"""Scores answers with the judge Telegraph publishes, to find out why one of ours was marked down.

It is for diagnosis only. Answers are changed when they are unclear, late or wrong, never to please this model.
Nothing is sent to Telegraph. Runs from .github/workflows/judge.yml.

CASES is JSON, optionally gzipped and base64-encoded: [{"adapter": url, "q": question, "ref": reference, "answers": {label: text}}]
PART, such as 2/8, scores only every eighth case, so that eight copies share the work.
"""
import base64, gzip, hashlib, json, os, sys, urllib.request
import torch
from safetensors import safe_open
from transformers import AutoConfig, PreTrainedTokenizerFast
from transformers.models.deberta_v2.modeling_deberta_v2 import DebertaV2ForSequenceClassification

BASE = "https://github.com/telegraphprotocol/telegraph-foundation/releases/download/minicheck-deberta-v3-large-512-with-ref-v1-with-training-base"
MODEL_SHA256 = "49bca68b9a2988f5ded2fe43407460d1c0e97b42b902ead7d2b699841b84b891"
PARTS = {"attn.query": "attention.self.query_proj", "attn.key": "attention.self.key_proj", "attn.value": "attention.self.value_proj", "attn.out": "attention.output.dense"}


def get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "judge-check"})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        os.rename(path + ".part", path)
    return path


def render(q, ref, answer):
    if not ref.strip():
        return f"### Task:\n{q}\n\n### Answer:\n{answer}"
    return f"### Task:\n{q[:400]}\n\n### Reference:\n{ref[:700]}\n\n### Answer:\n{answer}"


def load_base(folder):
    for name in ("config.json", "tokenizer.json", "model.safetensors"):
        get(f"{BASE}/{name}", f"{folder}/{name}")
    with open(f"{folder}/model.safetensors", "rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == MODEL_SHA256, "the model is not the published one"
    tok = PreTrainedTokenizerFast(tokenizer_file=f"{folder}/tokenizer.json", unk_token="[UNK]", sep_token="[SEP]", pad_token="[PAD]", cls_token="[CLS]", mask_token="[MASK]")
    model = DebertaV2ForSequenceClassification.from_pretrained(folder, config=AutoConfig.from_pretrained(folder, num_labels=2), torch_dtype=torch.float32, attn_implementation="eager")
    return model.eval(), tok


def put_on(model, path):
    """Adds the adapter to the weights and gives back a function that takes it off again."""
    saved = {}
    params = dict(model.named_parameters())
    with safe_open(path, "pt") as f, torch.no_grad():
        meta = f.metadata()
        scale = float(meta["alpha"]) / int(meta["rank"])
        for a in [k for k in f.keys() if k.endswith(".A")]:
            _, layer, *part, _ = a.split(".")
            name = f"deberta.encoder.layer.{layer}.{PARTS['.'.join(part)]}.weight"
            saved[name] = params[name].clone()
            params[name] += (f.get_tensor(a) @ f.get_tensor(a[:-1] + "B")).T * scale
        for ours, theirs in (("classifier.weight", "head.weight"), ("classifier.bias", "head.bias")):
            saved[ours] = params[ours].clone()
            t = f.get_tensor(theirs)
            params[ours].copy_(t.T if t.ndim == 2 else t)

    def off():
        with torch.no_grad():
            for name, value in saved.items():
                params[name].copy_(value)
    return meta, off


def main():
    raw = os.environ["CASES"].strip()
    cases = json.loads(raw if raw[0] in "[{" else gzip.decompress(base64.b64decode(raw)))
    part, of = map(int, os.environ.get("PART", "0/1").split("/"))
    cases = cases[part::of]
    if not cases:
        return
    model, tok = load_base("judge/model")
    for url in dict.fromkeys(c["adapter"] for c in cases):
        meta, off = put_on(model, get(url, f"judge/adapters/{hashlib.sha256(url.encode()).hexdigest()[:16]}.safetensors"))
        for c in (c for c in cases if c["adapter"] == url):
            names = list(c["answers"])
            texts = [render(c["q"], c.get("ref", ""), c["answers"][n]) for n in names]
            length = [len(x) for x in tok(texts)["input_ids"]]
            enc = tok(texts, truncation=True, max_length=int(meta["max_tokens"]), padding=True, return_tensors="pt")
            with torch.no_grad():
                logits = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits
            print(f"\n{meta['intent']}: {c['q'][:150]}")
            for s, n, k in sorted(zip((logits[:, 1] - logits[:, 0]).tolist(), names, length), reverse=True):
                print(f"  {s:8.3f}  {n}{'  (cut: ' + str(k) + ' tokens)' if k > int(meta['max_tokens']) else ''}")
            sys.stdout.flush()
        off()


main()
