import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { CODE_QUALITY_ANALYZER_PROMPT } from '../prompts/index.js';

export const codeQualityAnalyzer: AgentDefinition = {
  description: 'Analyzes code for security vulnerabilities, performance issues, and maintainability concerns',
  model: 'haiku',
  prompt: CODE_QUALITY_ANALYZER_PROMPT,
  tools: ['Read', 'Glob', 'Grep']
};

export function buildCodeQualityAgentPrompt(filePath: string, fileContent: string): string {
  return `Analyze the following code file for quality issues.

## File to Analyze:
Path: ${filePath}

\`\`\`
${fileContent}
\`\`\`

Return your analysis as JSON matching the expected schema.`;
}
