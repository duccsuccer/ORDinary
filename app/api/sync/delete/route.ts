import { deletePlan } from '../../../../lib/sync/server'

export function POST(request: Request) {
  return deletePlan(request)
}
