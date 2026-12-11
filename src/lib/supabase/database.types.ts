
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "diet_tags": {
                  Row: {
                    "label": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "label": string,"slug": string
                  }
                  Update: {
                    "label"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"generation_jobs": {
                  Row: {
                    "created_at": string,"error": string | null,"id": string,"menu_id": string,"request": NonNullable<Json>,"status": Database["public"]['Enums']["job_status"],"type": Database["public"]['Enums']["job_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"menu_id": string,"request"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["job_status"],"type": Database["public"]['Enums']["job_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"menu_id"?: string,"request"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["job_status"],"type"?: Database["public"]['Enums']["job_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "generation_jobs_menu_id_fkey"
      columns: ["menu_id"]
isOneToOne: false
      referencedRelation: "menus"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredients": {
                  Row: {
                    "category": Database["public"]['Enums']["ingredient_category"],"created_at": string,"default_unit": string,"embedding": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["ingredient_category"],"created_at"?: string,"default_unit"?: string,"embedding"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["ingredient_category"],"created_at"?: string,"default_unit"?: string,"embedding"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"menu_meals": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"menu_id": string,"position": number,"recipe_id": string | null,"regenerate_note": string | null,"slot": Database["public"]['Enums']["meal_slot"],"source": Database["public"]['Enums']["meal_source"],"status": Database["public"]['Enums']["meal_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"menu_id": string,"position": number,"recipe_id"?: string | null,"regenerate_note"?: string | null,"slot": Database["public"]['Enums']["meal_slot"],"source"?: Database["public"]['Enums']["meal_source"],"status"?: Database["public"]['Enums']["meal_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"menu_id"?: string,"position"?: number,"recipe_id"?: string | null,"regenerate_note"?: string | null,"slot"?: Database["public"]['Enums']["meal_slot"],"source"?: Database["public"]['Enums']["meal_source"],"status"?: Database["public"]['Enums']["meal_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_meals_menu_id_fkey"
      columns: ["menu_id"]
isOneToOne: false
      referencedRelation: "menus"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "menu_meals_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"menus": {
                  Row: {
                    "approved_at": string | null,"archived_at": string | null,"created_at": string,"diet_tags": (string)[],"id": string,"instructions": string,"meals_per_slot": NonNullable<Json>,"portions": number,"status": Database["public"]['Enums']["menu_status"],"updated_at": string,"user_id": string,"variety_level": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"archived_at"?: string | null,"created_at"?: string,"diet_tags"?: (string)[],"id"?: string,"instructions"?: string,"meals_per_slot"?: NonNullable<Json>,"portions"?: number,"status"?: Database["public"]['Enums']["menu_status"],"updated_at"?: string,"user_id": string,"variety_level"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"archived_at"?: string | null,"created_at"?: string,"diet_tags"?: (string)[],"id"?: string,"instructions"?: string,"meals_per_slot"?: NonNullable<Json>,"portions"?: number,"status"?: Database["public"]['Enums']["menu_status"],"updated_at"?: string,"user_id"?: string,"variety_level"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "menus_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string,"id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "ingredient_id": string,"notes": string | null,"quantity": number,"recipe_id": string,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ingredient_id": string,"notes"?: string | null,"quantity": number,"recipe_id": string,"unit"?: string
                  }
                  Update: {
                    "ingredient_id"?: string,"notes"?: string | null,"quantity"?: number,"recipe_id"?: string,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"diet_tags": (string)[],"embedding": string | null,"has_ingredients": boolean,"id": string,"name": string,"slot": Database["public"]['Enums']["meal_slot"] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"diet_tags"?: (string)[],"embedding"?: string | null,"has_ingredients"?: boolean,"id"?: string,"name": string,"slot"?: Database["public"]['Enums']["meal_slot"] | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"diet_tags"?: (string)[],"embedding"?: string | null,"has_ingredients"?: boolean,"id"?: string,"name"?: string,"slot"?: Database["public"]['Enums']["meal_slot"] | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_list_items": {
                  Row: {
                    "category": Database["public"]['Enums']["ingredient_category"],"created_at": string,"id": string,"ingredient_id": string | null,"is_manual": boolean,"name": string,"quantity": number,"shopping_list_id": string,"sort_order": number,"unit": string,"used_for": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["ingredient_category"],"created_at"?: string,"id"?: string,"ingredient_id"?: string | null,"is_manual"?: boolean,"name": string,"quantity"?: number,"shopping_list_id": string,"sort_order"?: number,"unit"?: string,"used_for"?: (string)[]
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["ingredient_category"],"created_at"?: string,"id"?: string,"ingredient_id"?: string | null,"is_manual"?: boolean,"name"?: string,"quantity"?: number,"shopping_list_id"?: string,"sort_order"?: number,"unit"?: string,"used_for"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_list_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_list_items_shopping_list_id_fkey"
      columns: ["shopping_list_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_lists": {
                  Row: {
                    "created_at": string,"id": string,"menu_id": string,"status": Database["public"]['Enums']["shopping_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"menu_id": string,"status"?: Database["public"]['Enums']["shopping_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"menu_id"?: string,"status"?: Database["public"]['Enums']["shopping_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_lists_menu_id_fkey"
      columns: ["menu_id"]
isOneToOne: true
      referencedRelation: "menus"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_lists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_favorites": {
                  Row: {
                    "created_at": string,"recipe_id": string,"slot": Database["public"]['Enums']["meal_slot"] | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"recipe_id": string,"slot"?: Database["public"]['Enums']["meal_slot"] | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"recipe_id"?: string,"slot"?: Database["public"]['Enums']["meal_slot"] | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_favorites_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "current_app_user_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mp_category_rank":
{ Args: { "p_category": Database["public"]['Enums']["ingredient_category"] }; Returns: number
                           },
"mp_shopping_plan":
{ Args: { "p_meals": Json }; Returns: Json
                           },
"mp_write_shopping_list":
{ Args: { "p_job_id": string,"p_meals": Json }; Returns: Json
                           }
          }
          Enums: {
            "ingredient_category": "produce"|"dairy"|"meat"|"bakery"|"pantry"|"frozen"|"spices"|"other","job_status": "queued"|"running"|"done"|"error","job_type": "generate_menu"|"regenerate_meals"|"generate_shopping","meal_slot": "breakfast"|"dinner"|"supper","meal_source": "empty"|"favorite"|"generated"|"manual","meal_status": "empty"|"ready"|"regenerating","menu_status": "draft"|"generating"|"review"|"approved"|"shopping","shopping_status": "generating"|"ready"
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
            "ingredient_category": ["produce", "dairy", "meat", "bakery", "pantry", "frozen", "spices", "other"],"job_status": ["queued", "running", "done", "error"],"job_type": ["generate_menu", "regenerate_meals", "generate_shopping"],"meal_slot": ["breakfast", "dinner", "supper"],"meal_source": ["empty", "favorite", "generated", "manual"],"meal_status": ["empty", "ready", "regenerating"],"menu_status": ["draft", "generating", "review", "approved", "shopping"],"shopping_status": ["generating", "ready"]
          }
        }
} as const
