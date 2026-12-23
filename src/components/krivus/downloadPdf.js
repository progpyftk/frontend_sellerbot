import KrivusService from 'src/services/KrivusService'

/** Baixa a versão privada pelo endpoint autenticado, sem expor o link do portal. */
export async function downloadPdf(slug, id, title) {
  const { data } = await KrivusService.downloadDocumentPdf(slug, id)
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = title + '.pdf'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
