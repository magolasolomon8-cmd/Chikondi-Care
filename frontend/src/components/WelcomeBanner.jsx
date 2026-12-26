const messages = {
  ADMINISTRATOR: 'Keep staff, doctors, medicines and fees up to date so the clinic runs smoothly.',
  RECEPTIONIST: 'Book and manage appointments so every patient is seen on time.',
  HEALTH_CARE_ATTENDANT: 'Register new patients and check in today’s arrivals.',
  DOCTOR: 'Review your checked-in patients and record each consultation.',
  PHARMACIST: 'Prepare invoices and give out medicines once patients have paid.',
  ACCOUNTANT: 'Collect payments, issue receipts and balance the day’s takings.',
}

// Doctors are greeted as "Dr. Surname"; everyone else by first name.
const getDisplayName = (fullName, roleCode) => {
  const parts = fullName.trim().replace(/^dr\.?\s+/i, '').split(/\s+/)
  return roleCode === 'DOCTOR' ? `Dr. ${parts[parts.length - 1]}` : parts[0]
}

export const WelcomeBanner = ({ account }) => (
  <div className="mb-5 rounded-2xl bg-linear-to-r from-[#075FBD] to-[#0A7C9E] px-5 py-5 text-white shadow-sm print:hidden">
    <p className="text-xl font-bold tracking-tight sm:text-2xl">
      Welcome back, {getDisplayName(account.full_name || account.username, account.role_code)}
    </p>
    <p className="mt-1 text-sm text-white/90">
      {messages[account.role_code] ?? 'Welcome to ChikondiCare.'}
    </p>
  </div>
)