
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "asks": {
                  Row: {
                    "answer": Json | null,"asked_by": string | null,"cost": number,"created_at": string,"game_id": string,"id": string,"model": string,"plays_key": string | null,"question": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: Json | null,"asked_by"?: string | null,"cost": number,"created_at"?: string,"game_id": string,"id"?: string,"model": string,"plays_key"?: string | null,"question": string,"team_id": string
                  }
                  Update: {
                    "answer"?: Json | null,"asked_by"?: string | null,"cost"?: number,"created_at"?: string,"game_id"?: string,"id"?: string,"model"?: string,"plays_key"?: string | null,"question"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asks_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id","team_id"]
    }
                  ]
                },"corrections": {
                  Row: {
                    "accepted": boolean,"created_at": string,"event_id": string,"field": string,"game_id": string,"id": string,"said_by": string | null,"team_id": string,"to_value": NonNullable<Json>,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted"?: boolean,"created_at"?: string,"event_id": string,"field": string,"game_id": string,"id"?: string,"said_by"?: string | null,"team_id": string,"to_value": NonNullable<Json>,"words": string
                  }
                  Update: {
                    "accepted"?: boolean,"created_at"?: string,"event_id"?: string,"field"?: string,"game_id"?: string,"id"?: string,"said_by"?: string | null,"team_id"?: string,"to_value"?: NonNullable<Json>,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "corrections_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "game_records"
      referencedColumns: ["game_id","team_id"]
    }
                  ]
                },"film_clocks": {
                  Row: {
                    "film_id": string,"made_at": string,"team_id": string,"track": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "film_id": string,"made_at"?: string,"team_id": string,"track": NonNullable<Json>
                  }
                  Update: {
                    "film_id"?: string,"made_at"?: string,"team_id"?: string,"track"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "film_clocks_film_id_fkey"
      columns: ["film_id"]
isOneToOne: true
      referencedRelation: "films"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "film_clocks_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"film_moments": {
                  Row: {
                    "added_by": string | null,"at": number,"clock": number,"created_at": string,"event_id": string,"film_id": string,"period": number,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"at": number,"clock": number,"created_at"?: string,"event_id": string,"film_id": string,"period": number,"team_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"at"?: number,"clock"?: number,"created_at"?: string,"event_id"?: string,"film_id"?: string,"period"?: number,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "film_moments_film_id_fkey"
      columns: ["film_id"]
isOneToOne: false
      referencedRelation: "films"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "film_moments_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"film_reads": {
                  Row: {
                    "cost": number,"done": (number)[],"film_id": string,"from_s": number,"problem": string | null,"started_at": string,"state": string,"team_id": string,"them": string,"until_s": number,"us": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost"?: number,"done"?: (number)[],"film_id": string,"from_s": number,"problem"?: string | null,"started_at"?: string,"state"?: string,"team_id": string,"them": string,"until_s": number,"us": string
                  }
                  Update: {
                    "cost"?: number,"done"?: (number)[],"film_id"?: string,"from_s"?: number,"problem"?: string | null,"started_at"?: string,"state"?: string,"team_id"?: string,"them"?: string,"until_s"?: number,"us"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "film_reads_film_id_fkey"
      columns: ["film_id"]
isOneToOne: true
      referencedRelation: "films"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "film_reads_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"films": {
                  Row: {
                    "added_by": string | null,"bytes": number,"clock_box": (number)[] | null,"codec": string | null,"created_at": string,"file_name": string,"game_id": string,"height": number | null,"id": string,"mime": string,"problem": string | null,"seconds": number | null,"status": Database["public"]['Enums']["film_status"],"storage_key": string | null,"team_id": string,"upload_id": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"bytes": number,"clock_box"?: (number)[] | null,"codec"?: string | null,"created_at"?: string,"file_name": string,"game_id": string,"height"?: number | null,"id"?: string,"mime": string,"problem"?: string | null,"seconds"?: number | null,"status"?: Database["public"]['Enums']["film_status"],"storage_key"?: never,"team_id": string,"upload_id"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "added_by"?: string | null,"bytes"?: number,"clock_box"?: (number)[] | null,"codec"?: string | null,"created_at"?: string,"file_name"?: string,"game_id"?: string,"height"?: number | null,"id"?: string,"mime"?: string,"problem"?: string | null,"seconds"?: number | null,"status"?: Database["public"]['Enums']["film_status"],"storage_key"?: never,"team_id"?: string,"upload_id"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "films_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id","team_id"]
    }
                  ]
                },"fixes": {
                  Row: {
                    "created_at": string,"fix": NonNullable<Json>,"game_id": string,"headline": string,"id": string,"measure": string,"note": string,"picked_by": string | null,"practised": string,"season": number,"side": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fix": NonNullable<Json>,"game_id": string,"headline": string,"id"?: string,"measure": string,"note"?: string,"picked_by"?: string | null,"practised"?: string,"season": number,"side": string,"team_id": string
                  }
                  Update: {
                    "created_at"?: string,"fix"?: NonNullable<Json>,"game_id"?: string,"headline"?: string,"id"?: string,"measure"?: string,"note"?: string,"picked_by"?: string | null,"practised"?: string,"season"?: number,"side"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fixes_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "game_records"
      referencedColumns: ["game_id","team_id"]
    }
                  ]
                },"game_records": {
                  Row: {
                    "added_by": string | null,"created_at": string,"game_id": string,"record": NonNullable<Json>,"source_key": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"game_id": string,"record": NonNullable<Json>,"source_key": string,"team_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"game_id"?: string,"record"?: NonNullable<Json>,"source_key"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_records_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: true
      referencedRelation: "games"
      referencedColumns: ["id","team_id"]
    }
                  ]
                },"games": {
                  Row: {
                    "at_home": boolean,"created_at": string,"id": string,"opponent": string,"played_on": string,"points_them": number | null,"points_us": number | null,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_home"?: boolean,"created_at"?: string,"id"?: string,"opponent": string,"played_on": string,"points_them"?: number | null,"points_us"?: number | null,"team_id": string
                  }
                  Update: {
                    "at_home"?: boolean,"created_at"?: string,"id"?: string,"opponent"?: string,"played_on"?: string,"points_them"?: number | null,"points_us"?: number | null,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "created_by": string | null,"expires_at": string,"id": string,"role": Database["public"]['Enums']["team_role"],"team_id": string,"token_hash": string,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_by"?: string | null,"expires_at"?: string,"id"?: string,"role": Database["public"]['Enums']["team_role"],"team_id": string,"token_hash": string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Update: {
                    "created_by"?: string | null,"expires_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["team_role"],"team_id"?: string,"token_hash"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"done_at": string | null,"failed_at": string | null,"film_id": string | null,"id": number,"kind": string,"lease": string | null,"leased_until": string | null,"problem": string | null,"run_after": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"failed_at"?: string | null,"film_id"?: string | null,"id"?: never,"kind": string,"lease"?: string | null,"leased_until"?: string | null,"problem"?: string | null,"run_after"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"failed_at"?: string | null,"film_id"?: string | null,"id"?: never,"kind"?: string,"lease"?: string | null,"leased_until"?: string | null,"problem"?: string | null,"run_after"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_film_id_fkey"
      columns: ["film_id"]
isOneToOne: false
      referencedRelation: "films"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_plays": {
                  Row: {
                    "created_at": string,"event_id": string,"game_id": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"game_id": string,"team_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"game_id"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_plays_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "game_records"
      referencedColumns: ["game_id","team_id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "from_version": number,"game_id": string,"made_at": string,"report": NonNullable<Json>,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "from_version": number,"game_id": string,"made_at"?: string,"report": NonNullable<Json>,"team_id": string
                  }
                  Update: {
                    "from_version"?: number,"game_id"?: string,"made_at"?: string,"report"?: NonNullable<Json>,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_game_id_fkey"
      columns: ["game_id"]
isOneToOne: true
      referencedRelation: "game_records"
      referencedColumns: ["game_id"]
    },{
      foreignKeyName: "reports_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"suggestions": {
                  Row: {
                    "at": number,"decided_at": string | null,"film_id": string,"id": string,"kept": boolean | null,"kind": string,"made": boolean | null,"part": number,"player": string | null,"sure": boolean,"team_id": string,"whose": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at": number,"decided_at"?: string | null,"film_id": string,"id"?: string,"kept"?: boolean | null,"kind": string,"made"?: boolean | null,"part": number,"player"?: string | null,"sure": boolean,"team_id": string,"whose": string
                  }
                  Update: {
                    "at"?: number,"decided_at"?: string | null,"film_id"?: string,"id"?: string,"kept"?: boolean | null,"kind"?: string,"made"?: boolean | null,"part"?: number,"player"?: string | null,"sure"?: boolean,"team_id"?: string,"whose"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestions_film_id_fkey"
      columns: ["film_id"]
isOneToOne: false
      referencedRelation: "films"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestions_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"tags": {
                  Row: {
                    "added_by": string | null,"at": number,"created_at": string,"film_bytes": number,"game_id": string,"id": string,"kind": string,"made": boolean | null,"player": string | null,"team_id": string,"whose": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"at": number,"created_at"?: string,"film_bytes": number,"game_id": string,"id": string,"kind": string,"made"?: boolean | null,"player"?: string | null,"team_id": string,"whose": string
                  }
                  Update: {
                    "added_by"?: string | null,"at"?: number,"created_at"?: string,"film_bytes"?: number,"game_id"?: string,"id"?: string,"kind"?: string,"made"?: boolean | null,"player"?: string | null,"team_id"?: string,"whose"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tags_game_id_team_id_fkey"
      columns: ["game_id","team_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id","team_id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "joined_at": string,"role": Database["public"]['Enums']["team_role"],"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "joined_at"?: string,"role": Database["public"]['Enums']["team_role"],"team_id": string,"user_id": string
                  }
                  Update: {
                    "joined_at"?: string,"role"?: Database["public"]['Enums']["team_role"],"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"records_version": number,"squad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"records_version"?: number,"squad"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"records_version"?: number,"squad"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "token": string }; Returns: string
                           },
"cancel_invites":
{ Args: { "team": string }; Returns: undefined
                           },
"claim_job":
{ Args: { "kinds": (string)[],"lease_seconds"?: number,"max_attempts"?: number }; Returns: {
              "film_id": string,"id": number,"kind": string,"lease": string
            }[]
                           },
"create_invite":
{ Args: { "role"?: Database["public"]['Enums']["team_role"],"team": string }; Returns: string
                           },
"create_team":
{ Args: { "name": string,"squad"?: string }; Returns: string
                           },
"decide":
{ Args: { "keep": boolean,"suggestion": string }; Returns: undefined
                           },
"delete_film":
{ Args: { "film": string }; Returns: undefined
                           },
"delete_record":
{ Args: { "game": string }; Returns: number
                           },
"finish_ask":
{ Args: { "answer": Json,"ask": string,"plays_key": string,"spent": number }; Returns: undefined
                           },
"finish_film":
{ Args: { "film": string }; Returns: undefined
                           },
"finish_job":
{ Args: { "facts"?: Json,"final"?: boolean,"held": string,"job": number,"problem"?: string }; Returns: boolean
                           },
"finish_piece":
{ Args: { "held": string,"job": number,"part": number,"piece": string,"plays": Json,"spent": number }; Returns: boolean
                           },
"read_clock_in":
{ Args: { "box": (number)[],"film": string }; Returns: undefined
                           },
"read_plays":
{ Args: { "film": string,"from_s": number,"them": string,"until_s": number,"us": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "member": string,"team": string }; Returns: undefined
                           },
"save_record":
{ Args: { "game": string,"record": Json,"source": string,"them": number,"us": number }; Returns: number
                           },
"save_reports":
{ Args: { "made": Json,"team": string,"version": number }; Returns: undefined
                           },
"start_ask":
{ Args: { "game": string,"hold": number,"model": string,"month_limit": number,"question": string }; Returns: string
                           },
"start_film":
{ Args: { "film": string,"upload": string }; Returns: undefined
                           },
"start_piece":
{ Args: { "held": string,"hold": number,"job": number,"month_limit": number }; Returns: string
                           },
"stop_read_plays":
{ Args: { "film": string }; Returns: undefined
                           },
"team_people":
{ Args: { "team": string }; Returns: {
              "email": string,"role": Database["public"]['Enums']["team_role"],"user_id": string
            }[]
                           }
          }
          Enums: {
            "film_status": "uploading"|"uploaded"|"processing"|"ready"|"failed","team_role": "owner"|"coach"|"viewer"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "film_status": ["uploading", "uploaded", "processing", "ready", "failed"],"team_role": ["owner", "coach", "viewer"]
          }
        }
} as const
