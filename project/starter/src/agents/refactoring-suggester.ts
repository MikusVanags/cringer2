import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { REFACTORING_SUGGESTER_PROMPT } from '../prompts/index.js';

export const refactoringSuggester: AgentDefinition = {
  description: 'Suggests modernization opportunities and pattern improvements',
  model: 'haiku',
  prompt: REFACTORING_SUGGESTER_PROMPT,
  tools: ['Read', 'Glob', 'Grep']
};

export function buildRefactoringAgentPrompt(filePath: string, fileContent: string): string {
  return `Analyze the following code file for refactoring opportunities.

## File to Analyze:
Path: ${filePath}

\`\`\`
${fileContent}
\`\`\`

Return your refactoring suggestions as JSON matching the expected schema.`;
}
