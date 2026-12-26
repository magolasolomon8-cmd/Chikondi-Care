import { useEffect, useRef, useState } from 'react'
import { KeyRound, LockOpen, CheckCircle2, CircleAlert, Pencil, RefreshCw, Save, Search, UserCheck, UserCog, UserPlus, UserX } from 'lucide-react'
import { RowActions } from './RowActions.jsx'
import { getSession } from '../../api/authApi.js'
import {
  getStaffAccounts,
  getStaffRoles,
  updateStaffRole,
  updateStaffName,
  updateStaffStatus,
  resetStaffPassword,
  unlockStaffAccount,
} from '../../api/staffApi.js'

const button = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const blue = button + ' bg-[#075FBD] text-white hover:bg-blue-800'
const field = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-blue-600'
const columns = ['Full name', 'Email', 'Role', 'Status', 'Actions']
const active = row => Number(row.is_active) === 1
const mine = (row, account) => row.username === account?.username

async function readList(signal) {
  let result
  try {
    result = await getStaffAccounts(signal)
  } catch (error) {
   if ([401, 419].includes(error.status)) {
  throw new Error('Your session ended. Sign in again.', {
    cause: error,
  })
}

if (error.status === 403) {
  throw new Error('You need permission to manage staff accounts.', {
    cause: error,
  })
}
    throw error
  }
  if (!Array.isArray(result?.data) || result.data.some(row =>
    !/^[1-9]\d*$/.test(String(row?.user_id)) || typeof row.full_name !== 'string' ||
    !['1', '0'].includes(String(row.is_active)))) throw Error('Could not read the account list. Click Refresh.')
  return result
}

export const StaffAccountsPage = ({ onCreate }) => {
  const [roles, setRoles] = useState([])
  const [roleId, setRoleId] = useState('')
  const [secret, setSecret] = useState(null)
  const [result, setResult] = useState(null)
  const [account, setAccount] = useState(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState(null)
  const [editor, setEditor] = useState(null)
  const [name, setName] = useState('')
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const loading = status === 'loading'
  const disabled = !!secret || busy || status !== 'ready'

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const current = await getSession(signal)
        if (!current?.username) throw Error('Your session ended. Sign in again.')
        const list = await readList(signal)
        const availableRoles = await getStaffRoles(signal)
        if (signal.aborted) return
        setAccount(current)
        setRoles(availableRoles)
        setResult(list)
        setStatus('ready')
      } catch (error) {
        if (signal.aborted) return
        setResult(null)
        setStatus('failed')
        setNotice({ error: true, text: error instanceof TypeError ? 'Check your connection and click Refresh.' : error.message })
      }
    }
    load()
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!secret) return
    const clear = () => setSecret(null)
    const timer = window.setTimeout(clear, 60000)
    window.addEventListener('pagehide', clear)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', clear)
    }
  }, [secret])

  function refresh() {
    if (busy || loading || editor || secret) return
    setNotice(null)
    setStatus('loading')
    setAttempt(n => n + 1)
  }

  function open(row, action) {
    if (disabled || editor || (['status', 'role'].includes(action) && mine(row, account))) return
    setName(row.full_name)
    setRoleId('')
    setEditor({ row, action })
    setNotice(null)
    setIssue('')
  }

  async function save(event) {
    event.preventDefault()
    if (!editor || disabled || lock.current) return
    const { row, action } = editor
    const rename = action === 'name'
    const recovery = action === 'unlock' || action === 'reset-password'
    const passwordField = recovery ? event.currentTarget.elements.namedItem('current_password') : null
    const fullName = name.trim()
    if (rename && !fullName) { setIssue('Enter the full name.'); return }
    if (rename && fullName === row.full_name) { setIssue('Enter a different name or click Cancel.'); return }
    if (!rename && mine(row, account)) { setIssue('You cannot deactivate your own account.'); return }
    if (action === 'role' && !roleId) { setIssue('Select a new role.'); return }
    const next = active(row) ? 0 : 1
    lock.current = true
    setBusy(true)
    setIssue('')
    let sent = false
    try {
      const session = await getSession()
      if (!session || session.username !== account.username || session.role_code !== account.role_code) {
        setResult(null)
        setStatus('failed')
        setEditor(null)
        setNotice({ error: true, text: 'Your sign-in changed. Refresh staff accounts before continuing.' })
        return
      }
      if (recovery) {
        const resetting = action === 'reset-password'
        const password = passwordField.value
        passwordField.value = ''
        sent = true
        const recover = resetting ? resetStaffPassword : unlockStaffAccount
        const { data } = await recover(row.user_id, {
          username: row.username,
          current_password: password,
        })
        if (String(data?.user_id) !== String(row.user_id) || data.is_locked !== 0 ||
            (resetting && (!data.temporary_password || data.must_change_password !== 1))) throw Error('unconfirmed')
        setResult(previous => ({ ...previous, data: previous.data.map(item => item.user_id === row.user_id ?
          { ...item, is_locked: 0, must_change_password: resetting ? 1 : item.must_change_password } : item) }))
        setEditor(null)
        if (resetting) setSecret({ username: row.username, value: data.temporary_password })
        setNotice({ text: resetting ? 'Password reset for ' + row.username + '.' :
          row.username + ' is unlocked. Their password has stayed the same.' })
        return
      }
      sent = true
      if (action === 'role') {
        await updateStaffRole(row.user_id, Number(roleId))
        setEditor(null)
        setNotice({ text: 'Role changed for ' + row.full_name + '.' })
        setStatus('loading')
        setAttempt(n => n + 1)
        return
      }
      const response = rename
        ? await updateStaffName(row.user_id, fullName)
        : await updateStaffStatus(row.user_id, next)
      const data = response?.data
      if (String(data?.user_id) !== String(row.user_id) ||
        (rename ? data.full_name !== fullName : String(data.is_active) !== String(next))) throw Error('unconfirmed')
      setResult(previous => ({ ...previous, data: previous.data.map(item =>
        item.user_id !== row.user_id ? item : { ...item, ...(rename ? { full_name: fullName } : { is_active: next }) }) }))
      setEditor(null)
      setQuery('')
      setNotice({ text: rename ? 'Name saved as ' + fullName + '.' :
        row.full_name + ' is now ' + (next ? 'active.' : 'inactive.') })
    } catch (error) {
      const validation = error.fields?.current_password?.[0] || error.fields?.username?.[0] || error.fields?.full_name?.[0] || error.fields?.is_active?.[0] || error.fields?.role_id?.[0]
      if (validation) setIssue(validation)
      else if (error.status === 429) setIssue(error.message)
      else if ([401, 419].includes(error.status)) setIssue('Your session ended. Sign in again.')
      else if (error.status === 403) setIssue('You do not have permission to change this account.')
      else if (error.status === 404) setIssue('Account not found. Cancel and refresh the list.')
      else if (/administrator access/i.test(error.message)) setIssue('Administrator access required. Sign in again.')
      else if (/cannot deactivate|must remain active|permission|session|sign in|token expired|account not found/i.test(error.message)) {
        setIssue(error.message)
      } else if (!sent) setIssue('Could not check your sign-in. Check your connection and try again.')
      else {
        setEditor(null)
        setStatus('failed')
        setNotice({ error: true, text: 'Could not confirm the change. Click Refresh and check the account before trying again.' })
      }
    } finally {
      if (passwordField) passwordField.value = ''
      lock.current = false
      setBusy(false)
    }
  }

  const rows = result?.data ?? []
  const matches = rows.filter(row => [row.full_name, row.username, row.role_name].some(value =>
    String(value ?? '').toLowerCase().includes(query.trim().toLowerCase())))
  const target = editor?.row
  const rename = editor?.action === 'name'
  const recovering = editor?.action === 'reset-password' || editor?.action === 'unlock'
  const changingRole = editor?.action === 'role'
  const recoveryLabel = editor?.action === 'reset-password' ? 'Reset password' : 'Unlock account'
  const label = target && (active(target) ? 'Deactivate' : 'Activate')

  // Password recovery is only for other, active, non-administrator accounts.
  const canRecover = (row) => Boolean(
    active(row) && row.username && !mine(row, account) && account?.role_code === 'ADMINISTRATOR' &&
    row.role_code && row.role_code !== 'ADMINISTRATOR',
  )

  return <section aria-labelledby="staff-title" className="space-y-4 text-[#17263B]">
    <div className="flex flex-wrap items-center justify-end gap-3">
      <h1 id="staff-title" className="sr-only">Staff Accounts</h1>
      <button type="button" className={button + ' bg-white text-[#075FBD]'} onClick={refresh} disabled={loading || busy || !!editor || !!secret}>
        <RefreshCw size={16} aria-hidden="true" />Refresh
      </button>
      {onCreate && <button type="button" className={blue} onClick={onCreate}>
        <UserPlus size={16} aria-hidden="true" />Create staff account
      </button>}
    </div>
    {notice && <p role={notice.error ? 'alert' : 'status'} className={'flex items-start gap-2 rounded-xl p-3 text-sm ' +
      (notice.error ? 'bg-red-50 text-red-900' : 'bg-teal-50 text-teal-900')}>
      {notice.error ? <CircleAlert size={17} aria-hidden="true" /> : <CheckCircle2 size={17} aria-hidden="true" />}{notice.text}
    </p>}
    {secret && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
      <h2 className="font-semibold">Temporary password for {secret.username}</h2>
      <p className="my-2">Give this privately to the verified staff member. It disappears from this screen after one minute. They must change it at sign-in.</p>
      <code className="block select-all break-all rounded-lg bg-white p-3 text-base">{secret.value}</code>
      <button className={blue + ' mt-3'} type="button" onClick={() => setSecret(null)}>Hide password</button>
    </section>}
    {editor && <form onSubmit={save} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm" aria-labelledby="staff-action">
      <h2 id="staff-action" className="text-lg font-semibold">{recovering ? recoveryLabel : rename ? 'Edit full name' : changingRole ? 'Change role' : label + ' account?'}</h2>
      <p className="break-words text-sm">{target.full_name} · {target.username || 'No username'} · {target.role_name}</p>
      {recovering ? <>
        <p className="text-sm text-slate-600">{editor.action === 'unlock' ?
          'Allow this person to sign in again with their existing password.' :
          'Verify the person’s identity first. This replaces their password, ends access from old sessions and clears their lock.'}</p>
        <label className="block text-sm font-medium">Your administrator password
          <input autoFocus name="current_password" type="password" autoComplete="current-password" required
            disabled={busy} maxLength={72} className={field + ' mt-2 block w-full max-w-md'} />
        </label>
      </> : changingRole ? <label className="block text-sm font-medium">New role
        <select autoFocus className={field + ' mt-2 block w-full max-w-md'} value={roleId} disabled={busy}
          onChange={event => { setRoleId(event.target.value); setIssue('') }}>
          <option value="">Select a role</option>
          {roles.filter(role => role.role_name !== target.role_name).map(role =>
            <option key={role.role_id} value={role.role_id}>{role.role_name}</option>)}
        </select>
      </label> : rename ? <label className="block text-sm font-medium">Full name
        <input autoFocus className={field + ' mt-2 block w-full max-w-md'} maxLength={150} required value={name}
          disabled={busy} onChange={event => { setName(event.target.value); setIssue('') }} />
      </label> : <p className="text-sm text-slate-600">{active(target) ?
        'This person will no longer be able to sign in. Their records will stay in the system.' :
        'This will make the account active again.'}</p>}
      {issue && <p role="alert" className="text-sm text-red-800">{issue}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={disabled} className={!recovering && !rename && !changingRole && active(target) ? button + ' bg-red-700 text-white' : blue}>
          {rename && <Save size={16} aria-hidden="true" />}{busy ? 'Saving…' : recovering ? recoveryLabel : rename ? 'Save name' : changingRole ? 'Save role' : label + ' account'}
        </button>
        <button type="button" autoFocus={!rename && !recovering && !changingRole} className={button} disabled={busy} onClick={() => setEditor(null)}>Cancel</button>
      </div>
    </form>}
    {(loading || result) && <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <label className="relative block max-w-md">
        <span className="sr-only">Search by name, username or role</span>
        <Search size={16} className="absolute left-3 top-3 text-slate-500" aria-hidden="true" />
        <input className={field + ' w-full pl-9'} type="search" value={query} disabled={disabled || !!editor}
          placeholder="Search by name, username or role" onChange={event => setQuery(event.target.value)} />
      </label>
      {Number(result?.summary?.total_accounts) > rows.length &&
        <p className="mt-2 text-xs text-slate-600">Search covers the first {rows.length} of {result.summary.total_accounts} accounts.</p>}
      {loading && <p role="status" className="sr-only">Loading staff accounts…</p>}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="bg-slate-50"><tr>{columns.map(title =>
            <th key={title} scope="col" className="px-3 py-3 font-semibold">{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? [1,2,3,4].map(i => <tr key={i} aria-hidden="true">
              {columns.map(title => <td className="p-3" key={title}><div className="h-5 rounded bg-slate-100 motion-safe:animate-pulse" /></td>)}
            </tr>) : matches.length === 0 ? <tr><td colSpan={5} className="p-6 text-center">
              {rows.length ? 'No matching staff accounts.' : 'No staff accounts yet.'}
              {query && <button type="button" className={button + ' text-blue-700'} onClick={() => setQuery('')}>Clear search</button>}
            </td></tr> : matches.map(row => <tr key={row.user_id}>
              <th scope="row" className="px-3 py-3 font-medium">{row.full_name}{mine(row, account) && ' (you)'}</th>
              <td className="max-w-48 break-words px-3 py-3 text-slate-600">{row.username || 'No username'}</td>
              <td className="px-3 py-3">{row.role_name}</td>
              <td className="px-3 py-3"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' +
                (active(row) ? 'bg-teal-50 text-teal-900' : 'bg-slate-100 text-slate-700')}>{active(row) ? 'Active' : 'Inactive'}</span>
                {Number(row.is_locked) === 1 && <span className="mt-1 block text-xs font-semibold text-red-800">Locked</span>}
                {Number(row.must_change_password) === 1 && <span className="mt-1 block text-xs text-amber-900">Password change required</span>}
              </td>
              <td className="px-3 py-2">
                <RowActions
                  name={row.full_name}
                  disabled={disabled || !!editor}
                  actions={[
                    { label: 'Edit name', Icon: Pencil, run: () => open(row, 'name') },
                    !mine(row, account) && { label: 'Change role', Icon: UserCog, run: () => open(row, 'role') },
                    canRecover(row) && { label: 'Reset password', Icon: KeyRound, run: () => open(row, 'reset-password') },
                    canRecover(row) && Number(row.is_locked) === 1 && { label: 'Unlock account', Icon: LockOpen, run: () => open(row, 'unlock') },
                    !mine(row, account) && {
                      label: active(row) ? 'Deactivate' : 'Activate',
                      Icon: active(row) ? UserX : UserCheck,
                      danger: active(row),
                      run: () => open(row, 'status'),
                    },
                  ].filter(Boolean)}
                />
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>}
  </section>
}

export default StaffAccountsPage