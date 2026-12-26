import { useContext, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { ChevronDown, CircleAlert, KeyRound, LogOut } from 'lucide-react'
import { ChangePasswordDialog } from '../features/auth/ChangePasswordDialog.jsx'
import { PasswordChangedContext } from '../features/auth/PasswordChangedContext.js'
import { WelcomeBanner } from './WelcomeBanner.jsx'

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

const surface = 'rounded-2xl border border-slate-200 bg-white shadow-sm'

const menuItem =
  'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium outline-none data-[disabled]:opacity-60'

const getInitials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

export const DashboardLayout = ({
  account,
  onSignOut,
  signingOut,
  error,
  workspaceName,
  navigation,
  activeSection,
  onNavigate,
  children,
}) => {
  const [changingPassword, setChangingPassword] = useState(false)
  const onPasswordChanged = useContext(PasswordChangedContext)
  const fullName = account.full_name || account.username
  const roleName = account.role_name || workspaceName
  const screen = navigation.find(({ id }) => id === activeSection)
  const ScreenIcon = screen?.Icon
  const isOverview = activeSection === navigation[0]?.id
  const today = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Blantyre',
  }).format(new Date())

  return (
    <div className="min-h-dvh  bg-[#F4F7FB] text-[#17263B]">
      <header className="fixed inset-x-0 top-0 z-40 bg-[#F4F7FB] p-4 md:left-64 md:pl-0 print:hidden">
        <div className="flex h-18 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-3 shadow-[0_4px_20px_rgba(23,38,59,0.07)]">
          <div className="flex min-w-0 items-center gap-3">
            {ScreenIcon && (
              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#075FBD]/10 text-[#075FBD]">
                <ScreenIcon className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-uppercase leading-tight tracking-tight">{screen?.label ?? workspaceName}</p>
              <p className="truncate text-xs text-slate-500">{today}</p>
            </div>
          </div>

          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger
              aria-label={`Account menu for ${fullName}, ${roleName}`}
              className={`group flex min-w-0 items-center gap-2.5 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-left hover:border-[#075FBD]/40 hover:bg-[#F4F7FB] data-[state=open]:bg-[#F4F7FB] ${focusStyle}`}
            >
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#075FBD] text-sm font-bold text-white"
              >
                {getInitials(fullName)}
              </span>
              <span className="hidden min-w-0 sm:block">
                <span className="block max-w-48 truncate text-sm font-semibold leading-tight">{fullName}</span>
                <span className="block text-xs text-slate-600">{roleName}</span>
              </span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-500 group-data-[state=open]:rotate-180" />
            </DropdownMenu.Trigger>

            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 text-[#17263B] shadow-lg"
              >
                <div className="border-b border-slate-100 px-3 py-2 sm:hidden">
                  <p className="text-sm font-semibold">{fullName}</p>
                  <p className="text-xs text-slate-600">{roleName}</p>
                </div>
                <DropdownMenu.Item
                  onSelect={() => setChangingPassword(true)}
                  className={`${menuItem} data-[highlighted]:bg-[#F4F7FB]`}
                >
                  <KeyRound aria-hidden="true" className="size-4" />
                  Change password
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={onSignOut}
                  disabled={signingOut}
                  className={`${menuItem} text-red-700 data-[highlighted]:bg-red-50`}
                >
                  <LogOut aria-hidden="true" className="size-4" />
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      <div>
        {/* Sidebar */}
        <aside className={`fixed inset-x-4 bottom-4 z-40 p-2 md:right-auto md:top-4 md:w-56 md:overflow-y-auto md:p-3 print:hidden ${surface}`}>
          <div className="mb-4 hidden items-center gap-2.5 border-b border-slate-100 px-2 pb-3 md:flex">
            <img src="/images/chikondicare-logo.png" alt="" className="size-12 rounded-lg object-contain" />
            <span className="font-bold leading-tight">CHIKONDI CARE CLINIC</span>
          </div>

          <nav aria-label={`${workspaceName} navigation`}>
            <ul className="flex gap-1 overflow-x-auto md:flex-col">
              {navigation.map(({ id, label, Icon }) => {
                const active = activeSection === id

                return (
                  <li key={id} className="shrink-0">
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onNavigate(id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${focusStyle} ${
                        active
                          ? 'bg-[#075FBD] text-white'
                          : 'text-slate-600 hover:bg-[#F4F7FB] hover:text-[#075FBD]'
                      }`}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>
        </aside>

        <main className="min-w-0 px-4 pb-28 pt-26 md:pb-4 md:pl-64 print:p-0!">
          {error && (
            <p
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950"
            >
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          {isOverview && <WelcomeBanner account={account} />}
          <div className={isOverview ? '[&_h1]:sr-only' : ''}>{children}</div>
        </main>
      </div>

      {changingPassword && (
        <ChangePasswordDialog
          onClose={() => setChangingPassword(false)}
          onChanged={onPasswordChanged}
        />
      )}
    </div>
  )
}

export default DashboardLayout