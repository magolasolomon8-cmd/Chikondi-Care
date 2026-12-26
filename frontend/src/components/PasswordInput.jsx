import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// A password box with an eye button that shows or hides what was typed.
export const PasswordInput = ({ className = '', ...props }) => {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={`${className} pr-11`} />

      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute bottom-0 right-0 top-2 grid w-11 place-items-center text-slate-600 hover:text-[#075FBD]"
      >
        <Icon aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}