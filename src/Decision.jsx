import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, MapPin, SlidersHorizontal } from 'lucide-react'
import { ActionForm, Dialog, Empty, ProgressBar, SectionHeading } from './ui.jsx'
import { EMPTY_PREFERENCES, PREFERENCES, ranking } from './planning.js'
import { newId } from './supabase.js'

const resultIcons = { types: '🧭', months: '📅', duration: '⏱', budget: '💰', activities: '🎯' }

export function PreferenceResults({ votes }) {
  if (!votes.length) return <Empty icon={SlidersHorizontal} title="Ainda não há preferências">As respostas do grupo aparecem aqui à medida que são guardadas.</Empty>
  return <div className="results-grid">
    {PREFERENCES.map(({ key, title, values }) => {
      const rows = ranking(votes, key, values)
      return <section className="panel result-card" key={key}>
        <h3 className="kicker"><span aria-hidden="true">{resultIcons[key]}</span> {title}</h3>
        {rows.length ? <ul className="rank-list">{rows.map(row => <li key={row.id}>
          <span>{row.name}</span><span className="rank-count">{row.count}/{votes.length}</span>
          <ProgressBar label={row.name} value={row.count} max={votes.length} />
        </li>)}</ul> : <p className="muted">Sem respostas.</p>}
      </section>
    })}
  </div>
}

const steps = [
  { label: 'Estilo', title: 'Que tipo de viagem preferes?', detail: 'Podes escolher mais do que um.', fields: ['types'] },
  { label: 'Datas', title: 'Quando queres ir?', detail: 'Marca os meses em que tens disponibilidade e escolhe a duração.', fields: ['months', 'duration'] },
  { label: 'Orçamento', title: 'Qual é o teu orçamento?', detail: 'Valor total por pessoa, incluindo transporte, alojamento e despesas.', fields: ['budget'] },
  { label: 'Atividades', title: 'O que queres fazer?', detail: 'Escolhe tudo o que te interessa. Podes avançar sem escolher atividades.', fields: ['activities'] }
]

const choiceIcons = {
  praia: '🏖️', cidade: '🏙️', montanha: '⛰️', parque: '🎡', festival: '🎵', roadtrip: '🚗',
  low: '💸', mid: '💳', high: '💎', flex: '🤑',
  praia_act: '🤿', hiking: '🥾', noitada: '🕺', gastronomia: '🍽️', museus: '🖼️',
  compras: '🛍️', relaxar: '😴', aventura: '🪂', fotos: '📸', festas: '🎉'
}

const choiceNotes = {
  praia: 'Sol, mar e areia', cidade: 'Cultura, museus e noitada', montanha: 'Natureza e aventura',
  parque: 'Diversão garantida', festival: 'Música e bons momentos', roadtrip: 'Liberdade total',
  '3d': 'Fuga rápida', '5d': 'A clássica', '7d': 'Uma semana', '10d': 'Máximo aproveitamento',
  low: 'Económico', mid: 'Moderado', high: 'Premium', flex: 'Flexível'
}

function PreferenceForm({ room, onClose, command }) {
  const [values, setValues] = useState(room.plan.preferences[room.me] || EMPTY_PREFERENCES)
  const [step, setStep] = useState(0)
  const heading = useRef(null)
  const { title, detail, fields } = steps[step]
  const last = step === steps.length - 1
  const ready = last || fields.every(key => values[key].length > 0)

  useLayoutEffect(() => {
    heading.current?.focus()
  }, [step])

  function select(key, id) {
    setValues(previous => {
      const current = previous[key]
      return { ...previous, [key]: key === 'budget' ? id : current.includes(id) ? current.filter(value => value !== id) : [...current, id] }
    })
  }

  return <section className="content-section preference-wizard" aria-label="As tuas preferências">
    <ol className="wizard-steps">{steps.map(({ label }, index) => <li key={label}
      aria-current={index === step ? 'step' : undefined} className={index < step ? 'done' : undefined}>{label}</li>)}</ol>
    <ProgressBar label="Progresso das preferências" value={step + 1} max={steps.length} className="wizard-progress" />
    <ActionForm label={last ? 'Guardar preferências' : 'Continuar →'} disabled={!ready} cancelLabel={step ? '← Voltar' : 'Ver respostas do grupo'}
      onCancel={() => step ? setStep(step - 1) : onClose()} onSave={async () => {
        if (!last) setStep(step + 1)
        else {
          await command('preferences', values)
          onClose()
        }
      }}>
      <div className="wizard-stage entry-motion" key={step}>
        <h2 tabIndex={-1} ref={heading}>{title}</h2>
        <p className="muted wizard-detail">{detail}</p>
        {PREFERENCES.filter(({ key }) => fields.includes(key)).map(({ key, title: legend, values: options }) => <fieldset key={key}>
          <legend className={fields.length === 1 ? 'sr-only' : ''}>{legend}</legend>
          <div className={'preference-choices ' + key}>{Object.entries(options).map(([id, name]) => <label className="preference-option" key={id}>
            <input className="sr-only" type={key === 'budget' ? 'radio' : 'checkbox'} name={key} value={id}
              checked={key === 'budget' ? values[key] === id : values[key].includes(id)} onChange={() => select(key, id)} />
            {choiceIcons[id] && <span className="choice-symbol" aria-hidden="true">{choiceIcons[id]}</span>}
            <span>{key === 'budget' ? choiceNotes[id] : name}</span>
            {(key === 'budget' || choiceNotes[id]) && <span className="choice-note">{key === 'budget' ? name : choiceNotes[id]}</span>}
          </label>)}</div>
        </fieldset>)}
        {last && <div className="panel vote-summary">
          <h3 className="kicker">Resumo das tuas preferências</h3>
          <dl>{PREFERENCES.filter(({ key }) => key !== 'activities').map(({ key, title: caption, values: names }) =>
            <div key={key}><dt>{caption}</dt><dd>{[].concat(values[key]).map(id => names[id]).join(', ')}</dd></div>)}</dl>
        </div>}
      </div>
    </ActionForm>
  </section>
}

export function DestinationDialog({ destination, command, onClose }) {
  const [id] = useState(() => destination?.id || newId())
  return <Dialog title={destination ? 'Alterar destino' : 'Registar destino'} onClose={onClose}>
    <p className="muted">{destination
      ? 'Se o grupo mudou de destino, revê as atividades e reservas já guardadas.'
      : 'Depois de decidirem em conjunto, escreve aqui o destino para abrir o plano da viagem.'}</p>
    <ActionForm onCancel={onClose} label={destination ? 'Guardar destino' : 'Guardar e abrir o plano'} onSave={async form => {
      await command('set_destination', { id, title: form.get('title').trim(), previousTitle: destination?.title ?? null })
      onClose()
    }}>
      <label>Destino acordado<input autoFocus name="title" defaultValue={destination?.title} required maxLength={80}
        pattern=".*\S.*" placeholder="Ex. Sevilha, Espanha" /></label>
    </ActionForm>
  </Dialog>
}

export function Preferences({ room, command }) {
  const planned = Boolean(room.plan.destination)
  const saved = Boolean(room.plan.preferences[room.me])
  const [editing, setEditing] = useState(!planned && !saved)
  const [registering, setRegistering] = useState(false)
  const responseHeading = useRef(null)
  const votes = Object.values(room.plan.preferences)
  const organizer = room.me === room.host

  function showResponses() {
    setEditing(false)
    requestAnimationFrame(() => responseHeading.current?.focus())
  }

  if (!planned && editing) return <PreferenceForm room={room} command={command} onClose={showResponses} />

  return <section className="content-section entry-motion">
    <div className="section-heading">
      <div>
        <h2 tabIndex={-1} ref={responseHeading}>Preferências do grupo</h2>
        <p className="muted">{votes.length} de {room.members.length} viajantes responderam</p>
      </div>
      {!planned && <button className="button ghost" onClick={() => setEditing(true)}>
        <SlidersHorizontal size={17} aria-hidden="true" /> {saved ? 'Editar preferências' : 'Preencher preferências'}
      </button>}
    </div>
    {!planned && <div className="panel destination-next">
      <span className="tile-icon"><MapPin size={20} aria-hidden="true" /></span>
      <div>
        <h3>{organizer ? 'Já escolheram o destino?' : 'Destino por decidir'}</h3>
        <p className="muted">{organizer
          ? votes.length ? 'Usem estas respostas para chegar a acordo. Depois, regista o destino aqui.' : 'Assim que houver uma resposta, podes consultar as preferências e registar o destino acordado.'
          : 'Consultem as respostas e combinem o destino entre vocês. O organizador regista a escolha para abrir o plano.'}</p>
      </div>
      {organizer && votes.length > 0 && <button className="button primary" onClick={() => setRegistering(true)}>
        Registar destino <ArrowRight size={17} aria-hidden="true" />
      </button>}
    </div>}
    <PreferenceResults votes={votes} />
    {!planned && registering && <DestinationDialog command={command} onClose={() => setRegistering(false)} />}
  </section>
}
