import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && key ? createClient(url, key, {
  auth: { detectSessionInUrl: false }
}) : null

export async function sendCode(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
  if (error) {
    if (error.status === 429) throw new Error('rate')
    throw new Error('email_send')
  }
}

export async function verifyCode(email, token) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error || !data.session) {
    if (error?.status === 429) throw new Error('rate')
    if (error?.status >= 500) throw new Error('connection')
    throw new Error('otp_invalid')
  }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
}
