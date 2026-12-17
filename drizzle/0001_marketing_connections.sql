CREATE TABLE "marketing_connections" (
	"workspace_id" uuid NOT NULL,
	"source" text NOT NULL,
	"encrypted_settings" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "marketing_connections_workspace_id_source_pk" PRIMARY KEY("workspace_id","source")
);
--> statement-breakpoint
ALTER TABLE "marketing_connections" ADD CONSTRAINT "marketing_connections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;