import { useEffect, useRef, useState } from 'react'
import { AlertDialog } from 'radix-ui'
import {
  FileBarChart,
  History,
  Banknote,
  Pill,
  CircleAlert,
  LayoutDashboard,
  Shield,
  Stethoscope,
  Users,
} from 'lucide-react'
import OverviewAnalytics from './OverviewAnalytics.jsx'
import ActivityLogPage from './ActivityLogPage.jsx'
import DashboardLayout from '../../components/DashboardLayout.jsx'
import { CreateStaffAccountPage } from '../staff/CreateStaffAccountPage.jsx'
import DoctorManagementPage from '../doctors/DoctorManagementPage.jsx'
import StaffAccountsPage from '../staff/StaffAccountsPage.jsx'
import { MedicineInventoryPage } from '../pharmacy/MedicineInventoryPage.jsx'
import { ConsultationFeesPage } from '../accountant/ConsultationFeesPage.jsx'
import { ReportsPage } from '../reports/ReportsPage.jsx'

const navigation = [
  { id: 'dashboard', label: 'Overview', Icon: LayoutDashboard },
  { id: 'staff-accounts', label: 'Staff Accounts', Icon: Users },
  { id: 'doctors', label: 'Doctors', Icon: Stethoscope },
  { id: 'medicines', label: 'Medicines', Icon: Pill },
  { id: 'fees', label: 'Consultation Fees', Icon: Banknote },
  { id: 'activity', label: 'Activity Log', Icon: History },
  { id: 'reports', label: 'Reports', Icon: FileBarChart },
]

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'


export const AdminDashboard = ({ account, onSignOut, signingOut, error }) => {
  const [activeScreen, setActiveScreen] = useState('dashboard')

  const [editingHours, setEditingHours] = useState(false)
  const [savingHours, setSavingHours] = useState(false)

  const [prompt, setPrompt] = useState(null)
  const pending = useRef(null)

  useEffect(() => () => {
    pending.current?.resolve(false)
    pending.current = null
  }, [])

  function ask(title, message, action, danger = false) {
    if (pending.current) return Promise.resolve(false)
    return new Promise(resolve => {
      pending.current = { resolve }
      setPrompt({ title, message, action, danger, opener: document.activeElement })
    })
  }

  function answer(accepted) {
    const request = pending.current
    pending.current = null
    setPrompt(null)
    request?.resolve(accepted)
  }

  async function canLeave() {
    if (savingHours) {
      await ask('Saving changes', 'Please wait for the save to finish before leaving this page.')
      return false
    }
    return !editingHours || ask('Discard changes?', 'Your unsaved changes will be lost.', 'Discard and leave', true)
  }

  async function navigate(next) {
    if (next === activeScreen || !(await canLeave())) return
    setEditingHours(false)
    setActiveScreen(next)
  }

  const activeSection =
    activeScreen === 'create-staff-account' ? 'staff-accounts' : activeScreen

  function openStaffAccounts() {
    setActiveScreen('staff-accounts')
  }

  function openCreateStaffAccount() {
    setActiveScreen('create-staff-account')
  }

  return (
    <>
      <DashboardLayout
        account={account}
        onSignOut={async () => { if (await canLeave()) onSignOut() }}
        signingOut={signingOut}
        error={error}
        workspaceName="Administration"
        workspaceIcon={Shield}
        navigation={navigation}
        activeSection={activeSection}
        onNavigate={navigate}
      >
        {activeScreen === 'dashboard' && (
          <section aria-labelledby="admin-overview-title">
            <h1 id="admin-overview-title" className="sr-only">Administrator overview</h1>
            <OverviewAnalytics />
          </section>
        )}

        {activeScreen === 'medicines' && (
          <MedicineInventoryPage canManageStock={false} onBack={() => navigate('dashboard')} />
        )}

        {activeScreen === 'fees' && (
          <ConsultationFeesPage onBack={() => navigate('dashboard')} />
        )}

        {activeScreen === 'reports' && <ReportsPage account={account} />}

        {activeScreen === 'activity' && <ActivityLogPage />}

        {activeScreen === 'doctors' && (
          <DoctorManagementPage
            ask={ask}
            account={account}
            onBack={() => navigate('dashboard')}
            onStaff={() => navigate('staff-accounts')}
            onDirty={setEditingHours}
            onSaving={setSavingHours}
          />
        )}

        {activeScreen === 'staff-accounts' && (
          <StaffAccountsPage onCreate={openCreateStaffAccount} />
        )}

        {activeScreen === 'create-staff-account' && (
          <CreateStaffAccountPage onBack={openStaffAccounts} />
        )}
      </DashboardLayout>
      {prompt && (
        <AlertDialog.Root open onOpenChange={open => { if (!open) answer(false) }}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-[150] bg-slate-950/45 backdrop-blur-[2px]" />
            <AlertDialog.Content
              onCloseAutoFocus={event => {
                if (prompt.opener?.isConnected && !prompt.opener.disabled) {
                  event.preventDefault()
                  prompt.opener.focus()
                }
              }}
              className="fixed left-1/2 top-1/2 z-[151] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-white p-6 text-[#17263B] shadow-2xl"
            >
              <div className="mb-4 flex items-center gap-3">
                <span className={'rounded-2xl p-3 ' + (prompt.danger ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-[#075FBD]')}>
                  {prompt.danger ? <CircleAlert aria-hidden="true" /> : <Shield aria-hidden="true" />}
                </span>
                <AlertDialog.Title className="text-xl font-bold tracking-tight">{prompt.title}</AlertDialog.Title>
              </div>
              <AlertDialog.Description className="break-words text-sm leading-6 text-slate-600">
                {prompt.message}
              </AlertDialog.Description>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <AlertDialog.Cancel className={'rounded-xl border border-slate-200 px-2 py-1.5 text-xs font-semibold hover:bg-slate-50 ' + focusStyle}>
                  {prompt.action ? 'Cancel' : 'OK'}
                </AlertDialog.Cancel>
                {prompt.action && (
                  <AlertDialog.Action onClick={() => answer(true)}
                    className={'rounded-xl px-2 py-1.5 text-xs font-semibold text-white ' + focusStyle +
                      (prompt.danger ? ' bg-red-700 hover:bg-red-800' : ' bg-[#075FBD] hover:bg-blue-800')}>
                    {prompt.action}
                  </AlertDialog.Action>
                )}
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
    </>
  )
}