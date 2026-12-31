"""Long-lived Pokka 1.1 TTS worker for the local Audio Studio (JSON lines over stdio).

Request  (stdin, one JSON per line):
  {"id": "...", "text": "...", "lang": "zh", "voice": "zh",
   "variety": null, "out": "/abs/seg-000.wav", "temp": 0.25,
   "max_pause_seconds": 0.6}

Response (stdout, one JSON per line):
  {"id": "...", "ok": true, "duration_sec": 12.3}
  {"id": "...", "ok": false, "error": "..."}
"""

from __future__ import annotations

import json
import os
import re
import sys
import wave

import numpy as np

SAMPLE_RATE = 24000
YEAR_RE = re.compile(r"(?<![\dA-Za-z./\-])((?:19|20)\d{2})(?!\d)")
YEAR_DIGITS = str.maketrans("0123456789", "零一二三四五六七八九")
# Directly-following units mean the number is a quantity, not a year.
QUANTITY_NEXT = set("个月日号个次人元块角分万亿千百十点名条项倍天周届期度米克斤%％岁")


def normalize_year_readings(text: str, lang: str) -> str:
    """Read standalone 4-digit years digit-by-digit in Chinese (2026 -> 二零二六).

    Pokka's zh normalizer only knows a number is a year when written as `2026年`;
    a bare `2026，关于…` falls back to the cardinal reading `二千零二十六`.
    Dates/ranges/decimals and quantity contexts are left to Pokka's normalizer.
    """
    if lang not in ("zh", "yue"):
        return text
    # Pokka's normalizer reads `—` ranges as 到 but not the tilde variants.
    text = re.sub(r"(?<=\d)\s*[~～]\s*(?=\d)", "到", text)
    parts: list[str] = []
    last = 0
    skip_until = 0
    for match in YEAR_RE.finditer(text):
        start, end = match.span()
        if start < skip_until:
            continue
        if text[:start].endswith(("¥", "￥", "$", "第")):
            continue
        space_end = end
        while space_end < len(text) and text[space_end] in " 　":
            space_end += 1
        rest = text[space_end:]
        nxt = rest[:1]
        # Ranges/dates like 2026—2027年 or 2026-12-31 are already normalized well;
        # skip the second year of a range too so neither side is rewritten.
        if nxt in ("—", "–", "-", "/") and rest[1:2].isdigit():
            second = re.match(r"\s*(?:19|20)\d{2}(?!\d)", rest[1:])
            if second:
                skip_until = space_end + 1 + second.end()
            continue
        if nxt == "." and rest[1:2].isdigit():
            continue
        if nxt and nxt.isdigit():
            continue
        if nxt == "年":
            parts.append(text[last:start])
            parts.append(match.group(1).translate(YEAR_DIGITS))
            last = space_end  # drop spaces between the year and 年
            continue
        if nxt and nxt in QUANTITY_NEXT:
            continue
        parts.append(text[last:start])
        parts.append(match.group(1).translate(YEAR_DIGITS))
        last = end
    parts.append(text[last:])
    return "".join(parts)
PROTO = sys.stdout
sys.stdout = sys.stderr  # keep protocol lines clean if a dependency prints


def write_wav(path: str, wav: np.ndarray) -> float:
    data = np.nan_to_num(np.asarray(wav, dtype=np.float32), nan=0.0, posinf=1.0, neginf=-1.0)
    data = np.clip(data, -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(pcm.tobytes())
    return len(data) / float(SAMPLE_RATE)


def send(payload: dict) -> None:
    PROTO.write(json.dumps(payload, ensure_ascii=False) + "\n")
    PROTO.flush()


VOICE_CACHE: dict[tuple[str, int, int], np.ndarray] = {}


def resolve_voice(tts, request: dict):
    """Clone from the uploaded reference clip (10 s VAD-trimmed) or use a built-in id."""
    voice_file = request.get("voice_file")
    if not voice_file:
        return request.get("voice") or None
    stat = os.stat(voice_file)
    key = (voice_file, stat.st_mtime_ns, stat.st_size)
    if key not in VOICE_CACHE:
        if len(VOICE_CACHE) >= 8:
            VOICE_CACHE.clear()
        VOICE_CACHE[key] = tts.encode_voice(voice_file, max_seconds=10.0)
    return VOICE_CACHE[key]


def synthesize(tts, request: dict):
    """Generate speech; Pokka's default 300-step (24 s) chunk cap truncates long
    Chinese chunks mid-sentence, so raise max_steps and retry on hit_cap."""
    text = str(request.get("text", "")).strip()
    if not text:
        raise ValueError("empty text")
    lang = str(request.get("lang") or "zh")
    text = normalize_year_readings(text, lang)
    max_pause = request.get("max_pause_seconds", 0.6)
    voice = resolve_voice(tts, request)
    # 1 step = 80 ms of audio; 8 steps per input char + 200 covers every script
    # with wide margin for Pokka's internal chunk size (<= ~146 CJK chars).
    max_steps = max(600, min(2000, 8 * len(text) + 200))
    for _ in range(3):
        wav, info = tts.generate(
            text,
            lang,
            voice=voice,
            variety=request.get("variety") or None,
            temp=float(request.get("temp", 0.25)),
            max_pause_seconds=None if max_pause is None else float(max_pause),
            max_steps=max_steps,
        )
        if not any(chunk.get("hit_cap") for chunk in info.get("chunks") or []):
            return wav
        max_steps = min(6000, max_steps * 2)
    raise RuntimeError("Pokka 输出触发了步数上限（hit_cap），音频被截断，已放弃该次合成。")


def main() -> int:
    from pokka import PokkaTTS

    local_bundle = os.path.join("data", "pokka")
    model = os.environ.get("POKKA_MODEL") or (
        local_bundle if os.path.isfile(os.path.join(local_bundle, "pokka-q8", "config.json"))
        else "bgub/pokka"
    )
    variant = os.environ.get("POKKA_VARIANT", "pokka")
    backend = os.environ.get("POKKA_BACKEND", "auto")
    try:
        tts = PokkaTTS.from_pretrained(model, variant=variant, backend=backend)
    except Exception as exc:  # noqa: BLE001 - surface load failures to the Node client
        send({"ready": False, "error": f"Pokka 加载失败：{exc}"})
        return 1
    send({"ready": True, "backend": tts.backend})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        request: dict = {}
        try:
            request = json.loads(line)
            if request.get("cmd") == "quit":
                break
            out = str(request["out"])
            wav = synthesize(tts, request)
            duration = write_wav(out, wav)
            send({"id": request.get("id"), "ok": True, "duration_sec": duration})
        except Exception as exc:  # noqa: BLE001 - report per-request failures
            send({"id": request.get("id"), "ok": False, "error": str(exc)[:400]})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
