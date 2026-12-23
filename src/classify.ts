import type Anthropic from "@anthropic-ai/sdk";
import { type Ticket, TicketSchema, ticketJsonSchema } from "./ticket.ts";
import { SYSTEM_PROMPT, buildUserMessage, validateEmail } from "./prompt.ts";

export const DEFAULT_MODEL = "claude-haiku-5-5";

const TOOL_NAME = "create_ticket";

type MessagesClient = {
    messages: Pick<Anthropic["messages"], "create">;
};

export interface ClassifyOptions {
    client: MessagesClient;
    model?: string;
    maxAttempts?: number;
}

export interface ClassifyResult {
    ticket: Ticket;
    attempts: number;
    usage: { input_tokens: number; output_tokens: number };
}

export async function classifyEmail(rawEmail: string, options: ClassifyOptions): Promise<ClassifyResult> {
    const email = validateEmail(rawEmail);
    const model = options.model ?? DEFAULT_MODEL;
    const maxAttempts = options.maxAttempts ?? 2;
    const usage = { input_tokens: 0, output_tokens: 0 };
    let lastProblem = "";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const response = await options.client.messages.create({
            model,
            max_tokens: 1024,
            system: SYSTEM_PROMPT,
            tools: [{
                name: TOOL_NAME,
                description: "Create a support ticket from the customer's email.",
                input_schema: ticketJsonSchema as Anthropic.Tool.InputSchema,
                strict: true,
            }],
            tool_choice: { type: "tool", name: TOOL_NAME },
            messages: [{ role: "user", content: buildUserMessage(email) }],
        });

        usage.input_tokens += response.usage.input_tokens;
        usage.output_tokens += response.usage.output_tokens;

        if (response.stop_reason === "refusal") {
            throw new Error("The model declined to process this email.");
        }

        if (response.stop_reason === "max_tokens") {
            lastProblem = "the response was cut off (max_tokens)";
            continue;
        }

        const toolUse = response.content.find(
            (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === TOOL_NAME,
        );

        if (!toolUse || response.stop_reason === "schema_enforcement_failed") {
            lastProblem = "no valid create_ticket call in the response";
            continue;
        }

        const parsed = TicketSchema.safeParse(toolUse.input);

        if (parsed.success) {
            return { ticket: parsed.data, attempts: attempt, usage };
        }

        lastProblem = parsed.error.issues
            .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
            .join("; ");
    }

    throw new Error(`Could not get a valid ticket after ${maxAttempts} attempts: ${lastProblem}`);
}
