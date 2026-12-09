export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      actions: {
        Row: {
          action_taken: string | null
          closed_at: string | null
          control_point_id: string | null
          created_at: string
          created_by_agent: boolean
          description: string | null
          due_date: string | null
          food_safety: boolean
          id: string
          number: string | null
          organization_id: string
          owner_id: string | null
          preventive_action: string | null
          related_to: string | null
          review_note: string | null
          root_cause: string | null
          root_cause_required: boolean
          source_id: string | null
          source_label: string | null
          source_type: string | null
          status: string
          submitted_by: string | null
          title: string
          updated_at: string
          verified_by: string | null
        }
        Insert: {
          action_taken?: string | null
          closed_at?: string | null
          control_point_id?: string | null
          created_at?: string
          created_by_agent?: boolean
          description?: string | null
          due_date?: string | null
          food_safety?: boolean
          id?: string
          number?: string | null
          organization_id: string
          owner_id?: string | null
          preventive_action?: string | null
          related_to?: string | null
          review_note?: string | null
          root_cause?: string | null
          root_cause_required?: boolean
          source_id?: string | null
          source_label?: string | null
          source_type?: string | null
          status?: string
          submitted_by?: string | null
          title: string
          updated_at?: string
          verified_by?: string | null
        }
        Update: {
          action_taken?: string | null
          closed_at?: string | null
          control_point_id?: string | null
          created_at?: string
          created_by_agent?: boolean
          description?: string | null
          due_date?: string | null
          food_safety?: boolean
          id?: string
          number?: string | null
          organization_id?: string
          owner_id?: string | null
          preventive_action?: string | null
          related_to?: string | null
          review_note?: string | null
          root_cause?: string | null
          root_cause_required?: boolean
          source_id?: string | null
          source_label?: string | null
          source_type?: string | null
          status?: string
          submitted_by?: string | null
          title?: string
          updated_at?: string
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "actions_control_point_id_fkey"
            columns: ["control_point_id"]
            isOneToOne: false
            referencedRelation: "control_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_rules: {
        Row: {
          autonomy: string
          created_at: string
          enabled: boolean
          id: string
          organization_id: string
          params: Json
          rule_key: string
          updated_at: string
        }
        Insert: {
          autonomy?: string
          created_at?: string
          enabled?: boolean
          id?: string
          organization_id: string
          params?: Json
          rule_key: string
          updated_at?: string
        }
        Update: {
          autonomy?: string
          created_at?: string
          enabled?: boolean
          id?: string
          organization_id?: string
          params?: Json
          rule_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          actions_taken: number
          checked: number
          created_at: string
          finished_at: string | null
          id: string
          new_findings: number
          organization_id: string
          started_at: string
          trigger: string
          updated_at: string
        }
        Insert: {
          actions_taken?: number
          checked?: number
          created_at?: string
          finished_at?: string | null
          id?: string
          new_findings?: number
          organization_id: string
          started_at?: string
          trigger: string
          updated_at?: string
        }
        Update: {
          actions_taken?: number
          checked?: number
          created_at?: string
          finished_at?: string | null
          id?: string
          new_findings?: number
          organization_id?: string
          started_at?: string
          trigger?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_kind: string
          actor_name: string
          at: string
          changes: Json | null
          id: string
          organization_id: string
          row_id: string
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_kind: string
          actor_name: string
          at?: string
          changes?: Json | null
          id?: string
          organization_id: string
          row_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_kind?: string
          actor_name?: string
          at?: string
          changes?: Json | null
          id?: string
          organization_id?: string
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      complaints: {
        Row: {
          action_taken: string | null
          batch: string | null
          category: string
          created_at: string
          description: string
          food_safety: boolean
          handler_id: string | null
          id: string
          kind: string
          number: string | null
          organization_id: string
          party: string | null
          product: string
          received_on: string
          root_cause: string | null
          status: string
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          action_taken?: string | null
          batch?: string | null
          category: string
          created_at?: string
          description: string
          food_safety?: boolean
          handler_id?: string | null
          id?: string
          kind: string
          number?: string | null
          organization_id: string
          party?: string | null
          product: string
          received_on?: string
          root_cause?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          action_taken?: string | null
          batch?: string | null
          category?: string
          created_at?: string
          description?: string
          food_safety?: boolean
          handler_id?: string | null
          id?: string
          kind?: string
          number?: string | null
          organization_id?: string
          party?: string | null
          product?: string
          received_on?: string
          root_cause?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_handler_id_fkey"
            columns: ["handler_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      control_points: {
        Row: {
          active: boolean
          code: string
          corrective_action: string
          created_at: string
          frequency_per_day: number | null
          hazard: string
          id: string
          limit_max: number | null
          limit_min: number | null
          monitoring: string
          name: string
          organization_id: string
          process_step: string
          responsible_role: string | null
          type: string
          unit: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          code: string
          corrective_action?: string
          created_at?: string
          frequency_per_day?: number | null
          hazard?: string
          id?: string
          limit_max?: number | null
          limit_min?: number | null
          monitoring?: string
          name: string
          organization_id: string
          process_step?: string
          responsible_role?: string | null
          type: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          corrective_action?: string
          created_at?: string
          frequency_per_day?: number | null
          hazard?: string
          id?: string
          limit_max?: number | null
          limit_min?: number | null
          monitoring?: string
          name?: string
          organization_id?: string
          process_step?: string
          responsible_role?: string | null
          type?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_points_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      counters: {
        Row: {
          key: string
          organization_id: string
          value: number
        }
        Insert: {
          key: string
          organization_id: string
          value?: number
        }
        Update: {
          key?: string
          organization_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "counters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      deliveries: {
        Row: {
          batch: string
          certificate_received: boolean
          created_at: string
          id: string
          material: string
          number: string | null
          organization_id: string
          quantity: number | null
          received_by: string | null
          received_on: string
          status: string
          status_note: string | null
          supplier_id: string
          temperature: number | null
          unit: string | null
          updated_at: string
        }
        Insert: {
          batch: string
          certificate_received?: boolean
          created_at?: string
          id?: string
          material: string
          number?: string | null
          organization_id: string
          quantity?: number | null
          received_by?: string | null
          received_on?: string
          status?: string
          status_note?: string | null
          supplier_id: string
          temperature?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          batch?: string
          certificate_received?: boolean
          created_at?: string
          id?: string
          material?: string
          number?: string | null
          organization_id?: string
          quantity?: number | null
          received_by?: string | null
          received_on?: string
          status?: string
          status_note?: string | null
          supplier_id?: string
          temperature?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      document_categories: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          icon: string
          id: string
          name: string
          number: number
          organization_id: string
          prefix: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          name: string
          number: number
          organization_id: string
          prefix: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          name?: string
          number?: number
          organization_id?: string
          prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          authors: string[]
          body: string | null
          change_reason: string
          created_at: string
          document_id: string
          file_name: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          organization_id: string
          status: string
          storage_path: string | null
          submitted_at: string | null
          submitted_by: string | null
          updated_at: string
          version: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          authors?: string[]
          body?: string | null
          change_reason: string
          created_at?: string
          document_id: string
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          organization_id: string
          status?: string
          storage_path?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
          version: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          authors?: string[]
          body?: string | null
          change_reason?: string
          created_at?: string
          document_id?: string
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          organization_id?: string
          status?: string
          storage_path?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category_id: string | null
          code: string
          created_at: string
          current_version: string | null
          id: string
          organization_id: string
          owner_id: string | null
          read_and_understood: boolean
          review_due_on: string | null
          section: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          code: string
          created_at?: string
          current_version?: string | null
          id?: string
          organization_id: string
          owner_id?: string | null
          read_and_understood?: boolean
          review_due_on?: string | null
          section?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          code?: string
          created_at?: string
          current_version?: string | null
          id?: string
          organization_id?: string
          owner_id?: string | null
          read_and_understood?: boolean
          review_due_on?: string | null
          section?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "document_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          interval_months: number
          kind: string
          last_calibrated_on: string | null
          last_calibration_passed: boolean | null
          last_certificate_ref: string | null
          location: string | null
          name: string
          next_due_on: string | null
          organization_id: string
          tolerance: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          interval_months?: number
          kind: string
          last_calibrated_on?: string | null
          last_calibration_passed?: boolean | null
          last_certificate_ref?: string | null
          location?: string | null
          name: string
          next_due_on?: string | null
          organization_id: string
          tolerance?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          interval_months?: number
          kind?: string
          last_calibrated_on?: string | null
          last_calibration_passed?: boolean | null
          last_certificate_ref?: string | null
          location?: string | null
          name?: string
          next_due_on?: string | null
          organization_id?: string
          tolerance?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      findings: {
        Row: {
          autonomy: string
          created_at: string
          detail: string
          evidence: Json
          fingerprint: string
          handled_at: string | null
          handled_by: string | null
          id: string
          organization_id: string
          outcome: string | null
          proposal: Json | null
          rule_key: string
          severity: string
          source_id: string | null
          source_label: string
          source_type: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          autonomy: string
          created_at?: string
          detail: string
          evidence?: Json
          fingerprint: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          organization_id: string
          outcome?: string | null
          proposal?: Json | null
          rule_key: string
          severity: string
          source_id?: string | null
          source_label: string
          source_type: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          autonomy?: string
          created_at?: string
          detail?: string
          evidence?: Json
          fingerprint?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          organization_id?: string
          outcome?: string | null
          proposal?: Json | null
          rule_key?: string
          severity?: string
          source_id?: string | null
          source_label?: string
          source_type?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "findings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      holds: {
        Row: {
          batch: string
          created_at: string
          created_by_agent: boolean
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          item: string
          item_kind: string
          location: string | null
          number: string | null
          organization_id: string
          quantity: number | null
          reason: string
          source_id: string | null
          source_label: string | null
          source_type: string | null
          status: string
          unit: string | null
          updated_at: string
        }
        Insert: {
          batch: string
          created_at?: string
          created_by_agent?: boolean
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          item: string
          item_kind?: string
          location?: string | null
          number?: string | null
          organization_id: string
          quantity?: number | null
          reason: string
          source_id?: string | null
          source_label?: string | null
          source_type?: string | null
          status?: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          batch?: string
          created_at?: string
          created_by_agent?: boolean
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          item?: string
          item_kind?: string
          location?: string | null
          number?: string | null
          organization_id?: string
          quantity?: number | null
          reason?: string
          source_id?: string | null
          source_label?: string | null
          source_type?: string | null
          status?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "holds_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_results: {
        Row: {
          batch: string | null
          created_at: string
          evaluated_by: string | null
          id: string
          laboratory: string | null
          limit_set_id: string | null
          note: string | null
          number: string | null
          organization_id: string
          product: string
          received_on: string | null
          results: Json
          sample_type: string
          sampled_on: string
          status: string
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          batch?: string | null
          created_at?: string
          evaluated_by?: string | null
          id?: string
          laboratory?: string | null
          limit_set_id?: string | null
          note?: string | null
          number?: string | null
          organization_id: string
          product: string
          received_on?: string | null
          results?: Json
          sample_type: string
          sampled_on: string
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          batch?: string | null
          created_at?: string
          evaluated_by?: string | null
          id?: string
          laboratory?: string | null
          limit_set_id?: string | null
          note?: string | null
          number?: string | null
          organization_id?: string
          product?: string
          received_on?: string | null
          results?: Json
          sample_type?: string
          sampled_on?: string
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_limit_set_id_fkey"
            columns: ["limit_set_id"]
            isOneToOne: false
            referencedRelation: "limit_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      limit_sets: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          parameters: Json
          sample_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          parameters?: Json
          sample_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          parameters?: Json
          sample_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "limit_sets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      list_items: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string
          list_key: string
          organization_id: string
          sort: number
          updated_at: string
          value: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label: string
          list_key: string
          organization_id: string
          sort?: number
          updated_at?: string
          value: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string
          list_key?: string
          organization_id?: string
          sort?: number
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      measurements: {
        Row: {
          batch: string
          control_point_id: string
          created_at: string
          id: string
          measured_at: string
          measured_by: string
          note: string | null
          organization_id: string
          passed: boolean | null
          product: string | null
          updated_at: string
          value: number | null
        }
        Insert: {
          batch: string
          control_point_id: string
          created_at?: string
          id?: string
          measured_at?: string
          measured_by: string
          note?: string | null
          organization_id: string
          passed?: boolean | null
          product?: string | null
          updated_at?: string
          value?: number | null
        }
        Update: {
          batch?: string
          control_point_id?: string
          created_at?: string
          id?: string
          measured_at?: string
          measured_by?: string
          note?: string | null
          organization_id?: string
          passed?: boolean | null
          product?: string | null
          updated_at?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "measurements_control_point_id_fkey"
            columns: ["control_point_id"]
            isOneToOne: false
            referencedRelation: "control_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "measurements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          language: string
          legal_name: string | null
          modules: Json
          name: string
          organization_id: string | null
          sites: Json
          standards: Json
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          language?: string
          legal_name?: string | null
          modules?: Json
          name: string
          organization_id?: string | null
          sites?: Json
          standards?: Json
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          legal_name?: string | null
          modules?: Json
          name?: string
          organization_id?: string | null
          sites?: Json
          standards?: Json
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      people: {
        Row: {
          active: boolean
          created_at: string
          department: string | null
          email: string
          full_name: string
          id: string
          locale: string | null
          organization_id: string
          role_key: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          department?: string | null
          email: string
          full_name: string
          id?: string
          locale?: string | null
          organization_id: string
          role_key: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          department?: string | null
          email?: string
          full_name?: string
          id?: string
          locale?: string | null
          organization_id?: string
          role_key?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "people_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_meetings: {
        Row: {
          action_items: string | null
          analyses: string | null
          archived_at: string | null
          archived_by: string | null
          attendees: string | null
          ccp: string | null
          complaints: string | null
          created_at: string
          development: string | null
          id: string
          maintenance: string | null
          meeting_date: string
          number: string | null
          opening: string | null
          organization_id: string
          other: string | null
          status: string
          updated_at: string
        }
        Insert: {
          action_items?: string | null
          analyses?: string | null
          archived_at?: string | null
          archived_by?: string | null
          attendees?: string | null
          ccp?: string | null
          complaints?: string | null
          created_at?: string
          development?: string | null
          id?: string
          maintenance?: string | null
          meeting_date?: string
          number?: string | null
          opening?: string | null
          organization_id: string
          other?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action_items?: string | null
          analyses?: string | null
          archived_at?: string | null
          archived_by?: string | null
          attendees?: string | null
          ccp?: string | null
          complaints?: string | null
          created_at?: string
          development?: string | null
          id?: string
          maintenance?: string | null
          meeting_date?: string
          number?: string | null
          opening?: string | null
          organization_id?: string
          other?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qa_meetings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          id: string
          key: string
          name: string
          organization_id: string
          permissions: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          name: string
          organization_id: string
          permissions?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          name?: string
          organization_id?: string
          permissions?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          certificates: Json
          contact_email: string | null
          country: string | null
          created_at: string
          id: string
          kind: string
          last_assessed_on: string | null
          materials: Json
          name: string
          next_review_on: string | null
          organization_id: string
          risk: string
          score: number | null
          specification_valid_until: string | null
          status: string
          status_note: string | null
          updated_at: string
        }
        Insert: {
          certificates?: Json
          contact_email?: string | null
          country?: string | null
          created_at?: string
          id?: string
          kind: string
          last_assessed_on?: string | null
          materials?: Json
          name: string
          next_review_on?: string | null
          organization_id: string
          risk?: string
          score?: number | null
          specification_valid_until?: string | null
          status?: string
          status_note?: string | null
          updated_at?: string
        }
        Update: {
          certificates?: Json
          contact_email?: string | null
          country?: string | null
          created_at?: string
          id?: string
          kind?: string
          last_assessed_on?: string | null
          materials?: Json
          name?: string
          next_review_on?: string | null
          organization_id?: string
          risk?: string
          score?: number | null
          specification_valid_until?: string | null
          status?: string
          status_note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      system_maintenance: {
        Row: {
          attachment_mime: string | null
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          created_at: string
          id: string
          maintenance_type: string
          note: string | null
          number: string | null
          organization_id: string
          performed_on: string
          updated_at: string
        }
        Insert: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          created_at?: string
          id?: string
          maintenance_type: string
          note?: string | null
          number?: string | null
          organization_id: string
          performed_on?: string
          updated_at?: string
        }
        Update: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          created_at?: string
          id?: string
          maintenance_type?: string
          note?: string | null
          number?: string | null
          organization_id?: string
          performed_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_maintenance_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          completed_at: string | null
          created_at: string
          created_by_agent: boolean
          due_date: string
          id: string
          kind: string
          note: string | null
          organization_id: string
          recurrence: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_agent?: boolean
          due_date: string
          id?: string
          kind: string
          note?: string | null
          organization_id: string
          recurrence?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_agent?: boolean
          due_date?: string
          id?: string
          kind?: string
          note?: string | null
          organization_id?: string
          recurrence?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bootstrap_organization: {
        Args: { admin_name: string; org_name: string }
        Returns: string
      }
      current_person: {
        Args: never
        Returns: {
          active: boolean
          created_at: string
          department: string | null
          email: string
          full_name: string
          id: string
          locale: string | null
          organization_id: string
          role_key: string
          updated_at: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "people"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_permission: { Args: { org: string; perm: string }; Returns: boolean }
      is_member: { Args: { org: string }; Returns: boolean }
      is_service: { Args: never; Returns: boolean }
      next_number: { Args: { org: string; prefix: string }; Returns: string }
      schedule_quality_agent: { Args: { app_url: string }; Returns: undefined }
      seed_document_categories: { Args: { org: string }; Returns: undefined }
      set_my_locale: { Args: { new_locale: string }; Returns: undefined }
      storage_org: { Args: { path: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
