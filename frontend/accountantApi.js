import api from './api.js'

function recordId(value) {
  const id = String(value)

  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new Error('Enter a valid record ID.')
  }

  return id
}

// Get an issued invoice
export function getAccountantInvoice(invoiceId, signal) {
  return api.get('/invoices/' + recordId(invoiceId), signal)
}

// Record full invoice payment
export function recordInvoicePayment(invoice, method) {
  if (
    !invoice?.issued_at ||
    invoice.currency !== 'MWK' ||
    invoice.is_paid !== false ||
    invoice.payment_status !== 'UNPAID' ||
    invoice.payment !== null
  ) {
    throw new Error(
      'Reload the invoice and verify its payment status.'
    )
  }

  const amount = invoice.grand_total

  if (
    typeof amount !== 'string' ||
    !/^\d{1,10}\.\d{2}$/.test(amount) ||
    /^0+\.00$/.test(amount)
  ) {
    throw new Error(
      'The invoice total must be a positive MWK amount.'
    )
  }

  if (!['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER'].includes(method)) {
    throw new Error('Select a valid payment method.')
  }

  return api.post(
    '/invoices/' + recordId(invoice.invoice_id) + '/payments',
    {
      amount_paid: amount,
      payment_method: method,
    }
  )
}

// Generate payment receipt URL
export function getPaymentReceiptUrl(paymentId) {
  return '/staff/payments/' + recordId(paymentId) + '/receipt'
}

// Retrieve daily payment and reconciliation summaries
export function getDailyPaymentSummary(businessDate, signal) {
  if (
    typeof businessDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(businessDate)
  ) {
    throw new Error('Choose a valid business date.')
  }

  const query = new URLSearchParams({
    business_date: businessDate,
  })

  return api.get(
    '/reports/daily-payments?' + query.toString(),
    signal,
  )
}

// Record payment reconciliation
export function recordReconciliation(
  {
    business_date,
    payment_method,
    expected_amount,
    actual_amount,
    notes,
  },
  signal,
) {
  const allowedMethods = [
    'CASH',
    'MOBILE_MONEY',
    'BANK_TRANSFER',
  ]

  if (!allowedMethods.includes(payment_method)) {
    throw new Error('Select a valid payment method.')
  }

  const moneyPattern = /^(0|[1-9]\d{0,11})\.\d{2}$/

  if (
    typeof expected_amount !== 'string' ||
    !moneyPattern.test(expected_amount)
  ) {
    throw new Error('Invalid expected amount.')
  }

  if (
    typeof actual_amount !== 'string' ||
    !moneyPattern.test(actual_amount)
  ) {
    throw new Error('Enter a valid actual amount.')
  }

  if (expected_amount !== actual_amount && !notes?.trim()) {
    throw new Error(
      'Explain the shortage or surplus before saving.'
    )
  }

  if (notes?.trim().length > 255) {
    throw new Error('Notes cannot exceed 255 characters.')
  }

  return api.post(
    '/payment-reconciliations',
    {
      business_date,
      payment_method,
      expected_amount,
      actual_amount,
      notes: notes?.trim() || null,
    },
    signal,
  )
}

// Retrieve payment reconciliation history
export function getReconciliationHistory(
  { from, to, page = 1 },
  signal,
) {
  if (!from || !to) {
    throw new Error('Choose both start and end dates.')
  }

  if (from > to) {
    throw new Error(
      'The start date cannot be after the end date.',
    )
  }

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 10000
  ) {
    throw new Error('Choose a valid page number.')
  }

  const query = new URLSearchParams({
    from,
    to,
    page: String(page),
  })

  return api.get(
    '/reports/reconciliation-history?' + query,
    signal,
  )
}

// Retrieve individual payment transactions
export function getPaymentTransactions(
  {
    from,
    to,
    payment_method,
    search,
    page = 1,
    per_page,
  },
  signal,
) {
  if (!from || !to) {
    throw new Error('Choose both start and end dates.')
  }

  if (from > to) {
    throw new Error(
      'The start date cannot be after the end date.',
    )
  }

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 10000
  ) {
    throw new Error('Choose a valid page number.')
  }

  const query = new URLSearchParams({
    from,
    to,
    page: String(page),
  })

  if (payment_method) {
    const methods = [
      'CASH',
      'MOBILE_MONEY',
      'BANK_TRANSFER',
    ]

    if (!methods.includes(payment_method)) {
      throw new Error('Choose a valid payment method.')
    }

    query.set('payment_method', payment_method)
  }

  const keyword = search?.trim()

  if (keyword) {
    if (keyword.length > 80) {
      throw new Error(
        'Search cannot exceed 80 characters.',
      )
    }

    query.set('search', keyword)
  }

  if (per_page) query.set('per_page', String(per_page))

  return api.get(
    '/reports/payment-transactions?' + query,
    signal,
  )
}

// Retrieve financial reports and revenue analytics
export function getFinancialReport(
  { from, to },
  signal,
) {
  if (!from || !to) {
    throw new Error(
      'Choose both start and end dates.',
    )
  }

  if (from > to) {
    throw new Error(
      'The start date cannot be after the end date.',
    )
  }

  const query = new URLSearchParams({
    from,
    to,
  })

  return api.get(
    '/reports/financial?' + query,
    signal,
  )
}

// Issued invoices waiting to be paid
export const getPaymentQueue = (signal) =>
  api.get('/payment-queue', signal)