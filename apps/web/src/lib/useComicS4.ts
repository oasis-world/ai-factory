import { useRenderProvider } from './imageProviders'
import { useComicLocalRender } from './useComicLocalRender'
import { useComicLocalUpload } from './useComicLocalUpload'
import { useComicConnectorRender } from './useComicConnectorRender'
import { useConnectorWorkflows } from './useConnectorWorkflows'
import { useOutputResolution } from './useOutputResolution'
import type { ComicProject } from './comicStore'
import type { S4Base } from './comicRenderTypes'

export type { RenderProgress, S4Base } from './comicRenderTypes'

/** S4 orchestration: local ComfyUI or the local connector queue (cloud tab is a placeholder). */
export function useComicS4(base: S4Base) {
  const { provider, select: selectProvider } = useRenderProvider()
  const output = useOutputResolution()
  const local = useComicLocalRender(base)
  const connectorWorkflows = useConnectorWorkflows()
  const connector = useComicConnectorRender(base, connectorWorkflows)
  const localUpload = useComicLocalUpload(base)

  return {
    comfy: local.comfy,
    connector: connectorWorkflows,
    provider,
    selectProvider,
    resolution: output.resolution,
    resolutionActions: output.actions,
    approveImage: local.approveImage,
    uploadingLocal: localUpload.uploading,
    uploadLocalImage: (project: ComicProject, file: File) =>
      void localUpload.uploadLocalImage(project, file),
    renderProgress: local.progress ?? connector.connectorProgress,
    rendering: local.rendering || connector.connectorRendering,
    stopRender: () => { local.stopRender(); connector.stopConnector() },
    renderPage: (project: ComicProject) => void local.render(project, output.resolution),
    renderPageConnector: (project: ComicProject) =>
      void connector.renderViaConnector(project, output.resolution),
  }
}
