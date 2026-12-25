import { getSyncStatus } from '../../../../lib/sync/server'

export const dynamic = 'force-dynamic'

export function GET() {
  return getSyncStatus()
}
