import { pushPlan } from '../../../../lib/sync/server'

export function POST(request: Request) {
  return pushPlan(request)
}
