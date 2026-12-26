"""ComfyUI node for naklecha/caramel-2 (Apple Silicon MLX, 48 kHz).

Produces a ComfyUI AUDIO tensor so the existing SaveAudio / PreviewAudio nodes
and AI Factory's Voice Studio workflows work unchanged.

Setup:
  1. Download weights into ComfyUI-Shared/models/mlx/caramel-2
     (config.json, tokenizer.json, model.safetensors, vocoder.safetensors, voices.safetensors)
  2. Symlink this folder into ComfyUI/custom_nodes/ai-factory-caramel2
"""
import gc
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
import torch

NODE_DIR = Path(__file__).resolve().parent
if str(NODE_DIR) not in sys.path:
    sys.path.insert(0, str(NODE_DIR))

from caramel import CaramelEngine, STYLES, VOICES  # noqa: E402

_ENGINE = None
_ENGINE_DIR = None


def _weights_dir() -> Path:
    import folder_paths

    roots = [Path(folder_paths.models_dir)]
    try:
        roots.extend(Path(p) for p in folder_paths.get_folder_paths("mlx"))
    except Exception:
        pass
    for root in roots:
        candidate = root / "caramel-2"
        if (candidate / "model.safetensors").is_file():
            return candidate
    return roots[-1] / "caramel-2"


def _get_engine(weights_dir: Path):
    global _ENGINE, _ENGINE_DIR
    if not (weights_dir / "model.safetensors").is_file():
        raise FileNotFoundError(
            f"找不到 caramel-2 权重：{weights_dir}。请下载 naklecha/caramel-2 的 "
            "config.json / tokenizer.json / model.safetensors / vocoder.safetensors / voices.safetensors。"
        )
    if _ENGINE is None or _ENGINE_DIR != weights_dir:
        _ENGINE = CaramelEngine(weights_dir)
        _ENGINE_DIR = weights_dir
    return _ENGINE


class AIFactoryCaramel2:
    """Natural human-sounding speech with 2 voices and 6 delivery tones."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "text": ("STRING", {"multiline": True, "default": "Hello, it is so nice to meet you."}),
                "voice": (list(VOICES), {"default": VOICES[0]}),
                "tone": (list(STYLES.keys()), {"default": "normal"}),
                "seed": ("INT", {"default": 697, "min": 0, "max": 0xFFFFFFFF, "control_after_generate": True}),
                "steps": ("INT", {"default": 10, "min": 2, "max": 32}),
                "best_of": ("INT", {"default": 1, "min": 1, "max": 4}),
                "unload_after": ("BOOLEAN", {"default": True}),
            }
        }

    RETURN_TYPES = ("AUDIO",)
    FUNCTION = "generate"
    CATEGORY = "audio/mlx"

    def generate(self, text, voice, tone, seed, steps, best_of, unload_after=True):
        global _ENGINE, _ENGINE_DIR
        if not text or not text.strip():
            raise ValueError("AIFactoryCaramel2 requires non-empty text.")
        weights_dir = _weights_dir()
        engine = _get_engine(weights_dir)
        with tempfile.TemporaryDirectory(prefix="caramel2-") as tmp:
            out_path = Path(tmp) / "caramel.wav"
            engine.generate(
                text.strip(),
                voice=voice,
                style=tone,
                seed=int(seed),
                steps=int(steps),
                best_of=int(best_of),
                output=out_path,
            )
            wav, sample_rate = sf.read(str(out_path), dtype="float32")
        if wav.ndim == 1:
            wav = wav[:, None]
        waveform = torch.from_numpy(np.ascontiguousarray(wav.T)).unsqueeze(0)
        if unload_after:
            _ENGINE = None
            _ENGINE_DIR = None
            gc.collect()
            try:
                import mlx.core as mx

                mx.clear_cache()
            except Exception:
                pass
        return ({"waveform": waveform, "sample_rate": int(sample_rate)},)


NODE_CLASS_MAPPINGS = {"AIFactoryCaramel2": AIFactoryCaramel2}
NODE_DISPLAY_NAME_MAPPINGS = {"AIFactoryCaramel2": "AI Factory Caramel-2 (MLX 48kHz)"}
