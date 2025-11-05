CREATE TABLE "ai_domains" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"system_prompt" text NOT NULL,
	"categories" jsonb NOT NULL,
	"analysis_guidelines" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_feedback" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_id" varchar,
	"subsection_id" varchar,
	"template_id" varchar,
	"photo_url" text NOT NULL,
	"ai_prediction" jsonb NOT NULL,
	"user_correction" text[],
	"feedback_type" text NOT NULL,
	"user_id" varchar,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_field_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"field_names" jsonb NOT NULL,
	"user_id" varchar NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "location_surveys" ADD COLUMN "global_photo_url" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "ai_domain_id" varchar;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "assigned_expert_id" varchar;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "signature_url" text;--> statement-breakpoint
ALTER TABLE "ai_feedback" ADD CONSTRAINT "ai_feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_templates" ADD CONSTRAINT "custom_field_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "custom_field_templates_user_id_idx" ON "custom_field_templates" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_ai_domain_id_ai_domains_id_fk" FOREIGN KEY ("ai_domain_id") REFERENCES "public"."ai_domains"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_assigned_expert_id_users_id_fk" FOREIGN KEY ("assigned_expert_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projects_ai_domain_id_idx" ON "projects" USING btree ("ai_domain_id");--> statement-breakpoint
CREATE INDEX "projects_assigned_expert_id_idx" ON "projects" USING btree ("assigned_expert_id");