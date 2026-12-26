import { useSyncExternalStore } from 'react'

// La disposición del ordenador (márgenes de 280 y ventana de 640) necesita 1268 píxeles de ancho.
// Por debajo de eso, en móviles y tabletas, se usa la compacta.
const query = window.matchMedia('(max-width: 1267px)')

// La clase va en <html> para que todos los estilos del móvil dependan de un solo sitio.
const markPage = () => document.documentElement.classList.toggle('phone', query.matches)
markPage()
query.addEventListener('change', markPage)

function subscribe(onChange) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

// true si la pantalla es pequeña; se actualiza solo al girar el móvil o cambiar el tamaño.
export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches)
