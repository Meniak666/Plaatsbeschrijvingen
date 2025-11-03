CREATE TABLE "clients" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"number" text,
	"address" text,
	"email" text,
	"phone" text,
	"notes" text,
	"template_id" varchar,
	"default_report_template_id" varchar,
	"scoring_config" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar,
	"project_id" varchar,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"role" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"type" text DEFAULT 'email' NOT NULL,
	"subject" text,
	"content" text NOT NULL,
	"placeholders" jsonb,
	"settings" jsonb,
	"is_requestable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar NOT NULL,
	"project_id" varchar,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"uploaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_survey_items" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_id" varchar NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"order" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_survey_photos" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_item_id" varchar NOT NULL,
	"url" text NOT NULL,
	"filename" text NOT NULL,
	"caption" text,
	"order" integer NOT NULL,
	"uploaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_surveys" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" varchar,
	"client_id" varchar,
	"template_id" varchar,
	"name" text NOT NULL,
	"conducted_by" text NOT NULL,
	"date" timestamp DEFAULT now() NOT NULL,
	"notes" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_template_items" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"title" text NOT NULL,
	"order" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"number" text,
	"description" text,
	"address" text,
	"latitude" text,
	"longitude" text,
	"start_date" timestamp,
	"end_date" timestamp,
	"client_id" varchar NOT NULL,
	"schedule_type" text DEFAULT 'none',
	"schedule_count" integer,
	"vgp_enabled" boolean DEFAULT false,
	"vgp_date" timestamp,
	"pid_date" timestamp,
	"custom_fields" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_assets" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"type" text NOT NULL,
	"url" text NOT NULL,
	"filename" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_template_blocks" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"type" text NOT NULL,
	"order_index" integer NOT NULL,
	"layout_zone" text NOT NULL,
	"alignment" text DEFAULT 'left' NOT NULL,
	"settings" jsonb,
	"content" jsonb,
	"is_locked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_template_zones" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"name" text NOT NULL,
	"zone_key" text NOT NULL,
	"order_index" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"default_locale" text DEFAULT 'en' NOT NULL,
	"thumbnail_url" text,
	"allowed_variables" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheduled_surveys" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"client_id" varchar NOT NULL,
	"project_id" varchar,
	"scheduled_date" timestamp NOT NULL,
	"assigned_user_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"survey_status" text,
	"completed_at" timestamp,
	"completed_by" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "survey_parties" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_id" varchar NOT NULL,
	"contact_id" varchar NOT NULL,
	"was_present" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "survey_responses" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_id" varchar NOT NULL,
	"check_id" varchar NOT NULL,
	"response" text NOT NULL,
	"notes" text,
	"photo_urls" text[],
	"assigned_contact_id" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "survey_subsection_responses" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_id" varchar NOT NULL,
	"subsection_id" varchar NOT NULL,
	"status" text DEFAULT 'neutral',
	"selected_text_ids" text[],
	"notes" text,
	"photo_urls" text[],
	"assigned_contact_id" varchar,
	"ai_suggestions" jsonb,
	"custom_violations" text[],
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "survey_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "surveys" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"project_id" varchar NOT NULL,
	"client_id" varchar,
	"conducted_by" text NOT NULL,
	"date" timestamp DEFAULT now() NOT NULL,
	"score" numeric,
	"status" text DEFAULT 'draft' NOT NULL,
	"notes" text,
	"ai_language" text DEFAULT 'nl' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "surveys_v2" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" varchar NOT NULL,
	"client_id" varchar,
	"conducted_by" text NOT NULL,
	"date" timestamp DEFAULT now() NOT NULL,
	"ai_language" text DEFAULT 'nl' NOT NULL,
	"survey_mode" text DEFAULT 'ai-only' NOT NULL,
	"template_id" varchar,
	"global_photo_url" text,
	"contractor_photo_url" text,
	"ai_intro_text" jsonb,
	"no_activity" boolean DEFAULT false,
	"site_photo_urls" text[],
	"findings" jsonb,
	"selected_contact_ids" text[],
	"contacts_present" jsonb,
	"notes" text,
	"status" text DEFAULT 'completed' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_checks" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"question" text NOT NULL,
	"weight" numeric DEFAULT '1' NOT NULL,
	"order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_subjects" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"name" text NOT NULL,
	"order" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_subsections" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_id" varchar NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'neutral',
	"status_icon" text DEFAULT 'Circle',
	"weight_percentage" integer DEFAULT 0 NOT NULL,
	"order" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_texts" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subsection_id" varchar NOT NULL,
	"text" text NOT NULL,
	"weight" numeric DEFAULT '1' NOT NULL,
	"order" integer NOT NULL,
	"status" text DEFAULT 'neutral' NOT NULL,
	"auto_show" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "upload_links" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar NOT NULL,
	"token" varchar NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "upload_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"password_hash" text,
	"password_reset_token" text,
	"password_reset_expires" timestamp,
	"last_login_at" timestamp,
	"invitation_status" text DEFAULT 'pending' NOT NULL,
	"invited_at" timestamp DEFAULT now() NOT NULL,
	"can_manage_clients" boolean DEFAULT false NOT NULL,
	"can_manage_contacts" boolean DEFAULT false NOT NULL,
	"can_manage_templates" boolean DEFAULT false NOT NULL,
	"can_conduct_surveys" boolean DEFAULT true NOT NULL,
	"can_manage_documents" boolean DEFAULT false NOT NULL,
	"can_manage_users" boolean DEFAULT false NOT NULL,
	"can_view_reports" boolean DEFAULT true NOT NULL,
	"can_schedule_surveys" boolean DEFAULT false NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_default_report_template_id_report_templates_id_fk" FOREIGN KEY ("default_report_template_id") REFERENCES "public"."report_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_survey_items" ADD CONSTRAINT "location_survey_items_survey_id_location_surveys_id_fk" FOREIGN KEY ("survey_id") REFERENCES "public"."location_surveys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_survey_photos" ADD CONSTRAINT "location_survey_photos_survey_item_id_location_survey_items_id_fk" FOREIGN KEY ("survey_item_id") REFERENCES "public"."location_survey_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_surveys" ADD CONSTRAINT "location_surveys_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_surveys" ADD CONSTRAINT "location_surveys_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_surveys" ADD CONSTRAINT "location_surveys_template_id_location_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."location_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_template_items" ADD CONSTRAINT "location_template_items_template_id_location_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."location_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_assets" ADD CONSTRAINT "report_assets_template_id_report_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."report_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_template_blocks" ADD CONSTRAINT "report_template_blocks_template_id_report_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."report_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_template_zones" ADD CONSTRAINT "report_template_zones_template_id_report_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."report_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_surveys" ADD CONSTRAINT "scheduled_surveys_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_surveys" ADD CONSTRAINT "scheduled_surveys_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_surveys" ADD CONSTRAINT "scheduled_surveys_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_parties" ADD CONSTRAINT "survey_parties_survey_id_surveys_id_fk" FOREIGN KEY ("survey_id") REFERENCES "public"."surveys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_parties" ADD CONSTRAINT "survey_parties_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_survey_id_surveys_id_fk" FOREIGN KEY ("survey_id") REFERENCES "public"."surveys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_check_id_template_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."template_checks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_assigned_contact_id_contacts_id_fk" FOREIGN KEY ("assigned_contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_subsection_responses" ADD CONSTRAINT "survey_subsection_responses_survey_id_surveys_v2_id_fk" FOREIGN KEY ("survey_id") REFERENCES "public"."surveys_v2"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_subsection_responses" ADD CONSTRAINT "survey_subsection_responses_subsection_id_template_subsections_id_fk" FOREIGN KEY ("subsection_id") REFERENCES "public"."template_subsections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_subsection_responses" ADD CONSTRAINT "survey_subsection_responses_assigned_contact_id_contacts_id_fk" FOREIGN KEY ("assigned_contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys_v2" ADD CONSTRAINT "surveys_v2_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys_v2" ADD CONSTRAINT "surveys_v2_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys_v2" ADD CONSTRAINT "surveys_v2_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_checks" ADD CONSTRAINT "template_checks_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_subjects" ADD CONSTRAINT "template_subjects_template_id_survey_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."survey_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_subsections" ADD CONSTRAINT "template_subsections_subject_id_template_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."template_subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_texts" ADD CONSTRAINT "template_texts_subsection_id_template_subsections_id_fk" FOREIGN KEY ("subsection_id") REFERENCES "public"."template_subsections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_links" ADD CONSTRAINT "upload_links_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contacts_client_id_idx" ON "contacts" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "contacts_project_id_idx" ON "contacts" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "documents_client_id_idx" ON "documents" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "documents_project_id_idx" ON "documents" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "location_survey_items_survey_id_idx" ON "location_survey_items" USING btree ("survey_id");--> statement-breakpoint
CREATE INDEX "location_survey_photos_survey_item_id_idx" ON "location_survey_photos" USING btree ("survey_item_id");--> statement-breakpoint
CREATE INDEX "location_surveys_project_id_idx" ON "location_surveys" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "location_surveys_client_id_idx" ON "location_surveys" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "location_surveys_template_id_idx" ON "location_surveys" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "location_surveys_date_idx" ON "location_surveys" USING btree ("date");--> statement-breakpoint
CREATE INDEX "location_template_items_template_id_idx" ON "location_template_items" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "projects_client_id_idx" ON "projects" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "projects_start_date_idx" ON "projects" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "projects_end_date_idx" ON "projects" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX "report_assets_template_id_idx" ON "report_assets" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "report_template_blocks_template_id_idx" ON "report_template_blocks" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "report_template_zones_template_id_idx" ON "report_template_zones" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_client_id_idx" ON "scheduled_surveys" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_project_id_idx" ON "scheduled_surveys" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_template_id_idx" ON "scheduled_surveys" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_scheduled_date_idx" ON "scheduled_surveys" USING btree ("scheduled_date");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_assigned_user_id_idx" ON "scheduled_surveys" USING btree ("assigned_user_id");--> statement-breakpoint
CREATE INDEX "scheduled_surveys_status_idx" ON "scheduled_surveys" USING btree ("status");--> statement-breakpoint
CREATE INDEX "survey_parties_survey_id_idx" ON "survey_parties" USING btree ("survey_id");--> statement-breakpoint
CREATE INDEX "survey_parties_contact_id_idx" ON "survey_parties" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "survey_responses_survey_id_idx" ON "survey_responses" USING btree ("survey_id");--> statement-breakpoint
CREATE INDEX "survey_responses_check_id_idx" ON "survey_responses" USING btree ("check_id");--> statement-breakpoint
CREATE INDEX "survey_subsection_responses_survey_id_idx" ON "survey_subsection_responses" USING btree ("survey_id");--> statement-breakpoint
CREATE INDEX "survey_subsection_responses_subsection_id_idx" ON "survey_subsection_responses" USING btree ("subsection_id");--> statement-breakpoint
CREATE INDEX "surveys_client_id_idx" ON "surveys" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "surveys_project_id_idx" ON "surveys" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "surveys_template_id_idx" ON "surveys" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "surveys_date_idx" ON "surveys" USING btree ("date");--> statement-breakpoint
CREATE INDEX "surveys_status_idx" ON "surveys" USING btree ("status");--> statement-breakpoint
CREATE INDEX "surveys_v2_project_id_idx" ON "surveys_v2" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "surveys_v2_client_id_idx" ON "surveys_v2" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "surveys_v2_date_idx" ON "surveys_v2" USING btree ("date");--> statement-breakpoint
CREATE INDEX "surveys_v2_template_id_idx" ON "surveys_v2" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "template_checks_template_id_idx" ON "template_checks" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "template_subjects_template_id_idx" ON "template_subjects" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "template_subsections_subject_id_idx" ON "template_subsections" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "template_texts_subsection_id_idx" ON "template_texts" USING btree ("subsection_id");--> statement-breakpoint
CREATE INDEX "upload_links_client_id_idx" ON "upload_links" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "upload_links_expires_at_idx" ON "upload_links" USING btree ("expires_at");