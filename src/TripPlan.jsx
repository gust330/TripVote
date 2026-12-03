import { useState } from 'react'
import { ArrowRight, CalendarDays, Check, ChevronRight, ClipboardCheck, Download, Hotel, ListChecks, MapPin, Pencil, Plus, ReceiptText, Ticket, Trash2 } from 'lucide-react'
import { ActionForm, Dialog, Empty, ExternalLink, SectionHeading } from './ui.jsx'
import { DestinationDialog } from './Decision.jsx'
import { BOOKING_CATEGORIES, calculateFinances, centsFromForm, dateLabel, dateRange, downloadCalendar, itemsOf, money, safeLink } from './planning.js'
import { errorMessage, newId } from './supabase.js'

const sections = {
  roteiro: { kind: 'activity', title: 'Roteiro', label: 'atividade', detail: 'Guarda ideias sem data, organiza as atividades por dia e exporta o roteiro para o calendário.', icon: CalendarDays, empty: 'Ainda não há atividades', hint: 'Adiciona a primeira paragem da viagem.' },
  reservas: { kind: 'booking', title: 'Reservas', label: 'reserva', detail: 'Alojamento, transportes e bilhetes num só sítio.', icon: Hotel, empty: 'Ainda não há reservas', hint: 'Guarda uma reserva ou uma opção que o grupo ainda está a considerar.' },
  tarefas: { kind: 'task', title: 'Checklist', label: 'tarefa', detail: 'Atribui responsáveis e vê o que ainda falta fazer.', icon: ListChecks, empty: 'Ainda não há tarefas', hint: 'Adiciona a primeira coisa que o grupo precisa de tratar.' },
  despesas: { kind: 'expense', title: 'Despesas', label: 'despesa', detail: 'Regista pagamentos e divide cada despesa entre quem participou.', icon: ReceiptText, empty: 'Ainda não há despesas', hint: 'Regista um pagamento para calcular os acertos do grupo.' }
}

function EntryDialog({ type, item, room, onClose, command }) {
  const { kind, label } = type
  const [bookingLinkError, setBookingLinkError] = useState('')
  const expenseMembers = item.people || room.members.map(member => member.id)
  const added = !item.revision
  const [date, setDate] = useState(item.date || '')
  return <Dialog title={(added ? 'Adicionar ' : 'Editar ') + label} onClose={onClose}>
    <ActionForm onCancel={onClose} label={added ? 'Adicionar ' + label : 'Guardar alterações'} onSave={async form => {
      const title = form.get('title').trim()
      const notes = (form.get('notes') || '').trim()
      const data = { id: item.id, kind, revision: item.revision, title, notes }
      if (kind !== 'expense') data.date = form.get('date')
      if (kind === 'activity') Object.assign(data, { time: form.get('time') || '', place: form.get('place').trim() })
      if (kind === 'booking') {
        const link = form.get('link').trim()
        if (link && !safeLink(link)) {
          setBookingLinkError('Usa um link válido que comece em https:// ou http://.')
          throw new Error('invalid')
        }
        Object.assign(data, { category: form.get('category'), link, done: form.get('status') === 'done' })
      }
      if (kind === 'task') Object.assign(data, { person: form.get('person'), done: item.done || false })
      if (kind === 'expense') {
        const people = form.getAll('people')
        const amount = centsFromForm(form.get('amount'))
        if (!people.length || amount < 1) throw new Error('invalid')
        Object.assign(data, { amount, person: form.get('person'), people })
      }
      await command('save_item', data)
      onClose()
    }}>
      <label>{kind === 'task' ? 'O que é preciso fazer?' : 'Nome'}<input name="title" autoFocus defaultValue={item.title} required maxLength={100} pattern=".*\S.*" /></label>
      {kind !== 'expense' && <div className="form-grid">
        <label>{kind === 'task' ? 'Prazo' : 'Data'}<input type="date" name="date" value={date} onChange={event => setDate(event.target.value)} min="0001-01-01" max="9999-12-31" /></label>
        {kind === 'activity' && <label>Hora local<input type="time" name="time" defaultValue={item.time || ''} disabled={!date} /></label>}
        {kind === 'booking' && <label>Tipo de reserva<select name="category" defaultValue={item.category || 'stay'}>
          {Object.entries(BOOKING_CATEGORIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        {kind === 'task' && <label>Responsável<select name="person" defaultValue={item.person || ''}>
          <option value="">Por atribuir</option>{room.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
        </select></label>}
      </div>}
      {kind === 'activity' && <>
        <p className="muted field-hint">Deixa a data em branco para guardar a atividade como ideia.</p>
        <label>Local ou ponto de encontro<input name="place" maxLength={120} defaultValue={item.place} /></label>
      </>}
      {kind === 'booking' && <>
        <label>Estado<select name="status" defaultValue={item.done ? 'done' : 'pending'}><option value="pending">Por confirmar</option><option value="done">Confirmada</option></select></label>
        <label>Link da reserva<input type="url" name="link" maxLength={600} defaultValue={item.link} placeholder="https://" onChange={() => setBookingLinkError('')}
          aria-invalid={bookingLinkError ? true : undefined} aria-describedby={bookingLinkError ? 'booking-link-error' : undefined} /></label>
        {bookingLinkError && <p className="error" id="booking-link-error">{bookingLinkError}</p>}
      </>}
      {kind === 'expense' && <>
        <div className="form-grid">
          <label>Valor (€)<input type="number" inputMode="decimal" step=".01" min=".01" max="100000" name="amount" required defaultValue={item.amount ? item.amount / 100 : ''} /></label>
          <label>Quem pagou?<select name="person" defaultValue={item.person || room.me}>
            {room.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select></label>
        </div>
        <fieldset><legend>Dividir igualmente entre</legend><p className="muted field-hint">Mantém selecionadas as pessoas que participaram nesta despesa.</p><div className="choice-grid">
          {room.members.map(member => <label className="choice" key={member.id}><input type="checkbox" name="people" value={member.id} defaultChecked={expenseMembers.includes(member.id)} /><span>{member.name}</span></label>)}
        </div></fieldset>
      </>}
      <label>Notas<textarea name="notes" rows={3} maxLength={500} defaultValue={item.notes} /></label>
    </ActionForm>
  </Dialog>
}

function DetailsDialog({ room, onClose, command }) {
  const [dateError, setDateError] = useState('')
  return <Dialog title="Datas e orçamento" onClose={onClose}>
    <ActionForm onCancel={onClose} label="Guardar detalhes" onSave={async form => {
      const start = form.get('start')
      const end = form.get('end')
      if (Boolean(start) !== Boolean(end) || start > end) {
        setDateError('Indica a data de ida e a de regresso, por ordem.')
        throw new Error('invalid')
      }
      await command('details', { start, end, budget: centsFromForm(form.get('budget')), revision: room.plan.details_revision || 0 })
      onClose()
    }}>
      <div className="form-grid">
        <label>Ida<input name="start" type="date" autoFocus defaultValue={room.plan.start} min="0001-01-01" max="9999-12-31" onChange={() => setDateError('')} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? 'dates-error' : undefined} /></label>
        <label>Regresso<input name="end" type="date" defaultValue={room.plan.end} min="0001-01-01" max="9999-12-31" onChange={() => setDateError('')} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? 'dates-error' : undefined} /></label>
      </div>
      {dateError && <p className="error" id="dates-error">{dateError}</p>}
      <label>Orçamento total do grupo (€)<input type="number" name="budget" inputMode="decimal" step=".01" min="0" max="1000000" defaultValue={room.plan.budget ? room.plan.budget / 100 : ''} /></label>
      <p className="muted field-hint">Podes deixar as datas e o orçamento em aberto.</p>
    </ActionForm>
  </Dialog>
}

function Metric({ icon: Icon, name, value, hint, onClick }) {
  return <button className="panel metric" onClick={onClick}>
    <span className="metric-header"><span className="tile-icon"><Icon size={19} aria-hidden="true" /></span><ChevronRight size={17} aria-hidden="true" /></span>
    <strong>{value}</strong><span className="metric-label">{name}</span><span className="muted">{hint}</span>
  </button>
}

export function PlanOverview({ room, command, visit }) {
  const [details, setDetails] = useState(null)
  const [selectedDay, setSelectedDay] = useState('')
  const [destinationDraft, setDestinationDraft] = useState(null)
  const activities = itemsOf(room, 'activity')
  const days = [...new Set(activities.map(item => item.date).filter(Boolean))]
  const day = days.includes(selectedDay) ? selectedDay : ''
  const agenda = day ? activities.filter(item => item.date === day) : activities
  const bookings = itemsOf(room, 'booking')
  const tasks = itemsOf(room, 'task')
  const { total } = calculateFinances(itemsOf(room, 'expense'), room.members)
  const marked = tasks.filter(task => task.done).length
  const booked = bookings.filter(booking => booking.done).length
  const name = id => room.members.find(member => member.id === id)?.name
  return <section className="content-section">
    <SectionHeading title="O plano da viagem" detail={dateRange(room.plan.start, room.plan.end)}>
      {room.host === room.me && <>
        <button className="button ghost" onClick={() => setDetails(room)}><Pencil size={16} aria-hidden="true" /> Datas e orçamento</button>
        <button className="button ghost" onClick={() => setDestinationDraft(room.plan.options[room.plan.destination])}>
          <MapPin size={16} aria-hidden="true" /> Alterar destino
        </button>
      </>}
    </SectionHeading>
    <div className="metrics">
      <Metric icon={CalendarDays} name="Roteiro" value={activities.length} hint={activities.length === 1 ? 'atividade ou ideia' : 'atividades e ideias'} onClick={() => visit('roteiro')} />
      <Metric icon={Ticket} name="Reservas" value={booked + '/' + bookings.length} hint="confirmadas" onClick={() => visit('reservas')} />
      <Metric icon={ClipboardCheck} name="Checklist" value={marked + '/' + tasks.length} hint="tarefas concluídas" onClick={() => visit('tarefas')} />
      <Metric icon={ReceiptText} name="Despesas" value={money(total)} hint={room.plan.budget ? 'de ' + money(room.plan.budget) + ' previstos' : 'em despesas registadas'} onClick={() => visit('despesas')} />
    </div>
    <div className="split-grid overview-grid">
      <section className="panel overview-card">
        <SectionHeading title="No roteiro" level={3}><button className="text-link" onClick={() => visit('roteiro')}>Ver roteiro <ArrowRight size={16} aria-hidden="true" /></button></SectionHeading>
        {days.length > 1 && <div className="agenda-days" role="group" aria-label="Filtrar resumo do roteiro por dia">
          <button type="button" onClick={() => setSelectedDay('')} aria-pressed={!day}>Todos</button>
          {days.map(date => <button key={date} type="button" onClick={() => setSelectedDay(date)} aria-pressed={day === date}>
            <span>{dateLabel(date, { weekday: 'short' }).replace('.', '')}</span><strong>{dateLabel(date, { day: 'numeric', month: 'short' }).replace('.', '')}</strong>
          </button>)}
        </div>}
        {agenda.length ? <ul className="summary-list">{agenda.slice(0, 3).map(item => <li key={item.id}>
          {item.date ? <span className="date-tile"><strong>{item.date.slice(-2)}</strong><span>{dateLabel(item.date, { month: 'short' }).replace('.', '')}</span></span> :
            <span className="date-tile"><CalendarDays size={18} aria-hidden="true" /></span>}
          <div><strong>{item.title}</strong><p className="muted">{[item.date ? item.time : 'Sem data', item.place].filter(Boolean).join(' · ') || 'Hora e local por definir'}</p></div>
        </li>)}</ul> : <Empty icon={CalendarDays} title="Roteiro por preencher">Adiciona atividades e pontos de encontro.</Empty>}
      </section>
      <section className="panel overview-card">
        <SectionHeading title="Ainda por fazer" level={3}><button className="text-link" onClick={() => visit('tarefas')}>Ver checklist <ArrowRight size={16} aria-hidden="true" /></button></SectionHeading>
        {tasks.some(task => !task.done) ? <ul className="summary-list">{tasks.filter(task => !task.done).slice(0, 3).map(item => <li key={item.id}>
          <span className="unchecked" aria-hidden="true" /><div><strong>{item.title}</strong><p className="muted">{name(item.person) || 'Por atribuir'}</p></div>
        </li>)}</ul> : <Empty icon={ListChecks} title={tasks.length ? 'Tudo em dia' : 'Checklist por preencher'}>{tasks.length ? 'As tarefas registadas estão concluídas.' : 'Reúne o que o grupo precisa de preparar.'}</Empty>}
      </section>
    </div>
    {details && <DetailsDialog room={details} command={command} onClose={() => setDetails(null)} />}
    {destinationDraft && <DestinationDialog destination={destinationDraft} command={command} onClose={() => setDestinationDraft(null)} />}
  </section>
}

function Finances({ expenses, room, name }) {
  const { total, transfers } = calculateFinances(expenses, room.members)
  const budget = room.plan.budget
  const remaining = budget - total
  return <>
    <div className="finance-summary panel">
      <div><span>Total registado</span><strong>{money(total)}</strong></div>
      <div><span>Orçamento do grupo</span><strong>{budget ? money(budget) : 'Por definir'}</strong></div>
      {budget > 0 && <div><span>{remaining < 0 ? 'Acima do orçamento' : 'Disponível'}</span><strong>{money(Math.abs(remaining))}</strong></div>}
    </div>
    {expenses.length > 0 && <section className="panel settlements">
      <h3>Acertos sugeridos</h3>
      {transfers.length ? <ul className="settlement-list">{transfers.map(transfer => <li key={transfer.from + transfer.to}>
        <span>{name(transfer.from)} <ArrowRight size={15} aria-label="paga a" /> {name(transfer.to)}</span><strong>{money(transfer.amount)}</strong>
      </li>)}</ul> : <p className="muted">Os pagamentos já estão equilibrados.</p>}
    </section>}
  </>
}

function EntryRow({ item, room, name, edit, remove, toggle, pending }) {
  const canEdit = item.author === room.me || room.host === room.me
  const canCheck = item.kind === 'task' && (canEdit || item.person === room.me)
  return <li className={'panel entry-row ' + (item.kind === 'task' && item.done ? 'completed' : '')}>
    {item.kind === 'activity' && item.date && <span className="entry-time">{item.time || '—'}</span>}
    {item.kind === 'booking' && <span className="tile-icon"><Ticket size={20} aria-hidden="true" /></span>}
    {item.kind === 'expense' && <span className="tile-icon"><ReceiptText size={20} aria-hidden="true" /></span>}
    {item.kind === 'task' && (canCheck ? <button className={'task-toggle ' + (item.done ? 'checked' : '')} onClick={() => toggle(item)} disabled={pending}
      aria-pressed={item.done} aria-label={(item.done ? 'Reabrir ' : 'Concluir ') + item.title}>{item.done ? <Check size={17} aria-hidden="true" /> : <span className="unchecked" />}</button> :
      <span className="task-toggle" aria-label={item.done ? 'Concluída' : 'Por concluir'}>{item.done ? <Check size={17} aria-hidden="true" /> : <span className="unchecked" />}</span>)}
    <div className="entry-body">
      <h4>{item.title}</h4>
      {item.kind === 'activity' && item.place && <p className="entry-meta muted"><MapPin size={15} aria-hidden="true" />{item.place}</p>}
      {item.kind === 'booking' && <div className="entry-meta muted"><span>{[BOOKING_CATEGORIES[item.category], item.date && dateLabel(item.date)].filter(Boolean).join(' · ')}</span>
        <span className={'badge ' + (item.done ? 'success' : '')}>{item.done ? 'Confirmada' : 'Por confirmar'}</span></div>}
      {item.kind === 'task' && <p className="muted">{[name(item.person) || 'Por atribuir', item.date && dateLabel(item.date)].filter(Boolean).join(' · ')}</p>}
      {item.kind === 'expense' && <p className="muted">{name(item.person)} pagou · {item.people.length} {item.people.length === 1 ? 'pessoa' : 'pessoas'}</p>}
      {item.notes && <p className="entry-notes">{item.notes}</p>}
      {item.kind === 'booking' && item.link && <ExternalLink url={item.link}>Abrir reserva</ExternalLink>}
    </div>
    <div className="entry-actions">
      {item.kind === 'expense' && <strong className="entry-amount">{money(item.amount)}</strong>}
      {canEdit && <>
        <button className="icon-button" aria-label={'Editar ' + item.title} onClick={() => edit(item)}><Pencil size={17} aria-hidden="true" /></button>
        <button className="icon-button delete-button" aria-label={'Remover ' + item.title} onClick={() => remove(item)}><Trash2 size={17} aria-hidden="true" /></button>
      </>}
    </div>
  </li>
}

export function Plan({ room, view, command }) {
  const type = sections[view]
  const entries = itemsOf(room, type.kind)
  const [editor, setEditor] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const name = id => room.members.find(member => member.id === id)?.name
  const activityView = type.kind === 'activity'
  const groups = activityView ? Object.entries(entries.reduce((byDate, item) => {
    (byDate[item.date || ''] ??= []).push(item)
    return byDate
  }, {})) : [['', entries]]

  async function toggle(item) {
    setPending(item.id)
    setError('')
    setFeedback('')
    try {
      await command('task_status', { id: item.id, revision: item.revision, done: !item.done })
      setFeedback(item.done ? 'Tarefa reaberta.' : 'Tarefa concluída.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setPending('')
    }
  }

  return <section className="content-section">
    <SectionHeading title={type.title} detail={type.detail}>
      {activityView && entries.some(item => item.date) && <button className="button ghost" onClick={() => downloadCalendar(entries)}><Download size={17} aria-hidden="true" /> Exportar calendário</button>}
      <button className="button primary" onClick={() => setEditor({ id: newId() })}><Plus size={17} aria-hidden="true" /> Adicionar {type.label}</button>
    </SectionHeading>
    {error && <p className="error" role="alert">{error}</p>}
    <p className="feedback" role="status">{feedback}</p>
    {type.kind === 'expense' && <Finances expenses={entries} room={room} name={name} />}
    {!entries.length && <Empty icon={type.icon} title={type.empty}>{type.hint}</Empty>}
    {entries.length > 0 && groups.map(([date, items]) => <section className="entry-group" key={date}>
      {date && <h3 className="day-heading"><CalendarDays size={17} aria-hidden="true" />{dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>}
      {!date && (activityView ? <h3 className="day-heading">Ideias sem data</h3> :
        <h3 className="sr-only">Lista de {type.title.toLowerCase()}</h3>)}
      <ul className="entry-list">{items.map(item => <EntryRow key={item.id} item={item} room={room} name={name} edit={setEditor}
        remove={setRemoving} toggle={toggle} pending={Boolean(pending)} />)}</ul>
    </section>)}
    {editor && <EntryDialog type={type} item={editor} room={room} command={command} onClose={() => setEditor(null)} />}
    {removing && <Dialog title={'Remover ' + type.label} onClose={() => setRemoving(null)}>
      <ActionForm label="Remover" danger onCancel={() => setRemoving(null)} onSave={async () => {
        await command('delete_item', { id: removing.id, revision: removing.revision })
        setRemoving(null)
      }}><p><strong>{removing.title}</strong> será removido do plano do grupo.</p></ActionForm>
    </Dialog>}
  </section>
}
