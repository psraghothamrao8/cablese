/** Typed error results shared by every codec. Decoders never throw (FR2, FR16). */
export type ErrCode = 'truncated' | 'width' | 'value' | 'parse' | 'bad_symbol' | 'crc';

export interface Err {
  code: ErrCode;
  detail: string;
  /** Bit or character position, when known. */
  at?: number;
}

export function err(code: ErrCode, detail: string, at?: number): Err {
  return at === undefined ? { code, detail } : { code, detail, at };
}

export function isErr<T>(r: T | Err): r is Err {
  return (
    typeof r === 'object' &&
    r !== null &&
    'code' in r &&
    'detail' in r &&
    typeof (r as Err).code === 'string'
  );
}

/** Guard helper: maps a code to a boolean presence of that error. */
export function isErrOf<T>(r: T | Err, code: ErrCode): r is Err {
  return isErr(r) && r.code === code;
}
