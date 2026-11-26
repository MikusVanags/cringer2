import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { CodeReviewOrchestrator } from './orchestrator.js';
import { ReportGenerator } from './utils/index.js';

dotenv.config();

async function main() {
  const [owner, repo, prStr] = process.argv.slice(2);

  if (!owner || !repo || !prStr) {
    console.error('Usage: npm run dev <owner> <repo> <pr-number>');
    console.error('Example: npm run dev facebook react 12345');
    process.exit(1);
  }

  const prNumber = parseInt(prStr, 10);
  if (isNaN(prNumber) || prNumber <= 0) {
    console.error('Error: PR number must be a valid positive integer');
    process.exit(1);
  }

  const hasAnthropicKey = !!process.env.ANTHROPIC_API_KEY;
  const hasAWSCredentials = !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

  if (!hasAnthropicKey && !hasAWSCredentials) {
    console.error('Error: Authentication not configured.');
    console.error('Please set one of the following:');
    console.error('  - ANTHROPIC_API_KEY environment variable');
    console.error('  - AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY for Bedrock');
    process.exit(1);
  }

  if (hasAWSCredentials && !process.env.AWS_REGION) {
    console.error('Error: AWS_REGION is required when using AWS Bedrock');
    process.exit(1);
  }

  if (hasAWSCredentials) {
    console.log('Using AWS Bedrock authentication');
  } else {
    console.log('Using Anthropic API authentication');
  }

  if (!process.env.ANTHROPIC_MODEL) {
    console.error('Error: ANTHROPIC_MODEL environment variable is required');
    console.error('Examples:');
    console.error('  - For Anthropic API: claude-sonnet-4-5-20250929');
    console.error('  - For AWS Bedrock: us.anthropic.claude-sonnet-4-5-20250929-v1:0');
    process.exit(1);
  }

  console.log(`\nReviewing PR #${prNumber} in ${owner}/${repo}...`);

  try {
    const orchestrator = new CodeReviewOrchestrator({
      rateLimits: {
        maxRequestsPerMinute: 50,
        maxTokensPerMinute: 100000,
        maxConcurrent: 5
      },
      timeoutMs: 120000,
      maxRetries: 3
    });

    const report = await orchestrator.reviewPullRequest(owner, repo, prNumber);

    const reportsDir = path.join(process.cwd(), 'reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    const reportGenerator = new ReportGenerator();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const baseFilename = `${owner}-${repo}-pr${prNumber}-${timestamp}`;

    const jsonReport = reportGenerator.generateJSONReport(report);
    fs.writeFileSync(
      path.join(reportsDir, `${baseFilename}.json`),
      jsonReport
    );

    const markdownReport = reportGenerator.generateMarkdownReport(report);
    fs.writeFileSync(
      path.join(reportsDir, `${baseFilename}.md`),
      markdownReport
    );

    const htmlReport = reportGenerator.generateHTMLReport(report);
    fs.writeFileSync(
      path.join(reportsDir, `${baseFilename}.html`),
      htmlReport
    );

    console.log('\nReview completed successfully!');
    console.log(`\nSummary:`);
    console.log(`  - Files reviewed: ${report.summary.totalFiles}`);
    console.log(`  - Overall score: ${report.summary.overallScore}/100`);
    console.log(`  - Critical issues: ${report.summary.criticalIssues}`);
    console.log(`  - High-priority tests needed: ${report.summary.highPriorityTests}`);
    console.log(`  - Refactoring opportunities: ${report.summary.refactoringOpportunities}`);
    console.log(`\nReports saved to: ${reportsDir}/`);
    console.log(`  - ${baseFilename}.json`);
    console.log(`  - ${baseFilename}.md`);
    console.log(`  - ${baseFilename}.html`);

  } catch (error) {
    console.error('Error during review:', error);
    process.exit(1);
  }
}

main();
