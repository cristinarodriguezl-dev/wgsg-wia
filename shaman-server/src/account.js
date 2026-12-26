// Quién llama. El juego manda el pase que Firebase da a cada cuenta al entrar; va firmado por Google y no se puede falsificar.
import { createRemoteJWKSet, jwtVerify } from 'jose'

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

// Devuelve el identificador de la cuenta, o null si el pase falta, ha caducado o no es de este juego.
export async function playerFrom(token, project) {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, googleKeys, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${project}`,
      audience: project,
    })
    return payload.sub || null
  } catch {
    return null
  }
}

// Igual que en el juego (src/account/role.js): administrador es quien tiene un documento en admins/{uid}.
// Se pregunta con el pase de la propia cuenta, así que siguen mandando las reglas de Firestore.
export async function isAdmin(uid, token, project) {
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/admins/${encodeURIComponent(uid)}`
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    await response.body?.cancel()
    return response.ok
  } catch {
    return false
  }
}
