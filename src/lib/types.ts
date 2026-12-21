// Shared record types (moved verbatim from App.tsx; no behaviour change).
export type D = Record<string, any>;
export interface Rec { id: string; kind: string; data: D; deletedAt: string | null; updatedAt: string }
