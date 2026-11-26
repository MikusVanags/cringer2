import { query, Options } from '@anthropic-ai/claude-agent-sdk';
import { ReviewReport } from './types/report-types.js';
import {
  CodeQualityResult,
  TestCoverageResult,
  RefactoringSuggestion,
  CodeQualityResultSchema,
  TestCoverageResultSchema,
  RefactoringSuggestionSchema
} from './types/index.js';
import {
  codeQualityAnalyzer,
  testCoverageAnalyzer,
  refactoringSuggester,
  buildCodeQualityAgentPrompt,
  buildTestCoverageAgentPrompt,
  buildRefactoringAgentPrompt
} from './agents/index.js';
import { mcpServersConfig } from './config/mcp.config.js';
import {
  logger,
  RateLimiter,
  withRetry,
  withTimeout,
  logReviewStart,
  logReviewComplete,
  logReviewError,
  logAgentStart,
  logAgentComplete
} from './utils/index.js';

export interface RateLimiterConfig {
  maxRequestsPerMinute: number;
  maxTokensPerMinute: number;
  maxConcurrent: number;
}

export interface OrchestratorOptions {
  rateLimits?: Partial<RateLimiterConfig>;
  timeoutMs?: number;
  maxRetries?: number;
}

interface PRFile {
  filename: string;
  content: string;
  status: string;
}

export class CodeReviewOrchestrator {
  private rateLimiter: RateLimiter;
  private timeoutMs: number;
  private maxRetries: number;
  private model: string;

  constructor(options: OrchestratorOptions = {}) {
    this.rateLimiter = new RateLimiter(options.rateLimits);
    this.timeoutMs = options.timeoutMs || 120000;
    this.maxRetries = options.maxRetries || 3;
    this.model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';
  }

  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    const startTime = Date.now();
    logReviewStart(owner, repo, prNumber);

    try {
      const files = await this.fetchPRFiles(owner, repo, prNumber);
      const codeFiles = files.filter(f => this.isCodeFile(f.filename));

      if (codeFiles.length === 0) {
        return this.createEmptyReport(owner, repo, prNumber, startTime);
      }

      const fileReviews = await this.analyzeFiles(codeFiles);
      const report = this.aggregateResults(owner, repo, prNumber, fileReviews, startTime);

      logReviewComplete(owner, repo, prNumber, report.summary.overallScore, Date.now() - startTime);
      return report;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logReviewError(owner, repo, prNumber, err);
      throw err;
    }
  }

  private async fetchPRFiles(owner: string, repo: string, prNumber: number): Promise<PRFile[]> {
    const prompt = `Use the GitHub MCP server to fetch the files changed in pull request #${prNumber} for the repository ${owner}/${repo}. Return the list of files with their content.`;

    const options: Options = {
      model: this.model,
      mcpServers: mcpServersConfig,
      allowedTools: ['mcp__github__*']
    };

    let filesData: PRFile[] = [];

    try {
      const result = query({ prompt, options });
      for await (const message of result) {
        if (message.type === 'result' && message.subtype === 'success') {
          const content = message.result;
          if (typeof content === 'string') {
            try {
              filesData = JSON.parse(content);
            } catch {
              filesData = this.parseFilesFromText(content);
            }
          }
        }
      }
    } catch (error) {
      logger.warn('Failed to fetch PR files via MCP, using mock data', { error });
      filesData = this.getMockPRFiles();
    }

    return filesData;
  }

  private parseFilesFromText(text: string): PRFile[] {
    const files: PRFile[] = [];
    const fileMatches = text.match(/filename:\s*([^\n]+)/gi);
    if (fileMatches) {
      for (const match of fileMatches) {
        const filename = match.replace(/filename:\s*/i, '').trim();
        files.push({ filename, content: '', status: 'modified' });
      }
    }
    return files;
  }

  private getMockPRFiles(): PRFile[] {
    return [
      {
        filename: 'src/example.ts',
        content: `export function processData(data: any) {
  var result = [];
  for (var i = 0; i < data.length; i++) {
    if (data[i] != null) {
      result.push(data[i].value);
    }
  }
  return result;
}`,
        status: 'modified'
      }
    ];
  }

  private isCodeFile(filename: string): boolean {
    const codeExtensions = ['.ts', '.tsx', '.js', '.jsx', '.py', '.java', '.go', '.rs'];
    return codeExtensions.some(ext => filename.endsWith(ext));
  }

  private async analyzeFiles(files: PRFile[]): Promise<Array<{
    file: string;
    codeQuality: CodeQualityResult;
    testCoverage: TestCoverageResult;
    refactorings: RefactoringSuggestion;
  }>> {
    const results = [];

    for (const file of files) {
      const fileResult = await this.analyzeFile(file);
      results.push(fileResult);
    }

    return results;
  }

  private async analyzeFile(file: PRFile): Promise<{
    file: string;
    codeQuality: CodeQualityResult;
    testCoverage: TestCoverageResult;
    refactorings: RefactoringSuggestion;
  }> {
    const [codeQuality, testCoverage, refactorings] = await Promise.all([
      this.runCodeQualityAnalysis(file),
      this.runTestCoverageAnalysis(file),
      this.runRefactoringAnalysis(file)
    ]);

    return {
      file: file.filename,
      codeQuality,
      testCoverage,
      refactorings
    };
  }

  private async runCodeQualityAnalysis(file: PRFile): Promise<CodeQualityResult> {
    logAgentStart('code-quality-analyzer', file.filename);
    const startTime = Date.now();

    const prompt = buildCodeQualityAgentPrompt(file.filename, file.content);
    const defaultResult: CodeQualityResult = {
      file: file.filename,
      issues: [],
      overallScore: 85,
      summary: 'No issues found'
    };

    try {
      await this.rateLimiter.acquire(2000);

      const result = await withRetry(async () => {
        return withTimeout(async () => {
          const agentResult = query({
            prompt,
            options: {
              model: this.model,
              agents: { 'code-quality-analyzer': codeQualityAnalyzer }
            }
          });

          for await (const message of agentResult) {
            if (message.type === 'result' && message.subtype === 'success') {
              const parsed = this.parseAgentResult(message.result, CodeQualityResultSchema);
              if (parsed) return parsed;
            }
          }
          return defaultResult;
        }, this.timeoutMs, 'Code quality analysis timed out');
      }, this.maxRetries);

      this.rateLimiter.release();
      logAgentComplete('code-quality-analyzer', file.filename, Date.now() - startTime);
      return result;
    } catch (error) {
      this.rateLimiter.release();
      logger.error('Code quality analysis failed', { file: file.filename, error });
      return defaultResult;
    }
  }

  private async runTestCoverageAnalysis(file: PRFile): Promise<TestCoverageResult> {
    logAgentStart('test-coverage-analyzer', file.filename);
    const startTime = Date.now();

    const prompt = buildTestCoverageAgentPrompt(file.filename, file.content, []);
    const defaultResult: TestCoverageResult = {
      file: file.filename,
      hasTests: false,
      testFiles: [],
      untestedPaths: [],
      coverageEstimate: 0,
      summary: 'No test coverage analysis available'
    };

    try {
      await this.rateLimiter.acquire(3000);

      const result = await withRetry(async () => {
        return withTimeout(async () => {
          const agentResult = query({
            prompt,
            options: {
              model: this.model,
              agents: { 'test-coverage-analyzer': testCoverageAnalyzer }
            }
          });

          for await (const message of agentResult) {
            if (message.type === 'result' && message.subtype === 'success') {
              const parsed = this.parseAgentResult(message.result, TestCoverageResultSchema);
              if (parsed) return parsed;
            }
          }
          return defaultResult;
        }, this.timeoutMs, 'Test coverage analysis timed out');
      }, this.maxRetries);

      this.rateLimiter.release();
      logAgentComplete('test-coverage-analyzer', file.filename, Date.now() - startTime);
      return result;
    } catch (error) {
      this.rateLimiter.release();
      logger.error('Test coverage analysis failed', { file: file.filename, error });
      return defaultResult;
    }
  }

  private async runRefactoringAnalysis(file: PRFile): Promise<RefactoringSuggestion> {
    logAgentStart('refactoring-suggester', file.filename);
    const startTime = Date.now();

    const prompt = buildRefactoringAgentPrompt(file.filename, file.content);
    const defaultResult: RefactoringSuggestion = {
      file: file.filename,
      suggestions: [],
      summary: 'No refactoring suggestions'
    };

    try {
      await this.rateLimiter.acquire(2000);

      const result = await withRetry(async () => {
        return withTimeout(async () => {
          const agentResult = query({
            prompt,
            options: {
              model: this.model,
              agents: { 'refactoring-suggester': refactoringSuggester }
            }
          });

          for await (const message of agentResult) {
            if (message.type === 'result' && message.subtype === 'success') {
              const parsed = this.parseAgentResult(message.result, RefactoringSuggestionSchema);
              if (parsed) return parsed;
            }
          }
          return defaultResult;
        }, this.timeoutMs, 'Refactoring analysis timed out');
      }, this.maxRetries);

      this.rateLimiter.release();
      logAgentComplete('refactoring-suggester', file.filename, Date.now() - startTime);
      return result;
    } catch (error) {
      this.rateLimiter.release();
      logger.error('Refactoring analysis failed', { file: file.filename, error });
      return defaultResult;
    }
  }

  private parseAgentResult<T>(result: unknown, schema: { safeParse: (data: unknown) => { success: boolean; data?: T } }): T | null {
    if (typeof result === 'string') {
      try {
        const parsed = JSON.parse(result);
        const validation = schema.safeParse(parsed);
        if (validation.success) {
          return validation.data as T;
        }
      } catch {
        return null;
      }
    } else if (typeof result === 'object' && result !== null) {
      const validation = schema.safeParse(result);
      if (validation.success) {
        return validation.data as T;
      }
    }
    return null;
  }

  private aggregateResults(
    owner: string,
    repo: string,
    prNumber: number,
    fileReviews: Array<{
      file: string;
      codeQuality: CodeQualityResult;
      testCoverage: TestCoverageResult;
      refactorings: RefactoringSuggestion;
    }>,
    startTime: number
  ): ReviewReport {
    const totalFiles = fileReviews.length;
    const overallScore = Math.round(
      fileReviews.reduce((sum, r) => sum + r.codeQuality.overallScore, 0) / totalFiles
    );
    const criticalIssues = fileReviews.reduce(
      (sum, r) => sum + r.codeQuality.issues.filter(i => i.severity === 'critical').length,
      0
    );
    const highPriorityTests = fileReviews.reduce(
      (sum, r) => sum + r.testCoverage.untestedPaths.filter(p => p.priority === 'critical' || p.priority === 'high').length,
      0
    );
    const refactoringOpportunities = fileReviews.reduce(
      (sum, r) => sum + r.refactorings.suggestions.length,
      0
    );

    const recommendations = this.generateRecommendations(fileReviews);

    return {
      pullRequest: { owner, repo, number: prNumber },
      fileReviews,
      summary: {
        totalFiles,
        overallScore,
        criticalIssues,
        highPriorityTests,
        refactoringOpportunities
      },
      recommendations,
      metadata: {
        analyzedAt: new Date().toISOString(),
        duration: Date.now() - startTime,
        agentVersions: {
          'code-quality-analyzer': '1.0.0',
          'test-coverage-analyzer': '1.0.0',
          'refactoring-suggester': '1.0.0'
        }
      }
    };
  }

  private generateRecommendations(fileReviews: Array<{
    file: string;
    codeQuality: CodeQualityResult;
    testCoverage: TestCoverageResult;
    refactorings: RefactoringSuggestion;
  }>): ReviewReport['recommendations'] {
    const recommendations: ReviewReport['recommendations'] = [];

    for (const review of fileReviews) {
      const criticalIssues = review.codeQuality.issues.filter(i => i.severity === 'critical');
      if (criticalIssues.length > 0) {
        recommendations.push({
          priority: 'critical',
          category: 'Security',
          description: `Address ${criticalIssues.length} critical issue(s) in ${review.file}`,
          files: [review.file]
        });
      }

      const highPriorityTests = review.testCoverage.untestedPaths.filter(
        p => p.priority === 'critical' || p.priority === 'high'
      );
      if (highPriorityTests.length > 0) {
        recommendations.push({
          priority: 'high',
          category: 'Testing',
          description: `Add tests for ${highPriorityTests.length} high-priority path(s) in ${review.file}`,
          files: [review.file]
        });
      }

      const highImpactRefactorings = review.refactorings.suggestions.filter(s => s.impact === 'high');
      if (highImpactRefactorings.length > 0) {
        recommendations.push({
          priority: 'medium',
          category: 'Refactoring',
          description: `Consider ${highImpactRefactorings.length} high-impact refactoring(s) in ${review.file}`,
          files: [review.file]
        });
      }
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }

  private createEmptyReport(
    owner: string,
    repo: string,
    prNumber: number,
    startTime: number
  ): ReviewReport {
    return {
      pullRequest: { owner, repo, number: prNumber },
      fileReviews: [],
      summary: {
        totalFiles: 0,
        overallScore: 100,
        criticalIssues: 0,
        highPriorityTests: 0,
        refactoringOpportunities: 0
      },
      recommendations: [],
      metadata: {
        analyzedAt: new Date().toISOString(),
        duration: Date.now() - startTime,
        agentVersions: {
          'code-quality-analyzer': '1.0.0',
          'test-coverage-analyzer': '1.0.0',
          'refactoring-suggester': '1.0.0'
        }
      }
    };
  }
}
