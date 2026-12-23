# support-email-to-ticket

A command-line tool that turns a raw customer support email into a structured, validated ticket using the Claude API.

> **How this was built:** Juan Mojica defined the problem, the ticket fields and the requirements from his work in WordPress support. Claude (Anthropic's AI model) wrote the code and tests, and Juan reviewed them.

```bash
npm run ticket -- examples/checkout-down.txt
```

It prints JSON like this (fields shown with their allowed values):

```json
{
  "category": "billing | bug | how_to | account_access | hosting_performance | security | feature_request | not_support",
  "urgency": "low | normal | high | critical",
  "site": "the domain mentioned in the email, or null",
  "summary": "one or two sentences an agent can read in five seconds",
  "suggested_reply": "a short first reply to the customer",
  "needs_human": true
}
```

## The problem

Support agents spend much of their day reading an email, working out what it's about, how urgent it is and which site it concerns, then writing the first reply. That's structured work hidden in unstructured text. An LLM can do it, as long as the code that uses the result can trust its shape.

## How it works

```
src/
  ticket.ts    Zod schema for a ticket; also converted to the JSON schema sent to the API
  prompt.ts    system prompt, input checks, and the wrapper around the email text
  classify.ts  calls the API, validates the result, retries when it's invalid
  cli.ts       reads a file or stdin, loads .env, prints the ticket
test/          9 tests with a fake API client (no key or network needed)
examples/      fictional emails, including a prompt-injection attempt
```

**Forced tool use for structured output.** The request defines one tool, `create_ticket`, with the ticket's JSON schema and `strict: true`, and `tool_choice` forces the model to call it. The answer comes back as tool input that matches the schema, not free text to parse.

**One schema, two jobs.** The Zod schema in `ticket.ts` generates the JSON schema sent to the API and validates what comes back. If the response fails (a blank summary, a missing field), the tool retries once, then fails with a message naming the field.

**Error handling:**

| Situation | Behaviour |
|---|---|
| Empty email, or over 20,000 characters | Rejected before any API call, so it costs nothing |
| Rate limits, timeouts, 5xx errors | The SDK retries up to 3 times with backoff |
| Response cut off or schema not enforced | Retried once |
| Model declines the request | Stops right away, no retry |
| Missing API key or file | Clear message and exit code 1 |

**Prompt injection.** Customer emails are untrusted input. The email is wrapped in `<customer_email>` tags it can't close early, and the system prompt says to treat everything inside as data. An email that tries to give instructions gets `needs_human: true`. `examples/prompt-injection.txt` is a test case. These steps reduce the risk without removing it, so human review stays part of the design.

**Cost.** The default model is Claude Haiku, the cheapest option; switch with `--model`. `--usage` prints the tokens each run used.

## Running it

Requires Node.js 22.18 or newer, which runs TypeScript directly. There is no build step.

```bash
npm install
cp .env.example .env      # then add your Anthropic API key
npm run ticket -- examples/checkout-down.txt --usage
cat examples/spanish-billing.txt | npm run ticket -- -
npm test
npm run typecheck
```

## What's next

- An eval set of labelled emails, to measure how often category and urgency are right and to compare prompts and models.
- A Python version of the same tool.
