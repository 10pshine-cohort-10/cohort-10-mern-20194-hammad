/** Something the assistant changed. */
export interface AssistantAction {
  tool: string;
  noteId: string;
  /** For the user: 'Archived "Trip"'. */
  summary: string;
}

export interface AssistantAnswer {
  reply: string;
  actions: AssistantAction[];
}

/** A label for a note. One the user doesn't have yet has no id. */
export interface LabelSuggestion {
  id: string | null;
  name: string;
}

export interface GrammarResult {
  /** Sanitized HTML. */
  content: string;
  changed: boolean;
}
