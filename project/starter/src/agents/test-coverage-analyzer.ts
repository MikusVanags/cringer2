import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { TEST_COVERAGE_ANALYZER_PROMPT } from '../prompts/index.js';

export const testCoverageAnalyzer: AgentDefinition = {
  description: 'Identifies untested code paths and suggests high-priority tests',
  model: 'haiku',
  prompt: TEST_COVERAGE_ANALYZER_PROMPT,
  tools: ['Read', 'Glob', 'Grep']
};

export function buildTestCoverageAgentPrompt(
  filePath: string,
  fileContent: string,
  testFiles: string[]
): string {
  const testFilesList = testFiles.length > 0
    ? `Existing test files: ${testFiles.join(', ')}`
    : 'No existing test files found.';

  return `Analyze test coverage for the following code file.

## Source File:
Path: ${filePath}

\`\`\`
${fileContent}
\`\`\`

${testFilesList}

Identify untested code paths and return your analysis as JSON matching the expected schema.`;
}
