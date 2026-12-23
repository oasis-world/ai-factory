import { useCallback, useState } from 'react'
import { loadProjects, newId, saveProjects, type ComicProject } from './comicStore'
import { clearJobs } from './comicJobs'
import { deleteCloudComicProject } from './cloudComic'

/** Project list, selection and persistence shared by every Comic Factory stage. */
export function useComicProjects() {
  const [projects, setProjects] = useState<ComicProject[]>(loadProjects)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const update = useCallback((next: ComicProject[]) => {
    setProjects(next)
    saveProjects(next)
  }, [])

  const createProject = useCallback((title: string, outline: string) => {
    const project: ComicProject = {
      id: newId(), title, outline,
      createdAt: Date.now(), segments: [], pages: [], prompts: [], images: [],
      composed: [], videos: [], exports: [],
    }
    update([project, ...projects])
    setSelectedId(project.id)
    return project.id
  }, [projects, update])

  const updateProject = useCallback((id: string, patch: Partial<ComicProject>) => {
    update(projects.map((project) => project.id === id ? { ...project, ...patch } : project))
  }, [projects, update])

  const deleteProject = useCallback((id: string) => {
    update(projects.filter((project) => project.id !== id))
    clearJobs(id)
    setSelectedId(null)
    // 已发布的云端副本一并删掉（best effort：未发布/无云端会话时静默跳过）。
    void deleteCloudComicProject(id)
  }, [projects, update])

  return {
    projects, selectedId, setSelectedId, update,
    createProject, updateProject, deleteProject,
  }
}
