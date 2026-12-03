import { localCommand, localRoomExists } from './demo.js'

const url = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const shared = Boolean(url && key)
const codePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const legacyPattern = /^[a-z0-9]{6}$/i
export const newId = () => crypto.randomUUID()

export function parseCode(value) {
  const text = value.trim()
  const code = text.includes('#') ? new URLSearchParams(text.slice(text.indexOf('#') + 1)).get('room') || '' : text
  if (codePattern.test(code) || code === 'demo') return code.toLowerCase()
  return legacyPattern.test(code) ? code.toUpperCase() : ''
}

export const archiveCode = code => legacyPattern.test(code)
export const isLocal = code => code === 'demo' || !shared
export const inviteLink = code => location.origin + location.pathname + '#room=' + code
const identityKey = code => 'tripvote:v2:member:' + code
const recentKey = 'tripvote:v2:recent'

export function knownMember(code) {
  return isLocal(code) ? localRoomExists(code) : Boolean(localStorage.getItem(identityKey(code)))
}

export function recentTrip() {
  try {
    const trip = JSON.parse(localStorage.getItem(recentKey))
    return typeof trip?.name === 'string' && typeof trip?.code === 'string' && parseCode(trip.code) === trip.code ? trip : null
  } catch {
    return null
  }
}

export function rememberTrip(room) {
  if (room.code === 'demo') return
  try {
    localStorage.setItem(recentKey, JSON.stringify({ code: room.code, name: room.name }))
  } catch {
    // Recents should not prevent a successfully opened trip from rendering.
  }
}

async function rpc(name, body) {
  const response = await fetch(url + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000)
  })
  if (response.status === 404) throw new Error('setup')
  if (response.status === 429) throw new Error('rate')
  const result = await response.json()
  if (!response.ok) throw new Error(result?.code === 'P0001' ? result.message : 'connection')
  return result
}

export async function roomCommand(code, action, data = {}) {
  if (isLocal(code)) {
    const execute = () => localCommand(code, action, data)
    return navigator.locks ? navigator.locks.request('tripvote:' + code, execute) : execute()
  }
  const storage = identityKey(code)
  let credential = localStorage.getItem(storage)
  if (!credential && ['create', 'join'].includes(action)) {
    credential = newId()
    localStorage.setItem(storage, credential)
  }
  if (!credential) throw new Error('membership')
  return rpc('tripvote_room', { p_code: code, p_credential: credential, p_action: action, p_data: data })
}

export function getArchive(code) {
  if (!shared) throw new Error('setup')
  return rpc('tripvote_archive', { p_code: code })
}

const messages = {
  not_found: 'Não encontrámos esta viagem ou este registo. Confirma o convite e tenta novamente.',
  membership: 'Entra com o teu nome para aceder a esta viagem.',
  forbidden: 'Esta ação está reservada ao organizador ou a quem criou o registo.',
  invalid_invite: 'Cola o link completo ou confirma o código com quem te convidou.',
  invalid: 'Revê os campos e tenta novamente.',
  room_full: 'Esta viagem já tem 32 participantes.',
  limit_reached: 'Atingiste o limite de registos desta viagem.',
  duplicate_option: 'Este destino já faz parte da lista.',
  decided: 'O destino já foi confirmado. Consulta o plano da viagem.',
  decide_first: 'Regista primeiro o destino da viagem.',
  preferences_first: 'É preciso pelo menos uma resposta antes de registar o destino.',
  conflict: 'O grupo alterou este registo. Fecha este formulário e volta a abri-lo para obter a versão atual.',
  setup: 'O serviço de viagens partilhadas precisa de configuração.',
  rate: 'Foram feitos demasiados pedidos. Aguarda um momento e tenta novamente.'
}
export function errorMessage(error) {
  return messages[error.message] || 'Não foi possível concluir a ação. Verifica a ligação e tenta novamente.'
}
