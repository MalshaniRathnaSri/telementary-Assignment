# Telemetry Ingestor (NestJS + TypeScript + MongoDB + Redis)

## Overview

This project is a minimal IoT Telemetry Ingestor built with NestJS and TypeScript.  
It supports:

- Accepting telemetry JSON readings from IoT devices
- Persisting data to MongoDB (Atlas)
- Caching latest telemetry per device in Redis
- Triggering alerts to a webhook when thresholds are exceeded
- Providing read APIs and analytics

---

## Features / APIs

### 1. Ingest Telemetry

**POST** `/api/v1/telemetry`

Request body:

```json
{
  "deviceId": "string",
  "siteId": "string",
  "ts": "ISO timestamp",
  "metrics": { "temperature": number, "humidity": number }
}

AI usage (what I asked AI and what I accepted/modified)

Asked AI (ChatGPT) to draft the controller/service scaffolding (DTOs, Mongoose schema, Redis provider). I accepted the structure but tightened validation and added explicit runtime validation.

Used AI to propose a small Redis-based alert dedup pattern (key + EX TTL 60s). I accepted this approach and implemented safe error handling & timeouts.

Asked AI to generate an aggregation pipeline for the site summary; I validated and adjusted the pipeline to ensure uniqueDevices returns a number.