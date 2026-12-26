import { DropdownMenu } from 'radix-ui'
import { MoreHorizontal } from 'lucide-react'

// One "…" button per table row, so actions never wrap onto extra lines.
export const RowActions = ({ name, actions, disabled }) => (
  <DropdownMenu.Root modal={false}>
    <DropdownMenu.Trigger
      disabled={disabled}
      aria-label={`Actions for ${name}`}
      className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-[#075FBD] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-700"
    >
      <MoreHorizontal aria-hidden="true" className="size-5" />
    </DropdownMenu.Trigger>

    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={6}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="z-50 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
      >
        {actions.map(({ label, Icon, danger, run }) => (
          <DropdownMenu.Item
            key={label}
            onSelect={run}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium outline-none ${
              danger ? 'text-red-700 data-[highlighted]:bg-red-50' : 'text-[#17263B] data-[highlighted]:bg-[#F4F7FB]'
            }`}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
)