import type { ApiEndpoint } from '../types/docs';

export type SnippetLanguage = 'curl' | 'python' | 'typescript' | 'go' | 'javascript';

export interface SnippetLanguageMeta {
  id: SnippetLanguage;
  label: string;
  runtimeNote: string;
  fileExtension: string;
}

export const SNIPPET_LANGUAGES: SnippetLanguageMeta[] = [
  { id: 'curl', label: 'cURL', runtimeNote: 'Shell / CLI', fileExtension: 'sh' },
  { id: 'python', label: 'Python', runtimeNote: 'requests', fileExtension: 'py' },
  {
    id: 'typescript',
    label: 'TypeScript',
    runtimeNote: 'Fetch API + Typed',
    fileExtension: 'ts',
  },
  { id: 'go', label: 'Go', runtimeNote: 'net/http', fileExtension: 'go' },
  { id: 'javascript', label: 'JavaScript', runtimeNote: 'ESM Fetch API', fileExtension: 'mjs' },
];

export interface ResolvedApiRequest {
  method: ApiEndpoint['method'];
  baseUrl: string;
  resolvedPath: string;
  fullUrl: string;
  queryParams: Array<{ name: string; value: string }>;
  headers: Array<{ name: string; value: string }>;
  bodyJson: string | null;
  requiresMtls: boolean;
}

const DEFAULT_BASE_URL = 'https://api.docatlas.dev';

function escapeSingleQuotedShell(value: string): string {
  return value.replace(/'/g, `'\\''`);
}

function escapeDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function getParamValue(
  endpointId: string,
  paramName: string,
  fallback: string,
  paramValues: Record<string, string>
): string {
  const scopedKey = `${endpointId}:${paramName}`;
  if (scopedKey in paramValues) {
    return paramValues[scopedKey];
  }
  if (paramName in paramValues) {
    return paramValues[paramName];
  }
  return fallback;
}

function toPascalIdentifier(raw: string, fallback: string): string {
  const tokens = raw
    .replace(/\{[^}]+\}/g, 'ById')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (tokens.length === 0) return fallback;
  const joined = tokens
    .map((tok) => tok.charAt(0).toUpperCase() + tok.slice(1))
    .join('');
  return /^[0-9]/.test(joined) ? `${fallback}${joined}` : joined;
}

function isValidTsPropertyKey(key: string): boolean {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key);
}

function inferTsTypeFromValue(value: unknown, depth = 0): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';

  if (Array.isArray(value)) {
    if (value.length === 0 || depth >= 3) return 'unknown[]';
    const itemType = inferTsTypeFromValue(value[0], depth + 1);
    return /^[a-zA-Z0-9_]+$/.test(itemType) ? `${itemType}[]` : `Array<${itemType}>`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0 || depth >= 3) return 'Record<string, unknown>';
    const pad = '  '.repeat(depth + 1);
    const closePad = '  '.repeat(depth);
    const props = entries.map(([k, v]) => {
      const safeKey = isValidTsPropertyKey(k) ? k : `"${escapeDoubleQuoted(k)}"`;
      return `${pad}${safeKey}: ${inferTsTypeFromValue(v, depth + 1)};`;
    });
    return `{\n${props.join('\n')}\n${closePad}}`;
  }

  return 'unknown';
}

/**
 * Infers a clean TypeScript response contract from an endpoint's `responseExample` JSON.
 */
export function inferEndpointTypeScriptContract(endpoint: ApiEndpoint): {
  typeName: string;
  functionName: string;
  declaration: string;
} {
  const basePascal = toPascalIdentifier(
    `${endpoint.method.toLowerCase()}_${endpoint.path}`,
    'Endpoint'
  );
  const typeName = `${basePascal}Response`;
  const functionName = `${ basePascal.charAt(0).toLowerCase() + basePascal.slice(1) }`;

  if (endpoint.responseExample && endpoint.responseExample.trim().length > 0) {
    try {
      const parsed = JSON.parse(endpoint.responseExample);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const shape = inferTsTypeFromValue(parsed, 0);
        return {
          typeName,
          functionName,
          declaration: `export interface ${typeName} ${shape}`,
        };
      }
      const scalarOrArray = inferTsTypeFromValue(parsed, 0);
      return {
        typeName,
        functionName,
        declaration: `export type ${typeName} = ${scalarOrArray};`,
      };
    } catch {
      // Fall through to generic Record type
    }
  }

  return {
    typeName,
    functionName,
    declaration: `export type ${typeName} = Record<string, unknown>;`,
  };
}

function toPythonLiteral(value: unknown, indent = 0): string {
  const pad = ' '.repeat(indent);
  const nextPad = ' '.repeat(indent + 4);
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return `"${escapeDoubleQuoted(value)}"`;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const items = value.map((item) => `${nextPad}${toPythonLiteral(item, indent + 4)}`);
    return `[\n${items.join(',\n')}\n${pad}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    const lines = entries.map(
      ([k, v]) => `${nextPad}"${escapeDoubleQuoted(k)}": ${toPythonLiteral(v, indent + 4)}`
    );
    return `{\n${lines.join(',\n')}\n${pad}}`;
  }
  return 'None';
}

/**
 * Resolves an endpoint's URL, path substitutions, query params, auth headers, and
 * JSON body using live test parameter values from the API Reference view.
 */
export function resolveEndpointRequest(
  endpoint: ApiEndpoint,
  paramValues: Record<string, string> = {},
  baseUrl: string = DEFAULT_BASE_URL
): ResolvedApiRequest {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  let resolvedPath = endpoint.path;

  const queryParams: Array<{ name: string; value: string }> = [];
  const headers: Array<{ name: string; value: string }> = [];
  const bodyOverrides: Record<string, string> = {};

  for (const param of endpoint.params) {
    const val = getParamValue(endpoint.id, param.name, param.example, paramValues).trim();
    if (param.in === 'path') {
      const replacement = encodeURIComponent(val || param.example || param.name);
      resolvedPath = resolvedPath.replace(
        new RegExp(`\\{${param.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g'),
        replacement
      );
    } else if (param.in === 'query') {
      if (val.length > 0) {
        queryParams.push({ name: param.name, value: val });
      }
    } else if (param.in === 'header') {
      if (val.length > 0) {
        headers.push({ name: param.name, value: val });
      }
    } else if (param.in === 'body') {
      if (val.length > 0) {
        bodyOverrides[param.name] = val;
      }
    }
  }

  const authLower = endpoint.auth.toLowerCase();
  const requiresMtls = authLower.includes('mtls') || authLower.includes('spiffe');

  // Add standard auth header when not mTLS-only
  if (!requiresMtls && !headers.some((h) => h.name.toLowerCase() === 'authorization')) {
    if (authLower.includes('bearer') || authLower.includes('jwt') || authLower.includes('token')) {
      headers.unshift({
        name: 'Authorization',
        value: 'Bearer $DOCATLAS_API_TOKEN',
      });
    } else if (endpoint.auth.trim() && authLower !== 'none') {
      headers.unshift({
        name: 'Authorization',
        value: 'Bearer $DOCATLAS_API_TOKEN',
      });
    }
  }

  // Resolve JSON body if present or for mutating methods with body params
  let bodyJson: string | null = null;
  if (endpoint.requestExample && endpoint.requestExample.trim().length > 0) {
    try {
      const parsed = JSON.parse(endpoint.requestExample);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, val] of Object.entries(bodyOverrides)) {
          parsed[key] = val;
        }
      }
      bodyJson = JSON.stringify(parsed, null, 2);
    } catch {
      bodyJson = endpoint.requestExample.trim();
    }
  } else if (Object.keys(bodyOverrides).length > 0) {
    bodyJson = JSON.stringify(bodyOverrides, null, 2);
  }

  if (bodyJson && !headers.some((h) => h.name.toLowerCase() === 'content-type')) {
    headers.push({ name: 'Content-Type', value: 'application/json' });
  }

  headers.push({ name: 'Accept', value: 'application/json' });

  const normalizedPath = resolvedPath.startsWith('/') ? resolvedPath : `/${resolvedPath}`;
  const qs = queryParams
    .map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(p.value)}`)
    .join('&');
  const fullUrl = qs ? `${cleanBase}${normalizedPath}?${qs}` : `${cleanBase}${normalizedPath}`;

  return {
    method: endpoint.method,
    baseUrl: cleanBase,
    resolvedPath: normalizedPath,
    fullUrl,
    queryParams,
    headers,
    bodyJson,
    requiresMtls,
  };
}

function generateCurlSnippet(req: ResolvedApiRequest): string {
  const lines: string[] = [];
  lines.push(`curl -X ${req.method} \\`);
  lines.push(`  "${escapeDoubleQuoted(req.fullUrl)}" \\`);

  if (req.requiresMtls) {
    lines.push('  --cert client.crt \\');
    lines.push('  --key client.key \\');
  }

  for (const h of req.headers) {
    lines.push(`  -H "${escapeDoubleQuoted(h.name)}: ${escapeDoubleQuoted(h.value)}" \\`);
  }

  if (req.bodyJson) {
    lines.push(`  -d '${escapeSingleQuotedShell(req.bodyJson)}'`);
  } else {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\\$/, '');
  }

  return lines.join('\n');
}

function generatePythonSnippet(req: ResolvedApiRequest): string {
  const lines: string[] = ['import os', 'import requests', ''];
  const baseEndpointUrl = `${req.baseUrl}${req.resolvedPath}`;
  lines.push(`url = "${escapeDoubleQuoted(baseEndpointUrl)}"`);

  if (req.queryParams.length > 0) {
    lines.push('params = {');
    for (const q of req.queryParams) {
      lines.push(`    "${escapeDoubleQuoted(q.name)}": "${escapeDoubleQuoted(q.value)}",`);
    }
    lines.push('}');
  }

  lines.push('headers = {');
  for (const h of req.headers) {
    if (h.value.includes('$DOCATLAS_API_TOKEN')) {
      lines.push(`    "${escapeDoubleQuoted(h.name)}": f"Bearer {os.environ['DOCATLAS_API_TOKEN']}",`);
    } else {
      lines.push(`    "${escapeDoubleQuoted(h.name)}": "${escapeDoubleQuoted(h.value)}",`);
    }
  }
  lines.push('}');

  let parsedBody: unknown = null;
  if (req.bodyJson) {
    try {
      parsedBody = JSON.parse(req.bodyJson);
      lines.push(`payload = ${toPythonLiteral(parsedBody, 0)}`);
    } catch {
      lines.push(`payload = "${escapeDoubleQuoted(req.bodyJson)}"`);
    }
  }

  lines.push('');
  const callArgs: string[] = ['url', 'headers=headers'];
  if (req.queryParams.length > 0) callArgs.push('params=params');
  if (req.bodyJson) callArgs.push(parsedBody !== null ? 'json=payload' : 'data=payload');
  if (req.requiresMtls) callArgs.push('cert=("client.crt", "client.key")');
  callArgs.push('timeout=15');

  lines.push(`response = requests.${req.method.toLowerCase()}(`);
  for (const arg of callArgs) {
    lines.push(`    ${arg},`);
  }
  lines.push(')');
  lines.push('response.raise_for_status()');
  lines.push('print(response.json())');

  return lines.join('\n');
}

function generateTypeScriptSnippet(endpoint: ApiEndpoint, req: ResolvedApiRequest): string {
  const contract = inferEndpointTypeScriptContract(endpoint);
  const lines: string[] = [contract.declaration, ''];

  if (req.requiresMtls) {
    lines.push('// Configure SPIFFE / mTLS client certificates on your Node/undici dispatcher.');
  }

  const needsTokenArg = req.headers.some((h) => h.value.includes('$DOCATLAS_API_TOKEN'));
  const fnSignature = needsTokenArg
    ? `export async function ${contract.functionName}(apiToken = process.env.DOCATLAS_API_TOKEN ?? ""): Promise<${contract.typeName}> {`
    : `export async function ${contract.functionName}(): Promise<${contract.typeName}> {`;

  lines.push(fnSignature);
  const baseEndpointUrl = `${req.baseUrl}${req.resolvedPath}`;
  lines.push(`  const url = new URL("${escapeDoubleQuoted(baseEndpointUrl)}");`);

  for (const q of req.queryParams) {
    lines.push(
      `  url.searchParams.set("${escapeDoubleQuoted(q.name)}", "${escapeDoubleQuoted(q.value)}");`
    );
  }

  if (req.bodyJson) {
    const indentedPayload = req.bodyJson
      .split('\n')
      .map((line, idx) => (idx === 0 ? line : `  ${line}`))
      .join('\n');
    lines.push(`  const payload: Record<string, unknown> = ${indentedPayload};`);
  }

  lines.push('');
  lines.push('  const response = await fetch(url.toString(), {');
  lines.push(`    method: "${req.method}",`);
  lines.push('    headers: {');
  for (const h of req.headers) {
    if (h.value.includes('$DOCATLAS_API_TOKEN')) {
      lines.push(`      "${escapeDoubleQuoted(h.name)}": \`Bearer \${apiToken}\`,`);
    } else {
      lines.push(`      "${escapeDoubleQuoted(h.name)}": "${escapeDoubleQuoted(h.value)}",`);
    }
  }
  lines.push('    },');
  if (req.bodyJson) {
    lines.push('    body: JSON.stringify(payload),');
  }
  lines.push('  });');
  lines.push('');
  lines.push('  if (!response.ok) {');
  lines.push('    throw new Error(`HTTP ${response.status}: ${response.statusText}`);');
  lines.push('  }');
  lines.push('');
  lines.push(`  return (await response.json()) as ${contract.typeName};`);
  lines.push('}');

  return lines.join('\n');
}

function generateJavaScriptSnippet(req: ResolvedApiRequest): string {
  const lines: string[] = [];
  const baseEndpointUrl = `${req.baseUrl}${req.resolvedPath}`;
  lines.push(`const url = new URL("${escapeDoubleQuoted(baseEndpointUrl)}");`);

  for (const q of req.queryParams) {
    lines.push(
      `url.searchParams.set("${escapeDoubleQuoted(q.name)}", "${escapeDoubleQuoted(q.value)}");`
    );
  }

  if (req.requiresMtls) {
    lines.push('// Configure mTLS client certificate in your Node/undici Agent dispatcher.');
  }

  lines.push('');
  lines.push('const response = await fetch(url, {');
  lines.push(`  method: "${req.method}",`);
  lines.push('  headers: {');
  for (const h of req.headers) {
    if (h.value.includes('$DOCATLAS_API_TOKEN')) {
      lines.push(`    "${escapeDoubleQuoted(h.name)}": \`Bearer \${process.env.DOCATLAS_API_TOKEN}\`,`);
    } else {
      lines.push(`    "${escapeDoubleQuoted(h.name)}": "${escapeDoubleQuoted(h.value)}",`);
    }
  }
  lines.push('  },');

  if (req.bodyJson) {
    const indentedBody = req.bodyJson
      .split('\n')
      .map((line, i) => (i === 0 ? line : `  ${line}`))
      .join('\n');
    lines.push(`  body: JSON.stringify(${indentedBody}),`);
  }

  lines.push('});');
  lines.push('');
  lines.push('if (!response.ok) {');
  lines.push('  throw new Error(`Request failed with HTTP ${response.status}`);');
  lines.push('}');
  lines.push('');
  lines.push('const data = await response.json();');
  lines.push('console.log(data);');

  return lines.join('\n');
}

function generateGoSnippet(req: ResolvedApiRequest): string {
  const needsOs = req.headers.some((h) => h.value.includes('$DOCATLAS_API_TOKEN'));
  const needsBytes = Boolean(req.bodyJson);
  const needsUrl = req.queryParams.length > 0;

  const imports: string[] = [];
  if (needsBytes) imports.push('"bytes"');
  imports.push('"fmt"', '"io"', '"net/http"');
  if (needsUrl) imports.push('"net/url"');
  if (needsOs) imports.push('"os"');
  imports.push('"time"');

  const lines: string[] = ['package main', '', 'import ('];
  for (const imp of imports) {
    lines.push(`\t${imp}`);
  }
  lines.push(')', '', 'func main() {');

  const baseEndpointUrl = `${req.baseUrl}${req.resolvedPath}`;
  if (needsUrl) {
    lines.push(`\tu, err := url.Parse("${escapeDoubleQuoted(baseEndpointUrl)}")`);
    lines.push('\tif err != nil {');
    lines.push('\t\tpanic(err)');
    lines.push('\t}');
    lines.push('\tq := u.Query()');
    for (const q of req.queryParams) {
      lines.push(`\tq.Set("${escapeDoubleQuoted(q.name)}", "${escapeDoubleQuoted(q.value)}")`);
    }
    lines.push('\tu.RawQuery = q.Encode()');
    lines.push('\tendpoint := u.String()');
  } else {
    lines.push(`\tendpoint := "${escapeDoubleQuoted(baseEndpointUrl)}"`);
  }

  lines.push('');
  if (req.bodyJson) {
    if (!req.bodyJson.includes('`')) {
      lines.push(`\tpayload := []byte(\`${req.bodyJson}\`)`);
    } else {
      lines.push(`\tpayload := []byte("${escapeDoubleQuoted(req.bodyJson)}")`);
    }
    lines.push(`\treq, err := http.NewRequest("${req.method}", endpoint, bytes.NewReader(payload))`);
  } else {
    lines.push(`\treq, err := http.NewRequest("${req.method}", endpoint, nil)`);
  }
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');

  for (const h of req.headers) {
    if (h.value.includes('$DOCATLAS_API_TOKEN')) {
      lines.push(
        `\treq.Header.Set("${escapeDoubleQuoted(h.name)}", "Bearer "+os.Getenv("DOCATLAS_API_TOKEN"))`
      );
    } else {
      lines.push(`\treq.Header.Set("${escapeDoubleQuoted(h.name)}", "${escapeDoubleQuoted(h.value)}")`);
    }
  }

  lines.push('');
  if (req.requiresMtls) {
    lines.push('\t// Attach tls.Config with SPIFFE client certificate to client.Transport.');
  }
  lines.push('\tclient := &http.Client{Timeout: 15 * time.Second}');
  lines.push('\tresp, err := client.Do(req)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tdefer resp.Body.Close()');
  lines.push('');
  lines.push('\tbody, err := io.ReadAll(resp.Body)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tfmt.Printf("HTTP %d\\n%s\\n", resp.StatusCode, string(body))');
  lines.push('}');

  return lines.join('\n');
}

/**
 * Generates a copy-ready API client snippet in cURL, Python, TypeScript, Go, or JavaScript
 * for the selected endpoint and live parameter values.
 */
export function generateApiSnippet(
  endpoint: ApiEndpoint,
  language: SnippetLanguage,
  paramValues: Record<string, string> = {},
  baseUrl: string = DEFAULT_BASE_URL
): string {
  const resolved = resolveEndpointRequest(endpoint, paramValues, baseUrl);
  switch (language) {
    case 'curl':
      return generateCurlSnippet(resolved);
    case 'python':
      return generatePythonSnippet(resolved);
    case 'typescript':
      return generateTypeScriptSnippet(endpoint, resolved);
    case 'go':
      return generateGoSnippet(resolved);
    case 'javascript':
      return generateJavaScriptSnippet(resolved);
  }
}
