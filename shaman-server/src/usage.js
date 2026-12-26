// Cuenta de respuestas por cuenta y día. El día cambia a las 00:00 UTC, a la vez que el cupo gratuito de Cloudflare.
const today = () => new Date().toISOString().slice(0, 10)

// Apunta una respuesta y devuelve cuántas quedan, o null si ya no quedaba ninguna.
// Se comprueba y se suma en la misma orden, para que dos mensajes a la vez no se salten el límite.
export async function spendReply(db, uid, limit, ctx) {
  const day = today()
  const row = await db
    .prepare(
      `INSERT INTO usage (uid, day, replies) VALUES (?1, ?2, 1)
       ON CONFLICT (uid, day) DO UPDATE SET replies = replies + 1 WHERE replies < ?3
       RETURNING replies`,
    )
    .bind(uid, day, limit)
    .first()
  if (!row) return null
  // Con la primera respuesta del día se borran los días anteriores de esa cuenta.
  if (row.replies === 1) ctx.waitUntil(db.prepare('DELETE FROM usage WHERE uid = ?1 AND day < ?2').bind(uid, day).run())
  return limit - row.replies
}

// Si la IA no ha contestado, esa respuesta no cuenta.
export async function refundReply(db, uid) {
  await db.prepare('UPDATE usage SET replies = replies - 1 WHERE uid = ?1 AND day = ?2 AND replies > 0').bind(uid, today()).run()
}
