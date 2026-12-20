import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';

// Browser-safe: no Node APIs here (the demo runs the API in the browser).

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const CONTRACT_ID = 'contract';

export interface Operation {
  operationId: string;
  method: (typeof METHODS)[number];
  path: string;
}

export type ValidationResult = { ok: true } | { ok: false; errors: string[] };

export interface ContractValidator {
  operations: readonly Operation[];
  validateRequestBody(operationId: string, body: unknown): ValidationResult;
  validateResponse(operationId: string, status: number, body: unknown): ValidationResult;
}

/** The parts of an OpenAPI document the validator reads. */
export interface OpenApiDocument {
  paths: object;
  components?: object;
}

interface Content {
  content?: Record<string, { schema?: unknown }>;
  $ref?: string;
}
interface OperationObject {
  operationId: string;
  requestBody?: Content;
  responses?: Record<string, Content>;
}

const OK: ValidationResult = { ok: true };

function fail(...errors: string[]): ValidationResult {
  return { ok: false, errors };
}

function describeError(e: ErrorObject): string {
  const where = e.instancePath || '/';
  const extra =
    e.keyword === 'additionalProperties'
      ? ` (${String((e.params as { additionalProperty: string }).additionalProperty)})`
      : '';
  return `${where} ${e.message ?? 'ist ungültig'}${extra}`;
}

/** Points local `#/…` refs at the registered contract document. */
function rewriteRefs(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === 'object') {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [
        k,
        k === '$ref' && typeof v === 'string' && v.startsWith('#/')
          ? CONTRACT_ID + v
          : rewriteRefs(v),
      ]),
    );
  }
  return node;
}

export function createContractValidator(spec: OpenApiDocument): ContractValidator {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  ajv.addSchema({ $id: CONTRACT_ID, components: spec.components ?? {} });

  const operations: Operation[] = [];
  const byId = new Map<string, OperationObject>();
  for (const [path, item] of Object.entries(spec.paths as Record<string, object>)) {
    for (const method of METHODS) {
      const op = (item as Record<string, OperationObject | undefined>)[method];
      if (!op) continue;
      operations.push({ operationId: op.operationId, method, path });
      byId.set(op.operationId, op);
    }
  }

  const responseComponents = (
    spec.components as { responses?: Record<string, Content> } | undefined
  )?.responses;
  const resolveResponse = (r: Content): Content => {
    if (!r.$ref) return r;
    const name = r.$ref.replace('#/components/responses/', '');
    const target = responseComponents?.[name];
    if (!target) throw new Error(`Unbekannte Antwort-Referenz: ${r.$ref}`);
    return target;
  };

  const cache = new Map<string, ValidateFunction | null>();
  const compile = (key: string, content: Content | undefined): ValidateFunction | null => {
    if (!cache.has(key)) {
      const schema = content?.content && Object.values(content.content)[0]?.schema;
      cache.set(key, schema ? ajv.compile(rewriteRefs(schema) as object) : null);
    }
    return cache.get(key) ?? null;
  };

  const operation = (operationId: string): OperationObject => {
    const op = byId.get(operationId);
    if (!op) throw new Error(`Unbekannte Operation: ${operationId}`);
    return op;
  };

  const run = (validate: ValidateFunction, body: unknown): ValidationResult =>
    validate(body) ? OK : fail(...(validate.errors ?? []).map(describeError));

  return {
    operations,
    validateRequestBody(operationId, body) {
      const op = operation(operationId);
      const validate = compile(`${operationId}:request`, op.requestBody);
      if (!validate) return fail('Diese Operation hat keinen Request-Body im Vertrag');
      return run(validate, body);
    },
    validateResponse(operationId, status, body) {
      const op = operation(operationId);
      const described = op.responses?.[String(status)];
      if (!described) return fail(`Status ${status} ist im Vertrag nicht beschrieben`);
      const validate = compile(`${operationId}:${status}`, resolveResponse(described));
      if (!validate) {
        return body === undefined || body === null || body === ''
          ? OK
          : fail(`Status ${status} hat laut Vertrag keinen Body`);
      }
      return run(validate, body);
    },
  };
}
