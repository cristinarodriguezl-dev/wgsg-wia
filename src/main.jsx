import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Tipografía Nunito (incluida en el proyecto, sin depender de internet).
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/600.css'
import '@fontsource/nunito/700.css'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
