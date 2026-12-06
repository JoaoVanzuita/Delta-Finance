import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type Invoice = components['schemas']['Invoice']
export type InvoicePage = components['schemas']['InvoicePage']
export type InvoiceDetail = components['schemas']['InvoiceDetail']
export type InvoiceMonthDetail = components['schemas']['InvoiceMonthDetail']
export type InvoiceReference = components['schemas']['InvoiceReference']
export type InvoiceItem = components['schemas']['InvoiceItem']
export type InvoiceItemInput = components['schemas']['InvoiceItemRequest']
export type InvoiceItemCorrection = components['schemas']['InvoiceItemCorrection']
export type ProviderBill = components['schemas']['ProviderBill']
export type ProviderBillPayment = components['schemas']['ProviderBillPayment']
export type InvoicePayment = components['schemas']['InvoicePayment']
export type InvoicePaymentInput = components['schemas']['InvoicePaymentRequest']
export type InvoicePaymentPair = components['schemas']['InvoicePaymentPair']
export type InvoicePaymentPairDecisionInput =
  components['schemas']['InvoicePaymentPairDecisionRequest']
export type InvoiceReconciliationInput = components['schemas']['InvoiceReconciliationRequest']
export type CardProfileInput = components['schemas']['CardProfileRequest']
export type CardProfile = components['schemas']['CardProfile']
export type CardOverview = components['schemas']['CardOverview']
export type CardOverviewItem = components['schemas']['CardOverviewItem']

export const cardsApi = {
  updateCardProfile: (accountId: string, input: CardProfileInput) =>
    api.put<CardProfile>(`/cards/${accountId}/profile`, input),
  cardOverview: () => api.get<CardOverview>('/cards/overview'),
  invoices: (accountId: string, cursor?: string) => {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
    return api.get<InvoicePage>(`/cards/${accountId}/invoices${query}`)
  },
  monthInvoice: (accountId: string, month: string, invoiceId?: string) => {
    const query = invoiceId ? `?invoiceId=${encodeURIComponent(invoiceId)}` : ''
    return api.get<InvoiceMonthDetail>(
      `/cards/${accountId}/invoices/by-month/${encodeURIComponent(month)}${query}`,
    )
  },
  invoice: (id: string) => api.get<InvoiceDetail>(`/invoices/${id}`),
  addInvoiceItem: (invoiceId: string, input: InvoiceItemInput) =>
    api.post<InvoiceItem>(`/invoices/${invoiceId}/items`, input),
  updateInvoiceItem: (itemId: string, input: InvoiceItemInput) =>
    api.patch<InvoiceItem>(`/invoice-items/${itemId}`, input),
  deleteInvoiceItem: (itemId: string) => api.delete<void>(`/invoice-items/${itemId}`),
  invoiceItemCorrections: (itemId: string) =>
    api.get<InvoiceItemCorrection[]>(`/invoice-items/${itemId}/corrections`),
  addInvoicePayment: (invoiceId: string, input: InvoicePaymentInput, idempotencyKey?: string) =>
    api.post<InvoicePayment>(`/invoices/${invoiceId}/payments`, input, idempotencyKey),
  decidePaymentPair: (invoiceId: string, input: InvoicePaymentPairDecisionInput) =>
    api.post<InvoiceDetail>(`/invoices/${invoiceId}/payment-pairs/decision`, input),
  reconcileInvoiceProvider: (invoiceId: string, input: InvoiceReconciliationInput) =>
    api.post<InvoiceDetail>(`/invoices/${invoiceId}/reconcile-provider`, input),
}
