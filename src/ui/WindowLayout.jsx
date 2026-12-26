// Disposición común: el mundo se ve a través de una ventana en el centro
// y los controles quedan fuera, en los márgenes.
export default function WindowLayout({ title, left, right, sceneClass = '', className = '', children }) {
  return (
    <div className={`window-layout ${className}`}>
      <aside className="margin margin-left">
        {title && <h1 className="screen-title">{title}</h1>}
        {left}
      </aside>
      <div className="window-frame">
        <div className={`window-glass ${sceneClass}`}>{children}</div>
      </div>
      <aside className="margin margin-right">{right}</aside>
    </div>
  )
}
