import { useRenderProvider } from './imageProviders'
import { pageNegativeOf, pagePromptOf } from './comicPagePrompt'
import { useComicLocalRender } from './useComicLocalRender'
import { useComicLocalUpload } from './useComicLocalUpload'
import { useComicRouterRender } from './useComicRouterRender'
import { useComicConnectorRender } from './useComicConnectorRender'
import { useConnectorWorkflows } from './useConnectorWorkflows'
import type { ComicProject } from './comicStore'
import type { S4Base } from './comicRenderTypes'

export type { RenderProgress, S4Base } from './comicRenderTypes'

/** S4 orchestration: local ComfyUI, cloud Router, or the local connector queue. */
export function useComicS4(base: S4Base) {
  const { provider, select: selectProvider } = useRenderProvider()
  const local = useComicLocalRender(base)
  const cloud = useComicRouterRender(base)
  const connectorWorkflows = useConnectorWorkflows()
  const connector = useComicConnectorRender(base, connectorWorkflows)
  const localUpload = useComicLocalUpload(base)

  return {
    comfy: local.comfy,
    connector: connectorWorkflows,
    provider,
    selectProvider,
    approveImage: local.approveImage,
    uploadingLocal: localUpload.uploading,
    uploadLocalImage: (project: ComicProject, file: File) =>
      void localUpload.uploadLocalImage(project, file),
    renderProgress: local.progress ?? cloud.routerProgress ?? connector.connectorProgress,
    rendering: local.rendering || cloud.routerRendering || connector.connectorRendering,
    stopRender: () => { local.stopRender(); cloud.stopRouter(); connector.stopConnector() },
    renderPage: (project: ComicProject) => void local.render(project),
    renderPageCloud: (project: ComicProject) => {
      const prompt = pagePromptOf(base, project)
      if (prompt) void cloud.renderPageCloud(project, prompt, pageNegativeOf(project))
    },
    renderPageConnector: (project: ComicProject) => void connector.renderViaConnector(project),
  }
}
