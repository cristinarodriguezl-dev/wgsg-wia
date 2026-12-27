// Filtro de textos del chat con el chamán. Va por palabras: para lo evidente, no todo.
// Lo usan el juego, antes de mandar nada, y el intermediario (shaman-server), que no puede fiarse del navegador.

// Sin tildes, en minúsculas y con las letras repetidas juntas, para que «Seeexo» también se reconozca.
export const simplify = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(.)\1{2,}/g, '$1')

// Si el jugador habla de hacerse daño, el juego deja el papel y contesta él.
const SELF_HARM =
  /\b(suicid\w*|(quiero|voy a|quisiera|ganas de|pienso en|me gustaria) (morir(me)?|matarme|desaparecer para siempre|quitarme la vida)|no quiero (seguir )?(vivir|viviendo)|autolesi\w*|cortarme las venas|hacerme dano|kill myself|want to die)\b/

const UNSUITABLE =
  /\b(sexo|sexual\w*|porno\w*|desnud[oa]s?|follar\w*|foll[oa]me|pene|polla|vagina|cono|tetas|masturb\w*|orgasm\w*|viola(r|cion|dor)\w*|pedofil\w*|pederast\w*|puta\w*|puto\w*|maricon\w*|nazi\w*|hitler|negrata\w*|sudaca\w*|cocaina|porn|nude\w*|fuck\w*|nigg\w*)\b/

// Enlaces, correos y teléfonos: ni se mandan a la IA ni se aceptan de ella.
const CONTACT = /https?:|www\.|\b\S+@\S+\.\S+|(?:\d[\s.-]?){9,}/

// Devuelve el problema del texto, o null si es adecuado.
export function checkText(text) {
  const plain = simplify(text)
  if (SELF_HARM.test(plain)) return 'self-harm'
  if (UNSUITABLE.test(plain) || CONTACT.test(plain)) return 'unsuitable'
  return null
}
