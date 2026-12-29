import crypto from "node:crypto";
import pino from "pino";
import pinoHttp from "pino-http";
import { LOG_LEVEL, NODE_ENV } from "./env.js";
import { timeStamp } from "node:console";

const defaultLevel = NODE_ENV === "test" ? "silent" : NODE_ENV === "development" ? "debug" : "info";
export const logger = pino({
    level: LOG_LEVEL ?? defaultLevel,
    base: {
        service: "subscription-tracker-api",
        env: NODE_ENV,
    },
    timestamp: pino.stdTimeFunction.isoTime,
    redact: {
        paths: [
            "req.headers.authorization",
            "req.headers.cookie",
            "res.headers[ 'set-cookie']",
            "*.password",
            "*.token",
            "*.accessToken",
            "*.refreshToken",
        ],
        censor: "[REDACTED]",
    },

    ...(NODE_ENV === "development" && {})
})