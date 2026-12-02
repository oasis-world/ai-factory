import { createContext, useContext } from 'react'

export interface ModelPicker {
  open: () => void
  label: string
}

export const ModelPickerContext = createContext<ModelPicker>({ open: () => {}, label: 'qwen3:8b' })

export function useModelPicker(): ModelPicker {
  return useContext(ModelPickerContext)
}
