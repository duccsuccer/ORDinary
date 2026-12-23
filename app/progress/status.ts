export const STATUSES = ['Interested', 'Preparing', 'Application started', 'Submitted', 'Payment pending', 'Under consideration',
  'Interview scheduled', 'Offered', 'Accepted', 'Reserved', 'Rejected', 'Appealing', 'Withdrawn'] as const

export function needsApplication(status?: string) {
  return status === undefined || status === 'Interested' || status === 'Preparing' || status === 'Application started'
}
