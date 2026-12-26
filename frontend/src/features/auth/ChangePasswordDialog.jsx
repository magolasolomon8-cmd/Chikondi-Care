import { useEffect, useRef } from 'react'
import { ChangePasswordPage } from './ChangePasswordPage.jsx'

export const ChangePasswordDialog = ({ onClose, onChanged }) => {
  const dialog = useRef(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label="Change your password"
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl p-6 text-[#17263B] shadow-2xl backdrop:bg-black/40"
    >
      <ChangePasswordPage voluntary onChanged={onChanged} onCancel={onClose} />
    </dialog>
  )
}