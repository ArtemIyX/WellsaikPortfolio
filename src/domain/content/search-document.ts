export interface SearchDocument {
  id: string
  title: string
  summary: string
  categories: string
  technologies: string
  tags: string
  body: string
  categoryIds: readonly string[]
  technologyIds: readonly string[]
}
