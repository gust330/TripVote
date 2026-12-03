export const PREFERENCES = [
  { key: 'types', title: 'Estilo de viagem', values: { praia: 'Praia', cidade: 'Cidade', montanha: 'Montanha', parque: 'Parque temático', festival: 'Festival', roadtrip: 'Road trip' } },
  { key: 'months', title: 'Meses disponíveis', values: Object.fromEntries(
    ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'].map((name, index) => [String(index + 1), name])
  ) },
  { key: 'duration', title: 'Duração', values: { '3d': '3 dias', '5d': '5 dias', '7d': '7 dias', '10d': '10 dias' } },
  { key: 'budget', title: 'Orçamento por pessoa', values: { low: 'Até 300 €', mid: '300–600 €', high: '600–1.000 €', flex: 'Mais de 1.000 €' } },
  { key: 'activities', title: 'Atividades', values: { praia_act: 'Desportos aquáticos', hiking: 'Caminhadas', noitada: 'Bares e vida noturna', gastronomia: 'Gastronomia', museus: 'Museus e cultura', compras: 'Compras', relaxar: 'Relaxar', aventura: 'Aventura', fotos: 'Fotografia', festas: 'Festas e eventos' } }
]

export const EMPTY_PREFERENCES = { types: [], months: [], duration: [], budget: '', activities: [] }
export const BOOKING_CATEGORIES = { stay: 'Alojamento', transport: 'Transporte', other: 'Outra' }
export const dateLabel = (date, options = { day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('pt-PT', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))

export function dateRange(start, end) {
  if (!start || !end) return 'Datas por definir'
  const format = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return format.formatRange(new Date(start + 'T00:00:00Z'), new Date(end + 'T00:00:00Z'))
}

export const money = cents => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(cents / 100)
export const centsFromForm = value => Math.round(Number(value || 0) * 100)
export const initials = name => name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('pt-PT')

export function safeLink(value) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export function ranking(votes, field, values) {
  return Object.entries(values).map(([id, name]) => ({
    id, name, count: votes.filter(vote => Array.isArray(vote[field]) ? vote[field].includes(id) : vote[field] === id).length
  })).filter(row => row.count).sort((a, b) => b.count - a.count)
}

export function itemsOf(room, kind) {
  return Object.values(room.plan.items).filter(item => item.kind === kind)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') ||
      (a.time || '99:99').localeCompare(b.time || '99:99') || a.added.localeCompare(b.added) || a.id.localeCompare(b.id))
}

export function calculateFinances(expenses, members) {
  const balances = Object.fromEntries(members.map(({ id }) => [id, 0]))
  let total = 0
  for (const { amount, person, people } of expenses) {
    total += amount
    balances[person] += amount
    const split = [...people].sort()
    const share = Math.floor(amount / split.length)
    const remainder = amount % split.length
    split.forEach((id, index) => { balances[id] -= share + Number(index < remainder) })
  }
  const senders = Object.entries(balances).filter(([, value]) => value < 0)
  const recipients = Object.entries(balances).filter(([, value]) => value > 0)
  const transfers = []
  let i = 0
  let j = 0
  while (i < senders.length && j < recipients.length) {
    const sender = senders[i]
    const recipient = recipients[j]
    const amount = Math.min(-sender[1], recipient[1])
    transfers.push({ from: sender[0], to: recipient[0], amount })
    sender[1] += amount
    recipient[1] -= amount
    if (!sender[1]) i++
    if (!recipient[1]) j++
  }
  return { total, transfers }
}

function calendarText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/([,;])/g, '\\$1')
}

function calendarLine(line) {
  const encoder = new TextEncoder()
  const parts = ['']
  let bytes = 0
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      parts.push(' ')
      bytes = 1
    }
    parts[parts.length - 1] += character
    bytes += size
  }
  return parts.join('\r\n')
}

export function makeCalendar(activities, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const events = activities.filter(item => item.date).flatMap(item => {
    const date = item.date.replaceAll('-', '')
    return ['BEGIN:VEVENT', 'UID:' + item.id + '@tripvote', 'DTSTAMP:' + stamp,
      item.time ? 'DTSTART:' + date + 'T' + item.time.replace(':', '') + '00' : 'DTSTART;VALUE=DATE:' + date,
      'SUMMARY:' + calendarText(item.title), 'LOCATION:' + calendarText(item.place || ''),
      'DESCRIPTION:' + calendarText(item.notes || ''), 'END:VEVENT']
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TripVote//Roteiro//PT', ...events, 'END:VCALENDAR', '']
    .map(calendarLine).join('\r\n')
}

export function downloadCalendar(activities) {
  const url = URL.createObjectURL(new Blob([makeCalendar(activities)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'tripvote-roteiro.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
