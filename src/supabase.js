import { localCommand } from './demo.js'
import { supabase } from './auth.js'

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
export const isLocal = code => code === 'demo'
export const inviteLink = code => location.origin + location.pathname + '#room=' + code
const legacyKey = code => 'tripvote:v2:member:' + code
const recentKey = account => 'tripvote:account:recent:' + account

function readStored(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function recentTrip(account) {
  try {
    const trip = JSON.parse(readStored(recentKey(account)))
    return typeof trip?.name === 'string' && typeof trip?.code === 'string' && parseCode(trip.code) === trip.code ? trip : null
  } catch {
    return null
  }
}

export function rememberTrip(room, account) {
  if (room.code === 'demo' || !account) return
  try {
    localStorage.setItem(recentKey(account), JSON.stringify({ code: room.code, name: room.name }))
  } catch {
    // Recents should not prevent a successfully opened trip from rendering.
  }
}

async function rpc(name, body) {
  if (!supabase) throw new Error('setup')
  const { data, error, status } = await supabase.rpc(name, body).abortSignal(AbortSignal.timeout(12000))
  if (!error) return data
  if (status === 404) throw new Error('setup')
  if (status === 429) throw new Error('rate')
  if (status === 401) throw new Error('sign_in')
  throw new Error(error.code === 'P0001' ? error.message : 'connection')
}

export async function roomCommand(code, action, data = {}) {
  if (isLocal(code)) {
    const execute = () => localCommand(code, action, data)
    return navigator.locks ? navigator.locks.request('tripvote:' + code, execute) : execute()
  }
  const parameters = { p_code: code, p_action: action, p_data: data }
  const legacy = action === 'read' && readStored(legacyKey(code))
  if (legacy && codePattern.test(legacy)) parameters.p_legacy_credential = legacy
  const room = await rpc('tripvote_room', parameters)
  if (room.linkedLegacy) {
    try { localStorage.removeItem(legacyKey(code)) } catch { /* The server has already consumed this credential. */ }
  }
  return room
}

export function getArchive(code) {
  return rpc('tripvote_archive', { p_code: code })
}

const messages = {
  not_found: 'Não encontrámos esta viagem ou este registo. Confirma o convite e tenta novamente.',
  membership: 'Entra com o teu nome para aceder a esta viagem.',
  forbidden: 'Esta ação está reservada ao organizador ou a quem criou o registo.',
  sign_in: 'Entra com o teu email para continuar.',
  email_send: 'Não foi possível enviar o código. Confirma o email e tenta novamente.',
  otp_invalid: 'O código é inválido ou expirou. Confirma o código ou pede outro.',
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
