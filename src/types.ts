export type Brand<T, TBrand extends string> = T & { readonly __brand: TBrand };

export type SourcedId = Brand<string, "SourcedId">;
export type Guid = Brand<string, "Guid">;

export type OneRosterMode = "bulk" | "delta";

export interface ValidationError {
  file: string;
  row?: number;
  field?: string;
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface OneRosterParseResult<TDataset> extends ValidationResult {
  dataset: TDataset;
}
