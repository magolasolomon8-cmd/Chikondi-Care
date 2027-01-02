import api from './api.js'

// Validate record IDs
function recordId(value) {
  const id = String(value)

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error('Choose a valid record.')
  }

  return id
}

// Validate medicine quantity
function validQuantity(value) {
  if (
    !/^[1-9]\d*$/.test(String(value)) ||
    Number(value) > 2147483647
  ) {
    throw new Error('Enter a valid whole number greater than zero.')
  }

  return Number(value)
}

// Prepare consultation endpoint
function consultationPath(id) {
  return '/pharmacy/consultations/' + recordId(id)
}

// Prepare invoice endpoint
function invoicePath(id) {
  return '/pharmacy/invoices/' + recordId(id)
}

// Retrieve prescriptions
export function getPharmacyPrescriptions(consultationId, signal) {
  return api.get(
    consultationPath(consultationId) + '/prescriptions',
    signal,
  )
}

// Create draft invoice
export function createDraftInvoice(consultationId, signal) {
  return api.post(
    consultationPath(consultationId) + '/invoice',
    undefined,
    signal,
  )
}

// Retrieve invoice details
export function getPharmacyInvoice(invoiceId, signal) {
  return api.get(
    invoicePath(invoiceId),
    signal,
  )
}

// Issue invoice
export function issueInvoice(invoiceId, signal) {
  return api.patch(
    invoicePath(invoiceId) + '/issue',
    undefined,
    signal,
  )
}

// Retrieve medicines for collection
export function getInvoiceMedicines(invoiceId, signal) {
  return api.get(
    invoicePath(invoiceId) + '/medicines',
    signal,
  )
}

// Record medicine given to a patient
export function dispenseMedicine(invoiceItemId, quantity, signal) {
  const path =
    '/pharmacy/invoice-items/' +
    recordId(invoiceItemId) +
    '/dispensations'

  return api.post(
    path,
    {
      quantity: validQuantity(quantity),
    },
    signal,
  )
}

// Retrieve daily dispensing summary
export function getDispensingSummary(date, signal) {
  if (!date) {
    throw new Error('Choose a date.')
  }

  const query = new URLSearchParams({ date })

  return api.get(
    '/pharmacy/dispensing-summary?' + query,
    signal,
  )
}

// Record incoming medicine stock
export function receiveStock(
  { medicine_id, quantity, notes },
  signal,
) {
  return api.post(
    '/pharmacy/stock-receipts',
    {
      medicine_id: Number(recordId(medicine_id)),
      quantity: validQuantity(quantity),
      notes: notes?.trim() || null,
    },
    signal,
  )
}

// Retrieve medicine inventory
export function getMedicines(signal) {
  return api.get('/pharmacy/medicines', signal)
}

// Register a new medicine
export function registerMedicine(details, signal) {
  const {
    medicine_code,
    medicine_name,
    strength,
    dosage_form,
    dispensing_unit,
    unit_price,
  } = details

  return api.post(
    '/pharmacy/medicines',
    {
      medicine_code,
      medicine_name,
      strength,
      dosage_form,
      dispensing_unit,
      unit_price,
    },
    signal,
  )
}

// Update medicine price
export function updateMedicinePrice(
  medicineId,
  unitPrice,
  signal,
) {
  return api.patch(
    '/pharmacy/medicines/' + recordId(medicineId),
    {
      unit_price: unitPrice,
    },
    signal,
  )
}

// Remove (deactivate) or restore a medicine
export const updateMedicineStatus = (medicineId, isActive) =>
  api.patch('/pharmacy/medicines/' + recordId(medicineId), { is_active: isActive })

// Patients waiting to be invoiced
export const getBillingQueue = (signal) =>
  api.get('/pharmacy/billing-queue', signal)

// Paid patients waiting for their medicine
export const getDispensingQueue = (signal) =>
  api.get('/pharmacy/dispensing-queue', signal)

// Preview draft invoice price changes
export function previewInvoicePrices(invoiceId, signal) {
  return api.get(
    invoicePath(invoiceId) + '/refresh-prices',
    signal,
  )
}

// Confirm draft invoice price changes
export function refreshInvoicePrices(
  invoiceId,
  previewToken,
  signal,
) {
  if (
    typeof previewToken !== 'string' ||
    previewToken.length !== 64
  ) {
    throw new Error(
      'Preview the draft prices again before confirming.'
    )
  }

  return api.patch(
    invoicePath(invoiceId) + '/refresh-prices',
    {
      confirmed: true,
      preview_token: previewToken,
    },
    signal,
  )
}

// Retrieve medicine stock movement history
export function getStockMovements(filters = {}, signal) {
  const {
    medicine_id,
    movement_type,
    before_id,
  } = filters

  const query = new URLSearchParams()

  if (medicine_id != null && medicine_id !== '') {
    query.set('medicine_id', recordId(medicine_id))
  }

  if (movement_type) {
    const allowedTypes = [
      'RECEIPT',
      'DISPENSE',
      'ADJUSTMENT',
    ]

    if (!allowedTypes.includes(movement_type)) {
      throw new Error('Choose a valid movement type.')
    }

    query.set('movement_type', movement_type)
  }

  if (before_id != null && before_id !== '') {
    query.set('before_id', recordId(before_id))
  }

  const parameters = query.toString()

  return api.get(
    '/pharmacy/stock-movements' +
      (parameters ? '?' + parameters : ''),
    signal,
  )
}

// Record medicine stock adjustments
export function adjustStock(
  {
    medicine_id,
    expected_stock,
    quantity_change,
    reason,
    notes,
  },
  signal,
) {
  const allowedReasons = [
    'DAMAGED',
    'EXPIRED',
    'MISSING',
    'CORRECTION',
  ]

  if (!allowedReasons.includes(reason)) {
    throw new Error('Select a valid adjustment reason.')
  }

  if (
    !/^\d+$/.test(String(expected_stock)) ||
    !Number.isSafeInteger(Number(expected_stock))
  ) {
    throw new Error('Invalid current stock balance.')
  }

  if (
    !/^-?[1-9]\d*$/.test(String(quantity_change)) ||
    Math.abs(Number(quantity_change)) > 2147483647
  ) {
    throw new Error('Enter a valid non-zero whole number.')
  }

  const currentStock = Number(expected_stock)
  const change = Number(quantity_change)

  if (change > 0 && reason !== 'CORRECTION') {
    throw new Error(
      'Only stock corrections can increase inventory.'
    )
  }

  if (currentStock + change < 0) {
    throw new Error(
      'Adjustment cannot leave a negative stock balance.'
    )
  }

  if (typeof notes !== 'string' || !notes.trim()) {
    throw new Error('Enter an explanation for the adjustment.')
  }

  if (notes.trim().length > 240) {
    throw new Error('Adjustment notes cannot exceed 240 characters.')
  }

  return api.post(
    '/pharmacy/stock-adjustments',
    {
      medicine_id: Number(recordId(medicine_id)),
      expected_stock: currentStock,
      quantity_change: change,
      reason,
      notes: notes.trim(),
    },
    signal,
  )
}