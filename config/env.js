import { config } from "dotenv";
import { z } from "zod";

config();

const envSchema = z
    .object({
        NODE_ENV: z
            .enum(["development", "staging", "production", "test"])
            .default("development"),
        LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
        PORT: z.coerce.number().int().min(1).max(65535).default(5400),
        DB_URI: z.string().trim().min(1, "DB_URI is required"),
        JWT_SECRET: z
            .string()
            .min(32, "JWT_SECRET must be at least 32 characters"),
        JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default("15m"),
        JWT_REFRESH_SECRET: z
            .string()
            .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
        JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default("7d"),
        CORS_ORIGIN: z
            .string()
            .default("http://localhost:3000")
            .transform((val) =>
                val
                    .split(",")
                    .map((origin) => origin.trim())
                    .filter(Boolean)
            ),
        ENABLE_SCHEDULER: z
            .enum(["true", "false"])
            .default("true")
            .transform((val) => val === "true"),
        EMAIL_ACCOUNT: z.string().trim().optional(),
        EMAIL_PASSWORD: z.string().optional(),
    })
    .superRefine((data, ctx) => {
        if (data.ENABLE_SCHEDULER && data.NODE_ENV !== "test") {
            if (!data.EMAIL_ACCOUNT) {
                ctx.addIssue({
                    code: "custom",
                    path: ["EMAIL_ACCOUNT"],
                    message: "EMAIL_ACCOUNT is required when ENABLE_SCHEDULER=true",
                });
            }
            if (!data.EMAIL_PASSWORD) {
                ctx.addIssue({
                    code: "custom",
                    path: ["EMAIL_PASSWORD"],
                    message: "EMAIL_PASSWORD is required when ENABLE_SCHEDULER=true",
                });
            }
        }
    });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    const details = parsed.error.issues
        .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
        .join("\n");
    console.error(`❌ Invalid environment configuration:\n${details}`);
    process.exit(1);
}

export const env = Object.freeze(parsed.data);

export const {
    NODE_ENV,
    LOG_LEVEL,
    PORT,
    DB_URI,
    JWT_SECRET,
    JWT_ACCESS_EXPIRES_IN,
    JWT_REFRESH_SECRET,
    JWT_REFRESH_EXPIRES_IN,
    CORS_ORIGIN,
    ENABLE_SCHEDULER,
    EMAIL_ACCOUNT,
    EMAIL_PASSWORD,
} = env;