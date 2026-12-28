import { useEffect, useState } from 'react'
import { CircleAlert, ClipboardList } from 'lucide-react'
import { Toast } from 'radix-ui'
import { getPrescriptions } from '../../api/consultationApi.js'

function loadError(error) {
  if ([401, 419].includes(error.status)) return 'Please sign in again to see saved prescriptions.'
  if (error.status === 403) return 'You do not have permission to view these prescriptions.'
  if (error.status === 404) return 'Consultation not found. Check Completed Consultations.'
  if (error.status === 429) return 'Please wait a minute before refreshing.'
  return 'Could not load saved prescriptions. Check your connection and try again.'
}

export default function SavedPrescriptions({ consultationId, refreshKey = 0 }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  const requestKey = `${consultationId}:${refreshKey}:${attempt}`
  const currentResult = result?.key === requestKey ? result : null

  useEffect(() => {
    const controller = new AbortController()

    async function loadPrescriptions() {
      try {
        const { consultation_id, data } = await getPrescriptions(consultationId, controller.signal)
        if (String(consultation_id) !== String(consultationId) ||
            !Array.isArray(data) || data.some(row => !row?.prescription_id || !row.medicine_name)) {
          throw new Error('Invalid prescription list')
        }

        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: loadError(error),
          })
        }
      }
    }

    loadPrescriptions()
    return () => controller.abort()
  }, [consultationId, requestKey])

  return (
    <section
      aria-labelledby="saved-prescriptions-title"
      className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <h2
        id="saved-prescriptions-title"
        className="flex items-center gap-2.5 text-xl font-bold"
      >
        <ClipboardList aria-hidden="true" className="size-5 shrink-0 text-[#075FBD]" />
        Saved Prescriptions
        {currentResult?.data && (
          <span className="rounded-full bg-blue-50 px-2 py-1 text-sm font-semibold text-[#075FBD]">
            {currentResult.data.length}
          </span>
        )}
      </h2>

      {currentResult === null ? (
        <>
          <p role="status" className="sr-only">Loading saved prescriptions…</p>
          <div aria-hidden="true" className="mt-4 space-y-3 motion-safe:animate-pulse">
            <div className="h-24 rounded-lg bg-slate-100" />
            <div className="h-24 rounded-lg bg-slate-100" />
          </div>
        </>
      ) : currentResult.error ? (
        <div className="mt-4 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-red-950">
          <Toast.Provider duration={6500}>
            <Toast.Root key={requestKey} className="flex items-center gap-3 rounded-2xl border-l-4 border-red-600 bg-white p-4 text-sm text-red-950 shadow-xl">
              <Toast.Description className="flex-1">{currentResult.error}</Toast.Description>
              <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
            </Toast.Root>
            <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
          </Toast.Provider>
          <p className="flex items-start gap-2.5 text-sm">
            <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
            <span>{currentResult.error}</span>
          </p>
          <button
            type="button"
            onClick={() => setAttempt((previous) => previous + 1)}
            className="mt-2 text-sm font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : currentResult.data.length === 0 ? (
        <p className="mt-4 rounded-lg bg-[#F4F7FB] p-4 text-sm text-slate-700">
          No prescriptions have been saved for this consultation.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {currentResult.data.map((prescription) => (
            <li
              key={prescription.prescription_id}
              className="rounded-lg border border-slate-200 bg-[#F4F7FB] p-4 [overflow-wrap:anywhere]"
            >
              <h3 className="font-semibold text-[#17263B]">
                {prescription.medicine_name}
                {prescription.strength && (
                  <span className="ml-2 text-sm font-normal text-slate-600">
                    {prescription.strength}
                  </span>
                )}
              </h3>

              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <dt className="font-medium text-slate-600">Dosage</dt>
                  <dd>{prescription.dosage}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-600">Frequency</dt>
                  <dd>{prescription.frequency}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-600">Duration</dt>
                  <dd>{prescription.duration}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-600">Quantity</dt>
                  <dd>{prescription.quantity_prescribed}</dd>
                </div>
                {prescription.instructions && (
                  <div className="col-span-full">
                    <dt className="font-medium text-slate-600">Instructions</dt>
                    <dd className="whitespace-pre-wrap">{prescription.instructions}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
