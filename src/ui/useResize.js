import { useEffect } from 'react'

// Avisa del tamaño del hueco (ref) cuando cambia, por ejemplo al girar el móvil.
export function useResize(ref, onResize) {
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => onResize(entry.contentRect.width, entry.contentRect.height))
    observer.observe(ref.current)
    return () => observer.disconnect()
    // onResize solo usa refs, así que no hace falta volver a observar si cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref])
}
