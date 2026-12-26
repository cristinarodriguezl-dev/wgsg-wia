import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Tipografía Nunito (incluida en el proyecto, sin depender de internet).
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/600.css'
import '@fontsource/nunito/700.css'
import './index.css'
import App from './App.jsx'
import { loadCreatureSprites } from './render/pixelCreature.js'

// Las imágenes de las criaturas se cargan antes de mostrar el juego (son pequeñas).
loadCreatureSprites().then(() =>
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
