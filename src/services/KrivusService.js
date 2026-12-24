import { api } from 'src/boot/axios'

export default {
  // Overview
  getOverview(days = 30) {
    return api.get('/api/krivus/overview/', { params: { days } })
  },

  // Clients
  getClients() {
    return api.get('/api/krivus/clients/')
  },
  getClient(slug) {
    return api.get(`/api/krivus/clients/${slug}/`)
  },
  createClient(data) {
    return api.post('/api/krivus/clients/', data)
  },
  updateClient(slug, data) {
    return api.patch(`/api/krivus/clients/${slug}/`, data)
  },
  deleteClient(slug) {
    return api.delete(`/api/krivus/clients/${slug}/`)
  },
  getClientStats(slug, days = 30) {
    return api.get(`/api/krivus/clients/${slug}/stats/`, { params: { days } })
  },
  updateStage(slug, stage, evidencia = '') {
    return api.patch(`/api/krivus/clients/${slug}/stage/`, { stage, evidencia })
  },
  updateLifetime(slug, badge, data = null) {
    return api.patch(`/api/krivus/clients/${slug}/lifetime/`, { badge, data })
  },
  getTimeseries(slug) {
    return api.get(`/api/krivus/clients/${slug}/timeseries/`)
  },
  regenerateToken(slug) {
    return api.post(`/api/krivus/clients/${slug}/regenerate-token/`)
  },
  getPortalData(token) {
    return api.get(`/api/krivus/portal/${token}/`)
  },

  // Milestones
  getMilestones(clientSlug) {
    return api.get(`/api/krivus/clients/${clientSlug}/milestones/`)
  },
  createMilestone(clientSlug, data) {
    return api.post(`/api/krivus/clients/${clientSlug}/milestones/`, data)
  },
  updateMilestone(clientSlug, id, data) {
    return api.patch(`/api/krivus/clients/${clientSlug}/milestones/${id}/`, data)
  },
  deleteMilestone(clientSlug, id) {
    return api.delete(`/api/krivus/clients/${clientSlug}/milestones/${id}/`)
  },

  // Documents
  getDocument(clientSlug, id) {
    return api.get(`/api/krivus/clients/${clientSlug}/documents/${id}/`)
  },
  getDocuments(clientSlug, milestoneId = null) {
    const params = milestoneId ? { milestone: milestoneId } : {}
    return api.get(`/api/krivus/clients/${clientSlug}/documents/`, { params })
  },
  createDocument(clientSlug, data) {
    return api.post(`/api/krivus/clients/${clientSlug}/documents/`, data)
  },
  updateDocument(clientSlug, id, data) {
    return api.patch(`/api/krivus/clients/${clientSlug}/documents/${id}/`, data)
  },
  deleteDocument(clientSlug, id) {
    return api.delete(`/api/krivus/clients/${clientSlug}/documents/${id}/`)
  },

  getDocumentVersions(clientSlug, id) {
    return api.get(`/api/krivus/clients/${clientSlug}/documents/${id}/versions/`)
  },
  releaseDocument(clientSlug, doc, titulo) {
    return api.post(`/api/krivus/clients/${clientSlug}/documents/${doc.id}/release/`, {
      titulo, updated_at: doc.updated_at,
    })
  },
  revokeDocument(clientSlug, id) {
    return api.post(`/api/krivus/clients/${clientSlug}/documents/${id}/revoke/`, {})
  },
  recordDecision(clientSlug, decision) {
    return api.post(`/api/krivus/clients/${clientSlug}/decisions/`, decision)
  },

  // Templates
  getTemplates() {
    return api.get('/api/krivus/templates/')
  },
  createTemplate(data) {
    return api.post('/api/krivus/templates/', data)
  },
  updateTemplate(id, data) {
    return api.patch(`/api/krivus/templates/${id}/`, data)
  },
  deleteTemplate(id) {
    return api.delete(`/api/krivus/templates/${id}/`)
  },
  getTemplateVersions(id) {
    return api.get(`/api/krivus/templates/${id}/versions/`)
  },
  restoreTemplateVersion(id, version) {
    return api.post(`/api/krivus/templates/${id}/versions/${version}/restore/`)
  },
  instantiateTemplate(templateId, clientSlug, milestoneId = null, variables = null, fase = undefined, documentoOrigem = undefined) {
    return api.post(`/api/krivus/templates/${templateId}/instantiate/`, {
      client_slug: clientSlug,
      milestone_id: milestoneId,
      variables: variables || undefined,
      documento_origem: documentoOrigem,
      fase,
    })
  },
  downloadDocumentPdf(clientSlug, documentId) {
    return api.get(this.documentPdfUrl(clientSlug, documentId), { responseType: 'blob' })
  },
  documentPdfUrl(clientSlug, documentId) {
    return `/api/krivus/clients/${clientSlug}/documents/${documentId}/pdf/`
  },

  // Ficha do contrato (KRV-25)
  getContract(slug) {
    return api.get(`/api/krivus/clients/${slug}/contract/`)
  },
  getContractIpca(slug) {
    return api.get(`/api/krivus/clients/${slug}/contract/ipca/`)
  },
  adjustContract(slug, data) {
    return api.post(`/api/krivus/clients/${slug}/contract/adjust/`, data)
  },
  undoContractChange(slug, id) {
    return api.delete(`/api/krivus/clients/${slug}/contract/changes/${id}/`)
  },
  signDocument(slug, id, data) {
    return api.post(`/api/krivus/clients/${slug}/documents/${id}/sign/`, data)
  },

  // Logo, procedimentos e certificação da equipe do cliente (KRV-27)
  getLogo(slug) {
    return api.get(`/api/krivus/clients/${slug}/logo/`, { responseType: 'blob' })
  },
  saveLogo(slug, file) {
    const data = new FormData()
    data.append('arquivo', file)
    return api.put(`/api/krivus/clients/${slug}/logo/`, data)
  },
  deleteLogo(slug) {
    return api.delete(`/api/krivus/clients/${slug}/logo/`)
  },
  getProcedures(slug) {
    return api.get(`/api/krivus/clients/${slug}/procedures/`)
  },
  applyProcedures(slug, data) {
    return api.post(`/api/krivus/clients/${slug}/procedures/`, data)
  },
  getTrainings(slug) {
    return api.get(`/api/krivus/clients/${slug}/trainings/`)
  },
  createTrainings(slug, data) {
    return api.post(`/api/krivus/clients/${slug}/trainings/`, data)
  },
  deleteTraining(slug, id) {
    return api.delete(`/api/krivus/clients/${slug}/trainings/${id}/`)
  },
  cancelTraining(slug, id, motivo) {
    return api.post(`/api/krivus/clients/${slug}/trainings/${id}/cancel/`, { motivo })
  },
  downloadTraining(slug, id) {
    return api.get(`/api/krivus/clients/${slug}/trainings/${id}/pdf/`, { responseType: 'blob' })
  },
  saveTrainingEvidence(slug, id, file, signedOn) {
    const data = new FormData()
    data.append('arquivo', file)
    data.append('assinado_em', signedOn)
    return api.post(`/api/krivus/clients/${slug}/trainings/${id}/evidence/`, data)
  },
  getTrainingEvidence(slug, id) {
    return api.get(`/api/krivus/clients/${slug}/trainings/${id}/evidence/`, { responseType: 'blob' })
  },

  // Invoices (Cobranças)
  getInvoices(clientSlug, statusFilter = null) {
    const params = statusFilter ? { status: statusFilter } : {}
    return api.get(`/api/krivus/clients/${clientSlug}/invoices/`, { params })
  },
  getAllInvoices(statusFilter = null) {
    const params = statusFilter ? { status: statusFilter } : {}
    return api.get('/api/krivus/invoices/', { params })
  },
  createInvoice(clientSlug, data) {
    return api.post(`/api/krivus/clients/${clientSlug}/invoices/`, data)
  },
  generateInvoices(competencia, slug, previa = null) {
    const path = slug ? `clients/${slug}/` : ''
    return api.post(`/api/krivus/${path}invoices/generate/`, { competencia, simular: !previa, previa })
  },
  createInstallments(slug, payload) {
    return api.post(`/api/krivus/clients/${slug}/invoices/installments/`, payload)
  },
  cancelInvoice(slug, id, motivo) {
    return api.post(`/api/krivus/clients/${slug}/invoices/${id}/cancel/`, { motivo })
  },
  registerFiscalNote(slug, id, data) {
    return api.patch(`/api/krivus/clients/${slug}/invoices/${id}/`, data)
  },
  markInvoicePaid(clientSlug, invoiceId, paidOn) {
    return api.post(`/api/krivus/clients/${clientSlug}/invoices/${invoiceId}/mark-paid/`, { data_pagamento: paidOn })
  },
  getBillingOverview() {
    return api.get('/api/krivus/billing-overview/')
  },

  // Interações (KRV-9)
  getInteractions(clientSlug) {
    return api.get(`/api/krivus/clients/${clientSlug}/interactions/`)
  },
  createInteraction(clientSlug, data) {
    return api.post(`/api/krivus/clients/${clientSlug}/interactions/`, data)
  },
  deleteInteraction(clientSlug, id) {
    return api.delete(`/api/krivus/clients/${clientSlug}/interactions/${id}/`)
  },

  // Tarefas (KRV-8)
  getTasks(clientSlug, concluida = null) {
    const params = concluida !== null ? { concluida } : {}
    return api.get(`/api/krivus/clients/${clientSlug}/tasks/`, { params })
  },
  createTask(clientSlug, data) {
    return api.post(`/api/krivus/clients/${clientSlug}/tasks/`, data)
  },
  updateTask(clientSlug, id, data) {
    return api.patch(`/api/krivus/clients/${clientSlug}/tasks/${id}/`, data)
  },
  deleteTask(clientSlug, id) {
    return api.delete(`/api/krivus/clients/${clientSlug}/tasks/${id}/`)
  },

  // Acessos do cliente ao SellerBot (KRV-32)
  getAccesses(slug) {
    return api.get(`/api/krivus/clients/${slug}/accesses/`)
  },
  createAccess(slug, data) {
    return api.post(`/api/krivus/clients/${slug}/accesses/`, data)
  },
  linkAccess(slug, userId) {
    return api.post(`/api/krivus/clients/${slug}/accesses/link/`, { user_id: userId })
  },
  updateAccess(slug, id, data) {
    return api.patch(`/api/krivus/clients/${slug}/accesses/${id}/`, data)
  },
  resetAccessPassword(slug, id) {
    return api.post(`/api/krivus/clients/${slug}/accesses/${id}/reset-password/`)
  },

  // Alertas (KRV-11)
  getAlerts() {
    return api.get('/api/krivus/alerts/')
  },
}
