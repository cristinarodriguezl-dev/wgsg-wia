// Botones + y − encima de la ventana (además de la rueda del ratón).
export default function ZoomButtons({ onZoom }) {
  return (
    <div className="zoom-buttons">
      <button className="compact" aria-label="Acercar" onClick={() => onZoom(1.3)}>
        +
      </button>
      <button className="compact" aria-label="Alejar" onClick={() => onZoom(1 / 1.3)}>
        −
      </button>
    </div>
  )
}
