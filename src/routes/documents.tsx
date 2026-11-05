import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "@/modules/documents/documents";

export const Route = createFileRoute("/documents")({ component: DocumentsPage });
