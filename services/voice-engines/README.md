# 本地音色引擎（创作音色）

`创作音色` 通过本机 ComfyUI 工作流生成音色，下面三个引擎已接入。

## 已接入模型

| 引擎 | 模式 | 模型权重（本地路径） |
|---|---|---|
| Caramel-2 | 预设音色（2 音色 / 6 语气） | `ComfyUI-Shared/models/mlx/caramel-2` |
| Kokoro-82M | 预设音色（54 音色） | `ComfyUI-Shared/models/mlx/Kokoro-82M-bf16` |
| Ming-3.0 TTS 0.5B | 描述造声 / 预设 / 克隆 | `ComfyUI-Shared/models/mlx/Ming-3.0-tts-0.5B-bf16` |

## 权重下载

```bash
HF=/Users/user/ComfyUI-Installs/ComfyUI/ComfyUI/.venv/bin/hf
$HF download mlx-community/Kokoro-82M-bf16 --local-dir /Users/user/ComfyUI-Shared/models/mlx/Kokoro-82M-bf16
$HF download mlx-community/Ming-3.0-tts-0.5B-bf16 --local-dir /Users/user/ComfyUI-Shared/models/mlx/Ming-3.0-tts-0.5B-bf16
$HF download naklecha/caramel-2 config.json tokenizer.json model.safetensors vocoder.safetensors voices.safetensors \
  --local-dir /Users/user/ComfyUI-Shared/models/mlx/caramel-2
```

## 安装到 ComfyUI

1. 将 `workflows/*.json` 复制到 `ComfyUI/user/default/workflows/07_音频/`（本机已装好）。
2. 将 `ai-factory-caramel2` 软链接到 `ComfyUI/custom_nodes/ai-factory-caramel2`，然后**重启 ComfyUI** 注册 `AIFactoryCaramel2` 节点：

```bash
ln -sfn "$PWD/services/voice-engines/ai-factory-caramel2" \
  /Users/user/ComfyUI-Installs/ComfyUI/ComfyUI/custom_nodes/ai-factory-caramel2
```

Kokoro / Ming-3.0 复用 `comfyui-mlx-audio` 的 `MLXVoiceClone` 节点和 `custom_model` 字段，无需重启。

3. Kokoro 的文本前端依赖（本机 ComfyUI 的 venv 已装好）：

```bash
VENV=/Users/user/ComfyUI-Installs/ComfyUI/ComfyUI/.venv
brew install espeak-ng
$VENV/bin/python -m pip install "misaki[zh,ja]" "num2words" phonemizer
$VENV/bin/python -m pip install --only-binary=:all: spacy
```

## 验证节点已注册

重启后在 ComfyUI 打开「创作音色」点右上角刷新，引擎区应出现
`Caramel-2 拟真人声`、`Kokoro-82M`、`Ming-3.0 预设 / 描述造声 / 克隆`，
脚本侧可通过 `curl -s http://127.0.0.1:8188/object_info/AIFactoryCaramel2` 确认。
