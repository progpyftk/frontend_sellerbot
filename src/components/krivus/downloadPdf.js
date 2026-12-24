import KrivusService from 'src/services/KrivusService'

export function saveBlob(data, filename) {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

/** Baixa a versão privada pelo endpoint autenticado, sem expor o link do portal. */
export async function downloadPdf(slug, id, title) {
  const { data } = await KrivusService.downloadDocumentPdf(slug, id)
  saveBlob(data, title + '.pdf')
}
