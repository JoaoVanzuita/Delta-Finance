import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type Goal = components['schemas']['Goal']
export type GoalList = components['schemas']['GoalList']
export type GoalInput = components['schemas']['GoalRequest']
export type GoalProgressPoint = components['schemas']['GoalProgressPoint']
export type GoalProgressSeries = components['schemas']['GoalProgressSeries']

export const goalsApi = {
  goals: () => api.get<GoalList>('/goals'),
  goal: (id: string) => api.get<Goal>(`/goals/${id}`),
  createGoal: (input: GoalInput) => api.post<Goal>('/goals', input),
  updateGoal: (id: string, input: GoalInput) => api.patch<Goal>(`/goals/${id}`, input),
  updateGoalStatus: (id: string, status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED') =>
    api.post<Goal>(`/goals/${id}/status`, { status }),
  acknowledgeGoalMigrationNotice: (id: string) =>
    api.put<void>(`/goals/${id}/migration-notice/acknowledgement`),
  deleteGoal: (id: string) => api.delete<void>(`/goals/${id}`),
  goalProgress: (id: string) => api.get<GoalProgressSeries>(`/goals/${id}/progress`),
}
