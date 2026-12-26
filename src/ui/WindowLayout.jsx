import { usePhone } from './usePhone.js'

// Disposición común: el mundo se ve a través de una ventana en el centro
// y los controles quedan fuera, en los márgenes.
// En pantallas pequeñas hay un solo margen, debajo de la ventana (o a su lado, con el móvil tumbado),
// y back y next quedan fijos en una barra al final.
// En la partida (con tabs) la ventana ocupa casi todo y el margen solo sale, por encima de ella, si hay algo en left.
export default function WindowLayout({ title, left, right, back, next, tabs, sceneClass = '', className = '', children }) {
  const phone = usePhone()
  // La ventana lleva key para que React la conserve (y no se vuelva a dibujar todo) al pasar de una disposición a otra.
  const windowFrame = (
    <div className="window-frame" key="window">
      <div className={`window-glass ${sceneClass}`}>{children}</div>
    </div>
  )
  const heading = title && <h1 className="screen-title">{title}</h1>

  if (phone) {
    return (
      <div className={`window-layout ${className}`}>
        {windowFrame}
        <div className="phone-side" key="side">
          {(!tabs || left) && (
            <aside className="margin">
              {heading}
              {left}
              {right}
            </aside>
          )}
          {tabs}
          <div className="phone-bar">
            {back}
            {next}
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className={`window-layout ${className}`}>
      <aside className="margin margin-left" key="left">
        {heading}
        {left}
        {back && <div className="margin-spacer" />}
        {back}
      </aside>
      {windowFrame}
      <aside className="margin margin-right" key="right">
        {right}
        {next && <div className="margin-spacer" />}
        {next}
      </aside>
    </div>
  )
}
