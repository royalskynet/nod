import { Kind, TypeRegistry } from '@sinclair/typebox';
import { Compile, type Validator } from 'typebox/compile';
import type { HostTool } from '../ports/host-tools.ts';

export const isHostTool = (name: string) => /^host_[a-z0-9_]{1,40}$/.test(name);

const hostToolSchema = 'NodHostToolSchema';
const validators = new WeakMap<object, Validator>();

function validator(schema: object) {
  const existing = validators.get(schema);
  if (existing) return existing;
  const source = Object.fromEntries(Object.entries(schema));
  const compiled = Compile(source);
  validators.set(schema, compiled);
  return compiled;
}

if (!TypeRegistry.Has(hostToolSchema))
  TypeRegistry.Set(hostToolSchema, (schema: object, value: unknown) =>
    validator(schema).Check(value),
  );

function parameters(input: Record<string, unknown>) {
  return { ...input, [Kind]: hostToolSchema };
}

export function hostTools(tools: readonly HostTool[]): HostTool[] {
  const names = new Set<string>();
  for (const tool of tools) {
    if (!isHostTool(tool.name)) throw new Error(`Invalid host tool name: ${tool.name}`);
    if (names.has(tool.name)) throw new Error(`Duplicate host tool name: ${tool.name}`);
    names.add(tool.name);
  }
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: parameters(tool.parameters),
    eager: tool.eager,
    execute: (args, signal) => tool.execute(args, signal),
  }));
}
