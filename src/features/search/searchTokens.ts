export function normalizeSearchQuery(value: string) {
  return value.normalize('NFKC').trim().toLowerCase()
}

export function searchTokens(value: string) {
  return normalizeSearchQuery(value).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:\+\+|#)?/gu) ?? []
}
