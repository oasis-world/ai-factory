import { createContext, useContext } from 'react'

export interface ModelPicker {
  open: () => void
  label: string
}

export const ModelPickerContext = createContext<ModelPicker>({ open: () => {}, label: 'qwen4:35b' })

export function useModelPicker(): ModelPicker {
  return useContext(ModelPickerContext)
}
