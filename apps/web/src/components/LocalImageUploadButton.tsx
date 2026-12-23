import { useRef } from 'react'

interface Props {
  label: string
  disabled?: boolean
  ghost?: boolean
  title?: string
  /** File-picker filter; defaults to images (card 06 passes video types). */
  accept?: string
  onFile: (file: File) => void
}

/** Button that opens the local file picker and hands the chosen image up. */
export function LocalImageUploadButton({ label, disabled, ghost, title, accept = 'image/*', onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <button
        type="button"
        className={`btn small${ghost ? ' ghost' : ''}`}
        disabled={disabled}
        title={title}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Reset so picking the same file again still fires onChange.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </>
  )
}
