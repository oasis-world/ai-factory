export { createS1Engine } from './stages/s1'
export type { S1Request, S1Result } from './stages/s1'
export { createS2Engine, parsePages } from './stages/s2'
export type { S2PageDraft, S2PanelDraft, S2Request, S2Result } from './stages/s2'
export { createS3Engine } from './stages/s3'
export type {
  S3PanelInput, S3PanelPrompt, S3Request, S3Result,
} from './stages/s3'
export { createS4Enhancer } from './stages/s4'
export type { S4EnhanceResult } from './stages/s4'
export { composePagePrompt } from './stages/page-prompt'
export {
  createOpenAICompatibleProvider,
  OPENCODE_GO_BASE,
  OPENCODE_PRESETS,
} from './providers/openai-compatible'
export type { OpenAICompatibleOptions } from './providers/openai-compatible'
