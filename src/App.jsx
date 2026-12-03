import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, Check, ClipboardList, House, MapPin, Plus, ReceiptText, SlidersHorizontal, Ticket, Users } from 'lucide-react'
import { ActionForm, Avatars, Dialog, SectionHeading, ShareDialog, Spinner } from './ui.jsx'
import { supabase } from './auth.js'
import { Login, SignOutButton } from './Login.jsx'
import { DashboardFrame, DashboardHeader, Home } from './Dashboard.jsx'
import { destinationArt } from './destinations.js'
import { Preferences, PreferenceResults } from './Decision.jsx'
import { Plan, PlanOverview } from './TripPlan.jsx'
import { dateRange } from './planning.js'
import { archiveCode, errorMessage, getArchive, isLocal, parseCode, rememberTrip, roomCommand } from './supabase.js'
import './styles.css'

const readHash = () => location.hash ? parseCode(location.hash) : ''

function RoomGate({ code, state, onJoin, onRetry }) {
  if (state.status === 'loading') return <section className="gate loading" role="status"><Spinner /> A abrir a viagem…</section>
  if (state.status === 'error') return <section className="gate panel entry-motion">
    <h1>Não foi possível abrir a viagem</h1>
    <p className="muted" role="alert">{errorMessage(state.error)}</p>
    {state.error.message !== 'not_found' && <button className="button primary" onClick={onRetry}>Tentar novamente</button>}
  </section>
  return <section className="gate panel entry-motion">
    <span className="tile-icon"><Users size={23} aria-hidden="true" /></span>
    <h1>Junta-te à viagem</h1>
    <p className="muted">O teu nome aparece junto dos teus votos e contributos.</p>
    <ActionForm label="Entrar na viagem" onSave={form => onJoin(code, form.get('person').trim())}>
      <label>O teu nome<input name="person" required maxLength={40} pattern=".*\S.*" autoComplete="nickname" /></label>
    </ActionForm>
  </section>
}

function Archive({ data }) {
  return <section className="archive entry-motion">
    <p className="kicker">Viagem arquivada</p>
    <h1>{data.name}</h1>
    <p className="lede">Os votos originais continuam disponíveis. Cria uma nova viagem para fazer planos com o grupo.</p>
    <SectionHeading title="Preferências do grupo" />
    <PreferenceResults votes={data.votes} />
  </section>
}

const preferencePages = [['preferencias', 'Preferências', SlidersHorizontal]]
const planPages = [['visao', 'Visão geral', House], ['roteiro', 'Roteiro', CalendarDays], ['reservas', 'Reservas', Ticket], ['tarefas', 'Checklist', ClipboardList], ['despesas', 'Despesas', ReceiptText], ...preferencePages]

function Room({ room, onCommand, onHome, stale, refresh, actions }) {
  const [page, setPage] = useState('')
  const [share, setShare] = useState(false)
  const [members, setMembers] = useState(false)
  const navRef = useRef(null)
  const destination = room.plan.options[room.plan.destination]
  const planned = Boolean(destination)
  const pages = planned ? planPages : preferencePages
  const active = pages.some(([key]) => key === page) ? page : pages[0][0]
  const local = isLocal(room.code)
  const demo = room.code === 'demo'
  const memberCount = room.members.length
  const organizer = room.me === room.host
  async function command(action, data) {
    await onCommand(action, data)
    if (action === 'set_destination' && !planned) focusPage('visao')
  }
  function focusPage(next) {
    setPage(next)
    requestAnimationFrame(() => navRef.current?.querySelector('[aria-current="page"]')?.focus())
  }
  function selectPage(next) {
    if (next !== active) focusPage(next)
    window.scrollTo(0, 0)
  }
  return <DashboardFrame onHome={onHome} nav={planned && <nav className="side-nav" aria-label="Secções da viagem" ref={navRef}>
    {pages.map(([id, label, Icon]) => <button key={id} onClick={() => selectPage(id)} aria-current={id === active ? 'page' : undefined}><Icon size={18} aria-hidden="true" />{label}</button>)}
  </nav>}>
    <DashboardHeader title={pages.find(([id]) => id === active)[1]}>
      {local && <span className="mode-label">{demo ? 'Viagem de exemplo' : 'Modo local'}</span>}
      <button className="button ghost top-group" onClick={() => setMembers(true)}><Users size={17} aria-hidden="true" /> Grupo <span className="button-count">{memberCount}</span></button>
      {!local && <button className="button primary" onClick={() => setShare(true)}><Plus size={17} aria-hidden="true" /> Convidar</button>}
      {actions}
    </DashboardHeader>
    <main className="main-content room-main" id="trip-content" tabIndex={-1}>
      {stale && <div className="sync-warning" role="status">A ligação ao grupo falhou. A mostrar a última versão.<button className="text-link" onClick={refresh}>Atualizar</button></div>}
      <section className={planned ? 'trip-hero' : 'group-header panel'} aria-labelledby="trip-name">
        {planned && <img src={destinationArt(destination.title)} className="hero-art" alt="" width="768" height="512" />}
        <div className={planned ? 'trip-hero-copy' : 'group-header-copy'}>
          <p className={'trip-status ' + (planned ? 'confirmed' : '')}>{planned ? <Check size={15} aria-hidden="true" /> : <SlidersHorizontal size={15} aria-hidden="true" />}{planned ? 'Destino registado' : 'A reunir preferências'}</p>
          <h1 id="trip-name">{room.name}</h1>
          {planned && <ul className="trip-meta">
            <li><MapPin size={16} aria-hidden="true" />{destination.title}</li>
            <li><CalendarDays size={16} aria-hidden="true" />{dateRange(room.plan.start, room.plan.end)}</li>
          </ul>}
          <button className="trip-people" onClick={() => setMembers(true)}><Avatars members={room.members} />{memberCount} {memberCount === 1 ? 'viajante' : 'viajantes'}</button>
        </div>
      </section>
      <div className="entry-motion" key={active}>
        {active === 'preferencias' ? <Preferences room={room} command={command} /> :
          active === 'visao' ? <PlanOverview room={room} command={command} visit={selectPage} /> : <Plan room={room} view={active} command={command} />}
      </div>
    </main>
    {share && <ShareDialog code={room.code} onClose={() => setShare(false)} />}
    {members && <Dialog title="Grupo da viagem" onClose={() => setMembers(false)}>
      <ul className="member-list">{room.members.map(member => <li key={member.id}><Avatars members={[member]} /><strong>{member.name}</strong>
        {member.id === room.host && <span className="badge">Organizador</span>}{member.id === room.me && <span className="badge">Tu</span>}
      </li>)}</ul>
      {organizer && !local && <p className="muted">O acesso de organizador está associado à tua conta.</p>}
      {!local && <div className="form-actions"><button className="button primary" onClick={() => { setMembers(false); setShare(true) }}>Convidar amigos</button></div>}
    </Dialog>}
  </DashboardFrame>
}

export default function App() {
  const [hash, setHash] = useState(() => location.hash)
  const [session, setSession] = useState(supabase ? undefined : null)
  const code = parseCode(hash)

  useEffect(() => {
    function syncRoute() { setHash(location.hash) }
    addEventListener('hashchange', syncRoute)
    return () => removeEventListener('hashchange', syncRoute)
  }, [])

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  if (code === 'demo') return <Planner key="demo" hash={hash} setHash={setHash} />
  const account = session?.user?.id
  if (!account) return <Login pending={session === undefined} invited={Boolean(code)} />
  return <Planner key={account} account={account} hash={hash} setHash={setHash} actions={<SignOutButton />} />
}

function Planner({ account, hash, setHash, actions }) {
  const code = parseCode(hash)
  const [load, setLoad] = useState({ status: 'loading', code })
  const [attempt, setAttempt] = useState(0)
  const [staleCode, setStaleCode] = useState('')
  const room = load.code === code && load.status === 'room' ? load.room : null

  function update(room) {
    rememberTrip(room, account)
    setLoad(current => current.code === room.code && current.room?.revision > room.revision ? current : { status: 'room', code: room.code, room })
    setStaleCode('')
  }

  useEffect(() => {
    if (!code || (load.code === code && load.status === 'room')) return
    let live = true
    setLoad({ status: 'loading', code })
    async function open() {
      try {
        if (archiveCode(code)) {
          const data = await getArchive(code)
          if (!data) throw new Error('not_found')
          if (live) setLoad({ status: 'archive', code, data })
        } else {
          const data = await roomCommand(code, 'read')
          if (live) update(data)
        }
      } catch (error) {
        if (live) setLoad(error.message === 'membership' ? { status: 'join', code } : { status: 'error', code, error })
      }
    }
    open()
    return () => { live = false }
    // The room snapshot is intentionally excluded. The route owns initial reads, and polling owns updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, attempt])

  const refresh = useCallback(async () => {
    if (!code) return
    try {
      const data = await roomCommand(code, 'read')
      setLoad(current => current.code !== code || current.status !== 'room' || current.room.revision >= data.revision ?
        current : { ...current, room: data })
      if (readHash() === code) setStaleCode('')
    } catch {
      if (readHash() === code) setStaleCode(code)
    }
  }, [code])

  const openRoom = Boolean(room)
  useEffect(() => {
    if (!openRoom) return
    const visibleRefresh = () => { if (!document.hidden) refresh() }
    const every = setInterval(visibleRefresh, 8000)
    document.addEventListener('visibilitychange', visibleRefresh)
    window.addEventListener('focus', visibleRefresh)
    window.addEventListener('storage', visibleRefresh)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', visibleRefresh)
      window.removeEventListener('focus', visibleRefresh)
      window.removeEventListener('storage', visibleRefresh)
    }
  }, [openRoom, refresh])

  function route(next) {
    if (next) location.hash = 'room=' + next
    else history.pushState(null, '', location.pathname + location.search)
    setHash(location.hash)
    window.scrollTo(0, 0)
  }

  if (!code) return <Home account={account} actions={actions} badInvite={new URLSearchParams(hash.slice(1)).has('room')} onCreate={data => {
    update(data)
    route(data.code)
  }} onEnter={route} />
  if (room) return <Room key={room.code} room={room} actions={actions} stale={staleCode === code} refresh={refresh} onHome={() => route('')}
    onCommand={async (action, data) => {
      try {
        const next = await roomCommand(code, action, data)
        if (readHash() === code) update(next)
      }
      catch (error) { if (['conflict', 'decided', 'not_found'].includes(error.message)) await refresh(); throw error }
    }} />
  return <DashboardFrame onHome={() => route('')}>
    <DashboardHeader title="Viagem partilhada"><button className="button ghost" onClick={() => route('')}>Início</button>{actions}</DashboardHeader>
    <main className="main-content" id="trip-content" tabIndex={-1}>{load.code === code && load.status === 'archive' ? <Archive data={load.data} /> :
      <RoomGate code={code} state={load.code === code ? load : { status: 'loading' }}
        onJoin={async (target, person) => {
          const next = await roomCommand(target, 'join', { person })
          if (readHash() === target) update(next)
        }} onRetry={() => setAttempt(n => n + 1)} />}</main>
  </DashboardFrame>
}
