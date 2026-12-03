import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Compass, Copy, X } from 'lucide-react'
import { errorMessage, inviteLink } from './supabase.js'
import { initials, safeLink } from './planning.js'

export function Brand({ onClick }) {
  const mark = <><span className="brand-mark"><Compass size={23} strokeWidth={2} aria-hidden="true" /></span><span>TripVote</span></>
  return onClick ? <button className="brand" type="button" onClick={onClick}>{mark}<span className="sr-only">, início</span></button> :
    <span className="brand">{mark}</span>
}

export function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (document.activeElement === document.body && trigger?.isConnected) trigger.focus()
    }
  }, [])
  function close() {
    if (ref.current.querySelector('form[aria-busy="true"]')) return
    ref.current.close()
    onClose()
  }
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="icon-button" onClick={close} aria-label="Fechar"><X size={20} aria-hidden="true" /></button>
    </div>
    {children}
  </dialog>
}

export function Spinner() {
  return <span aria-hidden="true" className="spinner">⟳</span>
}

export function ProgressBar({ label, value, max, className = '' }) {
  return <div className={'progress-track ' + className} role="progressbar" aria-label={label}
    aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
    <span className="progress-fill" style={{ '--progress-ratio': max ? value / max : 0 }} />
  </div>
}

export function ActionForm({ onSave, children, label, onCancel, danger = false, disabled = false, cancelLabel = 'Cancelar' }) {
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (submitting.current || disabled) return
    submitting.current = true
    setError('')
    setBusy(true)
    try {
      await onSave(new FormData(event.currentTarget))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return <form className="action-form" onSubmit={submit} aria-busy={busy}>
    {children}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="form-actions">
      {onCancel && <button className="button ghost" type="button" onClick={onCancel} disabled={busy}>{cancelLabel}</button>}
      <button className={danger ? 'button danger' : 'button primary'} disabled={busy || disabled}>{busy ? <><Spinner /> A guardar…</> : label}</button>
    </div>
  </form>
}

export function ShareDialog({ code, onClose }) {
  const [feedback, setFeedback] = useState('')
  const shareInput = useRef(null)
  const url = inviteLink(code)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('Convite copiado.')
    } catch {
      shareInput.current?.select()
      setFeedback('Link selecionado. Usa o comando Copiar do teu dispositivo.')
    }
  }
  return <Dialog title="Convidar amigos" onClose={onClose}>
    <p className="muted">Quem tiver este link pode entrar na viagem e colaborar.</p>
    <label>Link de convite
      <input ref={shareInput} readOnly value={url} onFocus={event => event.currentTarget.select()} />
    </label>
    <div className="form-actions"><button className="button primary" onClick={copy}><Copy size={17} aria-hidden="true" /> Copiar convite</button></div>
    <p className="feedback" role="status">{feedback}</p>
  </Dialog>
}

export function SectionHeading({ title, detail, children, level = 2 }) {
  const Heading = 'h' + level
  return <div className="section-heading">
    <div><Heading>{title}</Heading>{detail && <p className="muted">{detail}</p>}</div>
    {children && <div className="section-actions">{children}</div>}
  </div>
}

export function Empty({ icon: Icon, title, children }) {
  return <div className="empty"><span className="tile-icon"><Icon size={21} aria-hidden="true" /></span><h3>{title}</h3>{children && <p className="muted">{children}</p>}</div>
}

export function Avatars({ members }) {
  return <div className="avatar-stack" aria-hidden="true">
    {members.slice(0, 4).map(({ id, name }, index) => <span className={'avatar avatar-' + index} key={id}>{initials(name)}</span>)}
  </div>
}

export function ExternalLink({ url, children }) {
  const link = safeLink(url)
  return link ? <a className="text-link" href={link} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={15} aria-hidden="true" /></a> : null
}
