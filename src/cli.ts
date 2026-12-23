import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MODEL, classifyEmail } from "./classify.ts";

const USAGE = `Usage: npm run ticket -- <email-file> [--model <model>] [--usage]
       cat email.txt | npm run ticket -- -`;

function readEmail(source: string): string {
    if (source === "-") {
        return readFileSync(0, "utf8");
    }

    if (!existsSync(source)) {
        throw new Error(`File not found: ${source}`);
    }

    return readFileSync(source, "utf8");
}

async function main(): Promise<void> {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            model: { type: "string", default: process.env.ANTHROPIC_MODEL ?? DEFAULT_MODEL },
            usage: { type: "boolean", default: false },
        },
    });

    const source = positionals[0];
    if (!source) {
        throw new Error(USAGE);
    }

    if (existsSync(".env")) {
        process.loadEnvFile(".env");
    }

    if (!process.env.ANTHROPIC_API_KEY) {
        throw new Error("ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.");
    }

    const client = new Anthropic({ maxRetries: 3, timeout: 60_000 });
    const result = await classifyEmail(readEmail(source), { client, model: values.model });

    console.log(JSON.stringify(result.ticket, null, 2));

    if (values.usage) {
        const { input_tokens, output_tokens } = result.usage;
        console.error(`model ${values.model}, ${result.attempts} attempt(s), ${input_tokens} input / ${output_tokens} output tokens`);
    }
}

main().catch((error: unknown) => {
    if (error instanceof Anthropic.APIError) {
        console.error(`API error ${error.status ?? ""}: ${error.message}`);
    } else {
        console.error(error instanceof Error ? error.message : "An unknown error occurred.");
    }
    process.exitCode = 1;
});
