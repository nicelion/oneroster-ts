export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  file: string;
  record?: number;
  field?: string;
}

export type CsvResult<T> =
  { valid: true; diagnostics: Diagnostic[]; data: T } | { valid: false; diagnostics: Diagnostic[] };

export class Report {
  readonly diagnostics: Diagnostic[] = [];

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
    return diagnostics.some((d) => d.severity === "error")
      ? { valid: false, diagnostics }
      : { valid: true, diagnostics, data };
  }
}
export type Issue = ReturnType<Report["file"]>;
