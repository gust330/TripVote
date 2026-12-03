import { useState } from 'react'
import { ArrowRight, LogOut } from 'lucide-react'
import { sendCode, signOut, supabase, verifyCode } from './auth.js'
import { Welcome } from './Dashboard.jsx'
import { ActionForm, Spinner } from './ui.jsx'
import { inviteLink } from './supabase.js'

export function Login({ pending, invited }) {
  const [email, setEmail] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const title = codeSent ? 'Confirma o teu email.' : 'Entra no TripVote.'
  const description = codeSent ? 'Introduz o código que enviámos para ' + email + '.' :
    invited ? 'Confirma o teu email para abrir o convite.' : 'Usa o teu email para receber um código de verificação.'
  return <Welcome title={title} description={description}>
    {pending ? <p className="feedback" role="status"><Spinner /> A verificar a sessão…</p> :
      !supabase ? <>
        <p className="error" role="status">O início de sessão ainda não está configurado neste ambiente.</p>
        <a className="text-link" href={inviteLink('demo')}>Ver viagem de exemplo <ArrowRight size={16} aria-hidden="true" /></a>
      </> : codeSent ? <ActionForm key="code" label="Verificar e entrar" cancelLabel="Voltar ao email"
        onCancel={() => setCodeSent(false)} onSave={form => verifyCode(email, form.get('code').replace(/\s/g, ''))}>
        <label>Código de verificação
          <input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus required
            maxLength={14} pattern="[0-9 ]{6,14}" />
        </label>
        <p className="muted field-hint">Se o código expirou, volta ao email para pedir outro.</p>
      </ActionForm> : <ActionForm key="email" label="Enviar código" onSave={async form => {
        const address = form.get('email').trim()
        await sendCode(address)
        setEmail(address)
        setCodeSent(true)
      }}>
        <label>Email<input name="email" type="email" autoComplete="email" defaultValue={email} required maxLength={254} /></label>
      </ActionForm>}
  </Welcome>
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function leave() {
    setBusy(true)
    setError(false)
    try {
      await signOut()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return <div className="account-actions">
    <button className="button ghost" type="button" onClick={leave} disabled={busy}>
      <LogOut size={16} aria-hidden="true" /> Sair
    </button>
    {error && <p className="error" role="alert">Não foi possível terminar a sessão. Tenta novamente.</p>}
  </div>
}
