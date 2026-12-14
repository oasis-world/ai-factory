import { createPromptEngine } from '@prompt-engine'
import type { ArtisticStyle, ExpandedPrompt, PromptRequest } from '@prompt-types'
import type { LLMProvider, LLMUsage } from '@llm'
import { asPromptProvider } from '../providers/llm-as-prompt-provider'

export interface S3PanelInput {
  id: string
  pageIndex: number
  panelIndex: number
  text: string
  note: string
  shape: string
}

export interface S3Request {
  title: string
  outline: string
  panels: S3PanelInput[]
  /** Carried through as styleId only; no style preset is defaulted or applied. */
  style?: ArtisticStyle
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
}

export interface S3PanelPrompt {
  panelId: string
  prompt: ExpandedPrompt
}

export interface S3Result {
  prompts: S3PanelPrompt[]
  model: string
  provider: string
  usage: LLMUsage
  durationMs: number
}

const ASPECT_RATIO: Record<string, string> = {
  wide: '16:9', tall: '9:16', square: '1:1',
}
// Workflows carry their own negative prompt; we never inject one from S3.
const NEGATIVE_PROMPT = ''

/**
 * CAT IN THE SHELL art direction for the scene fields themselves (keep the
 * title match in sync with apps/web/src/lib/seriesStyle.ts, where the same
 * lock is inserted into the finished prompt at polish/render time). Without
 * this the LLM freely invents off-style clothing, palette and materials
 * (trench coats, blue dusk, warm shop-window glow, carbon-fiber limbs) that
 * the appended lock then has to fight.
 */
const SERIES_GUIDANCE_RE = /cat in the shell|壳中猫/i
const SERIES_GUIDANCE = '【系列画风约束】统一为128/180母版画风并叠加00224广告牌场景设定：所有人物、动物、建筑、机器都是黑白灰单色（天空、街道与建筑同为灰白色），只有眼睛、能量核和指示灯是橙色发光；机械与义肢主体是骨白色风化划痕钛甲、分段甲片与圆形关节轴，露出金属肌腱、深色人造肌肉纤维、神经线缆、肋骨与脊柱结构；粗黑墨线、强明暗对比、深色或雾背景。屏幕或广告牌作为正文主体时（三层楼尺度、仰拍、人物小在屏幕正下方台阶、屏幕内明亮四周幽暗），屏幕只显示黑白灰骨骼钛甲机器人或银白机械臂握拳（可带烟尘放射线），肋骨间橙色能量核、双眼橙色发光、指节与关节嵌淡金电路纹，冷白银屏幕光作主光源照亮人物半张脸，前景用开裂湿沥青与水洼倒影收尾。义肢与机械结构必须完整露出，不得用外套、长衣或阴影遮挡，面部与眼睛必须清晰可见。人类角色一律按真人义肢改造定版：保留有机血肉身体一侧，义肢只替换缺失的肢体或器官（如单侧手臂、小腿与一只机械眼），不得画成整身机器人或全身装甲（屏幕内影像与独立机器的整身骨骼机器人除外，那是机器本体或屏幕影像，不是人类角色），左右必须严格不对称：一侧血肉有机、保留真实皮肤与衣物质感，另一侧机械义肢，两侧质感分明，禁止左右对称的全机械身体；成年人物面孔硬朗写实、五官立体粗粝、年龄感与风霜感要足，禁止偶像化美颜脸型。本书男主角固定定版（每页一致）：短乱黑发，硬朗成年男性脸，右臂整条机械义肢、右小腿机械义肢、右眼橙色发光机械眼，左侧为血肉有机身体，义肢部位不被衣物遮挡，男主角的义肢腿完整入画、不得被画框裁切。街道与建筑背景优先使用无招牌的灰白立面、卷帘门和玻璃幕墙，带招牌的店面不得作背景，广告牌或屏幕只在正文是主体时出现且只显示无文字的黑白灰机械影像，画面中不得出现彩色招牌、彩色广告和任何可读或乱码文字。甲片表面必须哑光粗糙、布满划痕与污渍，磨损集中在关节与边缘。禁止青绿与饱和蓝调、蓝天、暖黄窗光与橙色环境光、碳纤维义肢、光滑锃亮如新的表面（冷白银屏幕光除外）。构图必须严格执行正文片段指定的视角、朝向与行走方向；画面提示与正文片段中的次要元素（道具、动物）不得省略。主体、细节、光线与配色字段一律按以上约束填写，不要另创服装式样与色调。'

function ideaFor(req: S3Request, panel: S3PanelInput): string {
  return [
    `【作品】${req.title.trim() || '（未填写）'}`,
    `【这一页的想法】${req.outline.trim().slice(0, 300) || '（未填写）'}`,
    `【位置】第 ${panel.pageIndex} 页第 ${panel.panelIndex} 格`,
    `【画面提示】${panel.note.trim() || '（无）'}`,
    `【正文片段】${panel.text.trim() || '（无）'}`,
    SERIES_GUIDANCE_RE.test(req.title) ? SERIES_GUIDANCE : '',
  ].filter(Boolean).join('\n')
}

/** S3 engine: approved panels → structured image prompts via the Prompt Engine. */
export function createS3Engine(llm: LLMProvider) {
  return {
    async generate(req: S3Request, model: string): Promise<S3Result> {
      const started = Date.now()
      const { provider, usage } = asPromptProvider(llm, req.signal)
      const engine = createPromptEngine(provider)
      const prompts: S3PanelPrompt[] = []
      const total = req.panels.length
      for (const [index, panel] of req.panels.entries()) {
        if (req.signal?.aborted) throw new Error('生成已取消')
        const request: PromptRequest = {
          idea: ideaFor(req, panel),
          style: req.style,
          aspectRatio: ASPECT_RATIO[panel.shape] ?? '16:9',
          detailLevel: 'detailed',
          negativePrompt: NEGATIVE_PROMPT,
        }
        const expanded = await engine.expand(request, model)
        prompts.push({ panelId: panel.id, prompt: expanded })
        req.onProgress?.(index + 1, total)
      }
      return {
        prompts, model, provider: llm.id, usage, durationMs: Date.now() - started,
      }
    },
    /** Rebuild English fields from an edited Chinese description (one panel). */
    async translate(chinesePrompt: string, style: ArtisticStyle | undefined, model: string, signal?: AbortSignal) {
      const started = Date.now()
      const { provider, usage } = asPromptProvider(llm, signal)
      const engine = createPromptEngine(provider)
      const prompt = await engine.toEnglish(chinesePrompt, style, model)
      return { prompt, usage, durationMs: Date.now() - started }
    },
  }
}
