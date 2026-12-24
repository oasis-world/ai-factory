# 本机 ComfyUI 文生图 / 图生图工作流速度测试（2026-12-24，最新剩余名单）

## 说明
- 已删除多批工作流及其独占模型，本表统计**当前剩余的 11 个工作流**（9 个文生图 + 2 个图生图）。
- 按**最短一次实测耗时升序**排列（最短在最上面）；有多轮测值的显示为 `最短 → 复测`。
- 测试条件：共享狐狸文生图提示词 / 水彩图生图指令，参考图 `~/Downloads/Anima_00198_猫.png`（1024×1024），全部统一 1024×1024 输出。
- 耗时 = ComfyUI `execution_start` → `execution_success`（含模型加载、采样、解码）；单步耗时来自日志进度条。
- 环境：ComfyUI 0.49.3，Apple M1 Max 64GB，MPS。
- 数据来自删除前的原有测试，尚未在干净环境下重跑。

## 统计表
| # | 工作流（类型） | 耗时 (s) | 模型 / 单步 |
|---|----------------|-----------|-------------|
| 1 | FLUX.2 Klein MLX（文生图） | 33.4 → 227.8 | MLX Q4 / 4步 / 7.5s·it（复测 53.2） |
| 2 | FLUX.2 Klein MLX Uncensored（文生图） | 38.3 → 200.5 | MLX Q4 unc / 4步 / 8.8s·it（复测 47.2） |
| 3 | 漫画 01 日式漫画（文生图） | 221.7 | SDXL+LoRA / 28步 / 7.4s·it |
| 4 | 漫画 02 美式漫画（文生图） | 224.1 | SDXL+LoRA / 28步 / 7.6s·it |
| 5 | Anima Base v1 + Turbo LoRA（文生图） | 240.6 | 8步 / 27.1s·it |
| 6 | 漫画 03 复古漫画（文生图） | 294.7 | SDXL+LoRA / 28步 / 10.2s·it |
| 7 | 漫画 04 Comic-SDXL（文生图） | 346.8 | SDXL+LoRA / 28步 / 12.0s·it |
| 8 | FLUX.2 Klein MLX 图生图 Uncensored（图生图） | 354.1 | MLX Q4 unc / 4步 / 83.8s·it |
| 9 | 漫画 05 Vintage Magazine（文生图） | 382.6 | SDXL+LoRA / 28步 / 13.1s·it |
| 10 | FLUX.2 Klein MLX 图生图（图生图） | 395.9 | MLX Q4 / 4步 / 91.8s·it |
| 11 | 漫画 06 2000s Indie Comic（文生图） | 427.9 | SDXL+LoRA / 28步 / 14.8s·it |

## 异常提示
- 同一套 FLUX.2 Klein MLX 配置首跑 33.4s（7.5s/it），长序列后复测 227.8s（53.2s/it），差异 6.8 倍。
- 漫画 01→06 同为 SDXL + 28 步，单步从 7.4 逐级涨到 14.8s/it（221.7s → 427.9s）。
- 两项 FLUX.2 Klein MLX 图生图同为 4 步却要 354～396s（83.8～91.8s/it），比同模型文生图首跑慢约 9～12 倍。
- 以上仍指向长序列测试时的内存/swap/设备状态退化；严格横向对比仍建议在重启后的干净环境重跑。

## 产物位置
- 生成图：`~/ComfyUI-Shared/output/benchmark/`
- 参考图：`~/ComfyUI-Shared/input/benchmark-ref-cat-1024.png`
