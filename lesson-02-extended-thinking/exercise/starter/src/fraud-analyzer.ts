/**
 * Fraud Analyzer with Extended Thinking
 *
 * Deliverable: analyzeFraudRisk() function that uses extended thinking
 * to analyze transactions and provide compliance-grade audit trails.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Transaction } from "./sample-transactions.js";
import dotenv from "dotenv";
import { Message, Model } from "@anthropic-ai/sdk/resources";
dotenv.config();

/**
 * Ensure API response is parsed as JSON.
 * Some proxy environments (like Vocareum) may return responses as strings.
 */
function ensureParsedResponse(response: Message | string): Message {
  if (typeof response === "string") {
    return JSON.parse(response) as Message;
  }
  return response;
}

/** Initialize the Anthropic client */
const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const model = process.env.ANTHROPIC_MODEL;
if (!model) {
  throw new Error("ANTHROPIC_MODEL is not set");
}

// -----------------------------------------------------------------------------
// Exported Types - Simple text-based output
// -----------------------------------------------------------------------------

export interface FraudAnalysis {
  transactionId: string;
  analysis: string;        // The final text response
  thinkingSteps: string[]; // Captured reasoning for audit trail
}

// -----------------------------------------------------------------------------
// Exported Function: analyzeFraudRisk()
// -----------------------------------------------------------------------------

export async function analyzeFraudRisk(transaction: Transaction): Promise<FraudAnalysis> {
  const userPrompt = `Analyze this transaction for fraud risk:

Transaction:
- ID: ${transaction.id}
- Amount: $${transaction.amount}
- Merchant: ${transaction.merchant}
- Category: ${transaction.category}
- Location: ${transaction.location}
- Time: ${transaction.time}

Customer History:
- Typical transaction amount: $${transaction.customerHistory.typicalAmount}
- Typical location: ${transaction.customerHistory.typicalLocation}
- Account age: ${transaction.customerHistory.accountAgeDays} days
- Previous fraud flags: ${transaction.customerHistory.previousFlags}

Provide a fraud risk assessment with risk level (LOW, MEDIUM, HIGH, CRITICAL) and reasoning.`;

  const rawResponse = await client.messages.create({
    model: model as Model,
    max_tokens: 16000,
    thinking: {
      type: "enabled",
      budget_tokens: 10000,
    },
    messages: [{ role: "user", content: userPrompt }],
  });
  const response = ensureParsedResponse(rawResponse as any);

  const thinkingSteps: string[] = [];
  let analysis = "";

  for (const block of response.content) {
    if (block.type === "thinking") {
      thinkingSteps.push((block as any).thinking);
    } else if (block.type === "text") {
      analysis = block.text;
    }
  }

  return {
    transactionId: transaction.id,
    analysis,
    thinkingSteps,
  };
}
