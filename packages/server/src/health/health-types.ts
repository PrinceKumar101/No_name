export type HealthStatus = "ok" | "error";

export type DependencyStatus = "up" | "down";

export interface DependencyCheckOutput {
	status: DependencyStatus;
	message?: string;
}

export type HealthCheckResult = boolean | DependencyCheckOutput;

export type HealthCheckFn = () =>
	| Promise<HealthCheckResult>
	| HealthCheckResult;

export interface ReadinessCheckEntry {
	status: DependencyStatus;
	latencyMs: number;
	message?: string;
}

export interface HealthResponse {
	status: "ok";
	timestamp: string;
	uptime: number;
}

export interface ReadinessResponse {
	status: HealthStatus;
	timestamp: string;
	checks: Record<string, ReadinessCheckEntry>;
}

export interface HealthOptions {
	basePath?: string;
	livenessPath?: string;
	readinessPath?: string;
	checks?: Record<string, HealthCheckFn>;
	checkTimeoutMs?: number;
}
