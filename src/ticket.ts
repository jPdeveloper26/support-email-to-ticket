import { z } from "zod";

// Length limits live in refine() and the descriptions, not minLength/maxLength,
// so the JSON schema only uses keywords that strict tool use accepts.

export const CATEGORIES = [
    "billing",
    "bug",
    "how_to",
    "account_access",
    "hosting_performance",
    "security",
    "feature_request",
    "not_support",
] as const;

export const URGENCIES = ["low", "normal", "high", "critical"] as const;

export const TicketSchema = z.strictObject({
    category: z.enum(CATEGORIES)
        .describe("Best single category. Use not_support for spam, sales pitches and anything that isn't a request for help."),
    urgency: z.enum(URGENCIES)
        .describe("critical: site down, checkout broken or a security incident. high: a key feature broken. normal: most requests. low: questions and nice-to-haves."),
    site: z.string().nullable()
        .describe("The website domain the email is about, such as example.com, or null if none is mentioned."),
    summary: z.string().refine((text) => text.trim().length > 0, "summary is empty")
        .describe("One or two plain sentences an agent can read in five seconds."),
    suggested_reply: z.string().refine((text) => text.trim().length > 0, "suggested_reply is empty")
        .describe("A short, friendly first reply to the customer. Don't promise fixes, timelines or refunds."),
    needs_human: z.boolean()
        .describe("true when the request involves money, security, legal issues, an angry customer, or anything you are unsure about."),
});

export type Ticket = z.infer<typeof TicketSchema>;

const { $schema: _unused, ...schema } = z.toJSONSchema(TicketSchema) as Record<string, unknown>;

export const ticketJsonSchema = schema;
