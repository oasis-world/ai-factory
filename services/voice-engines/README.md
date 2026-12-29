# 本地音色引擎（创作音色）

本机 Apple Silicon MLX 推理，通过 ComfyUI 工作流驱动；`创作音色` 从 ComfyUI 保存的工作流自动发现引擎，无需维护独立注册表。

## 已接入模型

| 引擎 | 模式 | 本地权重 |
|---|---|---|
| Qwen3-TTS-12Hz-1.7B-VoiceDesign | 描述造声 | `ComfyUI-Shared/models/mlx/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit` |
| Qwen3-TTS-12Hz-1.7B-Base | 参考克隆 / 长文工程引擎 | `ComfyUI-Shared/models/mlx/Qwen3-TTS-12Hz-1.7B-Base-8bit` |
| Qwen3-TTS-12Hz-1.7B-CustomVoice | 9 个预设音色 | `ComfyUI-Shared/models/mlx/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit` |
| VoxCPM2 | 描述造声 / 克隆 / 长文工程引擎 | `ComfyUI-Shared/models/mlx/VoxCPM2-8bit` |
| Kokoro-82M | 54 预设音色 | `ComfyUI-Shared/models/mlx/Kokoro-82M-bf16` |
| Caramel-2 | 2 音色 / 6 语气 | `ComfyUI-Shared/models/mlx/caramel-2` |

所有权重均已安装在 `/Users/user/ComfyUI-Shared/models/mlx/`，无需额外下载。

## 安装到 ComfyUI

1. 将 `workflows/*.json` 同步到 `ComfyUI/user/default/workflows/07_音频/`（本机已同步）。
2. 软链自定义节点并**重启 ComfyUI** 以注册（本机已软链）：

```bash
ln -sfn "$PWD/services/voice-engines/ai-factory-caramel2" \
  /Users/user/ComfyUI-Installs/ComfyUI/ComfyUI/custom_nodes/ai-factory-caramel2
```

3. 验证节点已注册：

```bash
for n in AIFactoryCaramel2 MLXVoiceClone; do
  curl -s "http://127.0.0.1:8188/object_info/$n" | head -c 80; echo "  <- $n"
done
```
