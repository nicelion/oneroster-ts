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

export interface ValidValidationResult {
  valid: true;
  errors: [];
}

export interface InvalidValidationResult {
  valid: false;
  errors: ValidationError[];
}

export type ValidationResult = ValidValidationResult | InvalidValidationResult;

export interface ValidOneRosterParseResult<TDataset> extends ValidValidationResult {
  dataset: TDataset;
}

export interface InvalidOneRosterParseResult extends InvalidValidationResult {
  dataset?: never;
}

export type OneRosterParseResult<TDataset> =
  | ValidOneRosterParseResult<TDataset>
  | InvalidOneRosterParseResult;
