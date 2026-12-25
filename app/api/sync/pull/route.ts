import { pullPlan } from '../../../../lib/sync/server'

export function POST(request: Request) {
  return pullPlan(request)
}
