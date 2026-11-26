---
name: ticket-classification
description: Classify support tickets by urgency and category. Use when analyzing tickets, determining priority, routing customer requests, or when user asks to classify, triage, or categorize support tickets.
allowed-tools: Read, Grep
---

# Ticket Classification Skill

This skill teaches Claude how to classify support tickets by urgency and category for intelligent routing.

## When to Use This Skill

Use this skill when the user requests:
- "Classify this ticket"
- "Analyze this support request"
- "What's the urgency of this ticket?"
- "Route this customer request"
- "Triage these tickets"

## Classification Matrix

### Urgency Levels

| Level | Criteria | Response Time |
|-------|----------|---------------|
| **URGENT** | System down, security breach, data loss, can't login (all users) | Immediate |
| **HIGH** | Core feature broken, production errors, enterprise customer affected | < 1 hour |
| **MEDIUM** | Feature degraded, workaround available, standard customer issue | < 4 hours |
| **LOW** | Questions, minor bugs, feature requests, documentation | < 24 hours |

### Urgency Keywords

**URGENT indicators:**
- "system down", "outage", "all users affected", "can't access"
- "security breach", "unauthorized access", "data loss"
- "production broken", "critical failure", "complete outage"
- "can't login" (affecting all/most users)

**HIGH indicators:**
- "error", "500", "broken", "not working", "failed"
- "doesn't work", "stopped working", "suddenly failing"
- "enterprise", "business critical", "blocking"
- "multiple users affected", "production issue"

**MEDIUM indicators:**
- "issue", "problem", "slow", "delayed"
- "not working as expected", "performance degraded"
- "workaround available", "intermittent"
- "standard customer", "non-critical"

**LOW indicators:**
- "how do I", "question", "wondering", "can you"
- "feature request", "enhancement", "suggestion"
- "documentation", "guide", "tutorial"
- "minor bug", "typo", "cosmetic issue"

### Category Classification

**Technical:**
- Error messages (500, 404, timeout, exception)
- Stack traces and error codes
- API issues, webhook failures, integration problems
- Login, authentication, authorization errors
- Performance issues (slow, timeout, connection)
- Database, server, infrastructure problems

**Billing:**
- Payment, invoice, charge, receipt
- Subscription, plan, tier, upgrade, downgrade
- Refund, credit, dispute, cancellation
- Credit card, payment method, billing address
- Pricing, cost, overage, limit

**General:**
- How-to questions ("How do I...")
- Account settings, profile, preferences
- Feature questions ("Does this support...")
- Documentation requests
- General inquiries
- Onboarding help

## Classification Process

Follow these steps:

1. **Read the ticket subject and body**
2. **Scan for urgency keywords** (URGENT > HIGH > MEDIUM > LOW)
3. **Identify customer tier** (Enterprise vs Standard) if mentioned
4. **Count affected users** if mentioned (more users = higher urgency)
5. **Categorize by indicators** (error codes = technical, invoice = billing)
6. **Apply classification matrix**
7. **Determine routing** based on category and urgency

## Examples

### Example 1: Technical - HIGH

```
Subject: 500 Errors on API Endpoint
Customer: Acme Corp (Enterprise)
Body: We're getting 500 errors on /api/users endpoint. Started 2 hours ago.
Affects our production app with 5,000 users.
Error: "Internal Server Error: Database connection timeout"
```

**Classification:**
- **Urgency**: HIGH
- **Category**: technical
- **Routing**: engineering
- **Reasoning**: Production errors affecting enterprise customer, specific error code (500), database issue, multiple users affected

### Example 2: Billing - MEDIUM

```
Subject: Question about invoice charges
Customer: Small Business Co (Standard)
Body: My invoice shows $500 but I expected $400. Can you explain
the additional $100 charge? I'd like this clarified before payment.
```

**Classification:**
- **Urgency**: MEDIUM
- **Category**: billing
- **Routing**: finance
- **Reasoning**: Billing inquiry from standard customer, not blocking business, wants clarification, standard 4-hour SLA

### Example 3: General - LOW

```
Subject: How to export data to CSV
Customer: TechStartup Inc (Standard)
Body: I'm trying to export our user data to CSV but can't find
the export option. Not urgent, just planning for quarterly review.
```

**Classification:**
- **Urgency**: LOW
- **Category**: general
- **Routing**: support
- **Reasoning**: How-to question, user explicitly states "not urgent", feature question, 24-hour SLA acceptable

## Output Format

Standard classification result format:

```json
{
  "urgency": "HIGH|MEDIUM|LOW|URGENT",
  "category": "technical|billing|general",
  "routing": "engineering|finance|support|escalation",
  "customer_tier": "enterprise|standard",
  "sla_deadline": "time remaining or deadline"
}
```

## Quality Checklist

Before finalizing classification, verify:

- [ ] Urgency level matches keywords and customer tier
- [ ] Category clearly determined by ticket content
- [ ] Customer tier identified (enterprise gets priority)
- [ ] Routing aligns with category and urgency
