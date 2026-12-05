import type { Component } from 'vue'
import type { Project, Technology } from './schema'

export interface MarkdownDocument {
  html: string
  headings: readonly { id: string; label: string; level: number }[]
}

export interface ProjectDocuments {
  markdown: Readonly<Record<string, MarkdownDocument>>
  snippets: Readonly<Record<string, string>>
}

export interface LoadedProject {
  project: Readonly<Project>
  documents: ProjectDocuments
  presentation?: Component
}

export interface CustomPresentationProps {
  project: Readonly<Project>
  technologies: readonly Technology[]
  resolveAsset: (id: string) => string | undefined
  openProject: (id: string) => Promise<void>
}

export function projectResources(project: Readonly<Project>) {
  const markdown = new Set<string>()
  const snippets = new Set<string>()
  const custom = new Set<string>()
  const { presentation } = project

  if (project.video?.transcript) markdown.add(project.video.transcript)
  switch (presentation.kind) {
    case 'markdown':
      presentation.documents.forEach(({ path }) => markdown.add(path))
      break
    case 'mixed':
      for (const block of presentation.blocks) {
        if (block.type === 'markdown') markdown.add(block.path)
        if (block.type === 'video' && block.video.transcript) markdown.add(block.video.transcript)
        if (block.type === 'code') snippets.add(block.path)
        if (block.type === 'custom') custom.add(block.key)
      }
      break
    case 'custom':
      custom.add(presentation.key)
      break
  }
  return { markdown, snippets, custom }
}
