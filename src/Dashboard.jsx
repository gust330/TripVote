import { useState } from 'react'
import { ArrowRight, Plus, Users } from 'lucide-react'
import { ActionForm, Brand, Dialog } from './ui.jsx'
import { coastArt } from './destinations.js'
import { inviteLink, newId, parseCode, recentTrip, roomCommand } from './supabase.js'

export function DashboardFrame({ onHome, nav, children }) {
  return <div className="dashboard">
    <a className="skip-link" href="#trip-content" onClick={event => {
      event.preventDefault()
      document.getElementById('trip-content')?.focus()
    }}>Saltar para o conteúdo</a>
    <aside className="sidebar">
      <Brand onClick={onHome} />
      {nav}
    </aside>
    <div className="workspace">{children}</div>
  </div>
}

export function DashboardHeader({ title, children }) {
  return <header className="topbar"><p>{title}</p>{children}</header>
}

export function Home({ onCreate, onEnter, badInvite }) {
  const [dialog, setDialog] = useState(null)
  const [recent] = useState(recentTrip)
  const close = () => setDialog(null)

  return <>
    <main className="welcome" id="trip-content">
      <div className="welcome-inner">
        <Brand />
        <section className="welcome-card" aria-labelledby="home-title">
          <div className="welcome-copy">
            <h1 id="home-title">A viagem começa<br /> em grupo.</h1>
            <p className="muted">Juntem as preferências de todos e planeiem a viagem depois de escolherem o destino.</p>
            <div className="hero-actions">
              <button className="button primary" onClick={() => setDialog({ mode: 'create', code: newId() })}>
                <Plus size={19} aria-hidden="true" /> Criar grupo
              </button>
              <button className="button ghost" onClick={() => setDialog({ mode: 'join' })}>
                <Users size={18} aria-hidden="true" /> Entrar num grupo
              </button>
            </div>
            {badInvite && <p className="error" role="alert">Este convite tem um formato inválido. Confirma o link com o grupo.</p>}
          </div>
          <div className="welcome-art" aria-hidden="true">
            <img src={coastArt} alt="" width="768" height="512" fetchpriority="high" />
          </div>
        </section>
      </div>
    </main>
    {dialog?.mode === 'create' && <Dialog title="Criar grupo" onClose={close}>
      <ActionForm onCancel={close} label="Criar grupo" onSave={async form => {
        const room = await roomCommand(dialog.code, 'create', { name: form.get('name').trim(), person: form.get('person').trim() })
        onCreate(room)
      }}>
        <label>Nome do grupo<input name="name" autoFocus required maxLength={64} pattern=".*\S.*" placeholder="Ex. Fim de semana com amigos" /></label>
        <label>O teu nome<input name="person" required maxLength={40} pattern=".*\S.*" autoComplete="nickname" placeholder="Ex. Alex" /></label>
      </ActionForm>
    </Dialog>}
    {dialog?.mode === 'join' && <Dialog title="Entrar num grupo" onClose={close}>
      <ActionForm onCancel={close} label="Continuar" onSave={form => {
        const code = parseCode(form.get('invite'))
        if (!code) throw new Error('invalid_invite')
        onEnter(code)
      }}>
        <label>Link ou código de convite<input name="invite" required autoFocus maxLength={500} placeholder="Cola o convite que recebeste" /></label>
      </ActionForm>
      {recent && <a className="text-link recent-link" href={inviteLink(recent.code)} onClick={close}>
        Retomar {recent.name} <ArrowRight size={16} aria-hidden="true" />
      </a>}
    </Dialog>}
  </>
}
