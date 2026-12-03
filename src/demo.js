const host = '065a873c-e806-461b-9f28-234595896bee'
const ines = '7053cb1d-b2dc-4596-b39e-ecca1ad429f4'
const diogo = '62240f4d-5446-47f6-a8d6-76bd8097cda9'
const bia = '77057eb1-60b7-45e8-970d-f22f06aeb3c4'
const added = '2026-01-01T00:00:00.000Z'
const key = 'tripvote:v2:demo'
const destination = '2bd79d69-2673-4647-b2d0-44408d18ba09'

export function emptyPlan() {
  return { destination: null, start: '', end: '', budget: 0, options: {}, choices: {}, preferences: {}, items: {} }
}

function sample() {
  const now = new Date()
  const year = now < new Date(now.getFullYear(), 4, 21) ? now.getFullYear() : now.getFullYear() + 1
  const day = n => year + '-05-' + n
  const members = [{ id: host, name: 'Alex' }, { id: ines, name: 'Inês' }, { id: diogo, name: 'Diogo' }, { id: bia, name: 'Bia' }]
  const entries = [
    { kind: 'activity', title: 'Chegada ao Funchal', date: day(21), time: '14:30', place: 'Aeroporto da Madeira', notes: 'Levantar o carro antes de seguir para o alojamento.' },
    { kind: 'activity', title: 'Jantar na Zona Velha', date: day(21), time: '19:30', place: 'Funchal' },
    { kind: 'activity', title: 'Trilho da Ponta de São Lourenço', date: day(22), time: '09:00', place: 'Caniçal', notes: 'Levar água e confirmar as condições do percurso.' },
    { kind: 'activity', title: 'Piscinas naturais de Porto Moniz', date: '', time: '', notes: 'Escolher o dia em função do tempo.' },
    { kind: 'booking', title: 'Apartamento no Funchal', category: 'stay', date: day(21), done: true },
    { kind: 'booking', title: 'Carro de aluguer', category: 'transport', date: day(21), done: false },
    { kind: 'task', title: 'Reservar o carro', person: diogo, date: '', done: false },
    { kind: 'task', title: 'Partilhar detalhes dos voos', person: ines, date: '', done: false },
    { kind: 'task', title: 'Escolher alojamento', person: host, date: '', done: true },
    { kind: 'expense', title: 'Sinal do alojamento', person: ines, amount: 32000, people: members.map(m => m.id) },
    { kind: 'expense', title: 'Bilhetes do teleférico', person: host, amount: 6400, people: members.map(m => m.id) }
  ].map((entry, index) => {
    const id = 'd11397e9-0cff-4a7f-ba80-' + String(index + 1).padStart(12, '0')
    return [id, { ...entry, id, author: host, revision: 1, added }]
  })
  return {
    code: 'demo', name: 'Madeira, sem pressa', host, me: host, members, revision: 0,
    plan: {
      ...emptyPlan(), destination, start: day(21), end: day(26), budget: 140000,
      options: { [destination]: { id: destination, title: 'Madeira, Portugal', notes: 'Trilhos, piscinas naturais e uns dias a abrandar.', author: host, added } },
      choices: { [host]: destination, [ines]: destination, [bia]: destination },
      items: Object.fromEntries(entries)
    }
  }
}

const fail = reason => { throw new Error(reason) }
const storageKey = code => key + ':' + code
export function localCommand(code, action, input) {
  const stored = localStorage.getItem(storageKey(code))
  let room = stored ? JSON.parse(stored) : code === 'demo' ? sample() : null
  if (action === 'create' && !room) {
    room = { code, name: input.name, host, me: host, members: [{ id: host, name: input.person }], revision: 0, plan: emptyPlan() }
    localStorage.setItem(storageKey(code), JSON.stringify(room))
  }
  if (!room) fail('not_found')
  const plan = room.plan
  const id = input.id
  const option = plan.options[id]
  const item = plan.items[id]
  switch (action) {
    case 'read':
    case 'create':
    case 'join':
      return room
    case 'suggest':
      if (Object.values(plan.options).some(entry => entry.id !== id && entry.title.toLowerCase() === input.title.toLowerCase())) fail('duplicate_option')
      plan.options[id] = { ...input, author: host, added: new Date().toISOString() }
      break
    case 'remove_option':
      delete plan.options[id]
      plan.choices = Object.fromEntries(Object.entries(plan.choices).filter(([, choice]) => choice !== id))
      break
    case 'choose':
      if (input.active) plan.choices[host] = id
      else if (plan.choices[host] === id) delete plan.choices[host]
      break
    case 'preferences':
      if (plan.destination) fail('decided')
      plan.preferences[host] = input
      break
    case 'confirm':
      if (!option) fail('not_found')
      if (plan.destination && plan.destination !== id) fail('decided')
      plan.destination = id
      break
    case 'reopen':
      if (!plan.destination) return room
      if (plan.destination !== input.destination) fail('conflict')
      plan.destination = null
      break
    case 'set_destination': {
      const current = plan.options[plan.destination]
      const title = input.title.trim()
      if (!title || title.length > 80 || !id) fail('invalid')
      if (plan.destination === id && current?.title === title) return room
      if ((current?.title ?? null) !== (input.previousTitle ?? null) ||
          (plan.destination ? plan.destination !== id : Boolean(option))) fail('conflict')
      if (!plan.destination && !Object.keys(plan.preferences).length) fail('preferences_first')
      plan.options[id] = { ...(current || { id, author: host, notes: '', added: new Date().toISOString() }), title }
      plan.destination = id
      break
    }
    case 'details':
      if (!plan.destination) fail('decide_first')
      if ((plan.details_revision || 0) !== input.revision) fail('conflict')
      Object.assign(plan, { start: input.start, end: input.end, budget: input.budget, details_revision: input.revision + 1 })
      break
    case 'save_item':
    case 'delete_item':
    case 'task_status':
      if (!plan.destination) fail('decide_first')
      if (action === 'save_item' && input.kind === 'activity' && input.time && !input.date) fail('invalid')
      if ((item?.revision ?? null) !== (input.revision ?? null)) fail('conflict')
      if (action === 'delete_item') delete plan.items[id]
      else if (action === 'task_status') plan.items[id] = { ...item, done: input.done, revision: item.revision + 1 }
      else plan.items[id] = { ...input, author: item?.author || host, added: item?.added || new Date().toISOString(), revision: (item?.revision || 0) + 1 }
      break
    default:
      fail('invalid')
  }
  room.revision++
  localStorage.setItem(storageKey(code), JSON.stringify(room))
  return room
}

export function localRoomExists(code) {
  return code === 'demo' || Boolean(localStorage.getItem(storageKey(code)))
}
