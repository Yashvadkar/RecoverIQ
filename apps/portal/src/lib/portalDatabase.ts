import type { Database } from "@shared/database.types"

// Local migrations extend the upstream types refreshed by sync:backend.
export type PortalDatabase = Database & {
  public: {
    Views: {
      regional_city_metrics: {
        Row: {
          state: string
          city: string
          notes_count: number
          avg_sentiment: number | null
          positive_count: number
          negative_count: number
          default_rate_pct: number
        }
        ComputedFields: never
        Relationships: []
      }
    }
  }
}
