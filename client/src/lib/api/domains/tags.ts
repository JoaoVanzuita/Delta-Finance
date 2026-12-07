import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type Tag = components['schemas']['Tag']
export type TagList = components['schemas']['TagListResponse']
export type TagInput = components['schemas']['TagRequest']
export type TagUpdateInput = components['schemas']['TagUpdateRequest']

export const tagsApi = {
  tags: (includeArchived = false) =>
    api.get<TagList>(`/tags${includeArchived ? '?includeArchived=true' : ''}`),
  createTag: (input: TagInput) => api.post<Tag>('/tags', input),
  updateTag: (id: string, input: TagUpdateInput) => api.patch<Tag>(`/tags/${id}`, input),
  deleteTag: (id: string) => api.delete<void>(`/tags/${id}`),
}
