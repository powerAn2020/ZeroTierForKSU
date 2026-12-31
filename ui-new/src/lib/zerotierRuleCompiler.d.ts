export type CompileError = [line: number, column: number, message: string];

export interface CompiledCapability {
  id: number;
  default: boolean;
  rules: any[];
}

export interface CompiledTagDefinition {
  id: number;
  default: number | null;
  enums: Record<string, number>;
  flags: Record<string, number>;
}

export function compile(
  src: string,
  rules: any[],
  caps: Record<string, CompiledCapability>,
  tags: Record<string, CompiledTagDefinition>,
): CompileError | null;
