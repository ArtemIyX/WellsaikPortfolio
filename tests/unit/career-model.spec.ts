// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import type { EmploymentRole, Studio, Technology } from '../../src/domain/content/schema'
import {
  buildCareerModel,
  buildCareerStudios,
  chronologicalRoles,
  formatCareerPeriod,
} from '../../src/features/career/careerModel'
import {
  arrangeTimeline,
  clampTimelineZoom,
  getTimelineTicks,
  monthBounds,
  monthFraction,
  monthIndexFromDate,
  periodGeometry,
  timelineMaxZoom,
  timelineMinZoom,
  type TimelineEntry,
} from '../../src/features/career/timelineMath'

const year = (value: string) => ({ precision: 'year', value }) as const
const month = (value: string) => ({ precision: 'month', value }) as const
const ended = (date: ReturnType<typeof year> | ReturnType<typeof month>) =>
  ({ kind: 'ended', date }) as const
const ongoing = { kind: 'ongoing' } as const
const monthIndex = (year: number, month: number) => year * 12 + month - 1

describe('career dates and geometry', () => {
  it('converts real UTC months and preserves year precision in labels', () => {
    expect(monthIndexFromDate(new Date('2024-01-01T00:30:00+02:00'))).toBe(monthIndex(2023, 12))
    expect(monthBounds(month('2024-12'))).toEqual({
      start: monthIndex(2024, 12),
      end: monthIndex(2025, 1),
    })
    expect(monthBounds(year('2024'))).toEqual({
      start: monthIndex(2024, 1),
      end: monthIndex(2025, 1),
    })
    expect(formatCareerPeriod({ start: year('2024'), end: ended(year('2025')) })).toBe(
      '2024 to 2025',
    )
    expect(formatCareerPeriod({ start: month('2024-03'), end: ended(month('2024-03')) })).toBe(
      'Mar 2024',
    )
  })

  it('bounds uncertainty to the range without exposing invented January or December labels', () => {
    const startBand = { start: monthIndex(2024, 1), end: monthIndex(2024, 4) }
    const yearStart = { start: year('2024'), end: ended(month('2024-03')) }
    expect(periodGeometry(yearStart, monthIndex(2026, 12))).toEqual({
      ...startBand,
      startUncertain: startBand,
    })
    expect(formatCareerPeriod(yearStart)).toBe('2024 to Mar 2024')

    const endBand = { start: monthIndex(2024, 11), end: monthIndex(2025, 1) }
    const yearEnd = { start: month('2024-11'), end: ended(year('2024')) }
    expect(periodGeometry(yearEnd, monthIndex(2026, 12))).toEqual({
      ...endBand,
      endUncertain: endBand,
    })
    expect(formatCareerPeriod(yearEnd)).toBe('Nov 2024 to 2024')
  })

  it('uses the injected present only for an explicitly ongoing item', () => {
    const start = month('2024-11')
    const present = monthIndex(2025, 4)
    expect(periodGeometry({ start, end: ongoing }, present)).toEqual({
      start: monthIndex(2024, 11),
      end: monthIndex(2025, 5),
    })
    expect(formatCareerPeriod({ start, end: ongoing })).toBe('Nov 2024 to Present')
    const past = { start, end: ended(month('2024-12')) }
    expect(periodGeometry(past, present)).toEqual(periodGeometry(past, Number.NaN))
    expect(periodGeometry({ start: month('2026-03'), end: ongoing }, present)).toBeUndefined()
  })

  it('keeps partially dated roles in text without assigning a duration', () => {
    const knownStart = { start: month('2024-11'), end: { kind: 'ended' } as const }
    expect(periodGeometry(knownStart, monthIndex(2025, 4))).toBeUndefined()
    expect(formatCareerPeriod(knownStart)).toBe('Started Nov 2024')
    const knownEnd = { end: ended(year('2025')) }
    expect(periodGeometry(knownEnd, monthIndex(2026, 4))).toBeUndefined()
    expect(formatCareerPeriod(knownEnd)).toBe('Ended 2025')
    expect(periodGeometry({ end: ongoing }, monthIndex(2026, 4))).toBeUndefined()
    expect(formatCareerPeriod({ end: ongoing })).toBe('Present')
    expect(formatCareerPeriod(undefined)).toBeUndefined()
  })
})

describe('timeline layout', () => {
  function entry(id: string, start: number, end: number): TimelineEntry {
    return {
      id,
      kind: 'role',
      roleId: id,
      title: id,
      studioName: 'Fixture studio',
      periodLabel: 'Fixture period',
      start,
      end,
    }
  }

  it('assigns the first nonoverlapping lane with deterministic stable ties', () => {
    const entries = [
      entry('role:b', 12, 14),
      entry('role:a', 12, 13),
      entry('role:c', 13, 15),
      entry('role:d', 14, 16),
    ]
    const model = arrangeTimeline(entries)
    expect(model).toEqual(arrangeTimeline([...entries].reverse()))
    expect(model?.start).toBe(12)
    expect(model?.end).toBe(16)
    expect(model?.laneCount).toBe(2)
    expect(model?.items.map(({ id, lane }) => [id, lane])).toEqual([
      ['role:a', 0],
      ['role:b', 1],
      ['role:c', 0],
      ['role:d', 1],
    ])
  })

  it('chooses aligned years, quarters and months according to visible density', () => {
    const range = { start: monthIndex(2020, 1), end: monthIndex(2032, 1) }
    expect(getTimelineTicks(range).map(({ label }) => label)).toEqual([
      '2020',
      '2022',
      '2024',
      '2026',
      '2028',
      '2030',
    ])
    expect(getTimelineTicks(range, 16, 8).slice(0, 2)).toEqual([
      { month: monthIndex(2020, 1), label: 'Q1 2020', granularity: 'quarter' },
      { month: monthIndex(2020, 4), label: 'Q2 2020', granularity: 'quarter' },
    ])
    expect(getTimelineTicks(range, 7, 8).slice(0, 2)).toEqual([
      { month: monthIndex(2020, 1), label: 'Jan 2020', granularity: 'month' },
      { month: monthIndex(2020, 2), label: 'Feb 2020', granularity: 'month' },
    ])
    expect(getTimelineTicks({ start: 5, end: 5 })).toEqual([])
    const longRange = getTimelineTicks({ start: monthIndex(1900, 1), end: monthIndex(2200, 12) }, 1)
    expect(longRange.length).toBeLessThanOrEqual(240)
    expect(longRange.at(-1)?.label).toBe('2200')
  })

  it('bounds zoom and the positions used by adaptive CSS', () => {
    expect(clampTimelineZoom(-4)).toBe(timelineMinZoom)
    expect(clampTimelineZoom(100)).toBe(timelineMaxZoom)
    expect(clampTimelineZoom(Number.NaN)).toBe(timelineMinZoom)
    expect(clampTimelineZoom(2.5)).toBe(2.5)
    expect(monthFraction(14, { start: 12, end: 16 })).toBe(0.5)
    expect(monthFraction(18, { start: 12, end: 16 })).toBe(1)
    expect(monthFraction(10, { start: 12, end: 16 })).toBe(0)
    expect(monthFraction(10, { start: 12, end: 12 })).toBe(0)
  })
})

describe('career catalog', () => {
  function studio(id: string, roleIds: string[]): Studio {
    return { schemaVersion: 1, id, name: id + ' fixture', disclosure: 'public', roleIds }
  }

  function role(
    id: string,
    studioId: string,
    fields: Partial<EmploymentRole> = {},
  ): EmploymentRole {
    return {
      schemaVersion: 1,
      id,
      studioId,
      title: id + ' fixture',
      disclosure: 'public',
      ...fields,
    }
  }

  function project(id: string, fields: Partial<ProjectSummary> = {}): ProjectSummary {
    return {
      id,
      title: id + ' fixture',
      summary: 'Test fixture',
      kind: 'commercial-game',
      disclosure: 'public',
      categoryIds: ['projects'],
      technologyIds: [],
      tags: [],
      related: [],
      roleIds: [],
      ...fields,
    }
  }

  const cpp: Technology = { id: 'cpp', label: 'C++', kind: 'language' }

  it('orders studios and roles by known starts and joins explicit projects and technology', () => {
    const content = {
      studios: [
        studio('undated-z', ['no-date-z']),
        studio('studio-new', ['newer']),
        studio('studio-old', ['unknown', 'older', 'earliest']),
        studio('undated-a', ['no-date-a']),
      ],
      roles: [
        role('older', 'studio-old', {
          period: { start: month('2020-07'), end: ended(year('2022')) },
          technologyIds: ['cpp'],
          projectIds: ['typed', 'explicit'],
        }),
        role('earliest', 'studio-old', {
          period: { start: month('2020-02'), end: ended(month('2020-09')) },
        }),
        role('unknown', 'studio-old'),
        role('no-date-z', 'undated-z'),
        role('no-date-a', 'undated-a'),
        role('newer', 'studio-new', { period: { start: year('2023'), end: ongoing } }),
      ],
      projects: [
        project('typed', { roleIds: ['older'] }),
        project('explicit', { roleIds: ['older'] }),
      ],
      technologies: [cpp],
    }
    const model = buildCareerModel(content, monthIndex(2025, 5))
    expect(model.studios.map(({ studio }) => studio.id)).toEqual([
      'studio-new',
      'studio-old',
      'undated-a',
      'undated-z',
    ])
    expect(buildCareerStudios(content)).toEqual(model.studios)
    const olderStudio = model.studios[1]
    if (!olderStudio) throw new Error('Expected the older studio fixture.')
    expect(olderStudio.roles.map(({ role }) => role.id)).toEqual(['older', 'earliest', 'unknown'])
    expect(chronologicalRoles(olderStudio.roles).map(({ role }) => role.id)).toEqual([
      'earliest',
      'older',
      'unknown',
    ])
    expect(olderStudio.roles[0]?.projects.map(({ id }) => id)).toEqual(['explicit', 'typed'])
    expect(olderStudio.roles[0]?.technologies).toEqual([cpp])
  })

  it('positions only independently dated commercial work with an explicit role relationship', () => {
    const ownPeriod = { start: month('2021-06'), end: ended(month('2021-08')) }
    const model = buildCareerModel(
      {
        studios: [studio('studio', ['alpha', 'beta'])],
        roles: [
          role('alpha', 'studio', { period: { start: year('2020'), end: ended(year('2022')) } }),
          role('beta', 'studio', { period: { start: year('2021'), end: ended(year('2023')) } }),
        ],
        projects: [
          project('linked', { period: ownPeriod, roleIds: ['beta', 'alpha'] }),
          project('personal', { kind: 'independent-game', period: ownPeriod, roleIds: ['alpha'] }),
          project('no-role', { period: ownPeriod }),
          project('no-project-dates', { roleIds: ['alpha'] }),
        ],
        technologies: [],
      },
      monthIndex(2026, 7),
    )
    expect(model.timeline?.items.filter(({ kind }) => kind === 'project')).toMatchObject([
      {
        id: 'project:linked',
        roleId: 'alpha',
        start: monthIndex(2021, 6),
        end: monthIndex(2021, 9),
        periodLabel: 'Jun 2021 to Aug 2021',
      },
    ])
    expect(model.timeline?.end).toBe(monthIndex(2024, 1))
    expect(
      model.studios[0]?.roles.find(({ role }) => role.id === 'alpha')?.projects.map(({ id }) => id),
    ).toEqual(['linked', 'no-project-dates', 'personal'])
  })

  it('omits the timeline when all periods lack enough source dates', () => {
    const model = buildCareerModel(
      {
        studios: [studio('studio', ['unknown', 'started'])],
        roles: [
          role('unknown', 'studio'),
          role('started', 'studio', { period: { start: year('2024'), end: { kind: 'ended' } } }),
        ],
        projects: [],
        technologies: [],
      },
      monthIndex(2026, 7),
    )
    expect(model.timeline).toBeUndefined()
    expect(model.studios[0]?.roles.map(({ role, periodLabel }) => [role.id, periodLabel])).toEqual([
      ['started', 'Started 2024'],
      ['unknown', undefined],
    ])
  })
})
