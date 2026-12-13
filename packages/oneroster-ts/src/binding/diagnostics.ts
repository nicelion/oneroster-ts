export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  file: string;
  record?: number;
  field?: string;
}

export interface CsvValidation {
  valid: boolean;
  diagnostics: Diagnostic[];
  /** Whether external Delta references were checked against receiver records. */
  referenceCheck: "standalone" | "receiver";
}

export type CsvResult<T> = CsvValidation & ({ valid: true; data: T } | { valid: false });

export class Report {
  readonly diagnostics: Diagnostic[] = [];

  constructor(private readonly referenceCheck: CsvValidation["referenceCheck"]) {}

  file(file: string) {
    return (
      code: string,
      message: string,
      record?: number,
      field?: string,
      severity: Diagnostic["severity"] = "error"
    ) => {
      this.diagnostics.push({ severity, code, message, file, record, field });
    };
  }

  result<T>(data: T): CsvResult<T> {
    const diagnostics = this.diagnostics;
    const referenceCheck = this.referenceCheck;
    return diagnostics.some((d) => d.severity === "error")
      ? { valid: false, diagnostics, referenceCheck }
      : { valid: true, diagnostics, referenceCheck, data };
  }
}
export type Issue = ReturnType<Report["file"]>;
